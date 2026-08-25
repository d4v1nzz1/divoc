import { beforeEach, describe, expect, it, vi } from 'vitest'
import { RATE_SERVICE_TYPES, RATE_VEHICLE_CLASSES } from '@divoc/shared-types'

vi.mock('@divoc/db', () => {
  class Decimal {
    constructor(readonly value: number | string | Decimal) {}
    private number(): number { return this.value instanceof Decimal ? this.value.number() : Number(this.value) }
    add(other: Decimal | number | string) { return new Decimal(this.number() + (other instanceof Decimal ? other.number() : Number(other))) }
    div(divisor: number) { return new Decimal(this.number() / divisor) }
    toDecimalPlaces(digits: number) { return new Decimal(Number(this.number().toFixed(digits))) }
    toFixed(digits: number) { return this.number().toFixed(digits) }
  }
  return {
    Prisma: { Decimal },
    prisma: {
      tariffRate: { findMany: vi.fn() },
      rateGroup: { findUnique: vi.fn() },
      auditLog: { create: vi.fn() },
      $transaction: vi.fn(),
    },
  }
})

import { Prisma, prisma } from '@divoc/db'
import { previewStandardTariff } from './rate-groups.service'

function completeSource(amounts: number[]) {
  return RATE_VEHICLE_CLASSES.flatMap(vehicleClass => RATE_SERVICE_TYPES.flatMap(serviceType => (
    amounts.map(amount => ({ vehicleClass, serviceType, amount: new Prisma.Decimal(amount) }))
  )))
}

describe('standard public tariff', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.rateGroup.findUnique).mockResolvedValue(null)
  })

  it('builds exactly 48 MXN averages, rounds to two decimals and counts every tariff row once', async () => {
    vi.mocked(prisma.tariffRate.findMany).mockResolvedValue(completeSource([100, 101, 101]) as never)

    const cells = await previewStandardTariff()

    expect(cells).toHaveLength(48)
    expect(cells[0]).toMatchObject({ currency: 'MXN', sourceCount: 3, calculatedAmount: '100.67' })
    expect(prisma.tariffRate.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        currency: 'MXN',
        rateGroup: { systemKey: null, clients: { some: { active: true } } },
      },
    }))
  })

  it('does not weight a rate group by the number of clients linked to it', async () => {
    vi.mocked(prisma.tariffRate.findMany).mockResolvedValue(completeSource([100, 300]) as never)

    const cells = await previewStandardTariff()

    expect(cells.every(cell => cell.sourceCount === 2 && cell.calculatedAmount === '200.00')).toBe(true)
  })

  it('fails the whole preview when any of the 48 source cells is missing', async () => {
    const incomplete = completeSource([100]).filter(row => !(
      row.vehicleClass === RATE_VEHICLE_CLASSES[0] && row.serviceType === RATE_SERVICE_TYPES[0]
    ))
    vi.mocked(prisma.tariffRate.findMany).mockResolvedValue(incomplete as never)

    await expect(previewStandardTariff()).rejects.toMatchObject({ statusCode: 422 })
  })
})
