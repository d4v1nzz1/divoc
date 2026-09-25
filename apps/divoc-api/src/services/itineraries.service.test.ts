import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@divoc/db', () => {
  class Decimal {
    value: number
    constructor(v: number | string | Decimal) { this.value = v instanceof Decimal ? v.value : Number(v) }
    add(o: number | string | Decimal) { return new Decimal(this.value + (o instanceof Decimal ? o.value : Number(o))) }
    mul(o: number | string | Decimal) { return new Decimal(this.value * (o instanceof Decimal ? o.value : Number(o))) }
    toFixed(n: number) { return this.value.toFixed(n) }
    toString() { return String(this.value) }
  }
  return {
    prisma: {
      itinerary: { findUnique: vi.fn() },
      itineraryPassenger: { findMany: vi.fn() },
      reservation: { findMany: vi.fn(), findUnique: vi.fn() },
      reservationEvent: { findMany: vi.fn(), count: vi.fn() },
      tariffRate: { findFirst: vi.fn() },
      serviceNote: { findFirst: vi.fn(), findMany: vi.fn() },
      passengerServiceAllocation: { findMany: vi.fn() },
      serviceQuote: { findFirst: vi.fn() },
      mergeOperation: { findFirst: vi.fn() },
      $transaction: vi.fn(),
    },
    Prisma: { Decimal },
  }
})

vi.mock('../realtime/socket', () => ({ emitToOps: vi.fn(), emitDashboardUpdate: vi.fn() }))
vi.mock('./service-quotes.service', () => ({
  getLatestQuoteForItinerary: vi.fn().mockResolvedValue(null),
  currentQuoteHasUnpublishedChanges: vi.fn().mockResolvedValue(false),
  acceptServiceQuoteManually: vi.fn(),
  publishServiceQuote: vi.fn(),
}))

import { Prisma, prisma } from '@divoc/db'
import { emitToOps } from '../realtime/socket'
import { acceptServiceQuoteManually, publishServiceQuote } from './service-quotes.service'
import { confirmItineraryDesign, getItinerary, getItineraryForReservation, updateItineraryManifest } from './itineraries.service'

function row(overrides: Record<string, unknown> = {}) {
  return {
    id: 'res-1', folio: 'DIV-1', itinerarySequence: 1,
    scheduledAt: new Date('2026-07-24T15:00:00.000Z'),
    originalScheduledAt: new Date('2026-09-24T19:45:00Z'), originalScheduleSource: 'captured', actualServiceAt: null,
    status: 'pending', operationalStatus: null,
    pickup: 'A', dropoff: 'B', passengers: 1, luggage: 0,
    budgetAmount: new Prisma.Decimal(500), category: 'local',
    client: { id: 'client-1', rateGroupId: null },
    driver: null,
    vehicle: { id: 'vehicle-1', plate: 'ABC-123', capacity: 4 },
    service: null,
    stops: [],
    mergedInto: null,
    passengerAssignments: [{
      itineraryPassenger: {
        id: 'ip-1', passengerId: null, name: 'Ana', phone: null, email: null, sequence: 1,
      },
    }],
    ...overrides,
  }
}

describe('itineraries.service', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.itinerary.findUnique).mockReset()
    vi.mocked(prisma.reservationEvent.count).mockResolvedValue(0 as never)
    vi.mocked(prisma.tariffRate.findFirst).mockResolvedValue(null as never)
    vi.mocked(prisma.reservationEvent.findMany).mockResolvedValue([] as never)
    vi.mocked(prisma.serviceNote.findFirst).mockResolvedValue(null as never)
    vi.mocked(prisma.serviceNote.findMany).mockResolvedValue([] as never)
    vi.mocked(prisma.passengerServiceAllocation.findMany).mockResolvedValue([] as never)
    vi.mocked(prisma.serviceQuote.findFirst).mockResolvedValue(null as never)
    vi.mocked(prisma.mergeOperation.findFirst).mockResolvedValue(null as never)
    vi.mocked(prisma.itineraryPassenger.findMany).mockResolvedValue([
      { id: 'ip-1', passengerId: null, name: 'Ana', phone: null, email: null, sequence: 1 },
    ] as never)
  })

  describe('getItinerary', () => {
    it('throws 404 when the itinerary does not exist', async () => {
      vi.mocked(prisma.itinerary.findUnique).mockResolvedValue(null as never)
      await expect(getItinerary('missing')).rejects.toMatchObject({ statusCode: 404 })
    })

    it('marks a single-tramo itinerary as not multi-segment', async () => {
      vi.mocked(prisma.itinerary.findUnique).mockResolvedValue(
        { id: 'itin-1', folio: 'ITN-1', createdAt: new Date() } as never,
      )
      vi.mocked(prisma.reservation.findMany).mockResolvedValue([row()] as never)

      const view = await getItinerary('itin-1')

      expect(view.segmentCount).toBe(1)
      expect(view.isMultiSegment).toBe(false)
    })

    it('is not ready for the final receipt while any tramo remains open, and only sums closed ones', async () => {
      vi.mocked(prisma.itinerary.findUnique).mockResolvedValue(
        { id: 'itin-1', folio: 'ITN-1', createdAt: new Date() } as never,
      )
      vi.mocked(prisma.reservation.findMany).mockResolvedValue([
        row({ id: 'res-1', itinerarySequence: 1, status: 'completed',
          service: { fare: new Prisma.Decimal(500), tip: new Prisma.Decimal(0), total: new Prisma.Decimal(500), paidAt: new Date() } }),
        row({ id: 'res-2', itinerarySequence: 2, status: 'assigned', budgetAmount: new Prisma.Decimal(300) }),
        row({ id: 'res-3', itinerarySequence: 3, status: 'pending', budgetAmount: new Prisma.Decimal(200) }),
      ] as never)
      vi.mocked(prisma.reservationEvent.findMany).mockResolvedValue([
        { reservationId: 'res-1', metadata: { waitingCostAtClose: null } },
      ] as never)

      const view = await getItinerary('itin-1')

      expect(view.segmentCount).toBe(3)
      expect(view.closedSegmentCount).toBe(1)
      expect(view.readyForFinalReceipt).toBe(false)
      expect(view.totals.finalAmountAccumulated).toBe('500.00')
      expect(view.nextPendingSegment).toMatchObject({ id: 'res-2', sequence: 2 })
    })

    it('is ready for the final receipt once every tramo has a financial close', async () => {
      vi.mocked(prisma.itinerary.findUnique).mockResolvedValue(
        { id: 'itin-1', folio: 'ITN-1', createdAt: new Date() } as never,
      )
      const closedService = (fare: number) => ({
        fare: new Prisma.Decimal(fare), tip: new Prisma.Decimal(0), total: new Prisma.Decimal(fare), paidAt: new Date(),
      })
      vi.mocked(prisma.reservation.findMany).mockResolvedValue([
        row({ id: 'res-1', itinerarySequence: 1, status: 'completed', service: closedService(500) }),
        row({ id: 'res-2', itinerarySequence: 2, status: 'completed', service: closedService(300) }),
      ] as never)
      vi.mocked(prisma.reservationEvent.findMany).mockResolvedValue([
        { reservationId: 'res-1', metadata: { waitingCostAtClose: null } },
        { reservationId: 'res-2', metadata: { waitingCostAtClose: null } },
      ] as never)

      const view = await getItinerary('itin-1')

      expect(view.readyForFinalReceipt).toBe(true)
      expect(view.closedSegmentCount).toBe(2)
      expect(view.totals.finalAmountAccumulated).toBe('800.00')
      expect(view.nextPendingSegment).toBeNull()
    })

    it('never guesses a budget total when any tramo is missing its presupuesto', async () => {
      vi.mocked(prisma.itinerary.findUnique).mockResolvedValue(
        { id: 'itin-1', folio: 'ITN-1', createdAt: new Date() } as never,
      )
      vi.mocked(prisma.reservation.findMany).mockResolvedValue([
        row({ id: 'res-1', itinerarySequence: 1, budgetAmount: new Prisma.Decimal(500) }),
        row({ id: 'res-2', itinerarySequence: 2, budgetAmount: null }),
      ] as never)

      const view = await getItinerary('itin-1')

      expect(view.totals.budgetTotal).toBeNull()
    })

    it('splits cents deterministically and accumulates each passenger across tramos', async () => {
      const roster = [
        { id: 'ip-1', passengerId: null, name: 'Ana', phone: null, email: null, sequence: 1 },
        { id: 'ip-2', passengerId: null, name: 'Beto', phone: null, email: null, sequence: 2 },
        { id: 'ip-3', passengerId: null, name: 'Caro', phone: null, email: null, sequence: 3 },
      ]
      vi.mocked(prisma.itinerary.findUnique).mockResolvedValue(
        { id: 'itin-1', folio: 'ITN-1', createdAt: new Date() } as never,
      )
      vi.mocked(prisma.itineraryPassenger.findMany).mockResolvedValue(roster as never)
      vi.mocked(prisma.reservation.findMany).mockResolvedValue([
        row({
          passengers: 3,
          budgetAmount: new Prisma.Decimal(1000),
          passengerAssignments: roster.map(itineraryPassenger => ({ itineraryPassenger })),
        }),
      ] as never)

      const view = await getItinerary('itin-1')

      expect(view.segments[0]?.passengerAllocations.map(item => item.budgetAmount))
        .toEqual(['333.34', '333.33', '333.33'])
      expect(view.passengerTotals.map(item => item.budgetTotal))
        .toEqual(['333.34', '333.33', '333.33'])
    })

    it('matches the three-tramo 900 MXN passenger example', async () => {
      const ana = { id: 'ip-1', passengerId: null, name: 'Ana', phone: null, email: null, sequence: 1 }
      const beto = { id: 'ip-2', passengerId: null, name: 'Beto', phone: null, email: null, sequence: 2 }
      vi.mocked(prisma.itinerary.findUnique).mockResolvedValue(
        { id: 'itin-1', folio: 'ITN-1', createdAt: new Date() } as never,
      )
      vi.mocked(prisma.itineraryPassenger.findMany).mockResolvedValue([ana, beto] as never)
      vi.mocked(prisma.reservation.findMany).mockResolvedValue([
        row({ id: 'r1', itinerarySequence: 1, passengers: 2, budgetAmount: new Prisma.Decimal(900),
          passengerAssignments: [ana, beto].map(itineraryPassenger => ({ itineraryPassenger })) }),
        row({ id: 'r2', itinerarySequence: 2, passengers: 1, budgetAmount: new Prisma.Decimal(900),
          passengerAssignments: [{ itineraryPassenger: ana }] }),
        row({ id: 'r3', itinerarySequence: 3, passengers: 2, budgetAmount: new Prisma.Decimal(900),
          passengerAssignments: [ana, beto].map(itineraryPassenger => ({ itineraryPassenger })) }),
      ] as never)

      const view = await getItinerary('itin-1')

      expect(view.passengerTotals.map(item => item.budgetTotal)).toEqual(['1800.00', '900.00'])
    })

    it('excludes cancelled and no-show tramos from passenger budget totals', async () => {
      vi.mocked(prisma.itinerary.findUnique).mockResolvedValue(
        { id: 'itin-1', folio: 'ITN-1', createdAt: new Date() } as never,
      )
      vi.mocked(prisma.reservation.findMany).mockResolvedValue([
        row({ id: 'r1', itinerarySequence: 1, status: 'pending', budgetAmount: new Prisma.Decimal(900) }),
        row({ id: 'r2', itinerarySequence: 2, status: 'cancelled', budgetAmount: new Prisma.Decimal(700) }),
        row({ id: 'r3', itinerarySequence: 3, status: 'no_show', budgetAmount: new Prisma.Decimal(500) }),
      ] as never)

      const view = await getItinerary('itin-1')

      expect(view.totals.budgetTotal).toBe('900.00')
      expect(view.passengerTotals[0]?.budgetTotal).toBe('900.00')
    })

    it('uses Service.total for each passenger final allocation', async () => {
      const ana = { id: 'ip-1', passengerId: null, name: 'Ana', phone: null, email: null, sequence: 1 }
      const beto = { id: 'ip-2', passengerId: null, name: 'Beto', phone: null, email: null, sequence: 2 }
      vi.mocked(prisma.itinerary.findUnique).mockResolvedValue(
        { id: 'itin-1', folio: 'ITN-1', createdAt: new Date() } as never,
      )
      vi.mocked(prisma.itineraryPassenger.findMany).mockResolvedValue([ana, beto] as never)
      vi.mocked(prisma.reservation.findMany).mockResolvedValue([
        row({
          status: 'completed',
          passengers: 2,
          passengerAssignments: [ana, beto].map(itineraryPassenger => ({ itineraryPassenger })),
          service: {
            fare: new Prisma.Decimal(900), tip: new Prisma.Decimal(100),
            total: new Prisma.Decimal(1000), paidAt: new Date(),
          },
        }),
      ] as never)
      vi.mocked(prisma.reservationEvent.findMany).mockResolvedValue([
        { reservationId: 'res-1', metadata: { waitingCostAtClose: null } },
      ] as never)

      const view = await getItinerary('itin-1')

      expect(view.segments[0]?.passengerAllocations.map(item => item.finalAmount)).toEqual(['500.00', '500.00'])
      expect(view.passengerTotals.map(item => item.finalTotal)).toEqual(['500.00', '500.00'])
    })
  })

  describe('getItineraryForReservation', () => {
    it('throws 404 when the reservation does not exist', async () => {
      vi.mocked(prisma.reservation.findUnique).mockResolvedValue(null as never)
      await expect(getItineraryForReservation('missing')).rejects.toMatchObject({ statusCode: 404 })
    })

    it('resolves the parent itinerary from the reservation', async () => {
      vi.mocked(prisma.reservation.findUnique).mockResolvedValue({
        itinerary: { id: 'itin-1', folio: 'ITN-1', createdAt: new Date() },
      } as never)
      vi.mocked(prisma.reservation.findMany).mockResolvedValueOnce([row()] as never)

      const view = await getItineraryForReservation('res-1')

      expect(view.id).toBe('itin-1')
      expect(view.segmentCount).toBe(1)
    })
  })

  describe('updateItineraryManifest', () => {
    it('blocks changes while the latest service Note is issued', async () => {
      vi.mocked(prisma.itinerary.findUnique).mockResolvedValue({
        id: 'itin-1',
        folio: 'ITN-1',
        createdAt: new Date(),
        reservations: [{ id: 'res-1' }],
        serviceNotes: [{ status: 'issued' }],
      } as never)

      await expect(updateItineraryManifest('itin-1', {
        passengers: [{ key: 'p1', name: 'Ana' }],
        segments: [{ reservationId: '00000000-0000-0000-0000-000000000001', passengerKeys: ['p1'] }],
      }, 'user-1', null)).rejects.toMatchObject({ statusCode: 409 })
    })
  })

  describe('confirmItineraryDesign', () => {
    function mockConfirmation(quote: { id: string; status: string } | null, status = 'pending') {
      vi.mocked(prisma.itinerary.findUnique)
        .mockResolvedValueOnce({
          id: 'itin-1', folio: 'ITN-1', designStatus: status === 'pending' ? 'in_design' : 'confirmed',
          reservations: [{ id: 'res-1', folio: 'RSV-202609-000248', status, confirmedAt: null }],
          serviceQuotes: quote ? [quote] : [],
        } as never)
        .mockResolvedValueOnce({ id: 'itin-1', folio: 'ITN-1', designStatus: 'confirmed', createdAt: new Date() } as never)
      vi.mocked(prisma.reservation.findMany).mockResolvedValue([row({ status: 'confirmed' })] as never)
      vi.mocked(publishServiceQuote).mockResolvedValue({ id: 'new-quote', status: 'published' } as never)
      vi.mocked(acceptServiceQuoteManually).mockResolvedValue({ status: 'accepted' } as never)
    }

    it('publishes saved pricing and accepts it before returning a confirmed reservation', async () => {
      mockConfirmation(null)
      const result = await confirmItineraryDesign('itin-1', 'user-1', '127.0.0.1')

      expect(result.designStatus).toBe('confirmed')
      expect(publishServiceQuote).toHaveBeenCalledWith('itin-1', 'user-1', '127.0.0.1')
      expect(acceptServiceQuoteManually).toHaveBeenCalledWith('new-quote', {
        channel: 'other', note: expect.stringContaining('ADMIN/OPS'), acceptedAt: expect.any(String),
      }, 'user-1', '127.0.0.1')
      // Confirmation belongs to the acceptance transaction, never a second write.
      expect(prisma.$transaction).not.toHaveBeenCalled()
    })

    it('accepts an existing publication without replacing its amounts or document', async () => {
      mockConfirmation({ id: 'published-quote', status: 'published' })
      await confirmItineraryDesign('itin-1', 'user-1', null)

      expect(publishServiceQuote).not.toHaveBeenCalled()
      expect(acceptServiceQuoteManually).toHaveBeenCalledWith('published-quote', expect.any(Object), 'user-1', null)
      expect(prisma.$transaction).not.toHaveBeenCalled()
    })

    it('repairs an already confirmed reservation missing a quote without resetting its progress', async () => {
      mockConfirmation(null, 'in_progress')
      await confirmItineraryDesign('itin-1', 'user-1', null)

      expect(publishServiceQuote).toHaveBeenCalledTimes(1)
      expect(acceptServiceQuoteManually).toHaveBeenCalledTimes(1)
      expect(prisma.$transaction).not.toHaveBeenCalled()
    })

    it('does not confirm when financial terms cannot be published', async () => {
      mockConfirmation(null)
      vi.mocked(publishServiceQuote).mockRejectedValueOnce(Object.assign(new Error('Defina la forma de pago'), { statusCode: 422 }))

      await expect(confirmItineraryDesign('itin-1', 'user-1', null)).rejects.toMatchObject({ statusCode: 422 })
      expect(acceptServiceQuoteManually).not.toHaveBeenCalled()
      expect(prisma.$transaction).not.toHaveBeenCalled()
      expect(emitToOps).not.toHaveBeenCalled()
    })

    it('does not bypass a rejected quote acceptance', async () => {
      mockConfirmation({ id: 'quote-1', status: 'published' })
      vi.mocked(acceptServiceQuoteManually).mockRejectedValueOnce(Object.assign(new Error('Cotización no disponible'), { statusCode: 409 }))

      await expect(confirmItineraryDesign('itin-1', 'user-1', null)).rejects.toMatchObject({ statusCode: 409 })
      expect(publishServiceQuote).not.toHaveBeenCalled()
      expect(prisma.$transaction).not.toHaveBeenCalled()
      expect(emitToOps).not.toHaveBeenCalled()
    })

    it('confirms every manual RSV segment in the same transaction without renaming its folio', async () => {
      vi.mocked(prisma.itinerary.findUnique)
        .mockResolvedValueOnce({
          id: 'itin-1', folio: 'ITN-1', designStatus: 'quote_approved',
          reservations: [
            { id: 'res-1', folio: 'RSV-202608-000001', status: 'pending', confirmedAt: null },
            { id: 'res-2', folio: 'RSV-202608-000002', status: 'pending', confirmedAt: null },
          ],
          serviceQuotes: [{ id: 'quote-1', status: 'accepted' }],
        } as never)
        .mockResolvedValueOnce({ id: 'itin-1', folio: 'ITN-1', designStatus: 'confirmed', createdAt: new Date() } as never)
      vi.mocked(prisma.reservation.findMany).mockResolvedValue([
        row({ id: 'res-1', status: 'confirmed' }),
        row({ id: 'res-2', itinerarySequence: 2, status: 'confirmed' }),
      ] as never)
      const updateReservation = vi.fn()
      const updateManyItinerary = vi.fn().mockResolvedValue({ count: 1 })
      vi.mocked(prisma.$transaction).mockImplementation(async (callback: unknown) => (
        (callback as (tx: unknown) => Promise<unknown>)({
          itinerary: { updateMany: updateManyItinerary },
          reservation: { update: updateReservation },
          auditLog: { create: vi.fn() },
        })
      ) as never)

      const result = await confirmItineraryDesign('itin-1', 'user-1', null)

      expect(result.designStatus).toBe('confirmed')
      expect(updateManyItinerary).toHaveBeenCalledWith({
        where: { id: 'itin-1', designStatus: { not: 'confirmed' } }, data: { designStatus: 'confirmed' },
      })
      expect(updateReservation).toHaveBeenCalledTimes(2)
      expect(updateReservation).toHaveBeenNthCalledWith(1, {
        where: { id: 'res-1' },
        data: expect.objectContaining({ status: 'confirmed', confirmedAt: expect.any(Date) }),
      })
      expect(updateReservation).toHaveBeenNthCalledWith(2, {
        where: { id: 'res-2' },
        data: expect.objectContaining({ status: 'confirmed', confirmedAt: expect.any(Date) }),
      })
    })

    it('rejects direct confirmation for a digital SOL because quote approval performs conversion', async () => {
      vi.mocked(prisma.itinerary.findUnique).mockResolvedValueOnce({
        id: 'itin-1', folio: 'ITN-1', designStatus: 'quote_approved',
        reservationRequest: { id: 'request-1', folio: 'SOL-202608-000001', status: 'in_design' },
        reservations: [],
        serviceQuotes: [{ id: 'quote-2', status: 'pending' }],
      } as never)

      await expect(confirmItineraryDesign('itin-1', 'user-1', null)).rejects.toMatchObject({ statusCode: 409 })
      expect(prisma.$transaction).not.toHaveBeenCalled()
    })

    it('is idempotent after the itinerary was already confirmed', async () => {
      vi.mocked(prisma.itinerary.findUnique)
        .mockResolvedValueOnce({
          id: 'itin-1', folio: 'ITN-1', designStatus: 'confirmed',
          reservations: [{ id: 'res-1', folio: 'RSV-202608-000001', status: 'confirmed', confirmedAt: new Date() }],
          serviceQuotes: [{ id: 'quote-1', status: 'accepted' }],
        } as never)
        .mockResolvedValueOnce({ id: 'itin-1', folio: 'ITN-1', designStatus: 'confirmed', createdAt: new Date() } as never)
      vi.mocked(prisma.reservation.findMany).mockResolvedValue([row({ folio: 'RSV-202608-000001', status: 'confirmed' })] as never)

      const result = await confirmItineraryDesign('itin-1', 'user-1', null)

      expect(result.designStatus).toBe('confirmed')
      expect(prisma.$transaction).not.toHaveBeenCalled()
    })

    it('does not emit confirmation when the transaction rolls back', async () => {
      vi.mocked(prisma.itinerary.findUnique).mockResolvedValueOnce({
        id: 'itin-1', folio: 'ITN-1', designStatus: 'quote_approved',
        reservations: [{ id: 'res-1', folio: 'RSV-202608-000001', status: 'pending', confirmedAt: null }],
        serviceQuotes: [{ id: 'quote-1', status: 'accepted' }],
      } as never)
      vi.mocked(prisma.$transaction).mockRejectedValueOnce(new Error('folio collision'))

      await expect(confirmItineraryDesign('itin-1', 'user-1', null)).rejects.toThrow('folio collision')
      expect(emitToOps).not.toHaveBeenCalled()
    })
  })
})
