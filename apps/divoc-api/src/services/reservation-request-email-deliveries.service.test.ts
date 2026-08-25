import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  delivery: {
    findFirst: vi.fn(), updateMany: vi.fn(), findUniqueOrThrow: vi.fn(), findUnique: vi.fn(), update: vi.fn(),
  },
  notification: { findUnique: vi.fn(), update: vi.fn(), upsert: vi.fn() },
  auditLog: { create: vi.fn() },
  transaction: vi.fn(),
  send: vi.fn(),
  emit: vi.fn(),
}))

vi.mock('@divoc/db', () => ({
  prisma: {
    reservationRequestEmailDelivery: mocks.delivery,
    notification: mocks.notification,
    auditLog: mocks.auditLog,
    $transaction: mocks.transaction,
  },
  Prisma: {},
}))
vi.mock('./microsoft-graph-email.service', () => ({
  reservationEmailWorkerEnabled: () => false,
  reservationsTeamEmail: () => 'reservaciones@cdivoc.com',
  sendReservationRequestEmail: mocks.send,
}))
vi.mock('./notifications.service', () => ({ notificationSelect: { id: true } }))
vi.mock('../realtime/socket', () => ({ emitToReservationsTeam: mocks.emit }))

import { prisma } from '@divoc/db'
import {
  processPendingReservationRequestEmails,
  retryReservationRequestEmailDelivery,
} from './reservation-request-email-deliveries.service'

const now = new Date('2026-08-23T18:00:00.000Z')
const candidate = {
  id: 'delivery-1',
  reservationRequestId: '11111111-1111-4111-8111-111111111111',
  purpose: 'passenger_acknowledgement' as const,
  recipient: 'ana@example.com',
  payload: { folio: 'SOL-20260823-0001' },
  attempts: 0,
  reservationRequest: { folio: 'SOL-20260823-0001' },
}

describe('reservation request email outbox', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.$transaction).mockImplementation(async value => (
      typeof value === 'function' ? value(prisma as never) : Promise.all(value as never)
    ))
    mocks.delivery.findFirst.mockResolvedValueOnce({ id: candidate.id }).mockResolvedValueOnce(null)
    mocks.delivery.updateMany.mockResolvedValue({ count: 1 })
    mocks.delivery.findUniqueOrThrow.mockResolvedValue(candidate)
    mocks.delivery.update.mockResolvedValue({})
    mocks.notification.findUnique.mockResolvedValue(null)
    mocks.send.mockResolvedValue(undefined)
  })

  it('sends and marks each delivery purpose independently', async () => {
    expect(await processPendingReservationRequestEmails(now)).toBe(1)
    expect(mocks.send).toHaveBeenCalledWith(candidate.recipient, 'passenger_acknowledgement', candidate.payload)
    expect(mocks.delivery.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'sent', attempts: { increment: 1 } }),
    }))
  })

  it('creates a targeted terminal alert after the fifth failure', async () => {
    mocks.delivery.findUniqueOrThrow.mockResolvedValue({ ...candidate, attempts: 4 })
    mocks.send.mockRejectedValue(new Error('Microsoft Graph sendMail responded 503'))
    const alert = { id: 'alert-1', audience: 'reservations_team' }
    mocks.notification.upsert.mockResolvedValue(alert)

    await processPendingReservationRequestEmails(now)

    expect(mocks.delivery.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'failed', attempts: 5 }),
    }))
    expect(mocks.notification.upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({
        type: 'reservation_request_email_failed',
        audience: 'reservations_team',
        reservationRequestId: candidate.reservationRequestId,
      }),
    }))
    expect(mocks.emit).toHaveBeenCalledWith('reservaciones@cdivoc.com', 'notification:created', alert)
  })

  it('requeues only the requested failed purpose and audits the retry', async () => {
    mocks.delivery.findUnique.mockResolvedValue({ id: candidate.id, status: 'failed' })
    mocks.delivery.update.mockResolvedValue({
      id: candidate.id,
      reservationRequestId: candidate.reservationRequestId,
      purpose: candidate.purpose,
      recipient: candidate.recipient,
      status: 'queued', attempts: 0, nextAttemptAt: now, lockedAt: null, lastError: null, sentAt: null,
      createdAt: now, updatedAt: now,
    })
    mocks.auditLog.create.mockResolvedValue({})

    const result = await retryReservationRequestEmailDelivery(
      candidate.reservationRequestId,
      candidate.purpose,
      'user-1',
      '127.0.0.1',
    )
    expect(result.status).toBe('queued')
    expect(mocks.delivery.findUnique).toHaveBeenCalledWith(expect.objectContaining({
      where: { reservationRequestId_purpose: {
        reservationRequestId: candidate.reservationRequestId,
        purpose: 'passenger_acknowledgement',
      } },
    }))
    expect(mocks.auditLog.create).toHaveBeenCalledOnce()
  })
})
