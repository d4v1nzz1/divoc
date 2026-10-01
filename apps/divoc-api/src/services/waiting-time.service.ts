import { prisma, Prisma } from '@divoc/db'
import {
  PRE_TRANSIT_WT_STATUSES,
  resolveVehicleClass,
  resolveWaitingServiceType,
  type OperationalStatus,
  type WaitingTimeSessionType,
} from '@divoc/shared-types'
import { getOpenWaitingSessionStartedAt } from './reservation-events.service'

export interface WaitingTimeState {
  sessionType: WaitingTimeSessionType | null
  sessionStartedAt: string | null
  marksCount: number
}

interface WaitingTimeReservationInput {
  id: string
  operationalStatus: OperationalStatus | null
  scheduledAt: Date
}

/**
 * Live WT state for a single reservation, used by the driver/ops read APIs
 * to render the ticking timer. `marksCount` is always server-authoritative —
 * it only reflects marks the cron job (waiting-time.job.ts) has actually
 * written to `ReservationEvent`, never a client-side guess.
 */
export async function getWaitingTimeState(
  reservation: WaitingTimeReservationInput,
): Promise<WaitingTimeState> {
  const status = reservation.operationalStatus

  if (status && PRE_TRANSIT_WT_STATUSES.includes(status)) {
    const marksCount = await prisma.reservationEvent.count({
      where: {
        reservationId: reservation.id,
        type: 'waiting_time_registered',
        waitingSessionStartedAt: reservation.scheduledAt,
      },
    })
    return { sessionType: 'pre_transit', sessionStartedAt: reservation.scheduledAt.toISOString(), marksCount }
  }

  if (status === 'waiting') {
    const sessionStartedAt = await getOpenWaitingSessionStartedAt(prisma, reservation.id)
    if (!sessionStartedAt) return { sessionType: null, sessionStartedAt: null, marksCount: 0 }
    const marksCount = await prisma.reservationEvent.count({
      where: {
        reservationId: reservation.id,
        type: 'waiting_time_registered',
        waitingSessionStartedAt: sessionStartedAt,
      },
    })
    return { sessionType: 'waiting', sessionStartedAt: sessionStartedAt.toISOString(), marksCount }
  }

  return { sessionType: null, sessionStartedAt: null, marksCount: 0 }
}

export interface WaitingTimeFields {
  waitingTimeSessionType: WaitingTimeSessionType | null
  waitingTimeSessionStartedAt: string | null
  waitingTimeMarksCount: number
}

/** Merges live WT state onto a single reservation/trip row for API responses. */
export async function attachWaitingTimeState<T extends WaitingTimeReservationInput>(
  reservation: T,
): Promise<T & WaitingTimeFields> {
  const state = await getWaitingTimeState(reservation)
  return {
    ...reservation,
    waitingTimeSessionType: state.sessionType,
    waitingTimeSessionStartedAt: state.sessionStartedAt,
    waitingTimeMarksCount: state.marksCount,
  }
}

/** Same as `attachWaitingTimeState`, for list endpoints. */
export async function attachWaitingTimeStateToMany<T extends WaitingTimeReservationInput>(
  reservations: T[],
): Promise<(T & WaitingTimeFields)[]> {
  return Promise.all(reservations.map(attachWaitingTimeState))
}

/**
 * Total WT marks accumulated across the reservation's entire lifetime — every
 * session (pre-transit plus any `waiting` stop), unlike `getWaitingTimeState`
 * which only sees the currently open session and reports 0 once that session
 * has ended (e.g. once the trip has moved on to `in_transit`/`completed`).
 * This is the correct input for the financial close and for the tramo's
 * official accumulated WT cost — a closed session's marks must still count.
 */
export async function getTotalWaitingMarksCount(reservationId: string, db: Pick<Prisma.TransactionClient, 'reservationEvent'> = prisma): Promise<number> {
  return db.reservationEvent.count({
    where: { reservationId, type: 'waiting_time_registered' },
  })
}

interface EstimatedWaitingCostInput {
  category: string | null
  rateGroupId: string | null | undefined
  vehicleCapacity: number | null | undefined
  marksCount: number
}

/**
 * Reference-only estimate (never written to `Service.fare`) for how much the
 * accumulated WT marks would cost against the tariff — each mark represents
 * one billable waiting hour. Returns `null` when no tariff rate is
 * configured for this client/vehicle-class/category combination, so the UI
 * can show the honest "sin tarifa configurada" state instead of a guessed
 * amount.
 */
export async function getEstimatedWaitingCost(
  input: EstimatedWaitingCostInput,
  db: Pick<Prisma.TransactionClient, 'tariffRate'> = prisma,
): Promise<Prisma.Decimal | null> {
  if (input.category === 'foraneo') return new Prisma.Decimal(0)
  if (input.marksCount <= 0 || !input.rateGroupId) return null
  const vehicleClass = resolveVehicleClass(input.vehicleCapacity)
  if (!vehicleClass) return null
  const waitingServiceType = resolveWaitingServiceType(input.category)

  const rate = await db.tariffRate.findFirst({
    where: {
      rateGroupId: input.rateGroupId,
      vehicleClass,
      serviceType: waitingServiceType,
      currency: 'MXN',
    },
    select: { amount: true },
  })
  if (!rate) return null

  return rate.amount.mul(input.marksCount)
}
