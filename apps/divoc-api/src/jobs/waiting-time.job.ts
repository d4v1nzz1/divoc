import cron from 'node-cron'
import { prisma, Prisma } from '@divoc/db'
import {
  PRE_TRANSIT_WT_STATUSES,
  waitingTimeMarksDue,
  waitingTimeMarkThresholdMin,
  type WaitingTimeSessionType,
} from '@divoc/shared-types'
import { createReservationEvent, getOpenWaitingSessionStartedAt } from '../services/reservation-events.service'
import { emitDashboardUpdate, emitToDriver, emitToOps } from '../realtime/socket'

interface WtCandidate {
  id: string
  folio: string
  driverId: string | null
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
      select: { id: true, folio: true, driverId: true, scheduledAt: true },
    })
    for (const r of preTransit) {
      await processSession(r, 'pre_transit', r.scheduledAt, now)
    }

    const waitingNow = await prisma.reservation.findMany({
      where: { requestDraft: false, archivedAt: null, operationalStatus: 'waiting' },
      select: { id: true, folio: true, driverId: true },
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
