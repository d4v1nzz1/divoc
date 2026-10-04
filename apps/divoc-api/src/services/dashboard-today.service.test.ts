import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@divoc/db', () => {
  class Decimal {
    value: number
    constructor(v: number | Decimal) { this.value = v instanceof Decimal ? v.value : Number(v) }
    add(o: number | Decimal) { return new Decimal(this.value + (o instanceof Decimal ? o.value : Number(o))) }
    sub(o: number | Decimal) { return new Decimal(this.value - (o instanceof Decimal ? o.value : Number(o))) }
    mul(o: number | Decimal) { return new Decimal(this.value * (o instanceof Decimal ? o.value : Number(o))) }
    div(o: number | Decimal) { return new Decimal(this.value / (o instanceof Decimal ? o.value : Number(o))) }
    comparedTo(o: number | Decimal) { return this.value - (o instanceof Decimal ? o.value : Number(o)) }
    lte(o: number | Decimal) { return this.comparedTo(o) <= 0 }
    toFixed(n: number) { return this.value.toFixed(n) }
    toString() { return String(this.value) }
  }
  return {
    prisma: {
      reservation: { findMany: vi.fn(), count: vi.fn() },
      tariffRate: { findMany: vi.fn() },
      vehicle: { count: vi.fn() },
      invoice: { findMany: vi.fn() },
      operationalNote: { findMany: vi.fn() },
      service: { findMany: vi.fn() },
    },
    Prisma: { Decimal },
  }
})

import { prisma, Prisma } from '@divoc/db'
import { getTodaySummary } from './dashboard-today.service'

describe('dashboard-today.service — upcomingCollections', () => {
  beforeEach(() => {
    vi.useRealTimers()
    vi.clearAllMocks()
    vi.mocked(prisma.reservation.findMany).mockResolvedValue([])
    vi.mocked(prisma.tariffRate.findMany).mockResolvedValue([])
    vi.mocked(prisma.reservation.count).mockResolvedValue(0)
    vi.mocked(prisma.vehicle.count).mockResolvedValue(0)
    vi.mocked(prisma.invoice.findMany).mockResolvedValue([])
    vi.mocked(prisma.operationalNote.findMany).mockResolvedValue([])
  })

  it('lists scheduled CxC services awaiting collection, mapped by folio/client/total', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-10-04T18:00:00Z'))
    const scheduledAt = new Date('2026-08-01T00:00:00.000Z')
    vi.mocked(prisma.service.findMany).mockResolvedValue([
      {
        id: 'service-1',
        invoice: null, passengerAllocations: [],
        total: new Prisma.Decimal(1200) as never,
        scheduledCollectionAt: scheduledAt,
        reservation: { id: 'res-1', itineraryId: 'account-1', folio: 'DIV-1', client: { name: 'Cliente Norteño', commercialName: null } },
      },
    ] as never)

    const summary = await getTodaySummary()

    expect(prisma.service.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ scheduledCollectionAt: { not: null }, paidAt: null }),
      }),
    )
    expect(summary.upcomingCollections).toEqual([
      { id: 'res-1', serviceId: 'service-1', itineraryId: 'account-1', folio: 'DIV-1', client: 'Cliente Norteño', total: '1200.00', scheduledCollectionAt: scheduledAt, collectionStatus: 'overdue' },
    ])
  })

  it('returns an empty list when there is nothing scheduled', async () => {
    vi.mocked(prisma.service.findMany).mockResolvedValue([])

    const summary = await getTodaySummary()

    expect(summary.upcomingCollections).toEqual([])
  })

  it('includes 21:00 Ciudad Juarez in the operational date and classifies it as afternoon', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-08-25T18:00:00.000Z'))
    vi.mocked(prisma.reservation.findMany).mockResolvedValue([{
      id: 'res-45', folio: 'RSV-202608-000045', scheduledAt: new Date('2026-08-26T03:00:00.000Z'),
      category: 'local', dispositionHours: null, waitingHours: null,
      passengerName: 'Cliente', passengers: 1, pickup: 'A', dropoff: 'B',
      status: 'assigned', operationalStatus: 'assigned', driverConfirmedAt: new Date('2026-08-25T19:00:00.000Z'),
      paymentType: 'cxc', notes: null, internalNotes: null,
      client: { id: 'client-1', name: 'Razón social', commercialName: 'Cliente', logo: 'data:image/png;base64,YQ==' }, driver: { id: 'driver-1', name: 'Chofer' }, vehicle: null, service: null,
    }] as never)
    vi.mocked(prisma.service.findMany).mockResolvedValue([])

    const summary = await getTodaySummary()

    expect(prisma.reservation.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        requestDraft: false,
        archivedAt: null,
        consolidationId: null,
        scheduledAt: {
          gte: new Date('2026-08-25T06:00:00.000Z'),
          lte: new Date('2026-08-26T05:59:59.999Z'),
        },
      },
    }))
    expect(summary.operationalDate).toBe('2026-08-25')
    expect(summary.timeZone).toBe('America/Ciudad_Juarez')
    expect(summary.kpis).toMatchObject({ afterHours: 0, morning: 0, afternoon: 1 })
    expect(summary.afternoonTrips.map(trip => trip.folio)).toEqual(['RSV-202608-000045'])
    expect(summary.afternoonTrips[0]).toMatchObject({
      client: { id: 'client-1', name: 'Cliente', logo: 'data:image/png;base64,YQ==' },
      driver: { id: 'driver-1', name: 'Chofer' },
      driverConfirmedAt: new Date('2026-08-25T19:00:00.000Z'),
    })
  })

  it('loads the requested operational date instead of forcing the current day', async () => {
    vi.mocked(prisma.service.findMany).mockResolvedValue([])

    const summary = await getTodaySummary('2026-09-08')

    expect(prisma.reservation.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        requestDraft: false,
        archivedAt: null,
        consolidationId: null,
        scheduledAt: {
          gte: new Date('2026-09-08T06:00:00.000Z'),
          lte: new Date('2026-09-09T05:59:59.999Z'),
        },
      },
    }))
    expect(summary.operationalDate).toBe('2026-09-08')
  })

  it('reports invoice treatment progress for each daily operation', async () => {
    const trip = (id: string, service: unknown) => ({
      id, folio: `RSV-202609-${id}`, scheduledAt: new Date('2026-09-08T16:00:00.000Z'),
      scheduledEndAt: null, category: 'local', dispositionHours: null, waitingHours: null,
      passengerName: 'Cliente', passengers: 1, pickup: 'A', dropoff: 'B',
      status: service ? 'completed' : 'assigned', operationalStatus: service ? 'completed' : 'assigned',
      driverConfirmedAt: null, paymentType: 'cxc', notes: null, internalNotes: null,
      client: null, driver: null, vehicle: null, service, paymentRequests: [],
    })
    const charge = (total: number, activeInvoiceId: string | null) => ({
      total: new Prisma.Decimal(total), activeInvoiceId,
    })
    const service = (charges: ReturnType<typeof charge>[]) => ({
      total: charges.reduce((sum, item) => sum.add(item.total), new Prisma.Decimal(0)),
      paidAt: null,
      passengerAllocations: [{ charges }],
    })
    vi.mocked(prisma.reservation.findMany).mockResolvedValue([
      trip('000001', null),
      trip('000002', service([charge(0, null)])),
      trip('000003', service([charge(100, null)])),
      trip('000004', service([charge(50, 'invoice-1'), charge(50, null)])),
      trip('000005', service([charge(100, 'invoice-2')])),
    ] as never)
    vi.mocked(prisma.service.findMany).mockResolvedValue([])

    const summary = await getTodaySummary('2026-09-08')
    const treatmentByFolio = Object.fromEntries(
      [...summary.morningTrips, ...summary.afternoonTrips, ...summary.afterHoursTrips]
        .map(row => [row.folio, row.invoiceTreatment]),
    )

    expect(treatmentByFolio).toEqual({
      'RSV-202609-000001': 'unavailable',
      'RSV-202609-000002': 'no_charge',
      'RSV-202609-000003': 'pending',
      'RSV-202609-000004': 'partial',
      'RSV-202609-000005': 'invoiced',
    })
  })
})
