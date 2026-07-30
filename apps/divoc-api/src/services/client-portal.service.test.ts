import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@divoc/db', () => ({
  prisma: {
    user: { findUnique: vi.fn() },
    client: { findUnique: vi.fn() },
    invoice: { findMany: vi.fn() },
    reservation: { findMany: vi.fn(), findFirst: vi.fn(), count: vi.fn() },
    itinerary: { create: vi.fn() },
    serviceNote: { findMany: vi.fn(), count: vi.fn() },
    passenger: { findUnique: vi.fn(), findFirst: vi.fn(), findMany: vi.fn(), count: vi.fn(), create: vi.fn(), update: vi.fn() },
    auditLog: { create: vi.fn() },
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
import {
  createMyBooking,
  createMyPassenger,
  getMyPassenger,
  getMyReservations,
  getMyStatement,
  listMyPassengers,
  updateMyPassenger,
} from './client-portal.service'

describe('client-portal.service', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.serviceNote.findMany).mockResolvedValue([] as never)
  })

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
      itinerary: { create: vi.fn().mockResolvedValue({ id: 'itin-1', folio: 'ITN-1' }) },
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

  it('validates a selected passenger and copies its current data into the reservation snapshot', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ clientId: 'client-1' } as never)
    vi.mocked(prisma.passenger.findFirst).mockResolvedValue({
      id: 'passenger-1',
      name: 'Ana Directorio',
      phone: '5551002000',
      email: 'ana@empresa.mx',
    } as never)
    const reservationCreate = vi.fn().mockResolvedValue({
      id: 'res-1', folio: 'DIV-1', status: 'pending', scheduledAt: new Date(),
    })
    vi.mocked(prisma.$transaction).mockImplementation(async callback => callback({
      itinerary: { create: vi.fn().mockResolvedValue({ id: 'itin-1', folio: 'ITN-1' }) },
      reservation: { create: reservationCreate },
      auditLog: { create: vi.fn() },
    } as never))

    await createMyBooking('user-1', {
      passengerId: 'passenger-1',
      passengerName: 'Texto ignorado',
      passengerPhone: '000',
      pickup: 'A',
      dropoff: 'B',
      scheduledAt: new Date().toISOString(),
      passengers: 1,
    }, null)

    expect(prisma.passenger.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'passenger-1', clientId: 'client-1', active: true },
    }))
    expect(reservationCreate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        passengerId: 'passenger-1',
        passengerName: 'Ana Directorio',
        passengerPhone: '5551002000',
        passengerEmail: 'ana@empresa.mx',
      }),
    }))
  })

  it('rejects a passenger outside the client before creating the reservation', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ clientId: 'client-1' } as never)
    vi.mocked(prisma.passenger.findFirst).mockResolvedValue(null)

    await expect(createMyBooking('user-1', {
      passengerId: 'passenger-other-client',
      passengerName: 'Ana',
      pickup: 'A',
      dropoff: 'B',
      scheduledAt: new Date().toISOString(),
      passengers: 1,
    }, null)).rejects.toMatchObject({ statusCode: 404 })

    expect(prisma.$transaction).not.toHaveBeenCalled()
  })

  it('returns an empty passenger page when the user has no linked client account', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ clientId: null, email: 'x@x.com' } as never)

    const result = await listMyPassengers('user-1', { page: 1, limit: 20 })

    expect(result).toEqual({ data: [], meta: { page: 1, limit: 20, total: 0, totalPages: 0 } })
    expect(prisma.passenger.findMany).not.toHaveBeenCalled()
  })

  it('scopes the passenger list to the caller\'s own client', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ clientId: 'client-1', email: 'x@x.com' } as never)
    vi.mocked(prisma.$transaction).mockImplementation(async value =>
      Array.isArray(value) ? Promise.all(value as never) : value,
    )
    vi.mocked(prisma.passenger.count).mockResolvedValue(1)
    vi.mocked(prisma.passenger.findMany).mockResolvedValue([{ id: 'p1', name: 'Ana' }] as never)

    await listMyPassengers('user-1', { page: 1, limit: 20 })

    expect(prisma.passenger.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ clientId: 'client-1' }) }),
    )
  })

  it('returns null when creating a passenger without a linked client', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ clientId: null } as never)

    expect(await createMyPassenger('user-1', { name: 'Ana', frequent: false, active: true }, null)).toBeNull()
    expect(prisma.passenger.create).not.toHaveBeenCalled()
  })

  it('creates a passenger forced to the caller\'s own client', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ clientId: 'client-1', email: 'x@x.com' } as never)
    vi.mocked(prisma.passenger.create).mockResolvedValue({ id: 'p1', name: 'Ana', clientId: 'client-1' } as never)

    await createMyPassenger('user-1', { name: 'Ana', frequent: false, active: true }, null)

    expect(prisma.passenger.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ clientId: 'client-1' }) }),
    )
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ resource: 'passenger' }) }),
    )
  })

  it('does not return a passenger that belongs to another client', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ clientId: 'client-1', email: 'x@x.com' } as never)
    vi.mocked(prisma.passenger.findUnique).mockResolvedValue({ id: 'p1', clientId: 'client-2' } as never)

    expect(await getMyPassenger('user-1', 'p1')).toBeNull()
  })

  it('rejects updating a passenger that belongs to another client', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ clientId: 'client-1', email: 'x@x.com' } as never)
    vi.mocked(prisma.passenger.findUnique).mockResolvedValue({ id: 'p1', clientId: 'client-2' } as never)

    const result = await updateMyPassenger('user-1', 'p1', { active: false }, null)

    expect(result).toBeNull()
    expect(prisma.passenger.update).not.toHaveBeenCalled()
  })

  it('archives a passenger that belongs to the caller\'s own client', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ clientId: 'client-1', email: 'x@x.com' } as never)
    vi.mocked(prisma.passenger.findUnique).mockResolvedValue({ id: 'p1', clientId: 'client-1' } as never)
    vi.mocked(prisma.passenger.update).mockResolvedValue({ id: 'p1', active: false } as never)

    const result = await updateMyPassenger('user-1', 'p1', { active: false }, null)

    expect(result).toEqual({ id: 'p1', active: false })
    expect(prisma.passenger.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ active: false }) }),
    )
  })
})
