import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@divoc/db', () => ({
  prisma: { tariffRate: { findUnique: vi.fn() } },
}))

import { prisma } from '@divoc/db'
import { deriveClientTripCategory, priceClientRequestSegment } from './client-request-pricing.service'

describe('client request pricing', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.tariffRate.findUnique).mockReset()
  })

  it.each([
    ['MX', 'MX', 'local'],
    ['MX', 'US', 'cruce'],
    ['US', 'MX', 'cruce'],
    ['US', 'US', 'local_el_paso'],
  ] as const)('derives %s -> %s as %s', (pickupCountryCode, dropoffCountryCode, category) => {
    expect(deriveClientTripCategory({ pickupCountryCode, dropoffCountryCode })).toEqual({
      category,
      source: 'geography',
    })
  })

  it('ignores a client-supplied geographic category', () => {
    expect(deriveClientTripCategory({
      pickupCountryCode: 'MX',
      dropoffCountryCode: 'US',
      requestedCategory: 'local',
    }).category).toBe('cruce')
  })

  it('adds waiting time to the authoritative base tariff', async () => {
    vi.mocked(prisma.tariffRate.findUnique)
      .mockResolvedValueOnce({ id: 'base-rate', amount: 1000, updatedAt: new Date('2026-01-01') } as never)
      .mockResolvedValueOnce({ id: 'waiting-rate', amount: 125, updatedAt: new Date('2026-01-01') } as never)

    const result = await priceClientRequestSegment({
      rateGroupId: 'rate-group-1',
      requestedVehicleClass: 'suv',
      pickupCountryCode: 'MX',
      dropoffCountryCode: 'US',
      waitingHours: 2,
    })

    expect(result).toMatchObject({
      category: 'cruce',
      budgetAmount: 1250,
      metadata: { status: 'calculated', baseTariffRateId: 'base-rate', waitingTariffRateId: 'waiting-rate' },
    })
  })

  it('keeps the request unpriced when the tariff is incomplete', async () => {
    vi.mocked(prisma.tariffRate.findUnique).mockResolvedValue(null)
    const result = await priceClientRequestSegment({
      rateGroupId: 'rate-group-1',
      requestedVehicleClass: 'sedan',
      pickupCountryCode: 'MX',
      dropoffCountryCode: 'MX',
    })
    expect(result.budgetAmount).toBeUndefined()
    expect(result.metadata.status).toBe('missing_base_rate')
  })
})
