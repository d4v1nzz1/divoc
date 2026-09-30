import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@divoc/db', () => ({
  prisma: {
    vehicle: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    driver: { findUnique: vi.fn() },
    reservation: { findMany: vi.fn() },
    patrimonialRecord: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      count: vi.fn(),
    },
    auditLog: { create: vi.fn() },
    operationalNote: { create: vi.fn() },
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
import { createPatrimonialRecordSchema } from '@divoc/shared-types'
import {
  createPatrimonialRecord,
  releasePatrimonialRecord,
  updatePatrimonialRecord,
} from './patrimonial-records.service'

const record = {
  id: 'record-1',
  type: 'mechanical_review',
  status: 'scheduled',
  priority: 'medium',
  availabilityMode: 'immediate_hold',
  startedAt: new Date('2026-06-18T12:00:00.000Z'),
  estimatedEndAt: null,
  completedAt: null,
  destination: 'Taller Central',
  destinationLat: null,
  destinationLng: null,
  destinationPlaceId: null,
  destinationCountryCode: null,
  dropoffDriverId: '11111111-1111-4111-8111-111111111111',
  dropoffDurationMinutes: 75,
  dropoffDriver: { id: '11111111-1111-4111-8111-111111111111', name: 'Chofer Uno', status: 'available' },
  pickupDriverId: '22222222-2222-4222-8222-222222222222',
  pickupDurationMinutes: 75,
  pickupDriver: { id: '22222222-2222-4222-8222-222222222222', name: 'Chofer Dos', status: 'available' },
  provider: null,
  responsible: null,
  estimatedCost: null,
  finalCost: null,
  notes: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  vehicle: {
    id: '4f416e5e-2669-4a17-b369-2244286efc95',
    plate: 'ABC-123',
    econNumber: null,
    brand: 'Chevrolet',
    model: 'Suburban',
    year: 2024,
    status: 'maintenance',
  },
}

describe('patrimonial-records.service', () => {
  const historicalInput = {
    vehicleId: record.vehicle.id,
    type: 'mechanical_review' as const,
    status: 'released' as const,
    availabilityMode: 'immediate_hold' as const,
    startedAt: '2025-06-18T12:00:00.000Z',
    completedAt: '2025-06-18T16:00:00.000Z',
    destination: 'Taller Central',
    finalCost: 1500,
  }

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.$transaction).mockImplementation(async callback =>
      callback(prisma as never))
    vi.mocked(prisma.vehicle.update).mockResolvedValue({} as never)
    vi.mocked(prisma.auditLog.create).mockResolvedValue({} as never)
    vi.mocked(prisma.driver.findUnique).mockResolvedValue({
      id: record.dropoffDriverId, name: 'Chofer', status: 'available', licenseExpiry: null,
    } as never)
    vi.mocked(prisma.reservation.findMany).mockResolvedValue([])
    vi.mocked(prisma.patrimonialRecord.findMany).mockResolvedValue([])
  })

  it('keeps a vehicle available before a scheduled intervention window', async () => {
    vi.mocked(prisma.vehicle.findUnique).mockResolvedValue({
      id: record.vehicle.id,
      status: 'available',
    } as never)
    vi.mocked(prisma.patrimonialRecord.findFirst).mockResolvedValue(null)
    vi.mocked(prisma.patrimonialRecord.create).mockResolvedValue(record as never)

    await createPatrimonialRecord({
      vehicleId: record.vehicle.id,
      type: 'mechanical_review',
      status: 'scheduled',
      priority: 'medium',
      availabilityMode: 'scheduled_window',
      startedAt: '2026-06-18T12:00:00.000Z',
      estimatedEndAt: '2026-06-18T16:00:00.000Z',
      destination: 'Taller Central',
      dropoffDriverId: record.dropoffDriverId,
      dropoffDurationMinutes: 75,
      pickupDriverId: record.pickupDriverId,
      pickupDurationMinutes: 75,
    }, 'user-1', null)

    expect(prisma.vehicle.update).not.toHaveBeenCalled()
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          resource: 'patrimonial_record',
          resourceId: record.id,
        }),
      }),
    )
  })

  it.each(['available', 'in_service', 'maintenance', 'cleaning', 'inactive'])(
    'records past work without changing a %s vehicle or its active intervention', async status => {
      vi.mocked(prisma.vehicle.findUnique).mockResolvedValue({ id: record.vehicle.id, status } as never)
      vi.mocked(prisma.patrimonialRecord.findFirst).mockResolvedValue({ id: 'active-other-record' } as never)
      vi.mocked(prisma.patrimonialRecord.create).mockResolvedValue({ ...record, status: 'released' } as never)
      const data = createPatrimonialRecordSchema.parse(historicalInput)
      await createPatrimonialRecord(data, 'user-1', '127.0.0.1')

      expect(prisma.patrimonialRecord.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({
          status: 'released', availabilityMode: 'scheduled_window',
          startedAt: new Date(data.startedAt), completedAt: new Date(data.completedAt!),
          estimatedEndAt: new Date(data.completedAt!), finalCost: expect.objectContaining({ value: 1500 }),
        }),
      }))
      expect(prisma.vehicle.update).not.toHaveBeenCalled()
      expect(prisma.driver.findUnique).not.toHaveBeenCalled()
      expect(prisma.patrimonialRecord.update).not.toHaveBeenCalled()
      expect(prisma.patrimonialRecord.findFirst).not.toHaveBeenCalled()
      expect(prisma.reservation.findMany).not.toHaveBeenCalled()
      expect(prisma.operationalNote.create).not.toHaveBeenCalled()
      expect(prisma.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ userId: 'user-1', ip: '127.0.0.1',
          payload: expect.objectContaining({ registrationMode: 'historical',
            startedAt: data.startedAt, completedAt: data.completedAt, recordedAt: expect.any(String) }),
        }),
      }))
    },
  )

  it.each([
    { completedAt: undefined },
    { completedAt: '2025-06-18T11:59:00.000Z' },
    { completedAt: '2999-06-18T16:00:00.000Z' },
    { startedAt: '2999-06-18T12:00:00.000Z', completedAt: '2999-06-18T16:00:00.000Z' },
  ])('rejects invalid historical dates in schema and service: %j', async override => {
    const input = { ...historicalInput, ...override }
    expect(createPatrimonialRecordSchema.safeParse(input).success).toBe(false)
    await expect(createPatrimonialRecord({ ...input, priority: 'medium', dropoffDurationMinutes: 75, pickupDurationMinutes: 75 }, 'user-1', null))
      .rejects.toMatchObject({ statusCode: 422 })
    expect(prisma.patrimonialRecord.create).not.toHaveBeenCalled()
    expect(prisma.vehicle.update).not.toHaveBeenCalled()
  })

  it('accepts equal real entry/exit times without requiring transport drivers', () => {
    expect(createPatrimonialRecordSchema.safeParse({ ...historicalInput, completedAt: historicalInput.startedAt }).success).toBe(true)
  })

  it('keeps operational creation requirements and disallows final data on active intake', () => {
    const result = createPatrimonialRecordSchema.safeParse({ ...historicalInput, status: 'scheduled', availabilityMode: 'scheduled_window' })
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.flatten().fieldErrors).toMatchObject({
        status: expect.any(Array), dropoffDriverId: expect.any(Array),
        pickupDriverId: expect.any(Array), estimatedEndAt: expect.any(Array),
      })
    }
  })

  it('cannot release or reopen a historical record after intake', async () => {
    vi.mocked(prisma.patrimonialRecord.findUnique).mockResolvedValue({ ...record, status: 'released' } as never)
    await expect(releasePatrimonialRecord(record.id, {}, 'user-1', null)).rejects.toMatchObject({ statusCode: 422 })
    await expect(updatePatrimonialRecord(record.id, { status: 'scheduled' }, 'user-1', null)).rejects.toMatchObject({ statusCode: 422 })
    expect(prisma.vehicle.update).not.toHaveBeenCalled()
    expect(prisma.patrimonialRecord.update).not.toHaveBeenCalled()
  })

  it('blocks the vehicle immediately for an unscheduled hold', async () => {
    vi.mocked(prisma.vehicle.findUnique).mockResolvedValue({
      id: record.vehicle.id,
      status: 'available',
    } as never)
    vi.mocked(prisma.patrimonialRecord.findFirst).mockResolvedValue(null)
    vi.mocked(prisma.patrimonialRecord.create).mockResolvedValue({
      ...record, type: 'full_wash',
    } as never)

    await createPatrimonialRecord({
      vehicleId: record.vehicle.id,
      type: 'full_wash',
      status: 'scheduled',
      priority: 'medium',
      availabilityMode: 'immediate_hold',
      startedAt: '2026-06-18T12:00:00.000Z',
      destination: 'Lavado Central',
      dropoffDriverId: record.dropoffDriverId,
      dropoffDurationMinutes: 75,
      pickupDurationMinutes: 75,
    }, 'user-1', null)

    expect(prisma.vehicle.update).toHaveBeenCalledWith({
      where: { id: record.vehicle.id },
      data: { status: 'cleaning' },
    })
  })

  it('re-derives maintenance/cleaning on update when the intervention stays active', async () => {
    vi.mocked(prisma.patrimonialRecord.findUnique).mockResolvedValue({
      ...record,
      vehicleId: record.vehicle.id,
      status: 'in_cleaning',
      type: 'deep_cleaning',
    } as never)
    vi.mocked(prisma.patrimonialRecord.update).mockResolvedValue(record as never)

    await updatePatrimonialRecord(record.id, { priority: 'high' }, 'user-1', null)

    expect(prisma.vehicle.update).toHaveBeenCalledWith({
      where: { id: record.vehicle.id },
      data: { status: 'cleaning' },
    })
  })

  it('releases the vehicle when no active intervention remains', async () => {
    vi.mocked(prisma.patrimonialRecord.findUnique).mockResolvedValue({
      ...record,
      vehicleId: record.vehicle.id,
      status: 'ready_for_release',
    } as never)
    vi.mocked(prisma.patrimonialRecord.update).mockResolvedValue({
      ...record,
      status: 'released',
      completedAt: new Date(),
    } as never)
    vi.mocked(prisma.patrimonialRecord.count).mockResolvedValue(0)

    await releasePatrimonialRecord(record.id, { finalCost: 1500 }, 'user-1', null)

    expect(prisma.patrimonialRecord.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'released',
          completedAt: expect.any(Date),
        }),
      }),
    )
    expect(prisma.vehicle.update).toHaveBeenCalledWith({
      where: { id: record.vehicle.id },
      data: { status: 'available' },
    })
  })
})
