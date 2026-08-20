import cron from 'node-cron'
import { prisma } from '@divoc/db'

const DEFAULT_RETENTION_DAYS = 30

function retentionDays(): number {
  const parsed = Number(process.env.TRIP_LOCATION_RETENTION_DAYS)
  return Number.isInteger(parsed) && parsed >= 2 && parsed <= 3_650
    ? parsed
    : DEFAULT_RETENTION_DAYS
}

export async function deleteExpiredTripLocations(now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - retentionDays() * 24 * 60 * 60 * 1_000)
  const result = await prisma.tripLocationPoint.deleteMany({
    where: { reportedAt: { lt: cutoff } },
  })
  return result.count
}

export function startTripLocationRetentionJob(): void {
  cron.schedule('25 3 * * *', () => {
    void deleteExpiredTripLocations().catch(error => {
      console.error('[trip-location-retention.job] cleanup failed', error)
    })
  })
}
