import { prisma, Prisma } from '@divoc/db'
import type {
  CreateVehiclePayload,
  UpdateVehiclePayload,
  VehicleFilters,
} from '@divoc/shared-types'
import { ACTIVE_PATRIMONIAL_STATUSES } from '@divoc/shared-types'

async function writeAuditLog(
  action: 'CREATE' | 'UPDATE',
  resourceId: string,
  userId: string,
  ip: string | null,
  payload?: Prisma.InputJsonValue,
): Promise<void> {
  await prisma.auditLog.create({
    data: {
      action,
      resource: 'vehicle',
      resourceId,
      userId,
      ip: ip ?? undefined,
      payload,
    },
  })
}

const vehicleSummarySelect = {
  id: true,
  plate: true,
  econNumber: true,
  brand: true,
  model: true,
  year: true,
  color: true,
  capacity: true,
  status: true,
  lastService: true,
  nextService: true,
  createdAt: true,
  updatedAt: true,
} as const

const vehicleDetailSelect = {
  ...vehicleSummarySelect,
  vin: true,
  insurance: true,
  notes: true,
} as const

export async function listVehicles(filters: VehicleFilters) {
  const where: Prisma.VehicleWhereInput = {
    ...(filters.status && { status: filters.status as never }),
  }

  const [total, data] = await prisma.$transaction([
    prisma.vehicle.count({ where }),
    prisma.vehicle.findMany({
      where,
      select: vehicleSummarySelect,
      orderBy: [{ status: 'asc' }, { plate: 'asc' }],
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

export async function getVehicle(id: string) {
  const vehicle = await prisma.vehicle.findUnique({
    where: { id },
    select: vehicleDetailSelect,
  })

  if (!vehicle) {
    throw Object.assign(new Error('Vehicle not found'), { statusCode: 404 })
  }

  return vehicle
}

export async function createVehicle(
  data: CreateVehiclePayload,
  userId: string,
  ip: string | null,
) {
  try {
    const vehicle = await prisma.vehicle.create({
      data: {
        plate: data.plate.trim().toUpperCase(),
        econNumber: data.econNumber?.trim(),
        brand: data.brand.trim(),
        model: data.model.trim(),
        year: data.year,
        color: data.color?.trim(),
        capacity: data.capacity,
        vin: data.vin?.trim().toUpperCase(),
        insurance: data.insurance,
        status: (data.status ?? 'available') as never,
        notes: data.notes?.trim(),
        lastService: data.lastService ? new Date(data.lastService) : undefined,
        nextService: data.nextService ? new Date(data.nextService) : undefined,
      },
      select: vehicleDetailSelect,
    })

    await writeAuditLog('CREATE', vehicle.id, userId, ip, {
      plate: vehicle.plate,
      status: vehicle.status,
    } satisfies Prisma.InputJsonObject)

    return vehicle
  } catch (err) {
    handleKnownPrismaError(err)
    throw err
  }
}

export async function updateVehicle(
  id: string,
  data: UpdateVehiclePayload,
  userId: string,
  ip: string | null,
) {
  const existing = await prisma.vehicle.findUnique({
    where: { id },
    select: { id: true },
  })

  if (!existing) {
    throw Object.assign(new Error('Vehicle not found'), { statusCode: 404 })
  }

  if (data.status !== undefined && data.status !== 'maintenance') {
    const activePatrimonialRecord = await prisma.patrimonialRecord.findFirst({
      where: {
        vehicleId: id,
        status: { in: [...ACTIVE_PATRIMONIAL_STATUSES] as never[] },
      },
      select: { id: true },
    })
    if (activePatrimonialRecord) {
      throw Object.assign(
        new Error('Vehicle has an active patrimonial record'),
        { statusCode: 409 },
      )
    }
  }

  try {
    const vehicle = await prisma.vehicle.update({
      where: { id },
      data: {
        ...(data.plate !== undefined && { plate: data.plate.trim().toUpperCase() }),
        ...(data.econNumber !== undefined && { econNumber: data.econNumber?.trim() || null }),
        ...(data.brand !== undefined && { brand: data.brand.trim() }),
        ...(data.model !== undefined && { model: data.model.trim() }),
        ...(data.year !== undefined && { year: data.year }),
        ...(data.color !== undefined && { color: data.color?.trim() || null }),
        ...(data.capacity !== undefined && { capacity: data.capacity }),
        ...(data.vin !== undefined && { vin: data.vin?.trim().toUpperCase() || null }),
        ...(data.insurance !== undefined && { insurance: data.insurance ?? Prisma.JsonNull }),
        ...(data.status !== undefined && { status: data.status as never }),
        ...(data.notes !== undefined && { notes: data.notes?.trim() || null }),
        ...(data.lastService !== undefined && {
          lastService: data.lastService ? new Date(data.lastService) : null,
        }),
        ...(data.nextService !== undefined && {
          nextService: data.nextService ? new Date(data.nextService) : null,
        }),
      },
      select: vehicleDetailSelect,
    })

    await writeAuditLog('UPDATE', id, userId, ip, {
      fields: Object.keys(data),
    } satisfies Prisma.InputJsonObject)

    return vehicle
  } catch (err) {
    handleKnownPrismaError(err)
    throw err
  }
}

function handleKnownPrismaError(err: unknown): void {
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
    const fields = Array.isArray(err.meta?.target) ? err.meta.target.join(', ') : 'unique field'
    throw Object.assign(new Error(`Duplicate value for ${fields}`), { statusCode: 409 })
  }
}
