import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@divoc/db', () => {
  class Decimal {
    value: number
    constructor(v: number | Decimal) { this.value = v instanceof Decimal ? v.value : Number(v) }
    add(o: number | Decimal) { return new Decimal(this.value + (o instanceof Decimal ? o.value : Number(o))) }
    sub(o: number | Decimal) { return new Decimal(this.value - (o instanceof Decimal ? o.value : Number(o))) }
    comparedTo(o: number | Decimal) { return this.value - (o instanceof Decimal ? o.value : Number(o)) }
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
    vi.clearAllMocks()
    vi.mocked(prisma.reservation.findMany).mockResolvedValue([])
    vi.mocked(prisma.tariffRate.findMany).mockResolvedValue([])
    vi.mocked(prisma.reservation.count).mockResolvedValue(0)
    vi.mocked(prisma.vehicle.count).mockResolvedValue(0)
    vi.mocked(prisma.invoice.findMany).mockResolvedValue([])
    vi.mocked(prisma.operationalNote.findMany).mockResolvedValue([])
  })

  it('lists scheduled CxC services awaiting collection, mapped by folio/client/total', async () => {
    const scheduledAt = new Date('2026-08-01T00:00:00.000Z')
    vi.mocked(prisma.service.findMany).mockResolvedValue([
      {
        id: 'service-1',
        total: new Prisma.Decimal(1200) as never,
        scheduledCollectionAt: scheduledAt,
        reservation: { id: 'res-1', folio: 'DIV-1', client: { name: 'Cliente Norteño', commercialName: null } },
      },
    ] as never)

    const summary = await getTodaySummary()

    expect(prisma.service.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ scheduledCollectionAt: { not: null }, paidAt: null }),
      }),
    )
    expect(summary.upcomingCollections).toEqual([
      { id: 'res-1', serviceId: 'service-1', folio: 'DIV-1', client: 'Cliente Norteño', total: '1200.00', scheduledCollectionAt: scheduledAt },
    ])
  })

  it('returns an empty list when there is nothing scheduled', async () => {
    vi.mocked(prisma.service.findMany).mockResolvedValue([])

    const summary = await getTodaySummary()

    expect(summary.upcomingCollections).toEqual([])
  })
})
