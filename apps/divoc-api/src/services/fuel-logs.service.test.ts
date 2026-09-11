import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@divoc/db', () => ({
  prisma: {
    vehicle: { findUnique: vi.fn() },
    fuelLog: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
      create: vi.fn(),
      delete: vi.fn(),
    },
    auditLog: { create: vi.fn() },
    $transaction: vi.fn(),
  },
  Prisma: {
    Decimal: class Decimal {
      constructor(public value: number) {}
      toString() { return String(this.value) }
    },
  },
}))

import { prisma } from '@divoc/db'
import { createFuelLog, deleteFuelLog } from './fuel-logs.service'

describe('fuel-logs.service', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.auditLog.create).mockResolvedValue({} as never)
  })

  it('rejects creating a fuel log for a vehicle that does not exist', async () => {
    vi.mocked(prisma.vehicle.findUnique).mockResolvedValue(null)

    await expect(createFuelLog({
      vehicleId: 'missing',
      liters: 40,
      cost: 950,
      filledAt: new Date().toISOString(),
    }, 'user-1', null)).rejects.toMatchObject({ statusCode: 404 })

    expect(prisma.fuelLog.create).not.toHaveBeenCalled()
  })

  it('creates a fuel log and writes an audit log', async () => {
    vi.mocked(prisma.vehicle.findUnique).mockResolvedValue({ id: 'vehicle-1' } as never)
    vi.mocked(prisma.fuelLog.create).mockResolvedValue({ id: 'log-1', vehicleId: 'vehicle-1' } as never)

    const result = await createFuelLog({
      vehicleId: 'vehicle-1',
      liters: 40,
      cost: 950,
      filledAt: new Date().toISOString(),
    }, 'user-1', null)

    expect(result).toEqual({ id: 'log-1', vehicleId: 'vehicle-1' })
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ resource: 'fuel_log' }) }),
    )
  })

  it('rejects deleting a fuel log that does not exist', async () => {
    vi.mocked(prisma.fuelLog.findUnique).mockResolvedValue(null)
    await expect(deleteFuelLog('missing', 'user-1', null)).rejects.toMatchObject({ statusCode: 404 })
    expect(prisma.fuelLog.delete).not.toHaveBeenCalled()
  })

  it('does not physically delete a confirmed performance movement', async () => {
    vi.mocked(prisma.fuelLog.findUnique).mockResolvedValue({ id: 'log-1', status: 'complete' } as never)
    await expect(deleteFuelLog('log-1', 'user-1', null)).rejects.toMatchObject({ statusCode: 409 })
    expect(prisma.fuelLog.delete).not.toHaveBeenCalled()
  })
})
