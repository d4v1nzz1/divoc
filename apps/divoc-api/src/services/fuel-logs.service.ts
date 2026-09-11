import { prisma, Prisma } from '@divoc/db'
import type {
  CreateFuelLogPayload,
  FuelLogFilters,
} from '@divoc/shared-types'

async function writeAuditLog(
  action: 'CREATE' | 'DELETE',
  resourceId: string,
  userId: string,
  ip: string | null,
  payload?: Prisma.InputJsonValue,
): Promise<void> {
  await prisma.auditLog.create({
    data: {
      action,
      resource: 'fuel_log',
      resourceId,
      userId,
      ip: ip ?? undefined,
      payload,
    },
  })
}

const fuelLogSelect = {
  id: true,
  vehicleId: true,
  vehicle: { select: { id: true, plate: true, brand: true, model: true } },
  reservationId: true,
  driverId: true,
  driver: { select: { id: true, name: true } },
  liters: true,
  cost: true,
  odometer: true,
  filledAt: true,
  receiptUrl: true,
  notes: true,
  createdAt: true,
} as const

export async function listFuelLogs(filters: FuelLogFilters) {
  const where: Prisma.FuelLogWhereInput = {
    ...(filters.vehicleId && { vehicleId: filters.vehicleId }),
    ...(filters.driverId && { driverId: filters.driverId }),
    ...(filters.from || filters.to
      ? {
          filledAt: {
            ...(filters.from && { gte: new Date(filters.from) }),
            ...(filters.to && { lte: new Date(filters.to) }),
          },
        }
      : {}),
  }

  const [total, data] = await prisma.$transaction([
    prisma.fuelLog.count({ where }),
    prisma.fuelLog.findMany({
      where,
      select: fuelLogSelect,
      orderBy: { filledAt: 'desc' },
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

export async function createFuelLog(
  data: CreateFuelLogPayload,
  userId: string,
  ip: string | null,
) {
  const vehicle = await prisma.vehicle.findUnique({ where: { id: data.vehicleId }, select: { id: true } })
  if (!vehicle) throw Object.assign(new Error('Vehicle not found'), { statusCode: 404 })

  const fuelLog = await prisma.fuelLog.create({
    data: {
      vehicleId: data.vehicleId,
      reservationId: data.reservationId,
      driverId: data.driverId,
      liters: new Prisma.Decimal(data.liters),
      cost: new Prisma.Decimal(data.cost),
      odometer: data.odometer,
      filledAt: new Date(data.filledAt),
      receiptUrl: data.receiptUrl,
      notes: data.notes?.trim(),
    },
    select: fuelLogSelect,
  })

  await writeAuditLog('CREATE', fuelLog.id, userId, ip, {
    vehicleId: fuelLog.vehicleId,
    liters: data.liters,
    cost: data.cost,
  } satisfies Prisma.InputJsonObject)

  return fuelLog
}

export async function deleteFuelLog(id: string, userId: string, ip: string | null) {
  const existing = await prisma.fuelLog.findUnique({ where: { id }, select: { id: true, status: true } })
  if (!existing) throw Object.assign(new Error('Fuel log not found'), { statusCode: 404 })
  if (existing.status === 'complete') {
    throw Object.assign(new Error('Los movimientos confirmados no pueden eliminarse'), { statusCode: 409 })
  }

  await prisma.fuelLog.delete({ where: { id } })
  await writeAuditLog('DELETE', id, userId, ip)
}
