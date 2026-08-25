import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  transaction: vi.fn(),
  requestFindUnique: vi.fn(),
  requestCreate: vi.fn(),
  requestUpdate: vi.fn(),
  folioUpsert: vi.fn(),
  deliveriesCreateMany: vi.fn(),
  notificationCreate: vi.fn(),
  notificationUpdate: vi.fn(),
  notificationFindUnique: vi.fn(),
  deliveryUpsert: vi.fn(),
  auditCreate: vi.fn(),
  reservationCreate: vi.fn(),
  emitTargeted: vi.fn(),
  emitDashboard: vi.fn(),
  clientFindFirst: vi.fn(),
  rateGroupFindUnique: vi.fn(),
  createBulk: vi.fn(),
  priceSegment: vi.fn(),
  getItinerary: vi.fn(),
  triggerEmail: vi.fn(),
}))

vi.mock('@divoc/db', async importOriginal => {
  const actual = await importOriginal<typeof import('@divoc/db')>()
  const prisma = {
    $transaction: mocks.transaction,
    reservationRequest: { findUnique: mocks.requestFindUnique, create: mocks.requestCreate },
    folioSequence: { upsert: mocks.folioUpsert },
    reservationRequestEmailDelivery: { createMany: mocks.deliveriesCreateMany },
    notification: { create: mocks.notificationCreate, findUnique: mocks.notificationFindUnique },
    client: { findFirst: mocks.clientFindFirst },
    rateGroup: { findUnique: mocks.rateGroupFindUnique },
    auditLog: { create: mocks.auditCreate },
    reservation: { create: mocks.reservationCreate },
  }
  return { ...actual, prisma }
})
vi.mock('../realtime/socket', () => ({
  emitToReservationsTeam: mocks.emitTargeted,
  emitDashboardUpdate: mocks.emitDashboard,
  emitToOps: vi.fn(),
}))
vi.mock('./reservations.service', () => ({ createReservationsBulk: mocks.createBulk }))
vi.mock('./client-request-pricing.service', () => ({ priceClientRequestSegment: mocks.priceSegment }))
vi.mock('./itineraries.service', () => ({ getItinerary: mocks.getItinerary }))
vi.mock('./reservation-request-email-deliveries.service', () => ({
  triggerReservationRequestEmailProcessing: mocks.triggerEmail,
}))

import {
  createReservationRequest,
  formatReservationRequestFolio,
  getReservationRequestForDesign,
  designReservationRequest,
  rejectReservationRequest,
} from './reservation-requests.service'

const payload = {
  submissionId: '11111111-1111-4111-8111-111111111111',
  passengerName: 'Ana Pérez',
  passengerPhone: '6561234567',
  passengerEmail: 'ANA@EXAMPLE.COM',
  pickup: 'Hotel Centro',
  dropoff: 'Aeropuerto CJS',
  scheduledAt: '2099-08-24T16:30:00.000Z',
  passengers: 2,
  luggage: 1,
  flightNumber: 'AA123',
  company: 'Ejemplo SA',
  notes: 'Silla infantil',
  locale: 'es-MX' as const,
}

describe('reservation requests service', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.transaction.mockImplementation(async callback => callback({
      reservationRequest: { create: mocks.requestCreate },
      folioSequence: { upsert: mocks.folioUpsert },
      reservationRequestEmailDelivery: { createMany: mocks.deliveriesCreateMany },
      notification: { create: mocks.notificationCreate },
      auditLog: { create: mocks.auditCreate },
    }))
    mocks.requestFindUnique.mockResolvedValue(null)
    mocks.folioUpsert.mockResolvedValue({ lastValue: 1 })
    mocks.requestCreate.mockImplementation(async ({ data }) => ({
      id: 'request-1',
      ...data,
      status: 'received',
    }))
    mocks.deliveriesCreateMany.mockResolvedValue({ count: 2 })
    mocks.notificationCreate.mockResolvedValue({ id: 'notification-1', audience: 'reservations_team' })
    mocks.auditCreate.mockResolvedValue({})
    mocks.getItinerary.mockResolvedValue({ id: 'itinerary-1', designStatus: 'in_design' })
  })

  it('formats the daily folio using the Ciudad Juárez calendar date', () => {
    expect(formatReservationRequestFolio(7, new Date('2026-08-24T05:30:00.000Z')))
      .toBe('SOL-20260823-0007')
  })

  it('atomically creates one request, its targeted notification and two independent deliveries', async () => {
    const result = await createReservationRequest(payload, '127.0.0.1')
    expect(result.created).toBe(true)
    expect(mocks.requestCreate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        passengerEmail: 'ana@example.com',
        flightNumber: 'AA123',
        company: 'Ejemplo SA',
      }),
    }))
    const deliveries = mocks.deliveriesCreateMany.mock.calls[0]?.[0].data
    expect(deliveries).toEqual(expect.arrayContaining([
      expect.objectContaining({ purpose: 'ops_notification', recipient: 'reservaciones@cdivoc.com' }),
      expect.objectContaining({ purpose: 'passenger_acknowledgement', recipient: 'ana@example.com' }),
    ]))
    expect(mocks.notificationCreate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ type: 'public_reservation_request', audience: 'reservations_team' }),
    }))
    expect(result.request).toEqual({
      id: 'request-1',
      folio: expect.stringMatching(/^SOL-\d{8}-0001$/),
      status: 'received',
      receivedAt: expect.any(Date),
    })
    expect(mocks.reservationCreate).not.toHaveBeenCalled()
    expect(mocks.emitTargeted).toHaveBeenCalledOnce()
  })

  it('returns the existing request for the same submission without duplicating side effects', async () => {
    mocks.requestFindUnique.mockResolvedValue({
      id: 'request-1', folio: 'SOL-20990824-0001', status: 'received', receivedAt: new Date(),
    })
    const result = await createReservationRequest(payload, null)
    expect(result.created).toBe(false)
    expect(mocks.transaction).not.toHaveBeenCalled()
    expect(mocks.deliveriesCreateMany).not.toHaveBeenCalled()
    expect(mocks.emitTargeted).not.toHaveBeenCalled()
  })

  it('allows only the reservations account or Administration to open a request for design', async () => {
    mocks.requestFindUnique.mockResolvedValue({ id: 'request-1', status: 'in_review' })

    await expect(getReservationRequestForDesign('request-1', 'ops', 'contabilidad@cdivoc.com'))
      .rejects.toMatchObject({ statusCode: 403 })
    await expect(getReservationRequestForDesign('request-1', 'ops', 'reservaciones@cdivoc.com'))
      .resolves.toMatchObject({ id: 'request-1' })
    await expect(getReservationRequestForDesign('request-1', 'admin', 'admin@divoc.mx'))
      .resolves.toMatchObject({ id: 'request-1' })
  })

  it('rejects an owned request atomically and queues the customer notification with its reason', async () => {
    mocks.requestFindUnique.mockResolvedValue({
      id: 'request-1', folio: 'SOL-1', status: 'in_review', itineraryId: null,
      passengerName: 'Ana', passengerPhone: '6561234567', passengerEmail: 'ana@example.com',
      pickup: 'Origen', dropoff: 'Destino', scheduledAt: new Date('2099-08-24T16:30:00Z'),
      passengers: 1, luggage: 1, flightNumber: null, company: null, notes: null,
      locale: 'es-MX', receivedAt: new Date(), rejectionReason: null, rejectedAt: null,
      notifications: [{ id: 'notification-1', status: 'in_progress', claimedById: 'user-1' }],
    })
    mocks.requestUpdate.mockResolvedValue({ id: 'request-1', status: 'rejected' })
    mocks.notificationUpdate.mockResolvedValue({ id: 'notification-1', audience: 'reservations_team' })
    mocks.transaction.mockImplementationOnce(async callback => callback({
      reservationRequest: { update: mocks.requestUpdate },
      reservationRequestEmailDelivery: { upsert: mocks.deliveryUpsert },
      notification: { update: mocks.notificationUpdate },
      auditLog: { create: mocks.auditCreate },
    }))

    const result = await rejectReservationRequest(
      'request-1', { reason: 'No existe disponibilidad para el horario solicitado.' },
      { id: 'user-1', role: 'ops', email: 'reservaciones@cdivoc.com' }, null,
    )

    expect(result).toMatchObject({ status: 'rejected' })
    expect(mocks.deliveryUpsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({ purpose: 'rejection_notification', recipient: 'ana@example.com' }),
    }))
    expect(mocks.notificationUpdate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'resolved', resolutionCode: 'request_rejected' }),
    }))
    expect(mocks.triggerEmail).toHaveBeenCalledOnce()
  })

  it('converts an owned public request into one in-design itinerary using the complete standard tariff', async () => {
    mocks.requestFindUnique.mockResolvedValue({
      id: 'request-1', folio: 'SOL-1', status: 'in_review', itineraryId: null,
      notifications: [{ id: 'notification-1', status: 'in_progress', claimedById: 'user-1' }],
    })
    mocks.rateGroupFindUnique.mockResolvedValue({
      id: 'standard-1', name: 'Tarifario estándar público general', _count: { rates: 48 },
    })
    mocks.priceSegment.mockResolvedValue({
      category: 'local', budgetAmount: 1250,
      metadata: { status: 'calculated', rateGroupId: 'standard-1', baseAmount: 1250 },
    })
    mocks.createBulk.mockResolvedValue([{ itinerary: { id: 'itinerary-1' } }])
    mocks.notificationFindUnique.mockResolvedValue({ id: 'notification-1', audience: 'reservations_team' })
    const passengerKey = 'passenger-1'

    const result = await designReservationRequest('request-1', {
      clientId: null,
      customerName: 'Ana Pérez', customerEmail: 'ana@example.com', customerPhone: '6561234567',
      customerCompany: null,
      passengers: [{ key: passengerKey, name: 'Ana Pérez', phone: '6561234567', email: 'ana@example.com' }],
      reservations: [{
        passengerName: 'Ana Pérez', pickup: 'Origen', dropoff: 'Destino',
        scheduledAt: '2099-08-24T16:30:00.000Z', passengers: 1, passengerKeys: [passengerKey],
        luggage: 1, channel: 'web', paymentType: 'cxc', isMultiDay: false,
        requestedVehicleClass: 'sedan', category: 'local',
      }],
    }, { id: 'user-1', role: 'ops', email: 'reservaciones@cdivoc.com' }, null)

    expect(result).toMatchObject({ id: 'itinerary-1', designStatus: 'in_design' })
    expect(mocks.createBulk).toHaveBeenCalledWith(expect.objectContaining({
      designContext: expect.objectContaining({ requestId: 'request-1', rateGroupId: 'standard-1' }),
      reservations: [expect.objectContaining({ budgetAmount: 1250, pricingStatus: 'calculated' })],
    }), 'user-1', null, 'ops')
  })
})
