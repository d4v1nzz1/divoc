import { beforeEach, describe, expect, it, vi } from 'vitest'
vi.mock('@divoc/db', () => ({ prisma: {
  reservation: { findMany: vi.fn() }, driver: { findMany: vi.fn() }, vehicle: { findMany: vi.fn() }, patrimonialRecord: { findMany: vi.fn() },
} }))
import { prisma } from '@divoc/db'
import { getOperationsGantt } from './operations-gantt.service'

describe('operations Gantt daily snapshot', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    for (const model of [prisma.reservation, prisma.driver, prisma.vehicle, prisma.patrimonialRecord]) vi.mocked(model.findMany).mockResolvedValue([])
  })
  it('includes crossing-midnight estimates, multiday and overdue ongoing services', async () => {
    const result = await getOperationsGantt('2026-09-25')
    expect(result.from).toBe('2026-09-25T06:00:00.000Z')
    expect(result.toExclusive).toBe('2026-09-26T06:00:00.000Z')
    const query = vi.mocked(prisma.reservation.findMany).mock.calls[0]![0]!
    expect(query.where).toMatchObject({ requestDraft: false, archivedAt: null, status: { notIn: ['cancelled', 'merged'] },
      scheduledAt: { lt: new Date(result.toExclusive) }, OR: [
        { scheduledEndAt: { gt: new Date(result.from) } },
        { scheduledEndAt: null, scheduledAt: { gt: new Date('2026-09-25T04:45:00Z') } }, { status: 'in_progress' },
      ],
    })
    expect(prisma.reservation.findMany).toHaveBeenCalledTimes(1)
  })
  it('keeps programmed ends and flags the 75-minute fallback without changing source records', async () => {
    const base = { id: 'a', scheduledAt: new Date('2026-09-25T14:00:00Z'), scheduledEndAt: null, startedAt: null, completedAt: null, client: { name: 'Demo' } }
    vi.mocked(prisma.reservation.findMany).mockResolvedValue([base, { ...base, id: 'b', scheduledEndAt: new Date('2026-09-25T14:45:00Z') }] as never)
    const result = await getOperationsGantt('2026-09-25')
    expect(result.trips[0]).toMatchObject({ endAt: '2026-09-25T15:15:00.000Z', estimated: true, clientName: 'Demo' })
    expect(result.trips[1]).toMatchObject({ endAt: '2026-09-25T14:45:00.000Z', estimated: false })
  })
  it('distinguishes full vehicle holds from driver delivery/collection windows', async () => {
    vi.mocked(prisma.patrimonialRecord.findMany).mockResolvedValue([{
      id: 'p', destination: 'Taller', vehicleId: 'v1', startedAt: new Date('2026-09-25T14:00:00Z'), estimatedEndAt: new Date('2026-09-25T18:00:00Z'),
      availabilityMode: 'immediate_hold', dropoffDriverId: 'd1', pickupDriverId: 'd2', dropoffDurationMinutes: 30, pickupDurationMinutes: 45,
    }] as never)
    const result = await getOperationsGantt('2026-09-25')
    expect(result.blocks).toMatchObject([
      { vehicleId: 'v1', driverId: null, endAt: null },
      { vehicleId: null, driverId: 'd1', endAt: '2026-09-25T14:30:00.000Z' },
      { vehicleId: null, driverId: 'd2', startAt: '2026-09-25T18:00:00.000Z', endAt: '2026-09-25T18:45:00.000Z' },
    ])
  })
})
