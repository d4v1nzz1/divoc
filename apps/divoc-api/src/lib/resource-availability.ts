import { prisma, Prisma } from '@divoc/db'
import { ACTIVE_PATRIMONIAL_STATUSES, AVERAGE_SERVICE_DURATION_MIN } from '@divoc/shared-types'

const blockingReservationStatuses = ['confirmed', 'assigned', 'in_progress'] as const
const activePatrimonialStatuses = [...ACTIVE_PATRIMONIAL_STATUSES]
const MAX_MOVEMENT_DURATION_MINUTES = 1440

type DbClient = typeof prisma | Prisma.TransactionClient

export interface TimeInterval {
  start: Date
  end: Date
}

export interface ReservationResourceConflict {
  id: string
  folio: string
  scheduledAt: Date
  scheduledEndAt: Date | null
  driverId: string | null
  vehicleId: string | null
}

export interface PatrimonialResourceConflict {
  id: string
  type: string
  destination: string | null
  startedAt: Date
  estimatedEndAt: Date | null
  availabilityMode: 'scheduled_window' | 'immediate_hold'
}

export function reservationInterval(scheduledAt: Date, scheduledEndAt?: Date | null): TimeInterval {
  return {
    start: scheduledAt,
    end: scheduledEndAt ?? new Date(scheduledAt.getTime() + AVERAGE_SERVICE_DURATION_MIN * 60_000),
  }
}

export function intervalsOverlap(left: TimeInterval, right: TimeInterval): boolean {
  return left.start < right.end && left.end > right.start
}

export async function findVehiclePatrimonialConflict(
  vehicleId: string,
  interval: TimeInterval,
  excludeRecordId?: string,
  db: DbClient = prisma,
): Promise<PatrimonialResourceConflict | null> {
  return db.patrimonialRecord.findFirst({
    where: {
      vehicleId,
      ...(excludeRecordId && { id: { not: excludeRecordId } }),
      status: { in: activePatrimonialStatuses as never[] },
      startedAt: { lt: interval.end },
      OR: [
        { availabilityMode: 'immediate_hold' as never },
        {
          availabilityMode: 'scheduled_window' as never,
          estimatedEndAt: { gt: interval.start },
        },
      ],
    },
    select: {
      id: true,
      type: true,
      destination: true,
      startedAt: true,
      estimatedEndAt: true,
      availabilityMode: true,
    },
    orderBy: { startedAt: 'asc' },
  }) as Promise<PatrimonialResourceConflict | null>
}

export function findCurrentVehiclePatrimonialConflict(
  vehicleId: string,
  db: DbClient = prisma,
  now = new Date(),
): Promise<PatrimonialResourceConflict | null> {
  return findVehiclePatrimonialConflict(
    vehicleId,
    { start: now, end: new Date(now.getTime() + 1) },
    undefined,
    db,
  )
}

export function findCurrentVehicleImmediateHold(
  vehicleId: string,
  db: DbClient = prisma,
  now = new Date(),
): Promise<PatrimonialResourceConflict | null> {
  return db.patrimonialRecord.findFirst({
    where: {
      vehicleId,
      status: { in: activePatrimonialStatuses as never[] },
      availabilityMode: 'immediate_hold' as never,
      startedAt: { lte: now },
    },
    select: {
      id: true, type: true, destination: true, startedAt: true,
      estimatedEndAt: true, availabilityMode: true,
    },
    orderBy: { startedAt: 'asc' },
  }) as Promise<PatrimonialResourceConflict | null>
}

export async function findDriverPatrimonialConflict(
  driverId: string,
  interval: TimeInterval,
  excludeRecordId?: string,
  db: DbClient = prisma,
): Promise<(PatrimonialResourceConflict & { movement: 'dropoff' | 'pickup' }) | null> {
  const broadStart = new Date(interval.start.getTime() - MAX_MOVEMENT_DURATION_MINUTES * 60_000)
  const records = await db.patrimonialRecord.findMany({
    where: {
      ...(excludeRecordId && { id: { not: excludeRecordId } }),
      status: { in: activePatrimonialStatuses as never[] },
      OR: [
        { dropoffDriverId: driverId, startedAt: { gt: broadStart, lt: interval.end } },
        { pickupDriverId: driverId, estimatedEndAt: { gt: broadStart, lt: interval.end } },
      ],
    },
    select: {
      id: true,
      type: true,
      destination: true,
      startedAt: true,
      estimatedEndAt: true,
      availabilityMode: true,
      dropoffDriverId: true,
      dropoffDurationMinutes: true,
      pickupDriverId: true,
      pickupDurationMinutes: true,
    },
    orderBy: { startedAt: 'asc' },
  })

  for (const record of records) {
    const base = {
      id: record.id,
      type: record.type,
      destination: record.destination,
      startedAt: record.startedAt,
      estimatedEndAt: record.estimatedEndAt,
      availabilityMode: record.availabilityMode,
    } as PatrimonialResourceConflict
    if (record.dropoffDriverId === driverId && intervalsOverlap(interval, {
      start: record.startedAt,
      end: new Date(record.startedAt.getTime() + record.dropoffDurationMinutes * 60_000),
    })) return { ...base, movement: 'dropoff' }
    if (record.pickupDriverId === driverId && record.estimatedEndAt && intervalsOverlap(interval, {
      start: record.estimatedEndAt,
      end: new Date(record.estimatedEndAt.getTime() + record.pickupDurationMinutes * 60_000),
    })) return { ...base, movement: 'pickup' }
  }
  return null
}

export async function findReservationResourceConflict(
  resource: { driverId?: string; vehicleId?: string },
  interval: TimeInterval,
  excludeReservationId?: string,
  db: DbClient = prisma,
): Promise<ReservationResourceConflict | null> {
  const resourceFilters = [
    ...(resource.driverId ? [{ driverId: resource.driverId }] : []),
    ...(resource.vehicleId ? [{ vehicleId: resource.vehicleId }] : []),
  ]
  if (resourceFilters.length === 0) return null

  const rows = await db.reservation.findMany({
    where: {
      requestDraft: false,
      archivedAt: null,
      ...(excludeReservationId && { id: { not: excludeReservationId } }),
      status: { in: [...blockingReservationStatuses] as never[] },
      OR: resourceFilters,
      scheduledAt: { lt: interval.end },
    },
    select: {
      id: true,
      folio: true,
      scheduledAt: true,
      scheduledEndAt: true,
      driverId: true,
      vehicleId: true,
    },
    orderBy: { scheduledAt: 'asc' },
  })

  return rows.find(row => intervalsOverlap(interval, reservationInterval(row.scheduledAt, row.scheduledEndAt))) ?? null
}

export function formatResourceConflictTime(value: Date): string {
  return value.toLocaleString('es-MX', {
    timeZone: 'America/Ciudad_Juarez',
    dateStyle: 'short',
    timeStyle: 'short',
  })
}
