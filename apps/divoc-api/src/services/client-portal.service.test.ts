import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@divoc/db', () => ({
  prisma: {
    user: { findUnique: vi.fn() },
    client: { findUnique: vi.fn() },
    invoice: { findMany: vi.fn(), findFirst: vi.fn() },
    paymentRequest: { findMany: vi.fn() },
    reservation: { findMany: vi.fn(), findFirst: vi.fn(), count: vi.fn() },
    reservationRequest: { findFirst: vi.fn() },
    itinerary: { create: vi.fn(), findFirst: vi.fn(), findMany: vi.fn(), count: vi.fn() },
    serviceNote: { findMany: vi.fn(), count: vi.fn() },
    tariffRate: { findUnique: vi.fn() },
    passenger: { findUnique: vi.fn(), findFirst: vi.fn(), findMany: vi.fn(), count: vi.fn(), create: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
    costCenter: { findUnique: vi.fn(), findFirst: vi.fn(), findMany: vi.fn(), create: vi.fn(), update: vi.fn() },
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
    { id: 'res-1', folio: 'SOL-1', status: 'pending', scheduledAt: new Date(), itinerary: { id: 'itin-1', folio: 'ITN-1' } },
    { id: 'res-2', folio: 'SOL-2', status: 'pending', scheduledAt: new Date(), itinerary: { id: 'itin-1', folio: 'ITN-1' } },
  ]),
}))

vi.mock('./reservation-requests.service', () => ({
  createClientPortalRequest: vi.fn().mockResolvedValue({
    id: 'request-1', folio: 'SOL-202608-000001', status: 'received', receivedAt: new Date(),
  }),
}))

vi.mock('./geocoding-verification.service', () => ({
  verifyGeocodingSelection: vi.fn((input: { placeId?: string; countryCode?: 'MX' | 'US'; verificationToken?: string }) =>
    input.verificationToken && input.placeId && input.countryCode
      ? { placeId: input.placeId, countryCode: input.countryCode }
      : null),
}))

import { prisma } from '@divoc/db'
import { emitDashboardUpdate, emitToOps } from '../realtime/socket'
import { createClientPortalRequest } from './reservation-requests.service'
import {
  createMyBooking,
  createMyBookingsBulk,
  createMyItineraryBooking,
  createMyPassenger,
  createMyCostCenter,
  getMyInvoice,
  getMyPassenger,
  getMyReservations,
  getMyItinerary,
  getMyItineraries,
  getMyServiceRequest,
  getMyRepeatTemplate,
  getMyStatement,
  listMyPassengers,
  listMyCostCenters,
  updateMyPassenger,
} from './client-portal.service'

describe('client-portal.service', () => {
  it('keeps converted requests accessible by ID with account scoping and no internal fields', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ clientId: 'client-1', email: 'client@example.test' } as never)
    vi.mocked(prisma.reservationRequest.findFirst).mockResolvedValue({ id: 'request-1', status: 'converted' } as never)
    expect(await getMyServiceRequest('user-1', 'request-1')).toMatchObject({ status: 'converted' })
    expect(prisma.reservationRequest.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'request-1', clientId: 'client-1', origin: 'client_portal' } }))
    const query = vi.mocked(prisma.reservationRequest.findFirst).mock.calls.at(-1)![0]!
    expect(query.select).not.toHaveProperty('notifications')
    expect(query.select).not.toHaveProperty('auditTrail')
    expect(query.select!.segments).not.toHaveProperty('select.internalNotes')
    await getMyServiceRequest('user-1', 'submission-1', true)
    expect(prisma.reservationRequest.findFirst).toHaveBeenLastCalledWith(expect.objectContaining({ where: { submissionId: 'submission-1', clientId: 'client-1', origin: 'client_portal' } }))
  })

  it('builds a repeat template only from visible operational segments without old prices, locations or assignments', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ clientId: 'client-1', email: 'client@example.test' } as never)
    vi.mocked(prisma.reservation.findMany).mockResolvedValue([{ id: 'segment-1', pickup: 'Hotel', dropoff: 'Airport', scheduledAt: new Date(), passengers: 2, passengerName: 'Ana', luggage: 1, category: 'local', requestedVehicleClass: 'sedan', passengerAssignments: [{ itineraryPassenger: { id: 'person-1', name: 'Old name', passenger: { id: 'directory-1', name: 'Current name', clientId: 'client-1', active: true } } }, { itineraryPassenger: { id: 'person-2', name: 'Manual', passenger: { id: 'foreign-directory', name: 'Hidden', clientId: 'other-client', active: true } } }] }] as never)
    const result = await getMyRepeatTemplate('user-1', 'service-1')
    expect(result?.passengers).toEqual([{ key: 'person-1', name: 'Current name', passengerId: 'directory-1' }, { key: 'person-2', name: 'Manual' }])
    expect(result?.segments[0]?.passengerKeys).toEqual(['person-1', 'person-2'])
    expect(result?.segments[0]).not.toHaveProperty('driver')
    expect(result?.segments[0]).not.toHaveProperty('budgetAmount')
    expect(result?.segments[0]).not.toHaveProperty('pickupVerificationToken')
    expect(prisma.reservation.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { itineraryId: 'service-1', requestDraft: false, operationOnly: false, archivedAt: null, OR: [{ clientId: 'client-1' }, { passengerEmail: 'client@example.test', clientId: null }] } }))
    vi.mocked(prisma.reservation.findMany).mockResolvedValue([])
    expect(await getMyRepeatTemplate('user-1', 'foreign-service')).toBeNull()
  })
  it('selects active segments before pagination and counts the same scoped set', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ clientId: 'client-1', email: 'client@example.test' } as never)
    vi.mocked(prisma.reservation.findMany).mockResolvedValue([])
    vi.mocked(prisma.reservation.count).mockResolvedValue(8)
    expect(await getMyReservations('user-1', 1, 5, true)).toMatchObject({ total: 8 })
    const query = vi.mocked(prisma.reservation.findMany).mock.calls.at(-1)![0]!
    expect(query.where).toMatchObject({ requestDraft: false, operationOnly: false, archivedAt: null, status: { in: ['pending', 'confirmed', 'assigned', 'in_progress'] }, OR: [{ clientId: 'client-1' }, { passengerEmail: 'client@example.test', clientId: null }] })
    expect(query).toMatchObject({ take: 5, orderBy: { scheduledAt: 'asc' } })
    expect(prisma.reservation.count).toHaveBeenLastCalledWith({ where: query.where })
  })

  it.each(['active', 'history'] as const)('filters %s and search across all pages while scoping matched passengers', async view => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ clientId: 'client-1', email: 'client@example.test' } as never)
    vi.mocked(prisma.$transaction).mockResolvedValue([[], 13] as never)
    const result = await getMyItineraries('user-1', 2, 12, { view, search: 'Hotel' })
    expect(result.total).toBe(13)
    const query = vi.mocked(prisma.itinerary.findMany).mock.calls.at(-1)![0]!
    expect(query).toMatchObject({ skip: 12, take: 12, where: { reservations: { some: { operationOnly: false, OR: [{ clientId: 'client-1' }, { passengerEmail: 'client@example.test', clientId: null }] } } } })
    expect(prisma.itinerary.count).toHaveBeenLastCalledWith({ where: query.where })
    const conditions = query.where!.AND as Array<Record<string, unknown>>
    expect(conditions[0]).toHaveProperty(`reservations.${view === 'active' ? 'some' : 'none'}.requestDraft`, false)
    expect(conditions[1]).toMatchObject({ OR: [expect.anything(), { reservations: { some: { AND: [{ operationOnly: false, OR: [{ clientId: 'client-1' }, { passengerEmail: 'client@example.test', clientId: null }] }, expect.anything()] } } }] })
  })
  it('separates currencies, credits and supplemental CFDIs without duplicating debt', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ clientId: 'client-1', email: 'client@example.test' } as never)
    vi.mocked(prisma.client.findUnique).mockResolvedValue({ id: 'client-1' } as never)
    const common = { amountPaid: 0, issuedAt: new Date(), dueAt: new Date('2020-01-01'), status: 'emitted', currency: 'MXN', documentType: 'invoice', purpose: 'standard' }
    vi.mocked(prisma.invoice.findMany).mockResolvedValue([
      { ...common, id: 'mxn', amount: 1000, amountPaid: 400 },
      { ...common, id: 'usd', currency: 'USD', amount: 100, amountPaid: 25 },
      { ...common, id: 'credit', documentType: 'credit_note', amount: -100 },
      { ...common, id: 'advance', purpose: 'advance', amount: 400 },
      { ...common, id: 'receipt', purpose: 'payment_receipt', amount: 400 },
    ] as never)
    vi.mocked(prisma.reservation.count).mockResolvedValue(0)
    const result = await getMyStatement('user-1')
    expect(result?.summary).toMatchObject({ totalInvoiced: 900, totalPaid: 400, balance: 500, overdueBalance: 600 })
    expect(result?.summary.byCurrency).toContainEqual(expect.objectContaining({ currency: 'USD', totalInvoiced: 100, totalPaid: 25, balance: 75 }))
    expect(result?.invoices.filter(i => ['credit', 'advance', 'receipt'].includes(i.id)).map(i => i.daysOverdue)).toEqual([0, 0, 0])
  })
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.tariffRate.findUnique).mockReset()
    vi.mocked(prisma.serviceNote.findMany).mockResolvedValue([] as never)
    vi.mocked(prisma.paymentRequest.findMany).mockResolvedValue([] as never)
  })

  it('includes the parent service ID in active reservation links', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ clientId: 'client-1', email: 'x@x.com' } as never)
    vi.mocked(prisma.reservation.findMany).mockResolvedValue([{ id: 'segment-1', itineraryId: 'itinerary-1' }] as never)
    vi.mocked(prisma.reservation.count).mockResolvedValue(1)
    const result = await getMyReservations('user-1')
    expect(result.reservations[0]).toMatchObject({ itineraryId: 'itinerary-1' })
    expect(prisma.reservation.findMany).toHaveBeenCalledWith(expect.objectContaining({
      select: expect.objectContaining({ itineraryId: true }),
    }))
  })

  it.each(['itinerary-1', 'segment-1'])('loads service details from current or legacy link %s with client scoping', async id => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ clientId: 'client-1', email: 'x@x.com' } as never)
    vi.mocked(prisma.itinerary.findFirst).mockResolvedValue({
      id: 'itinerary-1', folio: 'ITN-1', reservations: [{ id: 'segment-1', folio: 'RSV-1' }],
      serviceQuotes: [], serviceNotes: [],
    } as never)
    expect(await getMyItinerary('user-1', id)).toMatchObject({
      id: 'itinerary-1', reservations: [{ id: 'segment-1' }], notes: [], quote: null,
    })
    const scope = { operationOnly: false, OR: [{ clientId: 'client-1' }, { passengerEmail: 'x@x.com', clientId: null }] }
    expect(prisma.itinerary.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        OR: [{ id }, { reservations: { some: { id, requestDraft: false, archivedAt: null, ...scope } } }],
        reservations: { some: scope },
      },
      select: expect.objectContaining({ reservations: expect.objectContaining({ where: scope }) }),
    }))
  })

  it('returns no service when the scoped lookup has no match', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ clientId: 'client-1', email: 'x@x.com' } as never)
    vi.mocked(prisma.itinerary.findFirst).mockResolvedValue(null)
    expect(await getMyItinerary('user-1', 'unavailable-segment')).toBeNull()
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
      { id: 'i1', purpose: 'standard', folio: 'F1', amount: 1000, amountPaid: 0, issuedAt: new Date(), dueAt: new Date('2020-01-01'), status: 'overdue', pdfUrl: null },
      { id: 'i2', purpose: 'standard', folio: 'F2', amount: 500, amountPaid: 500, issuedAt: new Date(), dueAt: new Date(), status: 'paid', pdfUrl: null },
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

  it('reports only the still-uninvoiced portion of a granular Nota', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ clientId: 'client-1', email: 'x@x.com' } as never)
    vi.mocked(prisma.client.findUnique).mockResolvedValue({ id: 'client-1', name: 'Cliente' } as never)
    vi.mocked(prisma.invoice.findMany).mockResolvedValue([] as never)
    vi.mocked(prisma.reservation.count).mockResolvedValue(2)
    vi.mocked(prisma.serviceNote.findMany).mockResolvedValue([{
      id: 'note-1', folio: 'NOT-1', total: 300, issuedAt: new Date(), invoiceId: null,
      itinerary: { folio: 'ITN-1' },
      passengerCharges: [
        { total: 100, activeInvoiceId: 'invoice-1' },
        { total: 200, activeInvoiceId: null },
      ],
    }] as never)

    const result = await getMyStatement('user-1')

    expect(result?.summary.unbilledNotesTotal).toBe(200)
    expect(result?.unbilledNotes[0]?.total).toBe(200)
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
    const result = await createMyBooking('user-1', {
      passengerName: 'Juan', pickup: 'A', dropoff: 'B',
      scheduledAt: new Date().toISOString(), passengers: 1,
    }, '1.2.3.4')

    expect(result).toMatchObject({ id: 'request-1', folio: 'SOL-202608-000001', status: 'received' })
    expect(createClientPortalRequest).toHaveBeenCalledWith(expect.objectContaining({
      clientId: 'client-1',
      segments: [expect.objectContaining({ passengerName: 'Juan' })],
    }), 'user-1', '1.2.3.4')
  })

  it('validates a selected passenger and copies its current data into the reservation snapshot', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ clientId: 'client-1' } as never)
    vi.mocked(prisma.passenger.findMany).mockResolvedValue([{
      id: 'passenger-1',
      name: 'Ana Directorio',
      phone: '5551002000',
      email: 'ana@empresa.mx',
    }] as never)

    await createMyBooking('user-1', {
      passengerId: 'passenger-1',
      passengerName: 'Texto ignorado',
      passengerPhone: '000',
      pickup: 'A',
      dropoff: 'B',
      scheduledAt: new Date().toISOString(),
      passengers: 1,
    }, null)

    expect(prisma.passenger.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: { in: ['passenger-1'] }, clientId: 'client-1', active: true },
    }))
    expect(createClientPortalRequest).toHaveBeenCalledWith(expect.objectContaining({
      passengers: [expect.objectContaining({
        passengerId: 'passenger-1', name: 'Ana Directorio', phone: '5551002000', email: 'ana@empresa.mx',
      })],
      segments: [expect.objectContaining({ passengerName: 'Ana Directorio', passengerKeys: ['legacy-1'] })],
    }), 'user-1', null)
  })

  it('rejects a passenger outside the client before creating the reservation', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ clientId: 'client-1' } as never)
    vi.mocked(prisma.passenger.findMany).mockResolvedValue([])

    await expect(createMyBooking('user-1', {
      passengerId: 'passenger-other-client',
      passengerName: 'Ana',
      pickup: 'A',
      dropoff: 'B',
      scheduledAt: new Date().toISOString(),
      passengers: 1,
    }, null)).rejects.toMatchObject({ statusCode: 404 })

    expect(createClientPortalRequest).not.toHaveBeenCalled()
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

    expect(result).toMatchObject({ id: 'request-1', folio: 'SOL-202608-000001', status: 'received' })
    expect(prisma.passenger.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: { in: ['passenger-1'] }, clientId: 'client-1', active: true },
    }))
    expect(createClientPortalRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        passengers: [
          { key: 'p1', passengerId: 'passenger-1', name: 'Ana Directorio', phone: '5551002000', email: 'ana@empresa.mx' },
          { key: 'p2', passengerId: undefined, name: 'Luis Manual', phone: '5552003000', email: undefined },
        ],
        segments: [
          expect.objectContaining({
            passengerKeys: ['p1', 'p2'],
            pickup: 'Hotel',
            dropoff: 'Aeropuerto',
            passengers: 2,
            luggage: 1,
            category: 'disposicion',
            dispositionHours: 8,
            waitingHours: 1,
            budgetAmount: 950,
            pricingSnapshot: expect.objectContaining({
              status: 'calculated',
              baseTariffRateId: 'base-rate',
              waitingTariffRateId: 'waiting-rate',
            }),
          }),
        ],
      }),
      'user-1',
      '1.2.3.4',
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
    expect(createClientPortalRequest).not.toHaveBeenCalled()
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
    expect(createClientPortalRequest).not.toHaveBeenCalled()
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
    expect(createClientPortalRequest).not.toHaveBeenCalled()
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

    expect(result?.request).toBeDefined()
    expect(createClientPortalRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        passengers: [
          expect.objectContaining({ key: 'legacy-1', name: 'Juan' }),
          expect.objectContaining({ key: 'legacy-2', name: 'Juan' }),
        ],
        segments: [
          expect.objectContaining({
            passengerKeys: ['legacy-1'],
            pickup: 'Hotel',
            dropoff: 'Aeropuerto',
            passengers: 3,
            luggage: 0,
          }),
          expect.objectContaining({
            passengerKeys: ['legacy-2'],
            pickup: 'Aeropuerto',
            dropoff: 'Hotel',
            passengers: 2,
            luggage: 1,
          }),
        ],
      }),
      'user-1',
      '1.2.3.4',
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

    expect(createClientPortalRequest).toHaveBeenCalledWith(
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
        segments: [
          expect.objectContaining({
            passengerName: 'Ana Directorio',
            passengerKeys: ['legacy-1'],
          }),
        ],
      }),
      'user-1',
      null,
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

  it('scopes and orders the cost center catalog to the caller\'s own client', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ clientId: 'client-1', email: 'x@x.com' } as never)
    vi.mocked(prisma.costCenter.findMany).mockResolvedValue([{ id: 'cc-1', code: 'CC-100' }] as never)

    const result = await listMyCostCenters('user-1')

    expect(result).toEqual([{ id: 'cc-1', code: 'CC-100' }])
    expect(prisma.costCenter.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { clientId: 'client-1' },
      orderBy: [{ active: 'desc' }, { code: 'asc' }],
    }))
  })

  it('creates a cost center only inside the caller\'s company', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ clientId: 'client-1', email: 'x@x.com' } as never)
    vi.mocked(prisma.costCenter.findFirst).mockResolvedValue(null)
    vi.mocked(prisma.costCenter.create).mockResolvedValue({ id: 'cc-1', code: 'CC-100', name: 'Dirección' } as never)

    await createMyCostCenter('user-1', { code: 'CC-100', name: 'Dirección', color: '#17324D' }, null)

    expect(prisma.costCenter.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ clientId: 'client-1', code: 'CC-100', name: 'Dirección' }),
    }))
    expect(prisma.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ resource: 'cost_center', resourceId: 'cc-1' }),
    }))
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

  it('links a passenger only to an active cost center owned by the caller', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ clientId: 'client-1', email: 'x@x.com' } as never)
    vi.mocked(prisma.costCenter.findFirst).mockResolvedValue({ id: 'cc-1', code: 'CC-100', name: 'Dirección' } as never)
    vi.mocked(prisma.passenger.create).mockResolvedValue({ id: 'p1', name: 'Ana', clientId: 'client-1' } as never)

    await createMyPassenger('user-1', { name: 'Ana', frequent: true, active: true, costCenterId: 'cc-1' }, null)

    expect(prisma.costCenter.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'cc-1', clientId: 'client-1', active: true },
    }))
    expect(prisma.passenger.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ costCenterId: 'cc-1', costCenter: 'CC-100 Dirección' }),
    }))
  })

  it('rejects a passenger cost center outside the caller\'s active catalog', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ clientId: 'client-1', email: 'x@x.com' } as never)
    vi.mocked(prisma.costCenter.findFirst).mockResolvedValue(null)

    await expect(createMyPassenger('user-1', {
      name: 'Ana', frequent: true, active: true, costCenterId: 'cc-other',
    }, null)).rejects.toMatchObject({ statusCode: 400 })
    expect(prisma.passenger.create).not.toHaveBeenCalled()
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
