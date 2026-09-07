import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@divoc/db', () => ({
  prisma: {
    patrimonialRecord: { findFirst: vi.fn(), findMany: vi.fn() },
    reservation: { findMany: vi.fn() },
  },
}))

import { prisma } from '@divoc/db'
import { createPatrimonialRecordSchema } from '@divoc/shared-types'
import {
  findDriverPatrimonialConflict,
  findVehiclePatrimonialConflict,
  intervalsOverlap,
} from './resource-availability'

describe('resource availability', () => {
  beforeEach(() => vi.clearAllMocks())

  it('uses half-open intervals so a vehicle is available exactly at exit time', () => {
    const intervention = {
      start: new Date('2026-09-06T21:00:00.000Z'),
      end: new Date('2026-09-10T16:00:00.000Z'),
    }
    expect(intervalsOverlap(intervention, {
      start: intervention.end,
      end: new Date(intervention.end.getTime() + 60_000),
    })).toBe(false)
  })

  it('queries scheduled windows by both boundaries', async () => {
    vi.mocked(prisma.patrimonialRecord.findFirst).mockResolvedValue(null)
    const interval = {
      start: new Date('2026-09-07T12:00:00.000Z'),
      end: new Date('2026-09-07T14:00:00.000Z'),
    }
    await findVehiclePatrimonialConflict('vehicle-1', interval)
    expect(prisma.patrimonialRecord.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        startedAt: { lt: interval.end },
        OR: expect.arrayContaining([
          expect.objectContaining({ estimatedEndAt: { gt: interval.start } }),
        ]),
      }),
    }))
  })

  it('detects an overlapping patrimonial pickup assigned to a driver', async () => {
    vi.mocked(prisma.patrimonialRecord.findMany).mockResolvedValue([{
      id: 'record-1', type: 'mechanical_review', destination: 'Taller',
      availabilityMode: 'scheduled_window',
      startedAt: new Date('2026-09-06T21:00:00.000Z'),
      estimatedEndAt: new Date('2026-09-10T16:00:00.000Z'),
      dropoffDriverId: 'other', dropoffDurationMinutes: 75,
      pickupDriverId: 'driver-1', pickupDurationMinutes: 75,
    }] as never)

    const conflict = await findDriverPatrimonialConflict('driver-1', {
      start: new Date('2026-09-10T16:30:00.000Z'),
      end: new Date('2026-09-10T17:00:00.000Z'),
    })
    expect(conflict?.movement).toBe('pickup')
  })

  it('requires destination, exit and pickup driver for a scheduled intervention', () => {
    const result = createPatrimonialRecordSchema.safeParse({
      vehicleId: '4f416e5e-2669-4a17-b369-2244286efc95',
      type: 'mechanical_review',
      status: 'scheduled',
      priority: 'medium',
      availabilityMode: 'scheduled_window',
      startedAt: '2026-09-06T21:00:00.000Z',
      destination: 'Taller Central',
      dropoffDriverId: '11111111-1111-4111-8111-111111111111',
    })
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.flatten().fieldErrors.estimatedEndAt).toBeDefined()
      expect(result.error.flatten().fieldErrors.pickupDriverId).toBeDefined()
    }
  })
})
