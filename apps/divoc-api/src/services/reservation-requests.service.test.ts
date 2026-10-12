import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  transaction: vi.fn(),
  requestFindUnique: vi.fn(),
  requestFindFirst: vi.fn(),
  requestCreate: vi.fn(),
  requestUpdate: vi.fn(),
  folioUpsert: vi.fn(),
  deliveriesCreateMany: vi.fn(),
  notificationCreate: vi.fn(),
  notificationUpdate: vi.fn(),
  notificationFindUnique: vi.fn(),
  deliveryUpsert: vi.fn(),
  auditCreate: vi.fn(),
  auditFindMany: vi.fn(),
  reservationCreate: vi.fn(),
  requestPassengerCreate: vi.fn(),
  requestSegmentCreate: vi.fn(),
  requestSegmentPassengerCreate: vi.fn(),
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
    reservationRequest: { findUnique: mocks.requestFindUnique, findFirst: mocks.requestFindFirst, create: mocks.requestCreate },
    folioSequence: { upsert: mocks.folioUpsert },
    reservationRequestEmailDelivery: { createMany: mocks.deliveriesCreateMany },
    notification: { create: mocks.notificationCreate, findUnique: mocks.notificationFindUnique },
    client: { findFirst: mocks.clientFindFirst },
    rateGroup: { findUnique: mocks.rateGroupFindUnique },
    auditLog: { create: mocks.auditCreate, findMany: mocks.auditFindMany },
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
  createClientPortalRequest,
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
      reservationRequestPassenger: { create: mocks.requestPassengerCreate },
      reservationRequestSegment: { create: mocks.requestSegmentCreate },
      reservationRequestSegmentPassenger: { create: mocks.requestSegmentPassengerCreate, createMany: mocks.requestSegmentPassengerCreate },
      folioSequence: { upsert: mocks.folioUpsert },
      reservationRequestEmailDelivery: { createMany: mocks.deliveriesCreateMany },
      notification: { create: mocks.notificationCreate },
      auditLog: { create: mocks.auditCreate },
    }))
    mocks.requestFindUnique.mockResolvedValue(null)
    mocks.requestFindFirst.mockResolvedValue(null)
    mocks.folioUpsert.mockResolvedValue({ lastValue: 1 })
    mocks.requestCreate.mockImplementation(async ({ data }) => ({
      id: 'request-1',
      ...data,
      status: 'received',
    }))
    mocks.deliveriesCreateMany.mockResolvedValue({ count: 2 })
    mocks.notificationCreate.mockResolvedValue({ id: 'notification-1', audience: 'reservations_team' })
    mocks.auditCreate.mockResolvedValue({})
    mocks.auditFindMany.mockResolvedValue([])
    mocks.requestPassengerCreate.mockResolvedValue({ id: 'request-passenger-1' })
    mocks.requestSegmentCreate.mockResolvedValue({ id: 'request-segment-1' })
    mocks.requestSegmentPassengerCreate.mockResolvedValue({})
    mocks.getItinerary.mockResolvedValue({ id: 'itinerary-1', designStatus: 'in_design' })
  })

  it('formats a monthly SOL folio using the Ciudad Juárez calendar month', () => {
    expect(formatReservationRequestFolio(7, new Date('2026-08-24T05:30:00.000Z')))
      .toBe('SOL-202608-000007')
  })

  const portalPayload = {
    submissionId: '22222222-2222-4222-8222-222222222222', clientId: 'client-1', customerName: 'Cliente', customerEmail: 'cliente@example.test', customerPhone: '',
    passengers: [{ key: 'p-1', name: 'Ana' }],
    segments: [{ passengerKeys: ['p-1'], passengerName: 'Ana', pickup: 'Hotel', dropoff: 'Airport', scheduledAt: '2099-10-12T20:00:00Z', passengers: 1, luggage: 0, pricingStatus: 'requires_review' as const }],
  }

  it('reuses a client submission without creating a second request, audit or notification', async () => {
    const first = await createClientPortalRequest(portalPayload, 'user-1', null)
    mocks.requestFindUnique.mockResolvedValue({ ...first, clientId: portalPayload.clientId, origin: 'client_portal' })
    const second = await createClientPortalRequest(portalPayload, 'user-1', null)
    expect(second.id).toBe(first.id)
    expect(mocks.requestCreate).toHaveBeenCalledTimes(1)
    expect(mocks.notificationCreate).toHaveBeenCalledTimes(1)
    expect(mocks.auditCreate).toHaveBeenCalledTimes(1)
    expect(mocks.emitTargeted).toHaveBeenCalledTimes(1)
    expect(mocks.requestCreate).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ submissionId: portalPayload.submissionId }) }))
  })

  it('recovers a concurrent unique submission conflict and does not send another notification', async () => {
    mocks.requestFindUnique.mockResolvedValueOnce(null).mockResolvedValue({ id: 'existing', folio: 'SOL-1', status: 'received', receivedAt: new Date(), clientId: portalPayload.clientId, origin: 'client_portal' })
    mocks.transaction.mockRejectedValueOnce({ code: 'P2002' })
    expect(await createClientPortalRequest(portalPayload, 'user-1', null)).toMatchObject({ id: 'existing' })
    expect(mocks.emitTargeted).not.toHaveBeenCalled()
  })

  it('rejects submission IDs owned by another client or channel before any write', async () => {
    mocks.requestFindUnique.mockResolvedValue({ clientId: 'foreign', origin: 'client_portal' })
    await expect(createClientPortalRequest(portalPayload, 'user-1', null)).rejects.toMatchObject({ statusCode: 409 })
    expect(mocks.transaction).not.toHaveBeenCalled()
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
      folio: expect.stringMatching(/^SOL-\d{6}-000001$/),
      status: 'received',
      receivedAt: expect.any(Date),
    })
    expect(mocks.reservationCreate).not.toHaveBeenCalled()
    expect(mocks.emitTargeted).toHaveBeenCalledOnce()
  })

  it('creates one public SOL with multiple independent request segments and no operational reservation', async () => {
    const result = await createReservationRequest({
      submissionId: '22222222-2222-4222-8222-222222222222',
      passengerName: 'Ana PÃ©rez',
      passengerPhone: '6561234567',
      passengerEmail: 'ana@example.com',
      company: 'Ejemplo SA',
      locale: 'es-MX',
      segments: [
        { pickup: 'Hotel Centro', dropoff: 'Aeropuerto CJS', scheduledAt: '2099-08-24T16:30:00.000Z', passengers: 2, luggage: 1 },
        { pickup: 'Aeropuerto CJS', dropoff: 'Hotel Centro', scheduledAt: '2099-08-27T21:00:00.000Z', passengers: 2, luggage: 2 },
      ],
    }, null)

    expect(result.request.folio).toMatch(/^SOL-/)
    expect(mocks.requestCreate).toHaveBeenCalledTimes(1)
    expect(mocks.requestCreate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        pickup: 'Hotel Centro',
        dropoff: 'Hotel Centro',
        luggage: 2,
      }),
    }))
    expect(mocks.requestSegmentCreate).toHaveBeenCalledTimes(2)
    expect(mocks.requestSegmentCreate.mock.calls.map(([call]) => call.data.sequence)).toEqual([1, 2])
    expect(mocks.reservationCreate).not.toHaveBeenCalled()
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

  it('allows every OPS account to read a request', async () => {
    mocks.requestFindFirst.mockResolvedValue({ id: 'request-1', status: 'in_review' })

    await expect(getReservationRequestForDesign('request-1', 'client', 'cliente@empresa.com'))
      .rejects.toMatchObject({ statusCode: 403 })
    await expect(getReservationRequestForDesign('request-1', 'ops', 'contabilidad@cdivoc.com'))
      .resolves.toMatchObject({ id: 'request-1' })
    await expect(getReservationRequestForDesign('request-1', 'ops', 'reservaciones@cdivoc.com'))
      .resolves.toMatchObject({ id: 'request-1' })
    await expect(getReservationRequestForDesign('request-1', 'admin', 'admin@divoc.mx'))
      .resolves.toMatchObject({ id: 'request-1' })
    await expect(getReservationRequestForDesign('request-1', 'coordinador', 'turno@cdivoc.com'))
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
      { id: 'user-1', role: 'ops', email: 'operaciones@cdivoc.com' }, null,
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

  it('converts an owned request using the CORP explicitly selected by OPS', async () => {
    mocks.requestFindUnique.mockResolvedValue({
      id: 'request-1', folio: 'SOL-1', status: 'in_review', itineraryId: null,
      notifications: [{ id: 'notification-1', status: 'in_progress', claimedById: 'user-1' }],
    })
    const selectedCorpId = '00000000-0000-4000-8000-000000000001'
    mocks.rateGroupFindUnique.mockResolvedValue({
      id: selectedCorpId, name: 'CORP 7', systemKey: null, _count: { rates: 48 },
    })
    mocks.priceSegment.mockResolvedValue({
      category: 'local', budgetAmount: 1250,
      metadata: { status: 'calculated', rateGroupId: selectedCorpId, baseAmount: 1250 },
    })
    mocks.createBulk.mockResolvedValue([{ itinerary: { id: 'itinerary-1' } }])
    mocks.notificationFindUnique.mockResolvedValue({ id: 'notification-1', audience: 'reservations_team' })
    const passengerKey = 'passenger-1'

    const result = await designReservationRequest('request-1', {
      clientId: null,
      rateGroupId: selectedCorpId,
      customerName: 'Ana Pérez', customerEmail: 'ana@example.com', customerPhone: '6561234567',
      customerCompany: null,
      passengers: [{ key: passengerKey, name: 'Ana Pérez', phone: '6561234567', email: 'ana@example.com' }],
      reservations: [{
        passengerName: 'Ana Pérez', pickup: 'Origen', dropoff: 'Destino',
        scheduledAt: '2099-08-24T16:30:00.000Z', passengers: 1, passengerKeys: [passengerKey],
        luggage: 1, channel: 'web', paymentType: 'cxc', isMultiDay: false,
        requestedVehicleClass: 'sedan', category: 'local',
      }],
    }, { id: 'user-1', role: 'ops', email: 'operaciones@cdivoc.com' }, null)

    expect(result).toMatchObject({ id: 'itinerary-1', designStatus: 'in_design' })
    expect(mocks.createBulk).toHaveBeenCalledWith(expect.objectContaining({
      designContext: expect.objectContaining({ requestId: 'request-1', rateGroupId: selectedCorpId }),
      reservations: [expect.objectContaining({ budgetAmount: 1250, pricingStatus: 'calculated' })],
    }), 'user-1', null, 'ops')
    expect(mocks.priceSegment).toHaveBeenCalledWith(expect.objectContaining({ rateGroupId: selectedCorpId }))
  })
})
