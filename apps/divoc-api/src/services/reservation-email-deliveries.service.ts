import { Prisma, prisma } from '@divoc/db'
import type { ReservationEmailDeliveryView } from '@divoc/shared-types'
import { emitToOps } from '../realtime/socket'
import { notificationSelect } from './notifications.service'
import {
  reservationEmailWorkerEnabled,
  sendReservationNotificationEmail,
} from './microsoft-graph-email.service'

const MAX_ATTEMPTS = 5
const RETRY_DELAYS_MS = [60_000, 5 * 60_000, 15 * 60_000, 60 * 60_000] as const
const LOCK_TIMEOUT_MS = 5 * 60_000
const DEFAULT_BATCH_SIZE = 20

const deliverySelect = {
  id: true,
  reservationId: true,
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

function serializeDelivery(delivery: {
  id: string
  reservationId: string
  recipient: string
  status: 'queued' | 'processing' | 'sent' | 'failed'
  attempts: number
  nextAttemptAt: Date
  lockedAt: Date | null
  lastError: string | null
  sentAt: Date | null
  createdAt: Date
  updatedAt: Date
}): ReservationEmailDeliveryView {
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
  const message = error instanceof Error ? error.message : 'Unknown email delivery error'
  return message.slice(0, 1_000)
}

async function claimNextDelivery(now: Date) {
  const staleLock = new Date(now.getTime() - LOCK_TIMEOUT_MS)
  for (let contentionAttempt = 0; contentionAttempt < 5; contentionAttempt++) {
    const candidate = await prisma.reservationEmailDelivery.findFirst({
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
    const claimed = await prisma.reservationEmailDelivery.updateMany({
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
      return prisma.reservationEmailDelivery.findUniqueOrThrow({
        where: { id: candidate.id },
        select: {
          id: true,
          reservationId: true,
          recipient: true,
          payload: true,
          attempts: true,
          reservation: { select: { folio: true } },
        },
      })
    }
  }
  return null
}

async function markDeliverySent(deliveryId: string, now: Date): Promise<void> {
  const result = await prisma.$transaction(async tx => {
    await tx.reservationEmailDelivery.update({
      where: { id: deliveryId },
      data: {
        status: 'sent',
        attempts: { increment: 1 },
        lockedAt: null,
        lastError: null,
        sentAt: now,
      },
    })
    const alert = await tx.notification.findUnique({
      where: { dedupeKey: `reservation-email-delivery-failed:${deliveryId}` },
      select: { id: true, status: true },
    })
    if (!alert || alert.status === 'resolved') return null
    return tx.notification.update({
      where: { id: alert.id },
      data: {
        status: 'resolved',
        resolvedAt: now,
        claimedAt: null,
        claimedById: null,
        resolutionCode: 'email_sent_after_retry',
        resolutionNote: 'El correo fue enviado correctamente después de reintentarlo.',
      },
      select: notificationSelect,
    })
  })
  if (result) emitToOps('notification:updated', result)
}

async function markDeliveryFailed(
  delivery: { id: string; reservationId: string; attempts: number; reservation: { folio: string } },
  error: unknown,
  now: Date,
): Promise<void> {
  const attempts = delivery.attempts + 1
  const terminal = attempts >= MAX_ATTEMPTS
  const lastError = safeError(error)
  const nextAttemptAt = terminal
    ? now
    : new Date(now.getTime() + RETRY_DELAYS_MS[attempts - 1]!)
  const alert = await prisma.$transaction(async tx => {
    await tx.reservationEmailDelivery.update({
      where: { id: delivery.id },
      data: {
        status: terminal ? 'failed' : 'queued',
        attempts,
        nextAttemptAt,
        lockedAt: null,
        lastError,
      },
    })
    if (!terminal) return null
    return tx.notification.upsert({
      where: { dedupeKey: `reservation-email-delivery-failed:${delivery.id}` },
      create: {
        type: 'reservation_email_failed',
        severity: 'urgent',
        title: 'Correo de reservación no enviado',
        message: `No fue posible enviar el aviso de la reservación ${delivery.reservation.folio} después de ${MAX_ATTEMPTS} intentos.`,
        reservationId: delivery.reservationId,
        dedupeKey: `reservation-email-delivery-failed:${delivery.id}`,
        data: { deliveryId: delivery.id, attempts, lastError } satisfies Prisma.InputJsonObject,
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
        data: { deliveryId: delivery.id, attempts, lastError } satisfies Prisma.InputJsonObject,
      },
      select: notificationSelect,
    })
  })
  if (alert) emitToOps('notification:created', alert)
}

export async function processPendingReservationEmails(
  now = new Date(),
  batchSize = DEFAULT_BATCH_SIZE,
): Promise<number> {
  let processed = 0
  while (processed < batchSize) {
    const delivery = await claimNextDelivery(now)
    if (!delivery) break
    try {
      await sendReservationNotificationEmail(delivery.recipient, delivery.payload)
      await markDeliverySent(delivery.id, new Date())
    } catch (error) {
      await markDeliveryFailed(delivery, error, new Date())
    }
    processed++
  }
  return processed
}

let processingPromise: Promise<number> | null = null

export function triggerReservationEmailProcessing(): void {
  if (!reservationEmailWorkerEnabled() || processingPromise) return
  processingPromise = processPendingReservationEmails()
    .catch(error => {
      console.error('[reservation-email-deliveries] processing failed', safeError(error))
      return 0
    })
    .finally(() => { processingPromise = null })
}

export async function getReservationEmailDelivery(reservationId: string): Promise<ReservationEmailDeliveryView> {
  const delivery = await prisma.reservationEmailDelivery.findUnique({
    where: { reservationId },
    select: deliverySelect,
  })
  if (!delivery) throw Object.assign(new Error('La reservación no tiene un correo operativo asociado'), { statusCode: 404 })
  return serializeDelivery(delivery)
}

export async function retryReservationEmailDelivery(
  reservationId: string,
  userId: string,
  ip: string | null,
): Promise<ReservationEmailDeliveryView> {
  const existing = await prisma.reservationEmailDelivery.findUnique({
    where: { reservationId },
    select: { id: true, status: true },
  })
  if (!existing) throw Object.assign(new Error('La reservación no tiene un correo operativo asociado'), { statusCode: 404 })
  if (existing.status !== 'failed') {
    throw Object.assign(new Error('Solo se puede reintentar una entrega fallida'), { statusCode: 409 })
  }
  const delivery = await prisma.$transaction(async tx => {
    const updated = await tx.reservationEmailDelivery.update({
      where: { id: existing.id },
      data: {
        status: 'queued',
        attempts: 0,
        nextAttemptAt: new Date(),
        lockedAt: null,
        lastError: null,
      },
      select: deliverySelect,
    })
    await tx.auditLog.create({
      data: {
        action: 'UPDATE',
        resource: 'reservation_email_delivery',
        resourceId: existing.id,
        userId,
        ip: ip ?? undefined,
        payload: { operation: 'manual_retry', reservationId } satisfies Prisma.InputJsonObject,
      },
    })
    return updated
  })
  triggerReservationEmailProcessing()
  return serializeDelivery(delivery)
}
