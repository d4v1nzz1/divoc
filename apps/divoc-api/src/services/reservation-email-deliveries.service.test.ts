import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  reservationEmailDelivery: {
    findFirst: vi.fn(),
    updateMany: vi.fn(),
    findUniqueOrThrow: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
  },
  notification: {
    findUnique: vi.fn(),
    update: vi.fn(),
    upsert: vi.fn(),
  },
  auditLog: { create: vi.fn() },
  transaction: vi.fn(),
  sendEmail: vi.fn(),
  emitToOps: vi.fn(),
}))

vi.mock('@divoc/db', () => ({
  prisma: {
    reservationEmailDelivery: mocks.reservationEmailDelivery,
    notification: mocks.notification,
    auditLog: mocks.auditLog,
    $transaction: mocks.transaction,
  },
  Prisma: {},
}))
vi.mock('./microsoft-graph-email.service', () => ({
  reservationEmailWorkerEnabled: () => false,
  sendReservationNotificationEmail: mocks.sendEmail,
}))
vi.mock('./notifications.service', () => ({ notificationSelect: { id: true } }))
vi.mock('../realtime/socket', () => ({ emitToOps: mocks.emitToOps }))

import { prisma } from '@divoc/db'
import {
  getReservationEmailDelivery,
  processPendingReservationEmails,
  retryReservationEmailDelivery,
} from './reservation-email-deliveries.service'

const startedAt = new Date('2026-08-20T18:00:00.000Z')
const candidate = {
  id: 'delivery-1',
  reservationId: '11111111-1111-4111-8111-111111111111',
  recipient: 'reservaciones@cdivoc.com',
  payload: { folio: 'DIV-202608-000001' },
  attempts: 0,
  reservation: { folio: 'DIV-202608-000001' },
}

describe('reservation email delivery outbox', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.$transaction).mockImplementation(async value => {
      if (typeof value === 'function') return value(prisma as never)
      return Promise.all(value as never)
    })
    mocks.reservationEmailDelivery.findFirst
      .mockResolvedValueOnce({ id: candidate.id })
      .mockResolvedValueOnce(null)
    mocks.reservationEmailDelivery.updateMany.mockResolvedValue({ count: 1 })
    mocks.reservationEmailDelivery.findUniqueOrThrow.mockResolvedValue(candidate)
    mocks.notification.findUnique.mockResolvedValue(null)
    mocks.reservationEmailDelivery.update.mockResolvedValue({})
    mocks.sendEmail.mockResolvedValue(undefined)
  })

  it('claims and marks a successful Graph delivery as sent', async () => {
    const processed = await processPendingReservationEmails(startedAt)

    expect(processed).toBe(1)
    expect(mocks.sendEmail).toHaveBeenCalledWith(candidate.recipient, candidate.payload)
    expect(mocks.reservationEmailDelivery.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: candidate.id },
      data: expect.objectContaining({
        status: 'sent',
        attempts: { increment: 1 },
        lockedAt: null,
        lastError: null,
      }),
    }))
  })

  it.each([
    [0, 1],
    [1, 5],
    [2, 15],
    [3, 60],
  ])('schedules retry attempt %i after %i minutes', async (previousAttempts, delayMinutes) => {
    mocks.reservationEmailDelivery.findUniqueOrThrow.mockResolvedValue({ ...candidate, attempts: previousAttempts })
    mocks.sendEmail.mockRejectedValue(new Error('Microsoft Graph sendMail responded 503'))

    const before = Date.now()
    await processPendingReservationEmails(startedAt)
    const after = Date.now()

    expect(mocks.reservationEmailDelivery.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        status: 'queued',
        attempts: previousAttempts + 1,
        lockedAt: null,
        lastError: 'Microsoft Graph sendMail responded 503',
      }),
    }))
    const update = mocks.reservationEmailDelivery.update.mock.calls[0]?.[0]
    expect(update.data.nextAttemptAt.getTime()).toBeGreaterThanOrEqual(before + delayMinutes * 60_000)
    expect(update.data.nextAttemptAt.getTime()).toBeLessThanOrEqual(after + delayMinutes * 60_000)
    expect(mocks.notification.upsert).not.toHaveBeenCalled()
  })

  it('creates an urgent OPS alert after the fifth failed attempt', async () => {
    mocks.reservationEmailDelivery.findUniqueOrThrow.mockResolvedValue({ ...candidate, attempts: 4 })
    mocks.sendEmail.mockRejectedValue(new Error('Microsoft Graph sendMail responded 403'))
    const alert = { id: 'alert-1', type: 'reservation_email_failed' }
    mocks.notification.upsert.mockResolvedValue(alert)

    await processPendingReservationEmails(startedAt)

    expect(mocks.reservationEmailDelivery.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'failed', attempts: 5 }),
    }))
    expect(mocks.notification.upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({
        type: 'reservation_email_failed',
        reservationId: candidate.reservationId,
      }),
    }))
    expect(mocks.emitToOps).toHaveBeenCalledWith('notification:created', alert)
  })

  it('recovers a stale processing lock', async () => {
    await processPendingReservationEmails(startedAt)

    expect(mocks.reservationEmailDelivery.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        OR: [
          { status: 'queued', nextAttemptAt: { lte: startedAt } },
          { status: 'processing', lockedAt: { lt: new Date(startedAt.getTime() - 5 * 60_000) } },
        ],
      },
    }))
  })

  it('allows only one concurrent worker to send the same delivery', async () => {
    vi.clearAllMocks()
    let claimed = false
    mocks.reservationEmailDelivery.findFirst.mockImplementation(async () => (
      claimed ? null : { id: candidate.id }
    ))
    mocks.reservationEmailDelivery.updateMany.mockImplementation(async () => {
      if (claimed) return { count: 0 }
      claimed = true
      return { count: 1 }
    })
    mocks.reservationEmailDelivery.findUniqueOrThrow.mockResolvedValue(candidate)
    mocks.reservationEmailDelivery.update.mockResolvedValue({})
    mocks.notification.findUnique.mockResolvedValue(null)
    mocks.sendEmail.mockResolvedValue(undefined)
    mocks.transaction.mockImplementation(async value => (
      typeof value === 'function' ? value(prisma as never) : Promise.all(value as never)
    ))

    await Promise.all([
      processPendingReservationEmails(startedAt, 1),
      processPendingReservationEmails(startedAt, 1),
    ])

    expect(mocks.sendEmail).toHaveBeenCalledOnce()
  })

  it('requeues a failed delivery manually and writes an audit record', async () => {
    const reservationId = candidate.reservationId
    mocks.reservationEmailDelivery.findUnique.mockResolvedValue({ id: candidate.id, status: 'failed' })
    mocks.reservationEmailDelivery.update.mockResolvedValue({
      id: candidate.id,
      reservationId,
      recipient: candidate.recipient,
      status: 'queued',
      attempts: 0,
      nextAttemptAt: startedAt,
      lockedAt: null,
      lastError: null,
      sentAt: null,
      createdAt: startedAt,
      updatedAt: startedAt,
    })
    mocks.auditLog.create.mockResolvedValue({})

    const result = await retryReservationEmailDelivery(reservationId, 'user-1', '127.0.0.1')

    expect(result.status).toBe('queued')
    expect(mocks.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        resource: 'reservation_email_delivery',
        resourceId: candidate.id,
        userId: 'user-1',
      }),
    }))
  })

  it('returns a sanitized delivery view without exposing the payload', async () => {
    mocks.reservationEmailDelivery.findUnique.mockResolvedValue({
      id: candidate.id,
      reservationId: candidate.reservationId,
      recipient: candidate.recipient,
      status: 'sent',
      attempts: 1,
      nextAttemptAt: startedAt,
      lockedAt: null,
      lastError: null,
      sentAt: startedAt,
      createdAt: startedAt,
      updatedAt: startedAt,
    })

    const result = await getReservationEmailDelivery(candidate.reservationId)

    expect(result).not.toHaveProperty('payload')
    expect(result.sentAt).toBe(startedAt.toISOString())
  })
})
