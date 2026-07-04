import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@divoc/db', () => ({
  prisma: {
    vehicle: { findUnique: vi.fn() },
    vehicleExpense: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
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
import {
  createVehicleExpense,
  deleteVehicleExpense,
  updateVehicleExpense,
} from './vehicle-expenses.service'

const expense = {
  id: 'expense-1',
  vehicleId: 'vehicle-1',
  vehicle: { id: 'vehicle-1', plate: 'ABC-123', brand: 'Chevrolet', model: 'Suburban' },
  patrimonialRecordId: null,
  category: 'car_wash',
  amount: { toString: () => '250' },
  incurredAt: new Date(),
  description: null,
  receiptUrl: null,
  recordedById: 'user-1',
  recordedBy: { id: 'user-1', name: 'Ops Admin' },
  createdAt: new Date(),
  updatedAt: new Date(),
}

describe('vehicle-expenses.service', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.auditLog.create).mockResolvedValue({} as never)
  })

  it('rejects creating an expense for a vehicle that does not exist', async () => {
    vi.mocked(prisma.vehicle.findUnique).mockResolvedValue(null)

    await expect(createVehicleExpense({
      vehicleId: 'missing',
      category: 'car_wash',
      amount: 250,
      incurredAt: new Date().toISOString(),
    }, 'user-1', null)).rejects.toMatchObject({ statusCode: 404 })

    expect(prisma.vehicleExpense.create).not.toHaveBeenCalled()
  })

  it('creates an expense tagged to the recording user and writes an audit log', async () => {
    vi.mocked(prisma.vehicle.findUnique).mockResolvedValue({ id: 'vehicle-1' } as never)
    vi.mocked(prisma.vehicleExpense.create).mockResolvedValue(expense as never)

    const result = await createVehicleExpense({
      vehicleId: 'vehicle-1',
      category: 'car_wash',
      amount: 250,
      incurredAt: new Date().toISOString(),
    }, 'user-1', null)

    expect(result).toEqual(expense)
    expect(prisma.vehicleExpense.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ vehicleId: 'vehicle-1', recordedById: 'user-1' }),
      }),
    )
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ resource: 'vehicle_expense' }) }),
    )
  })

  it('rejects updating an expense that does not exist', async () => {
    vi.mocked(prisma.vehicleExpense.findUnique).mockResolvedValue(null)
    await expect(updateVehicleExpense('missing', { amount: 100 }, 'user-1', null))
      .rejects.toMatchObject({ statusCode: 404 })
  })

  it('rejects deleting an expense that does not exist', async () => {
    vi.mocked(prisma.vehicleExpense.findUnique).mockResolvedValue(null)
    await expect(deleteVehicleExpense('missing', 'user-1', null))
      .rejects.toMatchObject({ statusCode: 404 })
    expect(prisma.vehicleExpense.delete).not.toHaveBeenCalled()
  })
})
