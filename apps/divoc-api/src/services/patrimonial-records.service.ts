import { prisma, Prisma } from '@divoc/db'
import {
  ACTIVE_PATRIMONIAL_STATUSES,
  type CreatePatrimonialRecordPayload,
  type PatrimonialRecordFilters,
  type PatrimonialType,
  type ReleasePatrimonialRecordPayload,
  type UpdatePatrimonialRecordPayload,
} from '@divoc/shared-types'

const activeStatuses = [...ACTIVE_PATRIMONIAL_STATUSES]

const CLEANING_TYPES: readonly PatrimonialType[] = [
  'interior_cleaning', 'exterior_cleaning', 'full_wash', 'detailing',
]

// Cleaning-type interventions block the unit as `cleaning`, everything else as
// `maintenance` — keeps the client's requested 6-state vehicle status meaningful
// instead of collapsing every intervention into a single "maintenance" bucket.
function vehicleStatusForPatrimonialType(type: PatrimonialType): 'maintenance' | 'cleaning' {
  return CLEANING_TYPES.includes(type) ? 'cleaning' : 'maintenance'
}

const recordSelect = {
  id: true,
  type: true,
  status: true,
  priority: true,
  startedAt: true,
  estimatedEndAt: true,
  completedAt: true,
  provider: true,
  responsible: true,
  estimatedCost: true,
  finalCost: true,
  notes: true,
  createdAt: true,
  updatedAt: true,
  vehicle: {
    select: {
      id: true,
      plate: true,
      econNumber: true,
      brand: true,
      model: true,
      year: true,
      status: true,
    },
  },
} as const

export async function listPatrimonialRecords(filters: PatrimonialRecordFilters) {
  const where: Prisma.PatrimonialRecordWhereInput = {
    ...(filters.status && { status: filters.status as never }),
    ...(filters.type && { type: filters.type as never }),
    ...(filters.vehicleId && { vehicleId: filters.vehicleId }),
    ...(filters.active === true && { status: { in: activeStatuses as never[] } }),
    ...(filters.active === false && { status: { in: ['released', 'cancelled'] } }),
  }

  const [total, data] = await prisma.$transaction([
    prisma.patrimonialRecord.count({ where }),
    prisma.patrimonialRecord.findMany({
      where,
      select: recordSelect,
      orderBy: [{ status: 'asc' }, { startedAt: 'desc' }],
      skip: (filters.page - 1) * filters.limit,
      take: filters.limit,
    }),
  ])

  return {
    data,
    meta: {
      page: filters.page,
      limit: filters.limit,
      total,
      totalPages: Math.ceil(total / filters.limit),
    },
  }
}

export async function createPatrimonialRecord(
  data: CreatePatrimonialRecordPayload,
  userId: string,
  ip: string | null,
) {
  try {
    return await prisma.$transaction(async tx => {
      const vehicle = await tx.vehicle.findUnique({
        where: { id: data.vehicleId },
        select: { id: true, status: true },
      })
      if (!vehicle) throw statusError('Vehicle not found', 404)
      if (vehicle.status === 'in_service' || vehicle.status === 'inactive') {
        throw statusError('Vehicle is not eligible for a patrimonial intervention', 409)
      }

      const activeRecord = await tx.patrimonialRecord.findFirst({
        where: {
          vehicleId: data.vehicleId,
          status: { in: activeStatuses as never[] },
        },
        select: { id: true },
      })
      if (activeRecord) throw statusError('Vehicle already has an active patrimonial record', 409)

      const record = await tx.patrimonialRecord.create({
        data: {
          vehicleId: data.vehicleId,
          type: data.type as never,
          status: data.status as never,
          priority: data.priority as never,
          startedAt: new Date(data.startedAt),
          estimatedEndAt: data.estimatedEndAt ? new Date(data.estimatedEndAt) : undefined,
          provider: clean(data.provider),
          responsible: clean(data.responsible),
          estimatedCost: data.estimatedCost === undefined
            ? undefined
            : new Prisma.Decimal(data.estimatedCost),
          notes: clean(data.notes),
        },
        select: recordSelect,
      })

      await tx.vehicle.update({
        where: { id: data.vehicleId },
        data: { status: vehicleStatusForPatrimonialType(data.type) },
      })
      await tx.auditLog.create({
        data: {
          action: 'CREATE',
          resource: 'patrimonial_record',
          resourceId: record.id,
          userId,
          ip: ip ?? undefined,
          payload: {
            vehicleId: data.vehicleId,
            type: data.type,
            status: data.status,
          },
        },
      })

      return record
    })
  } catch (error) {
    handleKnownError(error)
  }
}

export async function updatePatrimonialRecord(
  id: string,
  data: UpdatePatrimonialRecordPayload,
  userId: string,
  ip: string | null,
) {
  try {
    return await prisma.$transaction(async tx => {
      const existing = await tx.patrimonialRecord.findUnique({
        where: { id },
        select: { id: true, vehicleId: true, status: true, type: true },
      })
      if (!existing) throw statusError('Patrimonial record not found', 404)
      if (existing.status === 'released' || existing.status === 'cancelled') {
        throw statusError('Finalized patrimonial records cannot be modified', 422)
      }

      const completed = data.status === 'released' || data.status === 'cancelled'
      const record = await tx.patrimonialRecord.update({
        where: { id },
        data: {
          ...(data.type !== undefined && { type: data.type as never }),
          ...(data.status !== undefined && { status: data.status as never }),
          ...(data.priority !== undefined && { priority: data.priority as never }),
          ...(data.startedAt !== undefined && { startedAt: new Date(data.startedAt) }),
          ...(data.estimatedEndAt !== undefined && {
            estimatedEndAt: data.estimatedEndAt ? new Date(data.estimatedEndAt) : null,
          }),
          ...(data.provider !== undefined && { provider: clean(data.provider) }),
          ...(data.responsible !== undefined && { responsible: clean(data.responsible) }),
          ...(data.estimatedCost !== undefined && {
            estimatedCost: data.estimatedCost === null ? null : new Prisma.Decimal(data.estimatedCost),
          }),
          ...(data.finalCost !== undefined && {
            finalCost: data.finalCost === null ? null : new Prisma.Decimal(data.finalCost),
          }),
          ...(data.notes !== undefined && { notes: clean(data.notes) }),
          ...(completed && { completedAt: new Date() }),
        },
        select: recordSelect,
      })

      if (completed) {
        await releaseVehicleIfUnblocked(tx, existing.vehicleId)
      } else {
        await tx.vehicle.update({
          where: { id: existing.vehicleId },
          data: { status: vehicleStatusForPatrimonialType((data.type ?? existing.type) as PatrimonialType) },
        })
      }

      await tx.auditLog.create({
        data: {
          action: 'UPDATE',
          resource: 'patrimonial_record',
          resourceId: id,
          userId,
          ip: ip ?? undefined,
          payload: { fields: Object.keys(data), status: data.status },
        },
      })

      return record
    })
  } catch (error) {
    handleKnownError(error)
  }
}

export async function releasePatrimonialRecord(
  id: string,
  data: ReleasePatrimonialRecordPayload,
  userId: string,
  ip: string | null,
) {
  return updatePatrimonialRecord(id, {
    status: 'released',
    finalCost: data.finalCost,
    notes: data.notes,
  }, userId, ip)
}

async function releaseVehicleIfUnblocked(
  tx: Prisma.TransactionClient,
  vehicleId: string,
): Promise<void> {
  const remaining = await tx.patrimonialRecord.count({
    where: {
      vehicleId,
      status: { in: activeStatuses as never[] },
    },
  })
  if (remaining === 0) {
    await tx.vehicle.update({
      where: { id: vehicleId },
      data: { status: 'available' },
    })
  }
}

function clean(value: string | null | undefined): string | null | undefined {
  if (value === undefined) return undefined
  return value?.trim() || null
}

function statusError(message: string, statusCode: number): Error & { statusCode: number } {
  return Object.assign(new Error(message), { statusCode })
}

function handleKnownError(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    throw statusError('Vehicle already has an active patrimonial record', 409)
  }
  throw error
}
