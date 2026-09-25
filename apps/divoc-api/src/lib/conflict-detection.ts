import { prisma, type Prisma } from '@divoc/db'
import { AVERAGE_SERVICE_DURATION_MIN } from '@divoc/shared-types'

const NON_BLOCKING_STATUSES = ['cancelled', 'completed', 'no_show', 'merged'] as const

export interface SchedulingConflictQuery {
  driverId: string
  vehicleId: string
  scheduledAt: Date
  scheduledEndAt?: Date | null
  excludeReservationId?: string
}

export interface SchedulingConflict {
  reservationId: string
  folio: string
  scheduledAt: Date
  driverId: string | null
  vehicleId: string | null
}

/**
 * Non-blocking overlap check for section 5 of the client's operational notes:
 * multi-assignment must be allowed, but ops should see a warning when a driver
 * or vehicle already has another active reservation inside the same time window.
 * Window defaults to +/- the average service duration (~75min); multi-day trips
 * use their own scheduledEndAt instead.
 */
export async function findSchedulingConflicts(
  query: SchedulingConflictQuery,
  db: Prisma.TransactionClient = prisma,
): Promise<SchedulingConflict[]> {
  const { driverId, vehicleId, scheduledAt, scheduledEndAt, excludeReservationId } = query

  const windowStart = new Date(scheduledAt.getTime() - AVERAGE_SERVICE_DURATION_MIN * 60_000)
  const windowEnd = scheduledEndAt
    ?? new Date(scheduledAt.getTime() + AVERAGE_SERVICE_DURATION_MIN * 60_000)

  const conflicts = await db.reservation.findMany({
    where: {
      requestDraft: false,
      archivedAt: null,
      ...(excludeReservationId && { id: { not: excludeReservationId } }),
      status: { notIn: [...NON_BLOCKING_STATUSES] as never[] },
      OR: [...(driverId ? [{ driverId }] : []), ...(vehicleId ? [{ vehicleId }] : [])],
      scheduledAt: { gte: windowStart, lte: windowEnd },
    },
    select: {
      id: true,
      folio: true,
      scheduledAt: true,
      driverId: true,
      vehicleId: true,
    },
    orderBy: { scheduledAt: 'asc' },
  })

  return conflicts.map(c => ({
    reservationId: c.id,
    folio: c.folio,
    scheduledAt: c.scheduledAt,
    driverId: c.driverId,
    vehicleId: c.vehicleId,
  }))
}

export function buildConflictWarnings(
  conflicts: SchedulingConflict[],
  driverId: string,
  vehicleId: string,
): string[] {
  return conflicts.map(c => {
    const who = c.driverId === driverId && c.vehicleId === vehicleId
      ? 'Este chofer y esta unidad ya'
      : c.driverId === driverId
        ? 'Este chofer ya'
        : 'Esta unidad ya'
    const time = c.scheduledAt.toLocaleString('es-MX', {
      timeZone: 'America/Ciudad_Juarez',
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
    })
    return `${who} tiene el viaje ${c.folio} a las ${time}. Revise la asignación antes de confirmar.`
  })
}
