import { describe, expect, it, vi } from 'vitest'

vi.mock('@divoc/db', () => {
  class Decimal {
    value: number
    constructor(value: number | string | Decimal) { this.value = value instanceof Decimal ? value.value : Number(value) }
    add(value: number | string | Decimal) { return new Decimal(this.value + Number(value instanceof Decimal ? value.value : value)) }
    sub(value: number | string | Decimal) { return new Decimal(this.value - Number(value instanceof Decimal ? value.value : value)) }
    equals(value: number | string | Decimal) { return this.value === Number(value instanceof Decimal ? value.value : value) }
    toFixed(digits: number) { return this.value.toFixed(digits) }
    toString() { return String(this.value) }
  }
  return {
    prisma: { passengerServiceAllocation: { findMany: vi.fn() } },
    Prisma: { Decimal, TransactionIsolationLevel: { Serializable: 'Serializable' } },
  }
})

import { Prisma, prisma } from '@divoc/db'
import { createInitialPassengerAllocations, listSegmentBillingAvailability } from './passenger-billing.service'

describe('passenger billing allocations', () => {
  it('splits every financial component equally and assigns the cent remainder deterministically', async () => {
    const create = vi.fn().mockResolvedValue({})
    const tx = {
      reservation: {
        findUniqueOrThrow: vi.fn().mockResolvedValue({
          id: 'reservation-1', passengerId: null, passengerName: 'Snapshot',
          passengerAssignments: ['Ana', 'Beto', 'Carla'].map((name, index) => ({
            itineraryPassenger: { id: `manifest-${index + 1}`, passengerId: `passenger-${index + 1}`, name },
          })),
        }),
      },
      passengerServiceAllocation: { create },
    }
    const money = (value: number) => new Prisma.Decimal(value)

    await createInitialPassengerAllocations(tx as never, {
      id: 'service-1', quoteSubtotal: money(100), waitingAmount: money(0), adjustmentAmount: money(0),
      fare: money(100), tip: money(0), baseAmount: money(100), serviceAmount: money(0),
      nightAmount: money(0), taxBase: money(100), vatAmount: money(16), total: money(116),
    }, 'reservation-1', 'user-1')

    expect(create).toHaveBeenCalledTimes(3)
    const totals = create.mock.calls.map(call => Number(call[0].data.charges.create.total.toString()))
    expect(totals).toEqual([38.67, 38.67, 38.66])
    expect(totals.reduce((sum, value) => sum + value, 0)).toBe(116)
    expect(create.mock.calls.map(call => call[0].data.subjectKey)).toEqual([
      'itinerary:manifest-1', 'itinerary:manifest-2', 'itinerary:manifest-3',
    ])
  })

  it('uses the registered passenger as stable fallback when no manifest is present', async () => {
    const create = vi.fn().mockResolvedValue({})
    const tx = {
      reservation: { findUniqueOrThrow: vi.fn().mockResolvedValue({
        id: 'reservation-1', passengerId: 'passenger-1', passengerName: 'Ana', passengerAssignments: [],
      }) },
      passengerServiceAllocation: { create },
    }
    const zero = new Prisma.Decimal(0)

    await createInitialPassengerAllocations(tx as never, {
      id: 'service-1', quoteSubtotal: null, waitingAmount: zero, adjustmentAmount: zero,
      fare: zero, tip: zero, baseAmount: zero, serviceAmount: zero,
      nightAmount: zero, taxBase: zero, vatAmount: zero, total: zero,
    }, 'reservation-1', 'user-1')

    expect(create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ subjectKey: 'passenger:passenger-1', passengerName: 'Ana' }),
    }))
  })

  it('marks a tramo unavailable for consolidation when one passenger is already invoiced', async () => {
    const money = (value: number) => new Prisma.Decimal(value)
    const service = {
      paidAt: null,
      reservation: {
        id: 'reservation-1', folio: 'RSV-1', itinerarySequence: 1, scheduledAt: new Date('2026-09-04T12:00:00Z'),
        pickup: 'A', dropoff: 'B', paymentType: 'cxc', clientId: 'client-1', itinerary: { id: 'itin-1', folio: 'ITN-1' },
      },
    }
    const charge = (id: string, activeInvoiceId: string | null) => ({
      id, kind: 'base', quoteSubtotal: money(50), waitingAmount: money(0), adjustmentAmount: money(0), fare: money(50),
      tip: money(0), baseAmount: money(50), serviceAmount: money(0), nightAmount: money(0), taxBase: money(50),
      vatAmount: money(8), total: money(58), activeNoteId: null, activeInvoiceId,
    })
    vi.mocked(prisma.passengerServiceAllocation.findMany).mockResolvedValue([
      { id: 'allocation-1', serviceId: 'service-1', subjectKey: 'p1', passengerName: 'Ana', itineraryPassengerId: null, passengerId: null, service, charges: [charge('charge-1', 'invoice-1')] },
      { id: 'allocation-2', serviceId: 'service-1', subjectKey: 'p2', passengerName: 'Beto', itineraryPassengerId: null, passengerId: null, service, charges: [charge('charge-2', null)] },
    ] as never)

    const [segment] = await listSegmentBillingAvailability('client-1')

    expect(segment).toMatchObject({
      serviceId: 'service-1', total: '116.00', invoicePending: '58.00', invoiceEligible: false,
      notePending: '116.00', noteEligible: true, passengerCount: 2,
    })
  })
})
