import { Prisma, prisma } from '@divoc/db'
import type {
  ReservationRequestEmailDeliveryView,
  ReservationRequestEmailPurpose,
} from '@divoc/shared-types'
import { emitToReservationsTeam } from '../realtime/socket'
import { notificationSelect } from './notifications.service'
import {
  reservationEmailWorkerEnabled,
  reservationsTeamEmail,
  sendReservationRequestEmail,
} from './microsoft-graph-email.service'

const MAX_ATTEMPTS = 5
const RETRY_DELAYS_MS = [60_000, 5 * 60_000, 15 * 60_000, 60 * 60_000] as const
const LOCK_TIMEOUT_MS = 5 * 60_000
const DEFAULT_BATCH_SIZE = 20

const deliverySelect = {
  id: true,
  reservationRequestId: true,
  purpose: true,
  recipient: true,
  status: true,
  attempts: true,
  nextAttemptAt: true,
  lockedAt: true,
  lastError: true,
  sentAt: true,
  createdAt: true,
  updatedAt: true,
} as const

function serializeDelivery(delivery: Prisma.ReservationRequestEmailDeliveryGetPayload<{ select: typeof deliverySelect }>): ReservationRequestEmailDeliveryView {
  return {
    ...delivery,
    nextAttemptAt: delivery.nextAttemptAt.toISOString(),
    lockedAt: delivery.lockedAt?.toISOString() ?? null,
    sentAt: delivery.sentAt?.toISOString() ?? null,
    createdAt: delivery.createdAt.toISOString(),
    updatedAt: delivery.updatedAt.toISOString(),
  }
}

function safeError(error: unknown): string {
  return (error instanceof Error ? error.message : 'Unknown email delivery error').slice(0, 1_000)
}

async function claimNextDelivery(now: Date) {
  const staleLock = new Date(now.getTime() - LOCK_TIMEOUT_MS)
  for (let contentionAttempt = 0; contentionAttempt < 5; contentionAttempt++) {
    const candidate = await prisma.reservationRequestEmailDelivery.findFirst({
      where: {
        OR: [
          { status: 'queued', nextAttemptAt: { lte: now } },
          { status: 'processing', lockedAt: { lt: staleLock } },
        ],
      },
      orderBy: [{ nextAttemptAt: 'asc' }, { createdAt: 'asc' }],
      select: { id: true },
    })
    if (!candidate) return null
    const claimed = await prisma.reservationRequestEmailDelivery.updateMany({
      where: {
        id: candidate.id,
        OR: [
          { status: 'queued', nextAttemptAt: { lte: now } },
          { status: 'processing', lockedAt: { lt: staleLock } },
        ],
      },
      data: { status: 'processing', lockedAt: now },
    })
    if (claimed.count === 1) {
      return prisma.reservationRequestEmailDelivery.findUniqueOrThrow({
        where: { id: candidate.id },
        select: {
          id: true,
          reservationRequestId: true,
          purpose: true,
          recipient: true,
          payload: true,
          attempts: true,
          reservationRequest: { select: { folio: true } },
        },
      })
    }
  }
  return null
}

async function markSent(deliveryId: string, now: Date): Promise<void> {
  const alert = await prisma.$transaction(async tx => {
    await tx.reservationRequestEmailDelivery.update({
      where: { id: deliveryId },
      data: { status: 'sent', attempts: { increment: 1 }, lockedAt: null, lastError: null, sentAt: now },
    })
    const existing = await tx.notification.findUnique({
      where: { dedupeKey: `reservation-request-email-failed:${deliveryId}` },
      select: { id: true, status: true },
    })
    if (!existing || existing.status === 'resolved') return null
    return tx.notification.update({
      where: { id: existing.id },
      data: {
        status: 'resolved',
        resolvedAt: now,
        claimedAt: null,
        claimedById: null,
        resolutionCode: 'email_sent_after_retry',
        resolutionNote: 'El correo fue enviado correctamente después del reintento.',
      },
      select: notificationSelect,
    })
  })
  if (alert) emitToReservationsTeam(reservationsTeamEmail(), 'notification:updated', alert)
}

async function markFailed(
  delivery: {
    id: string
    reservationRequestId: string
    purpose: ReservationRequestEmailPurpose
    attempts: number
    reservationRequest: { folio: string }
  },
  error: unknown,
  now: Date,
): Promise<void> {
  const attempts = delivery.attempts + 1
  const terminal = attempts >= MAX_ATTEMPTS
  const lastError = safeError(error)
  const nextAttemptAt = terminal ? now : new Date(now.getTime() + RETRY_DELAYS_MS[attempts - 1]!)
  const alert = await prisma.$transaction(async tx => {
    await tx.reservationRequestEmailDelivery.update({
      where: { id: delivery.id },
      data: { status: terminal ? 'failed' : 'queued', attempts, nextAttemptAt, lockedAt: null, lastError },
    })
    if (!terminal) return null
    const purposeLabel = delivery.purpose === 'ops_notification'
      ? 'aviso operativo'
      : delivery.purpose === 'rejection_notification'
        ? 'aviso de rechazo al pasajero'
        : 'acuse al pasajero'
    return tx.notification.upsert({
      where: { dedupeKey: `reservation-request-email-failed:${delivery.id}` },
      create: {
        type: 'reservation_request_email_failed',
        audience: 'reservations_team',
        severity: 'urgent',
        title: 'Correo de solicitud no enviado',
        message: `No fue posible enviar el ${purposeLabel} de ${delivery.reservationRequest.folio} después de ${MAX_ATTEMPTS} intentos.`,
        reservationRequestId: delivery.reservationRequestId,
        dedupeKey: `reservation-request-email-failed:${delivery.id}`,
        data: { deliveryId: delivery.id, purpose: delivery.purpose, attempts, lastError } satisfies Prisma.InputJsonObject,
      },
      update: {
        status: 'pending',
        severity: 'urgent',
        claimedAt: null,
        claimedById: null,
        resolvedAt: null,
        resolvedById: null,
        resolutionCode: null,
        resolutionNote: null,
        data: { deliveryId: delivery.id, purpose: delivery.purpose, attempts, lastError } satisfies Prisma.InputJsonObject,
      },
      select: notificationSelect,
    })
  })
  if (alert) emitToReservationsTeam(reservationsTeamEmail(), 'notification:created', alert)
}

export async function processPendingReservationRequestEmails(
  now = new Date(),
  batchSize = DEFAULT_BATCH_SIZE,
): Promise<number> {
  let processed = 0
  while (processed < batchSize) {
    const delivery = await claimNextDelivery(now)
    if (!delivery) break
    try {
      await sendReservationRequestEmail(delivery.recipient, delivery.purpose, delivery.payload)
      await markSent(delivery.id, new Date())
    } catch (error) {
      await markFailed(delivery, error, new Date())
    }
    processed++
  }
  return processed
}

let processingPromise: Promise<number> | null = null

export function triggerReservationRequestEmailProcessing(): void {
  if (!reservationEmailWorkerEnabled() || processingPromise) return
  processingPromise = processPendingReservationRequestEmails()
    .catch(error => {
      console.error('[reservation-request-email-deliveries] processing failed', safeError(error))
      return 0
    })
    .finally(() => { processingPromise = null })
}

export async function retryReservationRequestEmailDelivery(
  reservationRequestId: string,
  purpose: ReservationRequestEmailPurpose,
  userId: string,
  ip: string | null,
): Promise<ReservationRequestEmailDeliveryView> {
  const existing = await prisma.reservationRequestEmailDelivery.findUnique({
    where: { reservationRequestId_purpose: { reservationRequestId, purpose } },
    select: { id: true, status: true },
  })
  if (!existing) throw Object.assign(new Error('La solicitud no tiene ese correo asociado'), { statusCode: 404 })
  if (existing.status !== 'failed') throw Object.assign(new Error('Solo se puede reintentar una entrega fallida'), { statusCode: 409 })
  const delivery = await prisma.$transaction(async tx => {
    const updated = await tx.reservationRequestEmailDelivery.update({
      where: { id: existing.id },
      data: { status: 'queued', attempts: 0, nextAttemptAt: new Date(), lockedAt: null, lastError: null },
      select: deliverySelect,
    })
    await tx.auditLog.create({
      data: {
        action: 'UPDATE',
        resource: 'reservation_request_email_delivery',
        resourceId: existing.id,
        userId,
        ip: ip ?? undefined,
        payload: { operation: 'manual_retry', reservationRequestId, purpose } satisfies Prisma.InputJsonObject,
      },
    })
    return updated
  })
  triggerReservationRequestEmailProcessing()
  return serializeDelivery(delivery)
}
