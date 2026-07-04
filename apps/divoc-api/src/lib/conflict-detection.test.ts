import { describe, expect, it, vi, beforeEach } from 'vitest'

vi.mock('@divoc/db', () => ({
  prisma: {
    reservation: { findMany: vi.fn() },
  },
}))

import { prisma } from '@divoc/db'
import { buildConflictWarnings, findSchedulingConflicts } from './conflict-detection'

describe('findSchedulingConflicts', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('queries a +/- 75min window around scheduledAt and excludes the current reservation', async () => {
    vi.mocked(prisma.reservation.findMany).mockResolvedValue([])

    const scheduledAt = new Date('2026-07-10T14:00:00.000Z')
    await findSchedulingConflicts({
      driverId: 'driver-1',
      vehicleId: 'vehicle-1',
      scheduledAt,
      excludeReservationId: 'res-1',
    })

    expect(prisma.reservation.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: { not: 'res-1' },
          OR: [{ driverId: 'driver-1' }, { vehicleId: 'vehicle-1' }],
          scheduledAt: {
            gte: new Date('2026-07-10T12:45:00.000Z'),
            lte: new Date('2026-07-10T15:15:00.000Z'),
          },
        }),
      }),
    )
  })

  it('uses scheduledEndAt as the window end for multi-day trips', async () => {
    vi.mocked(prisma.reservation.findMany).mockResolvedValue([])

    const scheduledAt = new Date('2026-07-10T09:00:00.000Z')
    const scheduledEndAt = new Date('2026-07-12T18:00:00.000Z')
    await findSchedulingConflicts({ driverId: 'driver-1', vehicleId: 'vehicle-1', scheduledAt, scheduledEndAt })

    expect(prisma.reservation.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          scheduledAt: expect.objectContaining({ lte: scheduledEndAt }),
        }),
      }),
    )
  })

  it('maps prisma rows into SchedulingConflict results', async () => {
    vi.mocked(prisma.reservation.findMany).mockResolvedValue([
      { id: 'res-2', folio: 'DIV-1', scheduledAt: new Date(), driverId: 'driver-1', vehicleId: null },
    ] as never)

    const result = await findSchedulingConflicts({
      driverId: 'driver-1', vehicleId: 'vehicle-1', scheduledAt: new Date(),
    })

    expect(result).toEqual([
      expect.objectContaining({ reservationId: 'res-2', folio: 'DIV-1' }),
    ])
  })
})

describe('buildConflictWarnings', () => {
  it('mentions the driver when only the driver overlaps', () => {
    const [warning] = buildConflictWarnings(
      [{ reservationId: 'r', folio: 'DIV-1', scheduledAt: new Date(), driverId: 'driver-1', vehicleId: 'other' }],
      'driver-1',
      'vehicle-1',
    )
    expect(warning).toContain('chofer')
    expect(warning).toContain('DIV-1')
  })

  it('mentions the vehicle when only the vehicle overlaps', () => {
    const [warning] = buildConflictWarnings(
      [{ reservationId: 'r', folio: 'DIV-1', scheduledAt: new Date(), driverId: 'other', vehicleId: 'vehicle-1' }],
      'driver-1',
      'vehicle-1',
    )
    expect(warning).toContain('unidad')
  })

  it('returns no warnings for an empty conflict list', () => {
    expect(buildConflictWarnings([], 'driver-1', 'vehicle-1')).toEqual([])
  })
})
