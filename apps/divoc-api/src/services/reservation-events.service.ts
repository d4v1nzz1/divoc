import { prisma, Prisma } from '@divoc/db'
import type {
  ReservationEventSource,
  ReservationEventType,
} from '@divoc/shared-types'

export interface ReservationEventInput {
  reservationId: string
  type: ReservationEventType
  source: ReservationEventSource
  actorUserId?: string | null
  actorName?: string | null
  previousValue?: string | null
  newValue?: string | null
  reason?: string | null
  metadata?: Prisma.InputJsonValue
  location?: { lat: number; lng: number } | null
  durationSeconds?: number | null
  // WT tracking (waiting-time.job.ts) — see schema comment on ReservationEvent.
  waitingSessionStartedAt?: Date | null
  waitingMarkNumber?: number | null
  // Lets the WT job reconstruct the real threshold-crossing moment instead of
  // stamping "now" when it catches up on missed ticks. Omit to use the
  // column default (now()).
  createdAt?: Date
}

export async function createReservationEvent(
  tx: Prisma.TransactionClient,
  input: ReservationEventInput,
) {
  let actorName = input.actorName ?? null
  if (!actorName && input.actorUserId) {
    const actor = await tx.user.findUnique({
      where: { id: input.actorUserId },
      select: { name: true },
    })
    actorName = actor?.name ?? null
  }

  return tx.reservationEvent.create({
    data: {
      reservationId: input.reservationId,
      type: input.type as never,
      source: input.source as never,
      actorUserId: input.actorUserId ?? undefined,
      actorName,
      previousValue: input.previousValue ?? undefined,
      newValue: input.newValue ?? undefined,
      reason: input.reason?.trim() || undefined,
      metadata: input.metadata,
      eventLat: input.location?.lat,
      eventLng: input.location?.lng,
      durationSeconds: input.durationSeconds ?? undefined,
      waitingSessionStartedAt: input.waitingSessionStartedAt ?? undefined,
      waitingMarkNumber: input.waitingMarkNumber ?? undefined,
      createdAt: input.createdAt ?? undefined,
    },
  })
}

/**
 * Duration (seconds) of the most recent `waiting` window for a reservation —
 * used when a driver leaves `waiting` so the exit event can record how long
 * the stop lasted (section 4 of the client's operational notes).
 */
export async function getOpenWaitingDurationSeconds(
  tx: Prisma.TransactionClient,
  reservationId: string,
  now: Date,
): Promise<number | null> {
  const session = await getOpenWaitingSession(tx, reservationId)
  if (!session) return null
  return Math.max(0, Math.round((now.getTime() - session.startedAt.getTime()) / 1000))
}

/** Most recent entry into the currently open waiting session. */
export async function getOpenWaitingSession(
  tx: Prisma.TransactionClient,
  reservationId: string,
): Promise<{ startedAt: Date; reason: string | null } | null> {
  const enteredWaiting = await tx.reservationEvent.findFirst({
    where: {
      reservationId,
      type: 'operational_status_changed',
      newValue: 'waiting',
    },
    orderBy: { createdAt: 'desc' },
    select: { createdAt: true, reason: true },
  })
  if (!enteredWaiting) return null
  return { startedAt: enteredWaiting.createdAt, reason: enteredWaiting.reason }
}

/**
 * Start timestamp of the currently open `waiting` session — used by the WT
 * timer (waiting-time.job.ts / waiting-time.service.ts) to measure elapsed
 * time against the same "most recent entry into waiting" event that
 * `getOpenWaitingDurationSeconds` already relies on.
 */
export async function getOpenWaitingSessionStartedAt(
  tx: Prisma.TransactionClient,
  reservationId: string,
): Promise<Date | null> {
  const session = await getOpenWaitingSession(tx, reservationId)
  return session?.startedAt ?? null
}

export async function listReservationEvents(reservationId: string) {
  const exists = await prisma.reservation.findUnique({
    where: { id: reservationId },
    select: { id: true },
  })
  if (!exists) {
    throw Object.assign(new Error('Reservation not found'), { statusCode: 404 })
  }

  return prisma.reservationEvent.findMany({
    where: { reservationId },
    select: {
      id: true,
      type: true,
      source: true,
      actorUserId: true,
      actorName: true,
      previousValue: true,
      newValue: true,
      reason: true,
      metadata: true,
      createdAt: true,
    },
    orderBy: { createdAt: 'asc' },
  })
}
