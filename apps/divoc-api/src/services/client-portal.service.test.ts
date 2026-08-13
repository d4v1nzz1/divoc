import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@divoc/db', () => ({
  prisma: {
    user: { findUnique: vi.fn() },
    client: { findUnique: vi.fn() },
    invoice: { findMany: vi.fn(), findFirst: vi.fn() },
    reservation: { findMany: vi.fn(), findFirst: vi.fn(), count: vi.fn() },
    itinerary: { create: vi.fn() },
    serviceNote: { findMany: vi.fn(), count: vi.fn() },
    tariffRate: { findUnique: vi.fn() },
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

vi.mock('./reservations.service', () => ({
  createReservationsBulk: vi.fn().mockResolvedValue([
    { id: 'res-1', folio: 'DIV-1', status: 'pending', scheduledAt: new Date(), itinerary: { id: 'itin-1', folio: 'ITN-1' } },
    { id: 'res-2', folio: 'DIV-2', status: 'pending', scheduledAt: new Date(), itinerary: { id: 'itin-1', folio: 'ITN-1' } },
  ]),
}))

vi.mock('./geocoding-verification.service', () => ({
  verifyGeocodingSelection: vi.fn((input: { placeId?: string; countryCode?: 'MX' | 'US'; verificationToken?: string }) =>
    input.verificationToken && input.placeId && input.countryCode
      ? { placeId: input.placeId, countryCode: input.countryCode }
      : null),
}))

import { prisma } from '@divoc/db'
import { emitDashboardUpdate, emitToOps } from '../realtime/socket'
import { createReservationsBulk } from './reservations.service'
import {
  createMyBooking,
  createMyBookingsBulk,
  createMyItineraryBooking,
  createMyPassenger,
  getMyInvoice,
  getMyPassenger,
  getMyReservations,
  getMyStatement,
  listMyPassengers,
  updateMyPassenger,
} from './client-portal.service'

describe('client-portal.service', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.tariffRate.findUnique).mockReset()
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
    expect(prisma.invoice.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { clientId: 'client-1', status: { in: ['emitted', 'paid', 'overdue'] } },
    }))
  })

  it('returns an invoice detail only from the authenticated client account', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ clientId: 'client-1', email: 'x@x.com' } as never)
    vi.mocked(prisma.invoice.findFirst).mockResolvedValue({
      id: 'invoice-1',
      amount: { minus: () => ({ toString: () => '600' }) },
      amountPaid: 400,
      dueAt: new Date('2020-01-01'),
      status: 'emitted',
      services: [],
      serviceNotes: [],
      payments: [],
    } as never)

    const result = await getMyInvoice('user-1', 'invoice-1')

    expect(prisma.invoice.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'invoice-1', clientId: 'client-1', status: { in: ['emitted', 'paid', 'overdue'] } },
    }))
    expect(result).toMatchObject({ id: 'invoice-1', isOverdue: true })
  })

  it('does not expose an invoice that is outside the authenticated client account', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ clientId: 'client-1', email: 'x@x.com' } as never)
    vi.mocked(prisma.invoice.findFirst).mockResolvedValue(null)

    expect(await getMyInvoice('user-1', 'invoice-other-client')).toBeNull()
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
    vi.mocked(prisma.user.findUnique).mockResolvedValue({
      clientId: 'client-1', client: { rateGroupId: 'rate-group-1' },
    } as never)
    vi.mocked(prisma.tariffRate.findUnique)
      .mockResolvedValueOnce({ id: 'base-rate', amount: 900 } as never)
      .mockResolvedValueOnce({ id: 'waiting-rate', amount: 50 } as never)
    const created = { id: 'res-1', folio: 'DIV-1', status: 'pending', scheduledAt: new Date() }
    const notificationCreate = vi.fn().mockResolvedValue({
      id: 'notification-1', type: 'client_service_request', status: 'pending',
    })
    vi.mocked(prisma.$transaction).mockImplementation(async callback => callback({
      itinerary: { create: vi.fn().mockResolvedValue({ id: 'itin-1', folio: 'ITN-1' }) },
      reservation: { create: vi.fn().mockResolvedValue(created) },
      notification: { create: notificationCreate },
      auditLog: { create: vi.fn() },
    } as never))

    const result = await createMyBooking('user-1', {
      passengerName: 'Juan', pickup: 'A', dropoff: 'B',
      scheduledAt: new Date().toISOString(), passengers: 1,
    }, '1.2.3.4')

    expect(result).toEqual(created)
    expect(notificationCreate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        type: 'client_service_request',
        reservationId: 'res-1',
        clientId: 'client-1',
        dedupeKey: 'client-service-request:itin-1',
      }),
    }))
    expect(emitToOps).toHaveBeenCalledWith('reservation:created', expect.objectContaining({ id: 'res-1' }))
    expect(emitToOps).toHaveBeenCalledWith('notification:created', expect.objectContaining({ id: 'notification-1' }))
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
      notification: { create: vi.fn().mockResolvedValue({ id: 'notification-1' }) },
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

  it('creates an itinerary booking with a scoped manifest and assigned passenger keys', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({
      clientId: 'client-1',
      client: { rateGroupId: 'rate-group-1' },
    } as never)
    vi.mocked(prisma.tariffRate.findUnique)
      .mockResolvedValueOnce({ id: 'base-rate', amount: 825, updatedAt: new Date('2026-01-01') } as never)
      .mockResolvedValueOnce({ id: 'waiting-rate', amount: 125, updatedAt: new Date('2026-01-01') } as never)
    vi.mocked(prisma.passenger.findMany).mockResolvedValue([{
      id: 'passenger-1',
      name: 'Ana Directorio',
      phone: '5551002000',
      email: 'ana@empresa.mx',
    }] as never)

    const result = await createMyItineraryBooking('user-1', {
      passengers: [
        { key: 'p1', passengerId: 'passenger-1', name: 'Ana captura' },
        { key: 'p2', name: 'Luis Manual', phone: '5552003000' },
      ],
      reservations: [
        {
          passengerKeys: ['p1', 'p2'],
          pickup: 'Hotel',
          pickupLat: 31.6,
          pickupLng: -106.4,
          dropoff: 'Aeropuerto',
          dropoffLat: 31.8,
          dropoffLng: -106.3,
          scheduledAt: new Date().toISOString(),
          passengers: 2,
          luggage: 1,
          category: 'disposicion',
          dispositionHours: 8,
          waitingHours: 1,
          requestedVehicleClass: 'sedan',
          pickupCountryCode: 'MX',
          pickupPlaceId: 'pickup-place',
          pickupVerificationToken: 'pickup-token',
          dropoffCountryCode: 'US',
          dropoffPlaceId: 'dropoff-place',
          dropoffVerificationToken: 'dropoff-token',
        },
      ],
    }, '1.2.3.4')

    expect(result).toHaveLength(2)
    expect(prisma.passenger.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: { in: ['passenger-1'] }, clientId: 'client-1', active: true },
    }))
    expect(createReservationsBulk).toHaveBeenCalledWith(
      expect.objectContaining({
        passengers: [
          { key: 'p1', passengerId: 'passenger-1', name: 'Ana Directorio', phone: '5551002000', email: 'ana@empresa.mx' },
          { key: 'p2', passengerId: undefined, name: 'Luis Manual', phone: '5552003000', email: undefined },
        ],
        reservations: [
          expect.objectContaining({
            clientId: 'client-1',
            passengerKeys: ['p1', 'p2'],
            pickup: 'Hotel',
            dropoff: 'Aeropuerto',
            passengers: 2,
            luggage: 1,
            channel: 'web',
            paymentType: 'cxc',
            category: 'disposicion',
            dispositionHours: 8,
            waitingHours: 1,
            budgetAmount: 950,
            pricingMetadata: expect.objectContaining({
              status: 'calculated',
              baseTariffRateId: 'base-rate',
              waitingTariffRateId: 'waiting-rate',
            }),
          }),
        ],
      }),
      'user-1',
      '1.2.3.4',
      'client',
    )
  })

  it('rejects an itinerary booking with invalid passenger key assignments before creating reservations', async () => {
    await expect(createMyItineraryBooking('user-1', {
      passengers: [
        { key: 'p1', name: 'Ana Directorio' },
      ],
      reservations: [
        {
          passengerKeys: ['p1', 'p2'],
          pickup: 'Hotel',
          dropoff: 'Aeropuerto',
          scheduledAt: new Date().toISOString(),
          passengers: 2,
        },
      ],
    }, null)).rejects.toMatchObject({ statusCode: 400 })

    expect(prisma.user.findUnique).not.toHaveBeenCalled()
    expect(createReservationsBulk).not.toHaveBeenCalled()
  })

  it('rejects a client disposicion segment without disposition hours', async () => {
    await expect(createMyItineraryBooking('user-1', {
      passengers: [
        { key: 'p1', name: 'Ana Directorio' },
      ],
      reservations: [
        {
          passengerKeys: ['p1'],
          pickup: 'Hotel',
          dropoff: 'Aeropuerto',
          scheduledAt: new Date().toISOString(),
          passengers: 1,
          category: 'disposicion',
        },
      ],
    }, null)).rejects.toMatchObject({ statusCode: 400 })

    expect(prisma.user.findUnique).not.toHaveBeenCalled()
    expect(createReservationsBulk).not.toHaveBeenCalled()
  })

  it.each([
    ['waitingHours', 49],
  ] as const)('rejects an itinerary booking when %s is outside the client contract', async (field, value) => {
    await expect(createMyItineraryBooking('user-1', {
      passengers: [
        { key: 'p1', name: 'Ana Directorio' },
      ],
      reservations: [
        {
          passengerKeys: ['p1'],
          pickup: 'Hotel',
          dropoff: 'Aeropuerto',
          scheduledAt: new Date().toISOString(),
          passengers: 1,
          [field]: value,
        },
      ],
    }, null)).rejects.toMatchObject({ statusCode: 400 })

    expect(prisma.user.findUnique).not.toHaveBeenCalled()
    expect(createReservationsBulk).not.toHaveBeenCalled()
  })

  it('creates multiple client booking tramos under a single itinerary', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ clientId: 'client-1' } as never)

    const result = await createMyBookingsBulk('user-1', [
      {
        passengerName: 'Juan',
        pickup: 'Hotel',
        dropoff: 'Aeropuerto',
        scheduledAt: new Date().toISOString(),
        passengers: 3,
      },
      {
        passengerName: 'Juan',
        pickup: 'Aeropuerto',
        dropoff: 'Hotel',
        scheduledAt: new Date(Date.now() + 86_400_000).toISOString(),
        passengers: 2,
        luggage: 1,
      },
    ], '1.2.3.4')

    expect(result?.itinerary).toEqual({ id: 'itin-1', folio: 'ITN-1' })
    expect(result?.reservations).toHaveLength(2)
    expect(createReservationsBulk).toHaveBeenCalledWith(
      expect.objectContaining({
        passengers: [
          expect.objectContaining({ key: 'legacy-1', name: 'Juan' }),
          expect.objectContaining({ key: 'legacy-2', name: 'Juan' }),
        ],
        reservations: [
          expect.objectContaining({
            clientId: 'client-1',
            passengerKeys: ['legacy-1'],
            pickup: 'Hotel',
            dropoff: 'Aeropuerto',
            passengers: 3,
            luggage: 0,
            channel: 'email',
            paymentType: 'cxc',
          }),
          expect.objectContaining({
            clientId: 'client-1',
            passengerKeys: ['legacy-2'],
            pickup: 'Aeropuerto',
            dropoff: 'Hotel',
            passengers: 2,
            luggage: 1,
            channel: 'email',
            paymentType: 'cxc',
          }),
        ],
      }),
      'user-1',
      '1.2.3.4',
      'client',
    )
    expect(prisma.$transaction).not.toHaveBeenCalled()
    expect(emitToOps).not.toHaveBeenCalled()
    expect(emitDashboardUpdate).not.toHaveBeenCalled()
  })

  it('copies selected passenger snapshots when adapting legacy bulk bookings', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ clientId: 'client-1' } as never)
    vi.mocked(prisma.passenger.findMany).mockResolvedValue([{
      id: 'passenger-1',
      name: 'Ana Directorio',
      phone: '5551002000',
      email: 'ana@empresa.mx',
    }] as never)

    await createMyBookingsBulk('user-1', [{
      passengerId: 'passenger-1',
      passengerName: 'Texto ignorado',
      passengerPhone: '000',
      pickup: 'Hotel',
      dropoff: 'Aeropuerto',
      scheduledAt: new Date().toISOString(),
      passengers: 1,
    }], null)

    expect(createReservationsBulk).toHaveBeenCalledWith(
      expect.objectContaining({
        passengers: [
          {
            key: 'legacy-1',
            passengerId: 'passenger-1',
            name: 'Ana Directorio',
            phone: '5551002000',
            email: 'ana@empresa.mx',
          },
        ],
        reservations: [
          expect.objectContaining({
            passengerName: 'Ana Directorio',
            clientId: 'client-1',
            passengerKeys: ['legacy-1'],
          }),
        ],
      }),
      'user-1',
      null,
      'client',
    )
  })

  it('rejects a bulk booking passenger outside the client before creating any tramo', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ clientId: 'client-1' } as never)
    vi.mocked(prisma.passenger.findMany).mockResolvedValue([] as never)

    await expect(createMyBookingsBulk('user-1', [{
      passengerId: 'passenger-other-client',
      passengerName: 'Ana',
      pickup: 'A',
      dropoff: 'B',
      scheduledAt: new Date().toISOString(),
      passengers: 1,
    }], null)).rejects.toMatchObject({ statusCode: 404 })

    expect(prisma.passenger.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: { in: ['passenger-other-client'] }, clientId: 'client-1', active: true },
    }))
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
