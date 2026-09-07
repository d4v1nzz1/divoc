import cron from 'node-cron'
import { prisma, Prisma } from '@divoc/db'
import {
  ACTIVE_PATRIMONIAL_STATUSES,
  PRE_TRANSIT_WT_STATUSES,
  waitingTimeMarksDue,
  waitingTimeMarkThresholdMin,
  type WaitingTimeSessionType,
} from '@divoc/shared-types'
import { createReservationEvent, getOpenWaitingSessionStartedAt } from '../services/reservation-events.service'
import { emitDashboardUpdate, emitToDriver, emitToOps, emitToPassenger } from '../realtime/socket'

export const PRE_TRANSIT_INACTIVITY_LIMIT_MIN = 120
export const PRE_TRANSIT_INACTIVITY_REASON = 'SIN REGISTRO DE ACTIVIDAD'

interface WtCandidate {
  id: string
  folio: string
  driverId: string | null
  vehicleId: string | null
  scheduledAt: Date
  startedAt: Date | null
  status: string
  operationalStatus: string | null
}

/**
 * Ticks every minute, detects WT sessions that just crossed the 16-min /
 * every-60-min-after threshold, and writes the missing marks to bitácora.
 * Runs inside the divoc-api process — no separate container. Marks fire
 * independently of any status transition, so this is the only place that
 * emits `*:waiting_time_registered`.
 */
export function startWaitingTimeJob(): void {
  cron.schedule('*/1 * * * *', () => {
    void runWaitingTimeTick()
  })
}

let running = false

/** Exported for tests — production callers use `startWaitingTimeJob()`. */
export async function runWaitingTimeTick(): Promise<void> {
  if (running) return // in-process reentrancy guard; single container, no cluster mode
  running = true
  try {
    const now = new Date()

    const preTransit = await prisma.reservation.findMany({
      where: {
        requestDraft: false,
        archivedAt: null,
        operationalStatus: { in: [...PRE_TRANSIT_WT_STATUSES] as never[] },
        status: { notIn: ['cancelled', 'no_show', 'merged'] },
      },
      select: {
        id: true,
        folio: true,
        driverId: true,
        vehicleId: true,
        scheduledAt: true,
        startedAt: true,
        status: true,
        operationalStatus: true,
      },
    })
    for (const r of preTransit) {
      if (isInactiveAssignedTrip(r, now)) {
        await cancelInactiveAssignedTrip(r, now)
        continue
      }
      await processSession(r, 'pre_transit', r.scheduledAt, now)
    }

    const waitingNow = await prisma.reservation.findMany({
      where: { requestDraft: false, archivedAt: null, operationalStatus: 'waiting' },
      select: {
        id: true,
        folio: true,
        driverId: true,
        vehicleId: true,
        scheduledAt: true,
        startedAt: true,
        status: true,
        operationalStatus: true,
      },
    })
    for (const r of waitingNow) {
      const sessionStart = await getOpenWaitingSessionStartedAt(prisma, r.id)
      if (sessionStart) await processSession(r, 'waiting', sessionStart, now)
    }
  } catch (err) {
    console.error('[waiting-time.job] tick failed', err)
  } finally {
    running = false
  }
}

function isInactiveAssignedTrip(reservation: WtCandidate, now: Date): boolean {
  if (reservation.status !== 'assigned' || reservation.operationalStatus !== 'assigned' || reservation.startedAt) return false
  return now.getTime() - reservation.scheduledAt.getTime() > PRE_TRANSIT_INACTIVITY_LIMIT_MIN * 60_000
}

async function cancelInactiveAssignedTrip(reservation: WtCandidate, now: Date): Promise<void> {
  const cutoff = new Date(now.getTime() - PRE_TRANSIT_INACTIVITY_LIMIT_MIN * 60_000)

  const cancelled = await prisma.$transaction(async tx => {
    // Cross-process race guard: if OPS or the driver moved the trip while this
    // tick was running, the conditional update leaves it untouched.
    const result = await tx.reservation.updateMany({
      where: {
        id: reservation.id,
        requestDraft: false,
        archivedAt: null,
        status: 'assigned',
        operationalStatus: 'assigned',
        startedAt: null,
        scheduledAt: { lt: cutoff },
      },
      data: {
        status: 'cancelled',
        operationalStatus: 'cancelled',
        cancelledAt: now,
        cancellationReason: PRE_TRANSIT_INACTIVITY_REASON,
      },
    })
    if (result.count === 0) return false

    if (reservation.driverId) {
      await tx.driver.update({
        where: { id: reservation.driverId },
        data: { status: 'available' },
      })
    }
    if (reservation.vehicleId) {
      const patrimonialBlock = await tx.patrimonialRecord.findFirst({
        where: {
          vehicleId: reservation.vehicleId,
          status: { in: [...ACTIVE_PATRIMONIAL_STATUSES] as never[] },
        },
        select: { id: true },
      })
      await tx.vehicle.update({
        where: { id: reservation.vehicleId },
        data: { status: patrimonialBlock ? 'maintenance' : 'available' },
      })
    }

    await createReservationEvent(tx, {
      reservationId: reservation.id,
      type: 'service_cancelled',
      source: 'system',
      actorName: 'Sistema DIVOC',
      previousValue: 'assigned',
      newValue: 'cancelled',
      reason: PRE_TRANSIT_INACTIVITY_REASON,
      createdAt: now,
      metadata: {
        automatic: true,
        inactivityLimitMinutes: PRE_TRANSIT_INACTIVITY_LIMIT_MIN,
        scheduledAt: reservation.scheduledAt.toISOString(),
      },
    })
    await tx.auditLog.create({
      data: {
        action: 'UPDATE',
        resource: 'reservation',
        resourceId: reservation.id,
        userId: null,
        userEmail: 'system@divoc.internal',
        payload: {
          status: 'cancelled',
          operationalStatus: 'cancelled',
          cancellationReason: PRE_TRANSIT_INACTIVITY_REASON,
          automatic: true,
          inactivityLimitMinutes: PRE_TRANSIT_INACTIVITY_LIMIT_MIN,
        },
      },
    })
    return true
  })

  if (!cancelled) return

  const payload = {
    id: reservation.id,
    folio: reservation.folio,
    from: 'assigned',
    to: 'cancelled',
    reason: PRE_TRANSIT_INACTIVITY_REASON,
    timestamp: now.toISOString(),
  }
  emitToOps('reservation:status_changed', payload)
  emitDashboardUpdate('reservation:status_changed')
  emitToPassenger(reservation.id, 'trip:status_changed', {
    status: 'cancelled',
    reason: PRE_TRANSIT_INACTIVITY_REASON,
    timestamp: now.toISOString(),
  })

  if (reservation.driverId) {
    const driverUser = await prisma.user.findFirst({
      where: { driverId: reservation.driverId },
      select: { id: true },
    })
    if (driverUser) emitToDriver(driverUser.id, 'trip:cancelled', { id: reservation.id, folio: reservation.folio })
  }
}

async function processSession(
  reservation: WtCandidate,
  sessionType: WaitingTimeSessionType,
  sessionStart: Date,
  now: Date,
): Promise<void> {
  const elapsedMin = (now.getTime() - sessionStart.getTime()) / 60_000
  const due = waitingTimeMarksDue(elapsedMin)
  if (due === 0) return

  const existingCount = await prisma.reservationEvent.count({
    where: {
      reservationId: reservation.id,
      type: 'waiting_time_registered',
      waitingSessionStartedAt: sessionStart,
    },
  })
  if (due <= existingCount) return

  for (let markNumber = existingCount + 1; markNumber <= due; markNumber++) {
    await registerMark(reservation, sessionType, sessionStart, markNumber, now)
  }
}

async function registerMark(
  reservation: WtCandidate,
  sessionType: WaitingTimeSessionType,
  sessionStart: Date,
  markNumber: number,
  detectedAt: Date,
): Promise<void> {
  const thresholdMin = waitingTimeMarkThresholdMin(markNumber)
  const crossedAt = new Date(sessionStart.getTime() + thresholdMin * 60_000)

  try {
    await prisma.$transaction(async tx => {
      await createReservationEvent(tx, {
        reservationId: reservation.id,
        type: 'waiting_time_registered',
        source: 'system',
        newValue: sessionType,
        durationSeconds: thresholdMin * 60,
        waitingSessionStartedAt: sessionStart,
        waitingMarkNumber: markNumber,
        createdAt: crossedAt,
        metadata: {
          markNumber,
          thresholdMinutes: thresholdMin,
          sessionType,
          sessionStartedAt: sessionStart.toISOString(),
          detectedAt: detectedAt.toISOString(),
        },
      })
      await tx.auditLog.create({
        data: {
          action: 'UPDATE',
          resource: 'reservation',
          resourceId: reservation.id,
          userId: null,
          userEmail: 'system@divoc.internal',
          payload: { waitingTimeMarkRegistered: true, sessionType, markNumber, thresholdMinutes: thresholdMin },
        },
      })
    })
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') return
    throw err
  }

  const payload = {
    id: reservation.id,
    folio: reservation.folio,
    sessionType,
    markNumber,
    thresholdMinutes: thresholdMin,
    timestamp: crossedAt.toISOString(),
  }
  emitToOps('reservation:waiting_time_registered', payload)
  emitDashboardUpdate('reservation:waiting_time_registered')

  if (reservation.driverId) {
    const driverUser = await prisma.user.findFirst({
      where: { driverId: reservation.driverId },
      select: { id: true },
    })
    if (driverUser) emitToDriver(driverUser.id, 'trip:waiting_time_registered', payload)
  }
}
