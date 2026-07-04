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
  const enteredWaiting = await tx.reservationEvent.findFirst({
    where: {
      reservationId,
      type: 'operational_status_changed',
      newValue: 'waiting',
    },
    orderBy: { createdAt: 'desc' },
    select: { createdAt: true },
  })
  if (!enteredWaiting) return null
  return Math.max(0, Math.round((now.getTime() - enteredWaiting.createdAt.getTime()) / 1000))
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
