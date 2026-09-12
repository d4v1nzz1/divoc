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
  const prisma = {
    tariffRate: { findMany: vi.fn(), findUnique: vi.fn(), upsert: vi.fn() },
    rateGroup: { findUnique: vi.fn(), create: vi.fn() },
    auditLog: { create: vi.fn() },
    $transaction: vi.fn(),
  }
  prisma.$transaction.mockImplementation(async (callback: (tx: typeof prisma) => unknown) => callback(prisma))
  return {
    Prisma: { Decimal },
    prisma,
  }
})

import { Prisma, prisma } from '@divoc/db'
import { createCorporateRateGroup, previewStandardTariff, setTariffRate } from './rate-groups.service'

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

  it('builds exactly 40 MXN averages, rounds to two decimals and counts every tariff row once', async () => {
    vi.mocked(prisma.tariffRate.findMany).mockResolvedValue(completeSource([100, 101, 101]) as never)

    const cells = await previewStandardTariff()

    expect(cells).toHaveLength(40)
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

  it('fails the whole preview when any of the 40 source cells is missing', async () => {
    const incomplete = completeSource([100]).filter(row => !(
      row.vehicleClass === RATE_VEHICLE_CLASSES[0] && row.serviceType === RATE_SERVICE_TYPES[0]
    ))
    vi.mocked(prisma.tariffRate.findMany).mockResolvedValue(incomplete as never)

    await expect(previewStandardTariff()).rejects.toMatchObject({ statusCode: 422 })
  })
})

describe('corporate tariff creation', () => {
  it('creates the group and populated MXN/USD cells in one audited transaction', async () => {
    vi.mocked(prisma.rateGroup.create).mockResolvedValue({ id: 'rate-group-new' } as never)
    vi.mocked(prisma.rateGroup.findUnique).mockResolvedValue({
      id: 'rate-group-new',
      name: 'CORP 11',
      notes: null,
      systemKey: null,
      rates: [],
    } as never)

    const group = await createCorporateRateGroup({
      name: 'CORP 11',
      rates: [
        { vehicleClass: 'sedan', serviceType: 'local_cd_juarez', currency: 'MXN', amount: 1089 },
        { vehicleClass: 'van_l', serviceType: 'cruce_express', currency: 'USD', amount: 7750 },
      ],
    }, 'admin-1', '127.0.0.1')

    expect(group).toMatchObject({ id: 'rate-group-new', name: 'CORP 11' })
    expect(prisma.rateGroup.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        name: 'CORP 11',
        rates: {
          create: [
            expect.objectContaining({ vehicleClass: 'sedan', serviceType: 'local_cd_juarez', currency: 'MXN' }),
            expect.objectContaining({ vehicleClass: 'van_l', serviceType: 'cruce_express', currency: 'USD' }),
          ],
        },
      }),
    }))
    expect(prisma.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ action: 'CREATE', resource: 'rate_group', resourceId: 'rate-group-new' }),
    }))
  })
})

describe('editable N/A tariff cells', () => {
  it('creates a previously missing corporate rate and audits it', async () => {
    vi.mocked(prisma.rateGroup.findUnique).mockResolvedValue({ id: 'rate-group-2', systemKey: null } as never)
    vi.mocked(prisma.tariffRate.findUnique).mockResolvedValue(null)
    vi.mocked(prisma.tariffRate.upsert).mockResolvedValue({
      id: 'rate-new',
      vehicleClass: 'van_s',
      serviceType: 'disposicion_8h',
      currency: 'MXN',
      amount: new Prisma.Decimal(14000),
    } as never)

    const rate = await setTariffRate('rate-group-2', {
      vehicleClass: 'van_s',
      serviceType: 'disposicion_8h',
      currency: 'MXN',
      amount: 14000,
    }, 'admin-1', '127.0.0.1')

    expect(rate).toMatchObject({ id: 'rate-new', vehicleClass: 'van_s', serviceType: 'disposicion_8h' })
    expect(prisma.tariffRate.upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({ rateGroupId: 'rate-group-2', amount: expect.any(Prisma.Decimal) }),
    }))
    expect(prisma.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ action: 'CREATE', resource: 'tariff_rate', resourceId: 'rate-new' }),
    }))
  })
})
