import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@divoc/db', () => ({
  prisma: {
    reservation: { count: vi.fn(), findMany: vi.fn() },
    vehicle: { count: vi.fn() },
    driver: { count: vi.fn() },
    service: { aggregate: vi.fn() },
  },
  Prisma: {
    Decimal: class Decimal {
      constructor(public value: number) {}
      toString() { return String(this.value) }
    },
  },
}))

import { prisma } from '@divoc/db'
import { getKpis } from './dashboard.service'

describe('dashboard.service', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.reservation.count).mockResolvedValue(2)
    vi.mocked(prisma.reservation.findMany).mockResolvedValue([])
    vi.mocked(prisma.vehicle.count).mockResolvedValue(3)
    vi.mocked(prisma.driver.count).mockResolvedValue(1)
    vi.mocked(prisma.service.aggregate).mockResolvedValue({ _sum: { total: null } } as never)
  })

  it('sums fleet and driver counts by status into totals', async () => {
    const result = await getKpis()

    expect(result.fleet.total).toBe(12) // 4 fleet buckets * 3
    expect(result.drivers.total).toBe(4) // 4 driver buckets * 1
  })

  it('falls back to zero revenue when there are no services in range', async () => {
    const result = await getKpis()

    expect(result.revenue.today.toString()).toBe('0')
    expect(result.revenue.thisWeek.toString()).toBe('0')
    expect(result.revenue.thisMonth.toString()).toBe('0')
  })

  it('uses the actual revenue sum when services exist', async () => {
    vi.mocked(prisma.service.aggregate).mockResolvedValue({ _sum: { total: 1500 } } as never)

    const result = await getKpis()

    expect(result.revenue.today).toBe(1500)
  })
})
