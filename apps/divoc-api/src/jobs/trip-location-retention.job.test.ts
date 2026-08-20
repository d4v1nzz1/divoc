import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@divoc/db', () => ({
  prisma: { tripLocationPoint: { deleteMany: vi.fn() } },
}))

import { prisma } from '@divoc/db'
import { deleteExpiredTripLocations } from './trip-location-retention.job'

describe('trip location retention', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    delete process.env.TRIP_LOCATION_RETENTION_DAYS
  })

  it('deletes GPS points older than 30 days by default', async () => {
    vi.mocked(prisma.tripLocationPoint.deleteMany).mockResolvedValue({ count: 12 } as never)
    const count = await deleteExpiredTripLocations(new Date('2026-08-15T12:00:00.000Z'))
    expect(count).toBe(12)
    expect(prisma.tripLocationPoint.deleteMany).toHaveBeenCalledWith({
      where: { reportedAt: { lt: new Date('2026-07-16T12:00:00.000Z') } },
    })
  })
})
