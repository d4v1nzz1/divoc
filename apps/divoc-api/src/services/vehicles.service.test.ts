import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@divoc/db', () => ({
  prisma: {
    vehicle: { findUnique: vi.fn(), update: vi.fn() },
    vehiclePhoto: {
      count: vi.fn(),
      aggregate: vi.fn(),
      create: vi.fn(),
      findMany: vi.fn(),
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    patrimonialRecord: { findFirst: vi.fn(), findMany: vi.fn() },
    service: { findMany: vi.fn() },
    vehicleExpense: { findMany: vi.fn() },
    auditLog: { create: vi.fn() },
    $transaction: vi.fn(),
  },
  Prisma: {
    PrismaClientKnownRequestError: class extends Error {
      code: string
      constructor(message: string, options: { code: string }) {
        super(message)
        this.code = options.code
      }
    },
    Decimal: class Decimal {
      constructor(public value: number) {}
      toString() { return String(this.value) }
    },
  },
}))

import { prisma } from '@divoc/db'
import { addVehiclePhoto, getVehicleBalance, reorderVehiclePhotos, updateVehicle } from './vehicles.service'

describe('vehicle photos', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('stores valid image content as binary metadata and appends it to the gallery', async () => {
    const binary = Buffer.from('RIFF0000WEBPvehicle-photo')
    vi.mocked(prisma.vehicle.findUnique).mockResolvedValue({ id: 'vehicle-1' } as never)
    vi.mocked(prisma.vehiclePhoto.count).mockResolvedValue(1)
    vi.mocked(prisma.vehiclePhoto.aggregate).mockResolvedValue({ _max: { sortOrder: 0 } } as never)
    vi.mocked(prisma.vehiclePhoto.create).mockResolvedValue({ id: 'photo-2', sortOrder: 1 } as never)

    const result = await addVehiclePhoto('vehicle-1', {
      dataUrl: `data:image/webp;base64,${binary.toString('base64')}`,
      originalName: 'camioneta.webp',
    }, 'user-1', null)

    expect(result).toMatchObject({ id: 'photo-2', sortOrder: 1 })
    expect(prisma.vehiclePhoto.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        vehicleId: 'vehicle-1',
        mimeType: 'image/webp',
        originalName: 'camioneta.webp',
        sortOrder: 1,
        data: binary,
      }),
    }))
  })

  it('rejects spoofed image content even when the data URL declares an allowed format', async () => {
    vi.mocked(prisma.vehicle.findUnique).mockResolvedValue({ id: 'vehicle-1' } as never)
    vi.mocked(prisma.vehiclePhoto.count).mockResolvedValue(0)
    vi.mocked(prisma.vehiclePhoto.aggregate).mockResolvedValue({ _max: { sortOrder: null } } as never)

    await expect(addVehiclePhoto('vehicle-1', {
      dataUrl: `data:image/jpeg;base64,${Buffer.from('not-an-image').toString('base64')}`,
    }, 'user-1', null)).rejects.toMatchObject({ statusCode: 400 })
    expect(prisma.vehiclePhoto.create).not.toHaveBeenCalled()
  })

  it('requires a reorder request to contain every gallery photo exactly once', async () => {
    const firstId = '00000000-0000-4000-8000-000000000001'
    const secondId = '00000000-0000-4000-8000-000000000002'
    vi.mocked(prisma.vehiclePhoto.findMany).mockResolvedValue([{ id: firstId }, { id: secondId }] as never)

    await expect(reorderVehiclePhotos('vehicle-1', {
      photoIds: [firstId, firstId],
    }, 'user-1', null)).rejects.toMatchObject({ statusCode: 400 })
    expect(prisma.$transaction).not.toHaveBeenCalled()
  })
})

describe('updateVehicle — status guard', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('rejects any manual status change while a patrimonial record is active, including cleaning', async () => {
    vi.mocked(prisma.vehicle.findUnique).mockResolvedValue({ id: 'vehicle-1' } as never)
    vi.mocked(prisma.patrimonialRecord.findFirst).mockResolvedValue({ id: 'record-1' } as never)

    await expect(updateVehicle('vehicle-1', { status: 'cleaning' }, 'user-1', null))
      .rejects.toMatchObject({ statusCode: 409 })
    expect(prisma.vehicle.update).not.toHaveBeenCalled()
  })

  it('allows manual status changes when there is no active patrimonial record', async () => {
    vi.mocked(prisma.vehicle.findUnique).mockResolvedValue({ id: 'vehicle-1' } as never)
    vi.mocked(prisma.patrimonialRecord.findFirst).mockResolvedValue(null)
    vi.mocked(prisma.vehicle.update).mockResolvedValue({ id: 'vehicle-1', status: 'incident' } as never)

    await updateVehicle('vehicle-1', { status: 'incident' }, 'user-1', null)

    expect(prisma.vehicle.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'incident' }) }),
    )
  })
})

describe('getVehicleBalance', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.$transaction).mockImplementation(async value => Promise.all(value as never))
  })

  it('throws 404 for a missing vehicle', async () => {
    vi.mocked(prisma.vehicle.findUnique).mockResolvedValue(null)
    await expect(getVehicleBalance('missing', {})).rejects.toMatchObject({ statusCode: 404 })
  })

  it('computes revenue, costs and utility from services, expenses and patrimonial final costs', async () => {
    vi.mocked(prisma.vehicle.findUnique).mockResolvedValue({
      id: 'vehicle-1', plate: 'ABC-123', pettyCashBalance: { toString: () => '500' },
    } as never)
    vi.mocked(prisma.service.findMany).mockResolvedValue([{ total: 1000 }, { total: 500 }] as never)
    vi.mocked(prisma.vehicleExpense.findMany).mockResolvedValue([
      { amount: 100, category: 'car_wash' },
      { amount: 50, category: 'tolls' },
    ] as never)
    vi.mocked(prisma.patrimonialRecord.findMany).mockResolvedValue([{ finalCost: 200 }] as never)

    const balance = await getVehicleBalance('vehicle-1', {})

    expect(balance.revenue).toBe(1500)
    expect(balance.expensesCost).toBe(150)
    expect(balance.patrimonialCost).toBe(200)
    expect(balance.costs).toBe(350)
    expect(balance.utility).toBe(1150)
    expect(balance.tripCount).toBe(2)
    expect(balance.expensesByCategory).toEqual({ car_wash: 100, tolls: 50 })
  })
})
