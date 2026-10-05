import { prisma, Prisma } from '@divoc/db'
import type {
  CreateVehiclePayload,
  UpdateVehiclePayload,
  VehicleFilters,
  VehicleBalanceFilters,
  CreateVehiclePhotoPayload,
  ReorderVehiclePhotosPayload,
} from '@divoc/shared-types'
import { ACTIVE_PATRIMONIAL_STATUSES } from '@divoc/shared-types'
import { businessDateKey, businessDateTimeToInstant } from '@divoc/shared-types'
import { findCurrentVehiclePatrimonialConflict } from '../lib/resource-availability'

const cleaningPatrimonialTypes = new Set(['deep_cleaning', 'cleaning', 'full_wash'])
const MAX_VEHICLE_PHOTOS = 6
const MAX_VEHICLE_PHOTO_BYTES = 900_000

const vehiclePhotoMetadataSelect = {
  id: true,
  mimeType: true,
  originalName: true,
  sortOrder: true,
  createdAt: true,
} satisfies Prisma.VehiclePhotoSelect

const vehiclePhotoOrderBy: Prisma.VehiclePhotoOrderByWithRelationInput[] = [
  { sortOrder: 'asc' },
  { createdAt: 'asc' },
]

async function writeAuditLog(
  action: 'CREATE' | 'UPDATE' | 'DELETE',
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
  ownerName: true,
  vehicleType: true,
  brand: true,
  model: true,
  year: true,
  color: true,
  capacity: true,
  publicName: true,
  publicSize: true,
  luggageCapacity: true,
  status: true,
  oilType: true,
  aquacarClubAmount: true,
  sentriStatus: true,
  lastService: true,
  nextService: true,
  currentOdometerKm: true,
  createdAt: true,
  updatedAt: true,
  photos: {
    select: vehiclePhotoMetadataSelect,
    orderBy: vehiclePhotoOrderBy,
    take: 1,
  },
} satisfies Prisma.VehicleSelect

const vehicleDetailSelect = {
  ...vehicleSummarySelect,
  vin: true,
  insurance: true,
  notes: true,
  photos: {
    select: vehiclePhotoMetadataSelect,
    orderBy: vehiclePhotoOrderBy,
  },
} satisfies Prisma.VehicleSelect

export async function listVehicles(filters: VehicleFilters) {
  const where: Prisma.VehicleWhereInput = {
    ...(filters.search && { OR: ['plate', 'brand', 'model'].map(field => ({ [field]: { contains: filters.search, mode: 'insensitive' } })) }),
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

  const now = new Date()
  const currentPatrimonial = data.length === 0 ? [] : await prisma.patrimonialRecord.findMany({
    where: {
      vehicleId: { in: data.map(vehicle => vehicle.id) },
      status: { in: [...ACTIVE_PATRIMONIAL_STATUSES] as never[] },
      startedAt: { lte: now },
      OR: [
        { availabilityMode: 'immediate_hold' as never },
        { availabilityMode: 'scheduled_window' as never, estimatedEndAt: { gt: now } },
      ],
    },
    select: { vehicleId: true, type: true },
  })
  const patrimonialTypeByVehicle = new Map(currentPatrimonial.map(record => [record.vehicleId, record.type]))

  return {
    data: data.map(vehicle => {
      const type = patrimonialTypeByVehicle.get(vehicle.id)
      if (!type || vehicle.status === 'in_service' || vehicle.status === 'inactive') return vehicle
      return { ...vehicle, status: cleaningPatrimonialTypes.has(type) ? 'cleaning' as const : 'maintenance' as const }
    }),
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

  const block = await findCurrentVehiclePatrimonialConflict(id)
  if (!block || vehicle.status === 'in_service' || vehicle.status === 'inactive') return vehicle
  return {
    ...vehicle,
    status: cleaningPatrimonialTypes.has(block.type) ? 'cleaning' as const : 'maintenance' as const,
  }
}

export async function addVehiclePhoto(
  vehicleId: string,
  payload: CreateVehiclePhotoPayload,
  userId: string,
  ip: string | null,
) {
  const [vehicle, photoCount, orderAggregate] = await Promise.all([
    prisma.vehicle.findUnique({ where: { id: vehicleId }, select: { id: true } }),
    prisma.vehiclePhoto.count({ where: { vehicleId } }),
    prisma.vehiclePhoto.aggregate({ where: { vehicleId }, _max: { sortOrder: true } }),
  ])
  if (!vehicle) throw Object.assign(new Error('Vehicle not found'), { statusCode: 404 })
  if (photoCount >= MAX_VEHICLE_PHOTOS) {
    throw Object.assign(new Error(`A vehicle can have up to ${MAX_VEHICLE_PHOTOS} photos`), { statusCode: 409 })
  }

  const { mimeType, data } = decodeVehiclePhoto(payload.dataUrl)
  const photo = await prisma.vehiclePhoto.create({
    data: {
      vehicleId,
      mimeType,
      originalName: payload.originalName?.trim(),
      data,
      sortOrder: (orderAggregate._max.sortOrder ?? -1) + 1,
    },
    select: vehiclePhotoMetadataSelect,
  })
  await writeAuditLog('UPDATE', vehicleId, userId, ip, {
    operation: 'photo_added',
    photoId: photo.id,
    bytes: data.length,
  } satisfies Prisma.InputJsonObject)
  return photo
}

export async function reorderVehiclePhotos(
  vehicleId: string,
  payload: ReorderVehiclePhotosPayload,
  userId: string,
  ip: string | null,
) {
  const photos = await prisma.vehiclePhoto.findMany({
    where: { vehicleId },
    select: { id: true },
  })
  if (photos.length === 0) throw Object.assign(new Error('Vehicle has no photos'), { statusCode: 404 })
  const existingIds = new Set(photos.map(photo => photo.id))
  if (
    payload.photoIds.length !== photos.length
    || new Set(payload.photoIds).size !== photos.length
    || payload.photoIds.some(id => !existingIds.has(id))
  ) {
    throw Object.assign(new Error('Photo order must include every vehicle photo exactly once'), { statusCode: 400 })
  }

  await prisma.$transaction(payload.photoIds.map((id, sortOrder) =>
    prisma.vehiclePhoto.update({ where: { id }, data: { sortOrder } }),
  ))
  await writeAuditLog('UPDATE', vehicleId, userId, ip, {
    operation: 'photos_reordered',
    photoIds: payload.photoIds,
  } satisfies Prisma.InputJsonObject)
  return prisma.vehiclePhoto.findMany({
    where: { vehicleId },
    select: vehiclePhotoMetadataSelect,
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
  })
}

export async function deleteVehiclePhoto(
  vehicleId: string,
  photoId: string,
  userId: string,
  ip: string | null,
) {
  const photo = await prisma.vehiclePhoto.findFirst({
    where: { id: photoId, vehicleId },
    select: { id: true },
  })
  if (!photo) throw Object.assign(new Error('Vehicle photo not found'), { statusCode: 404 })

  await prisma.vehiclePhoto.delete({ where: { id: photoId } })
  const remaining = await prisma.vehiclePhoto.findMany({
    where: { vehicleId },
    select: { id: true },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
  })
  if (remaining.length > 0) {
    await prisma.$transaction(remaining.map((item, sortOrder) =>
      prisma.vehiclePhoto.update({ where: { id: item.id }, data: { sortOrder } }),
    ))
  }
  await writeAuditLog('UPDATE', vehicleId, userId, ip, {
    operation: 'photo_deleted',
    photoId,
  } satisfies Prisma.InputJsonObject)
}

export async function getVehiclePhotoContent(photoId: string) {
  const photo = await prisma.vehiclePhoto.findUnique({
    where: { id: photoId },
    select: { data: true, mimeType: true },
  })
  if (!photo) throw Object.assign(new Error('Vehicle photo not found'), { statusCode: 404 })
  return photo
}

function decodeVehiclePhoto(dataUrl: string): { mimeType: string; data: Buffer } {
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl)
  if (!match) throw Object.assign(new Error('Invalid vehicle photo'), { statusCode: 400 })
  const mimeType = match[1]
  const encoded = match[2]
  if (!mimeType || !encoded) throw Object.assign(new Error('Invalid vehicle photo'), { statusCode: 400 })
  const data = Buffer.from(encoded, 'base64')
  if (data.length === 0 || data.length > MAX_VEHICLE_PHOTO_BYTES) {
    throw Object.assign(new Error('Vehicle photo must be smaller than 900 KB'), { statusCode: 413 })
  }
  const valid = mimeType === 'image/jpeg'
    ? data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff
    : mimeType === 'image/png'
      ? data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
      : data.subarray(0, 4).toString('ascii') === 'RIFF' && data.subarray(8, 12).toString('ascii') === 'WEBP'
  if (!valid) throw Object.assign(new Error('Vehicle photo content does not match its format'), { statusCode: 400 })
  return { mimeType, data }
}

export async function getVehicleBalance(id: string, filters: VehicleBalanceFilters) {
  const vehicle = await prisma.vehicle.findUnique({
    where: { id },
    select: { id: true, plate: true, pettyCashBalance: true },
  })
  if (!vehicle) {
    throw Object.assign(new Error('Vehicle not found'), { statusCode: 404 })
  }

  const from = filters.from ? new Date(filters.from) : undefined
  const to = filters.to ? new Date(filters.to) : undefined
  const dateRange = (from || to) ? { ...(from && { gte: from }), ...(to && { lte: to }) } : undefined

  const [services, expenses, patrimonialRecords] = await prisma.$transaction([
    prisma.service.findMany({
      where: {
        reservation: {
          vehicleId: id,
          status: 'completed',
          ...(dateRange && { completedAt: dateRange }),
        },
      },
      select: { total: true },
    }),
    prisma.vehicleExpense.findMany({
      where: {
        vehicleId: id,
        ...(dateRange && { incurredAt: dateRange }),
      },
      select: { amount: true, category: true },
    }),
    prisma.patrimonialRecord.findMany({
      where: {
        vehicleId: id,
        finalCost: { not: null },
        ...(dateRange && { completedAt: dateRange }),
      },
      select: { finalCost: true },
    }),
  ])

  const revenue = services.reduce((sum, s) => sum + Number(s.total), 0)
  const expensesCost = expenses.reduce((sum, e) => sum + Number(e.amount), 0)
  const patrimonialCost = patrimonialRecords.reduce((sum, r) => sum + Number(r.finalCost ?? 0), 0)
  const costs = expensesCost + patrimonialCost

  return {
    vehicle: { id: vehicle.id, plate: vehicle.plate },
    pettyCashBalance: vehicle.pettyCashBalance,
    revenue,
    costs,
    expensesCost,
    patrimonialCost,
    utility: revenue - costs,
    tripCount: services.length,
    expensesByCategory: expenses.reduce<Record<string, number>>((acc, e) => {
      acc[e.category] = (acc[e.category] ?? 0) + Number(e.amount)
      return acc
    }, {}),
  }
}

export async function getFleetSummary() {
  const now = new Date()
  const monthStart = businessDateTimeToInstant(`${businessDateKey(now).slice(0, 7)}-01`, '00:00')
  const next30 = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000)

  const [vehicles, activeRecords, monthlyServices] = await prisma.$transaction([
    prisma.vehicle.findMany({
      select: {
        id: true,
        status: true,
        nextService: true,
        aquacarClubAmount: true,
      },
    }),
    prisma.patrimonialRecord.findMany({
      where: { status: { in: [...ACTIVE_PATRIMONIAL_STATUSES] as never[] } },
      select: {
        id: true, vehicleId: true, type: true, availabilityMode: true,
        startedAt: true, estimatedEndAt: true,
      },
    }),
    prisma.service.findMany({
      where: {
        reservation: {
          status: 'completed',
          completedAt: { gte: monthStart },
        },
      },
      select: { total: true },
    }),
  ])

  const currentPatrimonialByVehicle = new Map(activeRecords
    .filter(record => record.startedAt <= now && (
      record.availabilityMode === 'immediate_hold'
      || (record.estimatedEndAt !== null && record.estimatedEndAt > now)
    ))
    .map(record => [record.vehicleId, record.type]))
  const effectiveVehicles = vehicles.map(vehicle => {
    const type = currentPatrimonialByVehicle.get(vehicle.id)
    if (!type || vehicle.status === 'in_service' || vehicle.status === 'inactive') return vehicle
    return { ...vehicle, status: cleaningPatrimonialTypes.has(type) ? 'cleaning' as const : 'maintenance' as const }
  })
  const total = effectiveVehicles.length
  const available = effectiveVehicles.filter(vehicle => vehicle.status === 'available').length
  const inService = effectiveVehicles.filter(vehicle => vehicle.status === 'in_service').length
  const maintenance = effectiveVehicles.filter(vehicle => vehicle.status === 'maintenance' || vehicle.status === 'cleaning').length
  const inactive = vehicles.filter(vehicle => vehicle.status === 'inactive').length
  const activeVehicles = total - inactive
  const upcomingMaintenance = vehicles.filter(vehicle =>
    vehicle.nextService && vehicle.nextService >= now && vehicle.nextService <= next30,
  ).length
  const overdueMaintenance = vehicles.filter(vehicle =>
    vehicle.nextService && vehicle.nextService < now,
  ).length
  const overdueInterventions = activeRecords.filter(record =>
    record.estimatedEndAt && record.estimatedEndAt < now,
  ).length
  const monthlyRevenue = monthlyServices.reduce((sum, service) => sum + Number(service.total), 0)
  const averageRevenuePerTrip = monthlyServices.length > 0
    ? monthlyRevenue / monthlyServices.length
    : 0
  const estimatedIdleOpportunity = available * averageRevenuePerTrip * 4
  const aquacarMonthlyCost = vehicles.reduce(
    (sum, vehicle) => sum + Number(vehicle.aquacarClubAmount ?? 0),
    0,
  )

  return {
    generatedAt: now.toISOString(),
    fleet: {
      total,
      active: activeVehicles,
      available,
      inService,
      maintenance,
      inactive,
      availabilityPct: activeVehicles > 0 ? Math.round((available / activeVehicles) * 100) : 0,
    },
    interventions: {
      active: activeRecords.length,
      overdue: overdueInterventions,
    },
    maintenance: {
      upcoming30Days: upcomingMaintenance,
      overdue: overdueMaintenance,
    },
    economics: {
      monthlyRevenue,
      completedTripsThisMonth: monthlyServices.length,
      averageRevenuePerTrip,
      estimatedIdleOpportunity,
      aquacarMonthlyCost,
    },
  }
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
        ownerName: data.ownerName?.trim(),
        vehicleType: data.vehicleType?.trim(),
        brand: data.brand.trim(),
        model: data.model.trim(),
        year: data.year,
        color: data.color?.trim(),
        capacity: data.capacity,
        publicName: data.publicName,
        publicSize: data.publicSize,
        luggageCapacity: data.luggageCapacity,
        vin: data.vin?.trim().toUpperCase(),
        insurance: data.insurance,
        oilType: data.oilType?.trim(),
        aquacarClubAmount: data.aquacarClubAmount,
        sentriStatus: (data.sentriStatus ?? 'pending') as never,
        status: (data.status ?? 'available') as never,
        notes: data.notes?.trim(),
        lastService: data.lastService ? new Date(data.lastService) : undefined,
        nextService: data.nextService ? new Date(data.nextService) : undefined,
        currentOdometerKm: data.currentOdometerKm,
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
    select: { id: true, currentOdometerKm: true },
  })

  if (!existing) {
    throw Object.assign(new Error('Vehicle not found'), { statusCode: 404 })
  }

  if (data.currentOdometerKm !== undefined) {
    const latestReading = await prisma.fuelLog.findFirst({
      where: { vehicleId: id, odometer: { not: null } },
      orderBy: [{ filledAt: 'desc' }, { createdAt: 'desc' }],
      select: { odometer: true },
    })
    const minimumOdometer = Math.max(existing.currentOdometerKm ?? 0, latestReading?.odometer ?? 0)
    if (data.currentOdometerKm < minimumOdometer) {
      throw Object.assign(new Error('El odómetro vigente no puede ser menor que la última lectura registrada'), { statusCode: 422 })
    }
  }

  if (data.status !== undefined) {
    // While a patrimonial intervention is active, it owns the vehicle status
    // (maintenance/cleaning) — the only way out is releasing/cancelling the
    // record, not a manual status edit here.
    const activePatrimonialRecord = await findCurrentVehiclePatrimonialConflict(id)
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
        ...(data.ownerName !== undefined && { ownerName: data.ownerName?.trim() || null }),
        ...(data.vehicleType !== undefined && { vehicleType: data.vehicleType?.trim() || null }),
        ...(data.brand !== undefined && { brand: data.brand.trim() }),
        ...(data.model !== undefined && { model: data.model.trim() }),
        ...(data.year !== undefined && { year: data.year }),
        ...(data.color !== undefined && { color: data.color?.trim() || null }),
        ...(data.capacity !== undefined && { capacity: data.capacity }),
        ...(data.publicName !== undefined && { publicName: data.publicName }),
        ...(data.publicSize !== undefined && { publicSize: data.publicSize }),
        ...(data.luggageCapacity !== undefined && { luggageCapacity: data.luggageCapacity }),
        ...(data.vin !== undefined && { vin: data.vin?.trim().toUpperCase() || null }),
        ...(data.insurance !== undefined && { insurance: data.insurance ?? Prisma.JsonNull }),
        ...(data.oilType !== undefined && { oilType: data.oilType?.trim() || null }),
        ...(data.aquacarClubAmount !== undefined && { aquacarClubAmount: data.aquacarClubAmount ?? null }),
        ...(data.sentriStatus !== undefined && { sentriStatus: data.sentriStatus as never }),
        ...(data.status !== undefined && { status: data.status as never }),
        ...(data.notes !== undefined && { notes: data.notes?.trim() || null }),
        ...(data.lastService !== undefined && {
          lastService: data.lastService ? new Date(data.lastService) : null,
        }),
        ...(data.nextService !== undefined && {
          nextService: data.nextService ? new Date(data.nextService) : null,
        }),
        ...(data.currentOdometerKm !== undefined && { currentOdometerKm: data.currentOdometerKm }),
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
