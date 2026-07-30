import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@divoc/db', () => {
  class Decimal {
    value: number
    constructor(v: number | Decimal) { this.value = v instanceof Decimal ? v.value : Number(v) }
    mul(o: number | Decimal) { return new Decimal(this.value * (o instanceof Decimal ? o.value : Number(o))) }
    toString() { return String(this.value) }
  }
  return {
    prisma: {
      reservationEvent: { count: vi.fn(), findFirst: vi.fn() },
      tariffRate: { findFirst: vi.fn() },
    },
    Prisma: { Decimal },
  }
})

import { Prisma, prisma } from '@divoc/db'
import { getEstimatedWaitingCost, getTotalWaitingMarksCount, getWaitingTimeState } from './waiting-time.service'

describe('getWaitingTimeState', () => {
  beforeEach(() => vi.clearAllMocks())

  it('returns a pre_transit session for assigned/en_route_pickup/passenger_on_board', async () => {
    vi.mocked(prisma.reservationEvent.count).mockResolvedValue(2 as never)
    const scheduledAt = new Date('2026-07-23T15:00:00.000Z')

    const state = await getWaitingTimeState({ id: 'res-1', operationalStatus: 'en_route_pickup', scheduledAt })

    expect(state).toEqual({ sessionType: 'pre_transit', sessionStartedAt: scheduledAt.toISOString(), marksCount: 2 })
  })

  it('returns a waiting session anchored to the most recent entry into waiting', async () => {
    const sessionStart = new Date('2026-07-23T18:00:00.000Z')
    vi.mocked(prisma.reservationEvent.findFirst).mockResolvedValue({ createdAt: sessionStart } as never)
    vi.mocked(prisma.reservationEvent.count).mockResolvedValue(1 as never)

    const state = await getWaitingTimeState({
      id: 'res-1', operationalStatus: 'waiting', scheduledAt: new Date('2026-07-23T15:00:00.000Z'),
    })

    expect(state).toEqual({ sessionType: 'waiting', sessionStartedAt: sessionStart.toISOString(), marksCount: 1 })
  })

  it('returns no session once in_transit/finishing/completed/cancelled', async () => {
    const state = await getWaitingTimeState({
      id: 'res-1', operationalStatus: 'in_transit', scheduledAt: new Date('2026-07-23T15:00:00.000Z'),
    })

    expect(state).toEqual({ sessionType: null, sessionStartedAt: null, marksCount: 0 })
    expect(prisma.reservationEvent.count).not.toHaveBeenCalled()
  })
})

describe('getTotalWaitingMarksCount', () => {
  beforeEach(() => vi.clearAllMocks())

  it('counts every waiting_time_registered mark for the reservation, unscoped by session', async () => {
    vi.mocked(prisma.reservationEvent.count).mockResolvedValue(4 as never)

    const total = await getTotalWaitingMarksCount('res-1')

    expect(total).toBe(4)
    expect(prisma.reservationEvent.count).toHaveBeenCalledWith({
      where: { reservationId: 'res-1', type: 'waiting_time_registered' },
    })
  })

  it('still counts marks from a session that has since closed, unlike getWaitingTimeState', async () => {
    // A trip that finished waiting and moved on to in_transit: getWaitingTimeState
    // reports 0 (no open session), but the marks from the closed session must
    // still count toward the financial-close WT cost.
    vi.mocked(prisma.reservationEvent.count).mockResolvedValue(3 as never)

    const liveState = await getWaitingTimeState({
      id: 'res-1', operationalStatus: 'in_transit', scheduledAt: new Date('2026-07-23T15:00:00.000Z'),
    })
    const total = await getTotalWaitingMarksCount('res-1')

    expect(liveState.marksCount).toBe(0)
    expect(total).toBe(3)
  })
})

describe('getEstimatedWaitingCost', () => {
  beforeEach(() => vi.clearAllMocks())

  it('returns null when there are no marks yet', async () => {
    const cost = await getEstimatedWaitingCost({ category: 'local', rateGroupId: 'rg-1', vehicleCapacity: 4, marksCount: 0 })
    expect(cost).toBeNull()
  })

  it('returns null when no tariff rate is configured for that client/category', async () => {
    vi.mocked(prisma.tariffRate.findFirst).mockResolvedValue(null as never)
    const cost = await getEstimatedWaitingCost({ category: 'local', rateGroupId: 'rg-1', vehicleCapacity: 4, marksCount: 2 })
    expect(cost).toBeNull()
  })

  it('multiplies the waiting-hour tariff rate by the accrued marks', async () => {
    vi.mocked(prisma.tariffRate.findFirst).mockResolvedValue({ amount: new Prisma.Decimal(150) } as never)
    const cost = await getEstimatedWaitingCost({ category: 'local', rateGroupId: 'rg-1', vehicleCapacity: 4, marksCount: 3 })
    expect(cost?.toString()).toBe('450')
  })
})
