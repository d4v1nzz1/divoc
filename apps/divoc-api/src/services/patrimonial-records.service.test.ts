import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@divoc/db', () => ({
  prisma: {
    vehicle: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    patrimonialRecord: {
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      count: vi.fn(),
    },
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
import {
  createPatrimonialRecord,
  releasePatrimonialRecord,
  updatePatrimonialRecord,
} from './patrimonial-records.service'

const record = {
  id: 'record-1',
  type: 'preventive_maintenance',
  status: 'scheduled',
  priority: 'medium',
  startedAt: new Date('2026-06-18T12:00:00.000Z'),
  estimatedEndAt: null,
  completedAt: null,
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
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.$transaction).mockImplementation(async callback =>
      callback(prisma as never))
    vi.mocked(prisma.vehicle.update).mockResolvedValue({} as never)
    vi.mocked(prisma.auditLog.create).mockResolvedValue({} as never)
  })

  it('creates an intervention and blocks the existing vehicle', async () => {
    vi.mocked(prisma.vehicle.findUnique).mockResolvedValue({
      id: record.vehicle.id,
      status: 'available',
    } as never)
    vi.mocked(prisma.patrimonialRecord.findFirst).mockResolvedValue(null)
    vi.mocked(prisma.patrimonialRecord.create).mockResolvedValue(record as never)

    await createPatrimonialRecord({
      vehicleId: record.vehicle.id,
      type: 'preventive_maintenance',
      status: 'scheduled',
      priority: 'medium',
      startedAt: '2026-06-18T12:00:00.000Z',
    }, 'user-1', null)

    expect(prisma.vehicle.update).toHaveBeenCalledWith({
      where: { id: record.vehicle.id },
      data: { status: 'maintenance' },
    })
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          resource: 'patrimonial_record',
          resourceId: record.id,
        }),
      }),
    )
  })

  it('puts the vehicle in cleaning status for a cleaning-type intervention', async () => {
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
      startedAt: '2026-06-18T12:00:00.000Z',
    }, 'user-1', null)

    expect(prisma.vehicle.update).toHaveBeenCalledWith({
      where: { id: record.vehicle.id },
      data: { status: 'cleaning' },
    })
  })

  it('re-derives maintenance/cleaning on update when the intervention stays active', async () => {
    vi.mocked(prisma.patrimonialRecord.findUnique).mockResolvedValue({
      id: record.id,
      vehicleId: record.vehicle.id,
      status: 'in_cleaning',
      type: 'interior_cleaning',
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
      id: record.id,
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
