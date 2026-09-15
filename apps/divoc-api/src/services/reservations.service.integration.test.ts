import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@divoc/db', () => ({
  prisma: {
    reservation: {
      create: vi.fn(),
      findUnique: vi.fn(),
      findUniqueOrThrow: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
      count: vi.fn(),
      findMany: vi.fn(),
    },
    itinerary: { create: vi.fn(), update: vi.fn() },
    folioSequence: { upsert: vi.fn() },
    itineraryPassenger: { create: vi.fn() },
    reservationPassenger: { create: vi.fn() },
    reservationStop: { create: vi.fn() },
    reservationEmailDelivery: { create: vi.fn() },
    passenger: { findUnique: vi.fn() },
    client: { findUnique: vi.fn() },
    rateGroup: { findUnique: vi.fn() },
    service: { create: vi.fn(), findUnique: vi.fn(), update: vi.fn() },
    serviceQuoteLine: { update: vi.fn() },
    payment: { create: vi.fn() },
    passengerServiceAllocation: { create: vi.fn() },
    vehicle: { findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
    driver: { findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
    patrimonialRecord: { findFirst: vi.fn(), findMany: vi.fn() },
    tariffRate: { findFirst: vi.fn() },
    reservationEvent: { create: vi.fn(), count: vi.fn() },
    auditLog: { create: vi.fn() },
    user: { findFirst: vi.fn(), findUnique: vi.fn() },
    $transaction: vi.fn(),
  },
  Prisma: {
    PrismaClientKnownRequestError: class extends Error {
      code: string
      constructor(msg: string, opts: { code: string; clientVersion: string }) {
        super(msg)
        this.code = opts.code
      }
    },
    Decimal: class Decimal {
      val: number
      constructor(v: number | string | Decimal) { this.val = v instanceof Decimal ? v.val : Number(v) }
      add(o: number | string | Decimal) { return new Decimal(this.val + (o instanceof Decimal ? o.val : Number(o))) }
      mul(o: number | string | Decimal) { return new Decimal(this.val * (o instanceof Decimal ? o.val : Number(o))) }
      div(o: number | string | Decimal) { return new Decimal(this.val / (o instanceof Decimal ? o.val : Number(o))) }
      sub(o: number | string | Decimal) { return new Decimal(this.val - (o instanceof Decimal ? o.val : Number(o))) }
      equals(o: number | string | Decimal) { return this.val === (o instanceof Decimal ? o.val : Number(o)) }
      floor() { return new Decimal(Math.floor(this.val)) }
      toString() { return String(this.val) }
    },
    InputJsonObject: {},
  },
}))

vi.mock('../realtime/socket', () => ({
  emitToOps: vi.fn(),
  emitDashboardUpdate: vi.fn(),
  emitToDriver: vi.fn(),
  emitToPassenger: vi.fn(),
}))

vi.mock('./itineraries.service', async importOriginal => {
  const actual = await importOriginal<typeof import('./itineraries.service')>()
  return { ...actual, confirmItineraryDesign: vi.fn() }
})

import { Prisma, prisma } from '@divoc/db'
import { emitToOps, emitDashboardUpdate, emitToPassenger } from '../realtime/socket'
import {
  assignReservation,
  setDirectPaymentMethod,
  confirmReservation,
  cancelReservation,
  createReservation,
  completeReservation,
  convertApprovedRequestToReservations,
  formatReservationFolio,
  markServiceCollected,
  getReservation,
  updateReservation,
} from './reservations.service'
import { isValidTransition } from '../lib/reservation-transitions'
import { confirmItineraryDesign } from './itineraries.service'
import { updateReservationSchema, type ReservationStatus } from '@divoc/shared-types'

describe('digital request conversion', () => {
  it('atomically assigns consecutive RSV folios to every approved segment', async () => {
    const reservationUpdate = vi.fn().mockResolvedValue({})
    const requestUpdateMany = vi.fn().mockResolvedValue({ count: 1 })
    const itineraryUpdate = vi.fn().mockResolvedValue({})
    const tx = {
      reservationRequest: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'request-1', folio: 'SOL-202608-000031', status: 'quote_approved',
          segments: [
            { id: 'segment-1', sequence: 1, draftReservationId: 'draft-1' },
            { id: 'segment-2', sequence: 2, draftReservationId: 'draft-2' },
          ],
        }),
        updateMany: requestUpdateMany,
      },
      reservation: {
        findUniqueOrThrow: vi.fn().mockImplementation(({ where }: { where: { id: string } }) => ({
          folio: `DRF-${where.id}`, status: 'pending', requestDraft: true,
        })),
        update: reservationUpdate,
        findMany: vi.fn(),
      },
      folioSequence: { upsert: vi.fn().mockResolvedValue({ lastValue: 42 }) },
      itinerary: { update: itineraryUpdate },
      auditLog: { create: vi.fn().mockResolvedValue({}) },
    }

    const converted = await convertApprovedRequestToReservations(
      tx as never, 'itinerary-1', 'user-1', null, new Date('2026-08-26T20:00:00Z'),
    )

    expect(converted.map(row => row.folio)).toEqual(['RSV-202608-000041', 'RSV-202608-000042'])
    expect(requestUpdateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'request-1', status: 'quote_approved' }, data: { status: 'converted' },
    }))
    expect(reservationUpdate).toHaveBeenCalledTimes(2)
    expect(reservationUpdate).toHaveBeenNthCalledWith(1, expect.objectContaining({
      where: { id: 'draft-1' },
      data: expect.objectContaining({ folio: 'RSV-202608-000041', requestDraft: false, status: 'confirmed' }),
    }))
    expect(itineraryUpdate).toHaveBeenCalledWith({ where: { id: 'itinerary-1' }, data: { designStatus: 'confirmed' } })
  })

  it('returns the existing mapping without allocating a second range when retried', async () => {
    const findMany = vi.fn().mockResolvedValue([{ id: 'rsv-1', folio: 'RSV-202608-000041' }])
    const folioUpsert = vi.fn()
    const tx = {
      reservationRequest: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'request-1', folio: 'SOL-202608-000031', status: 'converted', segments: [],
        }),
      },
      reservation: { findMany },
      folioSequence: { upsert: folioUpsert },
    }

    const converted = await convertApprovedRequestToReservations(
      tx as never, 'itinerary-1', 'user-1', null, new Date('2026-08-26T20:00:00Z'),
    )

    expect(converted).toEqual([{ id: 'rsv-1', folio: 'RSV-202608-000041' }])
    expect(folioUpsert).not.toHaveBeenCalled()
  })
})

const mockReservation = {
  id: 'res-uuid-1',
  folio: 'DIV-20260530-AAABBB',
  status: 'pending' as ReservationStatus,
  driverId: null,
  passengerName: 'Juan Garcia',
  passengerPhone: null,
  passengerEmail: 'juan@empresa-demo.com',
  pickup: 'Hotel Camino Real',
  dropoff: 'Puente Cordova',
  scheduledAt: new Date(),
  passengers: 2,
  luggage: 1,
  notes: null,
  internalNotes: null,
  channel: 'web',
  clientId: null,
  createdById: null,
  confirmedAt: null,
  startedAt: null,
  completedAt: null,
  cancelledAt: null,
  cancellationReason: null,
  driverConfirmedAt: null,
  vehicleId: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  driver: null,
  vehicle: null,
  stops: [],
  passengerAssignments: [],
  client: null,
  createdBy: null,
  service: null,
  itinerary: { id: 'itin-uuid-1', folio: 'ITN-20260530-AAABBB', _count: { reservations: 1 } },
}

describe('reservations.service — direct payment method', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.$transaction).mockImplementation(async value => {
      if (typeof value === 'function') return value(prisma as never)
      return Promise.all(value as never)
    })
    vi.mocked(prisma.reservationEvent.create).mockResolvedValue({} as never)
    vi.mocked(prisma.auditLog.create).mockResolvedValue({} as never)
  })

  it('stores the payment method without accepting a manually entered amount', async () => {
    vi.mocked(prisma.reservation.findUnique).mockResolvedValue({
      authorizedPaymentMethod: 'cash',
      paymentType: 'direct',
      service: null,
      itinerary: { serviceQuotes: [] },
    } as never)
    vi.mocked(prisma.reservation.update).mockResolvedValue({
      ...mockReservation,
      authorizedPaymentMethod: 'card_zettle',
    } as never)

    await setDirectPaymentMethod('res-uuid-1', 'card_zettle', 'ops-user', null)

    expect(prisma.reservation.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        authorizedPaymentMethod: 'card_zettle',
        authorizedById: 'ops-user',
      }),
    }))
    expect(prisma.reservationEvent.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        type: 'direct_payment_method_set',
        previousValue: 'cash',
        newValue: 'card_zettle',
      }),
    }))
    expect(emitToOps).toHaveBeenCalledWith(
      'reservation:direct_payment_method_set',
      expect.objectContaining({ id: 'res-uuid-1', paymentMethod: 'card_zettle' }),
    )
  })

  it('rejects changing the payment method after the financial close', async () => {
    vi.mocked(prisma.reservation.findUnique).mockResolvedValue({
      authorizedPaymentMethod: 'card_zettle',
      paymentType: 'direct',
      service: { id: 'service-1' },
      itinerary: { serviceQuotes: [] },
    } as never)

    await expect(setDirectPaymentMethod('res-uuid-1', 'cash', 'ops-user', null))
      .rejects.toMatchObject({ statusCode: 409 })

    expect(prisma.reservation.update).not.toHaveBeenCalled()
  })

  it('rejects changing the payment method after quote acceptance', async () => {
    vi.mocked(prisma.reservation.findUnique).mockResolvedValue({
      authorizedPaymentMethod: 'card_zettle',
      paymentType: 'direct',
      service: null,
      itinerary: {
        serviceQuotes: [{
          id: 'quote-1', schemaVersion: 2,
          lines: [{ id: 'line-1', paymentMethod: 'card_zettle' }],
        }],
      },
    } as never)

    await expect(setDirectPaymentMethod('res-uuid-1', 'cash', 'ops-user', null))
      .rejects.toMatchObject({ statusCode: 409 })

    expect(prisma.reservation.update).not.toHaveBeenCalled()
  })

  it('allows a one-time audited payment-method completion for a legacy accepted quote', async () => {
    vi.mocked(prisma.reservation.findUnique).mockResolvedValue({
      authorizedPaymentMethod: null,
      paymentType: 'direct',
      service: null,
      itinerary: {
        serviceQuotes: [{
          id: 'quote-legacy', schemaVersion: 1,
          lines: [{ id: 'line-legacy', paymentMethod: null }],
        }],
      },
    } as never)
    vi.mocked(prisma.reservation.update).mockResolvedValue({
      ...mockReservation,
      authorizedPaymentMethod: 'cash',
    } as never)
    vi.mocked(prisma.serviceQuoteLine.update).mockResolvedValue({} as never)

    await setDirectPaymentMethod('res-uuid-1', 'cash', 'ops-user', null)

    expect(prisma.serviceQuoteLine.update).toHaveBeenCalledWith({
      where: { id: 'line-legacy' },
      data: { paymentMethod: 'cash' },
    })
    expect(prisma.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        payload: expect.objectContaining({ legacyAcceptedQuoteId: 'quote-legacy' }),
      }),
    }))
  })
})

describe('reservations.service — status transitions integration', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.auditLog.create).mockResolvedValue({} as never)
    vi.mocked(prisma.$transaction).mockImplementation(async value => {
      if (typeof value === 'function') return value(prisma as never)
      return Promise.all(value as never)
    })
    vi.mocked(prisma.reservationEvent.create).mockResolvedValue({} as never)
    vi.mocked(prisma.reservationEvent.count).mockResolvedValue(0)
    vi.mocked(prisma.driver.update).mockResolvedValue({} as never)
    vi.mocked(prisma.patrimonialRecord.findMany).mockResolvedValue([])
    vi.mocked(prisma.reservation.findUniqueOrThrow).mockResolvedValue(mockReservation as never)
    vi.mocked(prisma.itinerary.create).mockResolvedValue({ id: 'itin-uuid-1', folio: 'ITN-20260530-AAABBB' } as never)
    vi.mocked(prisma.folioSequence.upsert).mockResolvedValue({ lastValue: 1 } as never)
    vi.mocked(prisma.itineraryPassenger.create).mockResolvedValue({
      id: 'ip-1', itineraryId: 'itin-uuid-1', passengerId: null, name: 'Juan Garcia',
      phone: null, email: null, sequence: 1,
    } as never)
    vi.mocked(prisma.reservationPassenger.create).mockResolvedValue({} as never)
    vi.mocked(prisma.reservationEmailDelivery.create).mockResolvedValue({} as never)
    let stopCounter = 0
    vi.mocked(prisma.reservationStop.create).mockImplementation((async () => ({
      id: `stop-${++stopCounter}`,
    })) as never)
    vi.mocked(prisma.tariffRate.findFirst).mockResolvedValue(null)
    vi.mocked(prisma.service.create).mockImplementation((async ({ data }: { data: Record<string, unknown> }) => ({ id: 'service-closed', ...data })) as never)
    vi.mocked(prisma.payment.create).mockResolvedValue({ id: 'payment-direct-1' } as never)
    vi.mocked(prisma.passengerServiceAllocation.create).mockResolvedValue({} as never)
  })

  describe('reservation folio format', () => {
    it('uses the Ciudad Juarez year/month and a six-digit global sequence', () => {
      const nearUtcMonthBoundary = new Date('2026-08-01T05:30:00.000Z')

      expect(formatReservationFolio(1, nearUtcMonthBoundary)).toBe('RSV-202607-000001')
      expect(formatReservationFolio(2, nearUtcMonthBoundary)).toBe('RSV-202607-000002')
    })
  })

  describe('state machine — isValidTransition', () => {
    const validPaths: [ReservationStatus, ReservationStatus][] = [
      ['pending', 'confirmed'],
      ['confirmed', 'assigned'],
      ['assigned', 'in_progress'],
      ['in_progress', 'completed'],
      ['in_progress', 'no_show'],
    ]
    const invalidPaths: [ReservationStatus, ReservationStatus][] = [
      ['completed', 'pending'],
      ['cancelled', 'confirmed'],
      ['pending', 'completed'],
      ['in_progress', 'pending'],
    ]

    it.each(validPaths)('%s → %s is valid', (from, to) => {
      expect(isValidTransition(from, to)).toBe(true)
    })

    it.each(invalidPaths)('%s → %s is invalid', (from, to) => {
      expect(isValidTransition(from, to)).toBe(false)
    })
  })

  describe('confirmReservation', () => {
    it('delegates the individual endpoint to atomic itinerary confirmation', async () => {
      vi.mocked(prisma.reservation.findUnique).mockResolvedValueOnce({ itineraryId: 'itin-uuid-1' } as never)
      vi.mocked(prisma.reservation.findFirst).mockResolvedValueOnce({
        ...mockReservation, folio: 'RSV-20260530-AAABBB', status: 'confirmed',
      } as never)
      vi.mocked(confirmItineraryDesign).mockResolvedValue({ id: 'itin-uuid-1' } as never)

      const result = await confirmReservation('res-uuid-1', 'user-admin', null)

      expect(confirmItineraryDesign).toHaveBeenCalledWith('itin-uuid-1', 'user-admin', null)
      expect(prisma.reservation.update).not.toHaveBeenCalled()
      expect(result.folio).toBe('RSV-20260530-AAABBB')
    })

    it('propagates an atomic confirmation rejection without partial updates', async () => {
      vi.mocked(prisma.reservation.findUnique).mockResolvedValueOnce({ itineraryId: 'itin-uuid-1' } as never)
      vi.mocked(confirmItineraryDesign).mockRejectedValue(Object.assign(new Error('Cotización no aprobada'), { statusCode: 409 }))

      await expect(confirmReservation('res-uuid-1', 'user-admin', null))
        .rejects.toMatchObject({ statusCode: 409 })
      expect(prisma.reservation.update).not.toHaveBeenCalled()
    })
  })

  describe('updateReservation', () => {
    const editableReservation = {
      id: 'res-uuid-1',
      itineraryId: 'itinerary-1',
      itinerary: {
        rateGroupId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        _count: { reservations: 1 },
        passengers: [
          { id: '11111111-1111-4111-8111-111111111111', passengerId: null, name: 'Juan Garcia', phone: null, email: 'juan@empresa-demo.com' },
          { id: '22222222-2222-4222-8222-222222222222', passengerId: null, name: 'Ana Garcia', phone: '6561234567', email: null },
        ],
      },
      stops: [{ id: 'pickup-stop' }, { id: 'dropoff-stop' }],
      clientId: null,
      passengerName: 'Juan Garcia',
      passengerEmail: 'juan@empresa-demo.com',
      passengerPhone: null,
      status: 'pending',
      operationalStatus: null,
      scheduledAt: new Date('2026-08-01T15:00:00.000Z'),
      scheduledEndAt: null,
      isMultiDay: false,
      category: 'local',
      dispositionHours: null,
      pickup: 'Origen anterior',
      dropoff: 'Destino anterior',
    }

    it('validates editable design fields and rejects duplicate passenger assignments', () => {
      expect(updateReservationSchema.safeParse({
        requestedVehicleClass: 'van_s',
        itineraryPassengerIds: [
          '11111111-1111-4111-8111-111111111111',
          '11111111-1111-4111-8111-111111111111',
        ],
      }).success).toBe(false)
    })

    it.each(['pending', 'confirmed'])('allows editing a %s reservation', async status => {
      vi.mocked(prisma.reservation.findUnique).mockResolvedValue({
        ...editableReservation,
        status,
      } as never)
      vi.mocked(prisma.reservation.update).mockResolvedValue(mockReservation as never)

      await updateReservation('res-uuid-1', { passengerName: 'Nombre actualizado' }, 'user-admin', null)

      expect(prisma.reservation.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ passengerName: 'Nombre actualizado' }),
        }),
      )
      expect(emitToOps).toHaveBeenCalledWith(
        'reservation:updated',
        expect.objectContaining({ id: 'res-uuid-1', fields: ['passengerName'] }),
      )
    })

    it.each(['assigned', 'in_progress', 'completed', 'cancelled', 'no_show'])(
      'rejects editing a %s reservation',
      async status => {
        vi.mocked(prisma.reservation.findUnique).mockResolvedValue({
          ...editableReservation,
          status,
        } as never)

        await expect(updateReservation(
          'res-uuid-1',
          { passengerName: 'Nombre actualizado' },
          'user-admin',
          null,
        )).rejects.toMatchObject({ statusCode: 422 })

        expect(prisma.reservation.update).not.toHaveBeenCalled()
      },
    )

    it('clears nullable fields and invalidates coordinates when addresses change', async () => {
      vi.mocked(prisma.reservation.findUnique).mockResolvedValue(editableReservation as never)
      vi.mocked(prisma.reservation.update).mockResolvedValue(mockReservation as never)

      await updateReservation('res-uuid-1', {
        passengerPhone: null,
        passengerEmail: null,
        clientId: null,
        category: null,
        notes: null,
        internalNotes: null,
        pickup: 'Nuevo origen',
        dropoff: 'Nuevo destino',
      }, 'user-admin', null)

      expect(prisma.reservation.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            passengerPhone: null,
            passengerEmail: null,
            clientId: null,
            category: null,
            notes: null,
            internalNotes: null,
            pickup: 'Nuevo origen',
            pickupLat: null,
            pickupLng: null,
            dropoff: 'Nuevo destino',
            dropoffLat: null,
            dropoffLng: null,
          }),
        }),
      )
    })

    it('updates the requested vehicle class and the concrete passengers of the tramo', async () => {
      vi.mocked(prisma.reservation.findUnique).mockResolvedValue(editableReservation as never)
      vi.mocked(prisma.reservation.update).mockResolvedValue(mockReservation as never)

      await updateReservation('res-uuid-1', {
        requestedVehicleClass: 'van_s',
        itineraryPassengerIds: [
          '11111111-1111-4111-8111-111111111111',
          '22222222-2222-4222-8222-222222222222',
        ],
      }, 'user-admin', null)

      expect(prisma.reservation.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({
          requestedVehicleClass: 'van_s',
          passengerName: 'Juan Garcia',
          passengers: 2,
          passengerAssignments: {
            deleteMany: {},
            createMany: {
              data: [
                expect.objectContaining({ itineraryPassengerId: '11111111-1111-4111-8111-111111111111' }),
                expect.objectContaining({ itineraryPassengerId: '22222222-2222-4222-8222-222222222222' }),
              ],
            },
          },
        }),
      }))
    })

    it('updates the CORP for the whole itinerary', async () => {
      const newRateGroupId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
      vi.mocked(prisma.reservation.findUnique).mockResolvedValue(editableReservation as never)
      vi.mocked(prisma.rateGroup.findUnique).mockResolvedValue({ systemKey: null } as never)
      vi.mocked(prisma.reservation.update).mockResolvedValue(mockReservation as never)
      vi.mocked(prisma.itinerary.update).mockResolvedValue({} as never)

      await updateReservation('res-uuid-1', { rateGroupId: newRateGroupId }, 'user-admin', null)

      expect(prisma.rateGroup.findUnique).toHaveBeenCalledWith({
        where: { id: newRateGroupId },
        select: { systemKey: true },
      })
      expect(prisma.itinerary.update).toHaveBeenCalledWith({
        where: { id: 'itinerary-1' },
        data: { rateGroupId: newRateGroupId },
      })
    })

    it('rejects a system tariff when editing the CORP', async () => {
      vi.mocked(prisma.reservation.findUnique).mockResolvedValue(editableReservation as never)
      vi.mocked(prisma.rateGroup.findUnique).mockResolvedValue({ systemKey: 'STANDARD_PUBLIC' } as never)

      await expect(updateReservation('res-uuid-1', {
        rateGroupId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      }, 'user-admin', null)).rejects.toMatchObject({ statusCode: 422 })

      expect(prisma.reservation.update).not.toHaveBeenCalled()
      expect(prisma.itinerary.update).not.toHaveBeenCalled()
    })

    it('rejects passengers that do not belong to the itinerary', async () => {
      vi.mocked(prisma.reservation.findUnique).mockResolvedValue(editableReservation as never)

      await expect(updateReservation('res-uuid-1', {
        itineraryPassengerIds: ['33333333-3333-4333-8333-333333333333'],
      }, 'user-admin', null)).rejects.toMatchObject({ statusCode: 422 })

      expect(prisma.reservation.update).not.toHaveBeenCalled()
    })

    it('keeps a single-tramo itinerary header in sync when its client changes', async () => {
      vi.mocked(prisma.reservation.findUnique).mockResolvedValue(editableReservation as never)
      vi.mocked(prisma.client.findUnique).mockResolvedValue({
        vatRate: 'reduced_8', contractType: 'service_included', tipAllowed: false,
        name: 'Cliente Corporativo', commercialName: 'Cliente Comercial',
        email: 'contacto@cliente.test', phone: '6560000000', rateGroupId: 'rate-group-1',
      } as never)
      vi.mocked(prisma.reservation.update).mockResolvedValue({
        ...mockReservation, clientId: 'client-1',
      } as never)
      vi.mocked(prisma.itinerary.update).mockResolvedValue({} as never)

      await updateReservation('res-uuid-1', { clientId: 'client-1' }, 'user-admin', null)

      expect(prisma.itinerary.update).toHaveBeenCalledWith({
        where: { id: 'itinerary-1' },
        data: expect.objectContaining({
          clientId: 'client-1',
          customerCompany: 'Cliente Comercial',
          rateGroupId: 'rate-group-1',
        }),
      })
    })

    it('rejects changing the client on only one tramo of a multi-tramo service', async () => {
      vi.mocked(prisma.reservation.findUnique).mockResolvedValue({
        ...editableReservation,
        itinerary: { _count: { reservations: 2 } },
      } as never)
      vi.mocked(prisma.client.findUnique).mockResolvedValue({
        vatRate: 'standard_16', contractType: 'without_service', tipAllowed: true,
        name: 'Cliente Corporativo', commercialName: null,
        email: null, phone: null, rateGroupId: 'rate-group-1',
      } as never)

      await expect(updateReservation('res-uuid-1', { clientId: 'client-1' }, 'user-admin', null))
        .rejects.toMatchObject({ statusCode: 422 })
      expect(prisma.reservation.update).not.toHaveBeenCalled()
      expect(prisma.itinerary.update).not.toHaveBeenCalled()
    })

    it('validates multi-day and disposition dependencies against the final state', async () => {
      vi.mocked(prisma.reservation.findUnique).mockResolvedValue(editableReservation as never)

      await expect(updateReservation(
        'res-uuid-1',
        { isMultiDay: true },
        'user-admin',
        null,
      )).rejects.toMatchObject({ statusCode: 422 })

      await expect(updateReservation(
        'res-uuid-1',
        { category: 'disposicion' },
        'user-admin',
        null,
      )).rejects.toMatchObject({ statusCode: 422 })
    })
  })

  describe('cancelReservation', () => {
    it('cancels a pending reservation and emits to ops', async () => {
      vi.mocked(prisma.reservation.findUnique).mockResolvedValue({
        ...mockReservation, status: 'pending', driverId: null,
      } as never)
      vi.mocked(prisma.reservation.update).mockResolvedValue({
        ...mockReservation, status: 'cancelled',
      } as never)

      await cancelReservation('res-uuid-1', 'Solicitado por cliente', 'user-admin', null)

      expect(prisma.reservation.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ status: 'cancelled', cancellationReason: 'Solicitado por cliente' }),
        }),
      )
      expect(emitToOps).toHaveBeenCalledWith('reservation:status_changed', expect.objectContaining({ to: 'cancelled' }))
      expect(emitToPassenger).toHaveBeenCalledWith(
        'res-uuid-1',
        'trip:status_changed',
        expect.objectContaining({ status: 'cancelled', reason: 'Solicitado por cliente' }),
      )
    })

    it('throws 404 when reservation does not exist', async () => {
      vi.mocked(prisma.reservation.findUnique).mockResolvedValue(null)
      await expect(cancelReservation('no-existe', 'razón', 'user-admin', null))
        .rejects.toMatchObject({ statusCode: 404 })
    })
  })

  describe('assignReservation', () => {
    it('rejects a vehicle with an active patrimonial intervention', async () => {
      vi.mocked(prisma.reservation.findUnique).mockResolvedValue({
        ...mockReservation,
        status: 'confirmed',
      } as never)
      vi.mocked(prisma.driver.findUnique).mockResolvedValue({
        id: '4b4d5a68-069d-438c-9a62-79034d3fc3b0',
        status: 'available',
      } as never)
      vi.mocked(prisma.vehicle.findUnique).mockResolvedValue({
        status: 'maintenance',
        patrimonialRecords: [{ id: 'patrimonial-1' }],
      } as never)

      await expect(assignReservation('res-uuid-1', {
        driverId: '4b4d5a68-069d-438c-9a62-79034d3fc3b0',
        vehicleId: '4f416e5e-2669-4a17-b369-2244286efc95',
      }, 'user-admin', null)).rejects.toMatchObject({ statusCode: 409 })

      expect(prisma.reservation.update).not.toHaveBeenCalled()
    })

    const driverId = '4b4d5a68-069d-438c-9a62-79034d3fc3b0'
    const vehicleId = '4f416e5e-2669-4a17-b369-2244286efc95'

    function stubHappyPathAssignment() {
      vi.mocked(prisma.reservation.findUnique).mockResolvedValue({
        ...mockReservation,
        status: 'confirmed',
        driverId: null,
        vehicleId: null,
      } as never)
      vi.mocked(prisma.driver.findUnique).mockResolvedValue({
        id: driverId, name: 'Carlos Ruiz', status: 'available',
      } as never)
      vi.mocked(prisma.vehicle.findUnique).mockResolvedValue({
        status: 'available', plate: 'ABC-123', patrimonialRecords: [],
      } as never)
      vi.mocked(prisma.vehicle.update).mockResolvedValue({} as never)
      vi.mocked(prisma.driver.updateMany).mockResolvedValue({ count: 1 } as never)
      vi.mocked(prisma.vehicle.updateMany).mockResolvedValue({ count: 1 } as never)
      vi.mocked(prisma.patrimonialRecord.findFirst).mockResolvedValue(null)
      vi.mocked(prisma.reservation.update).mockResolvedValue({
        ...mockReservation, status: 'assigned', operationalStatus: 'assigned', driverId, vehicleId,
      } as never)
      vi.mocked(prisma.user.findFirst).mockResolvedValue(null)
    }

    it('rejects an otherwise available vehicle when its patrimonial window overlaps', async () => {
      stubHappyPathAssignment()
      vi.mocked(prisma.patrimonialRecord.findFirst).mockResolvedValue({
        id: 'patrimonial-1', type: 'mechanical_review', destination: 'Taller Central',
        availabilityMode: 'scheduled_window', startedAt: mockReservation.scheduledAt,
        estimatedEndAt: new Date(mockReservation.scheduledAt.getTime() + 3_600_000),
      } as never)

      await expect(assignReservation('res-uuid-1', { driverId, vehicleId }, 'user-admin', null))
        .rejects.toMatchObject({ statusCode: 409 })
      expect(prisma.reservation.update).not.toHaveBeenCalled()
    })

    it('rejects a driver whose patrimonial pickup overlaps the trip', async () => {
      stubHappyPathAssignment()
      vi.mocked(prisma.patrimonialRecord.findMany).mockResolvedValue([{
        id: 'patrimonial-1', type: 'mechanical_review', destination: 'Taller Central',
        availabilityMode: 'scheduled_window',
        startedAt: new Date(mockReservation.scheduledAt.getTime() - 3_600_000),
        estimatedEndAt: mockReservation.scheduledAt,
        dropoffDriverId: null, dropoffDurationMinutes: 75,
        pickupDriverId: driverId, pickupDurationMinutes: 75,
      }] as never)

      await expect(assignReservation('res-uuid-1', { driverId, vehicleId }, 'user-admin', null))
        .rejects.toMatchObject({ statusCode: 409 })
      expect(prisma.reservation.update).not.toHaveBeenCalled()
    })

    it('does not block assignment and surfaces a warning when the driver already has an overlapping trip', async () => {
      stubHappyPathAssignment()
      vi.mocked(prisma.reservation.findMany).mockResolvedValue([{
        id: 'res-uuid-2',
        folio: 'DIV-20260530-CCCDDD',
        scheduledAt: mockReservation.scheduledAt,
        driverId,
        vehicleId: null,
      }] as never)

      const result = await assignReservation('res-uuid-1', { driverId, vehicleId }, 'user-admin', null)

      expect(result.warnings).toEqual([
        expect.stringContaining('DIV-20260530-CCCDDD'),
      ])
      expect(prisma.reservation.update).toHaveBeenCalled()
    })

    it('returns no warnings when there is no scheduling conflict', async () => {
      stubHappyPathAssignment()
      vi.mocked(prisma.reservation.findMany).mockResolvedValue([] as never)

      const result = await assignReservation('res-uuid-1', { driverId, vehicleId }, 'user-admin', null)

      expect(result.warnings).toEqual([])
    })

    it('resets driver confirmation when the driver changes', async () => {
      stubHappyPathAssignment()
      const previousDriverId = 'dd220ac8-67a8-4e78-909e-7c22e4531f01'
      const confirmedAt = new Date('2026-08-25T12:00:00.000Z')
      vi.mocked(prisma.reservation.findUnique).mockResolvedValue({
        ...mockReservation,
        status: 'assigned',
        operationalStatus: 'assigned',
        driverId: previousDriverId,
        vehicleId,
        driverConfirmedAt: confirmedAt,
        driver: { name: 'Chofer anterior' },
        vehicle: { plate: 'ABC-123' },
      } as never)
      vi.mocked(prisma.reservation.findMany).mockResolvedValue([] as never)

      await assignReservation('res-uuid-1', { driverId, vehicleId }, 'user-admin', null)

      expect(prisma.reservation.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ driverId, vehicleId, driverConfirmedAt: null }),
      }))
    })

    it('keeps driver confirmation when only the vehicle changes', async () => {
      stubHappyPathAssignment()
      const previousVehicleId = 'b2dd23d1-2483-4f2f-9300-5213624e61e4'
      const confirmedAt = new Date('2026-08-25T12:00:00.000Z')
      vi.mocked(prisma.reservation.findUnique).mockResolvedValue({
        ...mockReservation,
        status: 'assigned',
        operationalStatus: 'assigned',
        driverId,
        vehicleId: previousVehicleId,
        driverConfirmedAt: confirmedAt,
        driver: { name: 'Carlos Ruiz' },
        vehicle: { plate: 'OLD-123' },
      } as never)
      vi.mocked(prisma.reservation.findMany).mockResolvedValue([] as never)

      await assignReservation('res-uuid-1', { driverId, vehicleId }, 'user-admin', null)

      const update = vi.mocked(prisma.reservation.update).mock.calls.at(-1)?.[0]
      expect(update?.data).toMatchObject({ driverId, vehicleId })
      expect(update?.data).not.toHaveProperty('driverConfirmedAt')
    })

    it('rejects with 409 when a concurrent request already claimed the driver (race condition)', async () => {
      stubHappyPathAssignment()
      vi.mocked(prisma.reservation.findMany).mockResolvedValue([] as never)
      // Simulates a concurrent transaction having already flipped the driver away
      // from 'available' between our pre-check findUnique and this commit.
      vi.mocked(prisma.driver.updateMany).mockResolvedValue({ count: 0 } as never)

      await expect(assignReservation('res-uuid-1', { driverId, vehicleId }, 'user-admin', null))
        .rejects.toMatchObject({ statusCode: 409 })
    })

    it('rejects with 409 when a concurrent request already claimed the vehicle (race condition)', async () => {
      stubHappyPathAssignment()
      vi.mocked(prisma.reservation.findMany).mockResolvedValue([] as never)
      vi.mocked(prisma.vehicle.updateMany).mockResolvedValue({ count: 0 } as never)

      await expect(assignReservation('res-uuid-1', { driverId, vehicleId }, 'user-admin', null))
        .rejects.toMatchObject({ statusCode: 409 })
    })
  })

  describe('createReservation', () => {
    it('does not attach public-request email delivery to an operational reservation', async () => {
      vi.mocked(prisma.reservation.create).mockResolvedValue(mockReservation as never)

      await createReservation({
        passengerName: 'Juan Garcia',
        passengerPhone: '6561234567',
        passengerEmail: 'juan@example.com',
        pickup: 'Hotel Camino Real',
        dropoff: 'Puente Cordova',
        scheduledAt: mockReservation.scheduledAt.toISOString(),
        passengers: 2,
        luggage: 1,
        notes: 'Silla infantil',
        channel: 'web',
      }, null, null, 'public')

      expect(prisma.reservationEmailDelivery.create).not.toHaveBeenCalled()
    })

    it('does not queue an operational email for an OPS booking', async () => {
      vi.mocked(prisma.reservation.create).mockResolvedValue(mockReservation as never)

      await createReservation({
        passengerName: 'Juan Garcia',
        pickup: 'Hotel Camino Real',
        dropoff: 'Puente Cordova',
        scheduledAt: mockReservation.scheduledAt.toISOString(),
        passengers: 1,
        luggage: 0,
        channel: 'web',
      }, 'user-admin', null, 'ops')

      expect(prisma.reservationEmailDelivery.create).not.toHaveBeenCalled()
    })

    it('rejects a passengerId that does not exist', async () => {
      vi.mocked(prisma.passenger.findUnique).mockResolvedValue(null)

      await expect(createReservation({
        passengerId: 'missing-passenger',
        passengerName: 'Tony Stark',
        pickup: 'Hotel Camino Real',
        dropoff: 'Puente Cordova',
        scheduledAt: new Date().toISOString(),
        passengers: 1,
        luggage: 0,
        channel: 'phone',
      }, 'user-admin', null)).rejects.toMatchObject({ statusCode: 404 })

      expect(prisma.reservation.create).not.toHaveBeenCalled()
    })

    it('links the reservation to an existing passenger', async () => {
      vi.mocked(prisma.passenger.findUnique).mockResolvedValue({ id: 'passenger-1' } as never)
      vi.mocked(prisma.reservation.create).mockResolvedValue({
        ...mockReservation, id: 'res-uuid-3', passengerId: 'passenger-1',
      } as never)

      await createReservation({
        passengerId: 'passenger-1',
        passengerName: 'Tony Stark',
        pickup: 'Hotel Camino Real',
        dropoff: 'Puente Cordova',
        scheduledAt: new Date().toISOString(),
        passengers: 1,
        luggage: 0,
        channel: 'phone',
      }, 'user-admin', null)

      expect(prisma.reservation.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ passengerId: 'passenger-1' }) }),
      )
    })
  })

  describe('completeReservation', () => {
    const closable = {
      status: 'completed', operationalStatus: 'completed',
      paymentType: 'cxc', service: null, client: { creditDays: 15 },
    }

    it('marks a direct-payment trip as paid immediately, with no scheduled collection', async () => {
      vi.mocked(prisma.reservation.findUnique).mockResolvedValue({
        ...closable, paymentType: 'direct', client: null,
      } as never)

      await completeReservation('res-uuid-1', {
        fare: 500, tip: 50, paymentMethod: 'cash',
      }, 'user-admin', null)

      expect(prisma.service.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            paidAt: expect.any(Date),
            scheduledCollectionAt: null,
          }),
        }),
      )
    })

    it('schedules a CxC collection date based on the client credit days, leaving paidAt null', async () => {
      vi.mocked(prisma.reservation.findUnique).mockResolvedValue(closable as never)

      const before = Date.now()
      await completeReservation('res-uuid-1', {
        fare: 500, tip: 0, paymentMethod: 'credit',
      }, 'user-admin', null)

      expect(prisma.service.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ paidAt: null }),
        }),
      )
      const call = vi.mocked(prisma.service.create).mock.calls[0]![0] as { data: { scheduledCollectionAt: Date } }
      const expectedMs = before + 15 * 86_400_000
      expect(call.data.scheduledCollectionAt.getTime()).toBeGreaterThanOrEqual(expectedMs - 5000)
      expect(call.data.scheduledCollectionAt.getTime()).toBeLessThanOrEqual(expectedMs + 5000)
    })

    it('does not create a collection date for a zero-value courtesy close', async () => {
      vi.mocked(prisma.reservation.findUnique).mockResolvedValue({
        ...closable, paymentType: 'courtesy', client: { creditDays: 15 },
      } as never)

      await completeReservation('res-uuid-1', {
        fare: 0, tip: 0, paymentMethod: 'credit',
      }, 'user-admin', null)

      expect(prisma.service.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ paidAt: null, scheduledCollectionAt: null }),
      }))
    })

    it('rejects closing a reservation that is not operationally completed', async () => {
      vi.mocked(prisma.reservation.findUnique).mockResolvedValue({
        ...closable, operationalStatus: 'in_progress',
      } as never)

      await expect(completeReservation('res-uuid-1', {
        fare: 500, tip: 0, paymentMethod: 'cash',
      }, 'user-admin', null)).rejects.toMatchObject({ statusCode: 422 })
    })

    it('rejects closing a reservation that already has a financial close', async () => {
      vi.mocked(prisma.reservation.findUnique).mockResolvedValue({
        ...closable, service: { id: 'service-1' },
      } as never)

      await expect(completeReservation('res-uuid-1', {
        fare: 500, tip: 0, paymentMethod: 'cash',
      }, 'user-admin', null)).rejects.toMatchObject({ statusCode: 409 })
    })

    it('snapshots presupuesto and WT cost accumulated at close time — includes marks from a session already closed', async () => {
      vi.mocked(prisma.reservation.findUnique).mockResolvedValue({
        ...closable,
        budgetAmount: new Prisma.Decimal(1000),
        category: 'local',
        client: { creditDays: 15, rateGroupId: 'rg-1' },
        vehicle: { capacity: 4 },
      } as never)
      // Total accumulated across the whole lifetime, not just a currently open
      // session — this is the exact gap getTotalWaitingMarksCount closes.
      vi.mocked(prisma.reservationEvent.count).mockResolvedValue(2 as never)
      vi.mocked(prisma.tariffRate.findFirst).mockResolvedValue({ amount: new Prisma.Decimal(100) } as never)

      await completeReservation('res-uuid-1', { fare: 1200, tip: 0, paymentMethod: 'cash' }, 'user-admin', null)

      expect(prisma.reservationEvent.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            type: 'financial_closed',
            metadata: expect.objectContaining({
              budgetAmountAtClose: '1000',
              waitingCostAtClose: '200',
              waitingMarksAtClose: 2,
            }),
          }),
        }),
      )
    })
  })

  describe('markServiceCollected', () => {
    it('marks the service as paid and emits realtime updates', async () => {
      vi.mocked(prisma.service.findUnique).mockResolvedValue({
        id: 'service-1', paidAt: null, reservation: { paymentType: 'direct' },
        _count: { passengerAllocations: 2 },
      } as never)
      vi.mocked(prisma.service.update).mockResolvedValue({} as never)

      await markServiceCollected('res-uuid-1', 'user-admin', null)

      expect(prisma.service.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ paidAt: expect.any(Date) }) }),
      )
      expect(emitToOps).toHaveBeenCalledWith('reservation:payment_collected', expect.objectContaining({ id: 'res-uuid-1' }))
    })

    it('requires CxC passenger charges to be paid from their invoice', async () => {
      vi.mocked(prisma.service.findUnique).mockResolvedValue({
        id: 'service-1', paidAt: null, reservation: { paymentType: 'cxc' },
        _count: { passengerAllocations: 2 },
      } as never)

      await expect(markServiceCollected('res-uuid-1', 'user-admin', null))
        .rejects.toMatchObject({ statusCode: 409 })
      expect(prisma.service.update).not.toHaveBeenCalled()
    })

    it('rejects marking collected when no financial close exists', async () => {
      vi.mocked(prisma.service.findUnique).mockResolvedValue(null)

      await expect(markServiceCollected('res-uuid-1', 'user-admin', null))
        .rejects.toMatchObject({ statusCode: 404 })
    })

    it('rejects marking collected when it was already paid', async () => {
      vi.mocked(prisma.service.findUnique).mockResolvedValue({ id: 'service-1', paidAt: new Date() } as never)

      await expect(markServiceCollected('res-uuid-1', 'user-admin', null))
        .rejects.toMatchObject({ statusCode: 409 })
    })
  })

  describe('getReservation', () => {
    it('suggests no fare when the tramo has no budgetAmount captured', async () => {
      vi.mocked(prisma.reservation.findFirst).mockResolvedValue({
        ...mockReservation,
        operationalStatus: 'completed',
        budgetAmount: null,
        category: 'local',
        client: { creditDays: 15, rateGroupId: 'rg-1' },
        vehicle: { capacity: 4 },
      } as never)
      vi.mocked(prisma.reservationEvent.count).mockResolvedValue(0 as never)

      const result = await getReservation('res-uuid-1')

      expect(result.suggestedFare).toBeNull()
    })

    it('suggests presupuesto + accumulated WT cost as the default fare', async () => {
      vi.mocked(prisma.reservation.findFirst).mockResolvedValue({
        ...mockReservation,
        operationalStatus: 'completed',
        budgetAmount: new Prisma.Decimal(1000),
        category: 'local',
        client: { creditDays: 15, rateGroupId: 'rg-1' },
        vehicle: { capacity: 4 },
      } as never)
      vi.mocked(prisma.reservationEvent.count).mockResolvedValue(2 as never)
      vi.mocked(prisma.tariffRate.findFirst).mockResolvedValue({ amount: new Prisma.Decimal(100) } as never)

      const result = await getReservation('res-uuid-1')

      expect(result.waitingTimeTotalMarksCount).toBe(2)
      expect(result.suggestedFare?.toString()).toBe('1200')
    })
  })
})
