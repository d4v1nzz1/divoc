import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@divoc/db', () => ({
  prisma: {
    user: { findUnique: vi.fn() },
    client: { findUnique: vi.fn() },
    invoice: { findMany: vi.fn() },
    reservation: { findMany: vi.fn(), findFirst: vi.fn(), count: vi.fn() },
    $transaction: vi.fn(),
  },
  Prisma: {},
}))

vi.mock('./reservation-events.service', () => ({
  createReservationEvent: vi.fn().mockResolvedValue({}),
}))

vi.mock('../realtime/socket', () => ({
  emitToOps: vi.fn(),
  emitDashboardUpdate: vi.fn(),
}))

import { prisma } from '@divoc/db'
import { emitDashboardUpdate, emitToOps } from '../realtime/socket'
import { createMyBooking, getMyReservations, getMyStatement } from './client-portal.service'

describe('client-portal.service', () => {
  beforeEach(() => vi.clearAllMocks())

  it('returns an empty page when the user has no linked client account', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ clientId: null, email: 'x@x.com' } as never)

    const result = await getMyReservations('user-1')

    expect(result).toEqual({ reservations: [], total: 0, page: 1, limit: 20 })
    expect(prisma.reservation.findMany).not.toHaveBeenCalled()
  })

  it('returns null statement when the user has no linked client', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ clientId: null, email: 'x@x.com' } as never)

    expect(await getMyStatement('user-1')).toBeNull()
  })

  it('computes balance and overdue amounts from unpaid/overdue invoices', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ clientId: 'client-1', email: 'x@x.com' } as never)
    vi.mocked(prisma.client.findUnique).mockResolvedValue({ id: 'client-1', name: 'Cliente' } as never)
    vi.mocked(prisma.invoice.findMany).mockResolvedValue([
      { id: 'i1', folio: 'F1', amount: 1000, amountPaid: 0, issuedAt: new Date(), dueAt: new Date('2020-01-01'), status: 'overdue', pdfUrl: null },
      { id: 'i2', folio: 'F2', amount: 500, amountPaid: 500, issuedAt: new Date(), dueAt: new Date(), status: 'paid', pdfUrl: null },
    ] as never)
    vi.mocked(prisma.reservation.count).mockResolvedValue(4)

    const result = await getMyStatement('user-1')

    expect(result?.summary.totalInvoiced).toBe(1500)
    expect(result?.summary.totalPaid).toBe(500)
    expect(result?.summary.balance).toBe(1000)
    expect(result?.summary.overdueBalance).toBe(1000)
  })

  it('returns null when creating a booking without a linked client', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ clientId: null } as never)

    expect(await createMyBooking('user-1', {
      passengerName: 'Juan', pickup: 'A', dropoff: 'B',
      scheduledAt: new Date().toISOString(), passengers: 1,
    }, null)).toBeNull()
    expect(prisma.$transaction).not.toHaveBeenCalled()
  })

  it('creates a booking under the client, then notifies ops and dashboard', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ clientId: 'client-1' } as never)
    const created = { id: 'res-1', folio: 'DIV-1', status: 'pending', scheduledAt: new Date() }
    vi.mocked(prisma.$transaction).mockImplementation(async callback => callback({
      reservation: { create: vi.fn().mockResolvedValue(created) },
      auditLog: { create: vi.fn() },
    } as never))

    const result = await createMyBooking('user-1', {
      passengerName: 'Juan', pickup: 'A', dropoff: 'B',
      scheduledAt: new Date().toISOString(), passengers: 1,
    }, '1.2.3.4')

    expect(result).toEqual(created)
    expect(emitToOps).toHaveBeenCalledWith('reservation:created', expect.objectContaining({ id: 'res-1' }))
    expect(emitDashboardUpdate).toHaveBeenCalledWith('reservation:created')
  })
})
