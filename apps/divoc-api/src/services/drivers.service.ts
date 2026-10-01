import { prisma, Prisma } from '@divoc/db'
import { ACTIVE_PATRIMONIAL_STATUSES } from '@divoc/shared-types'
import { findDriverPatrimonialConflict } from '../lib/resource-availability'
import type {
  CreateDriverPayload,
  UpdateDriverPayload,
  DriverFilters,
  CompleteDriverPayload,
} from '@divoc/shared-types'
import { emitToOps, emitDashboardUpdate } from '../realtime/socket'
import { driverPhotoSelect, withTalentPhoto } from './profile-photo'
import { publishRealtimeChange } from '../realtime/publisher'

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
      resource: 'driver',
      resourceId,
      userId,
      ip: ip ?? undefined,
      payload,
    },
  })
}

const driverSummarySelect = {
  id: true,
  name: true,
  ...driverPhotoSelect,
  phone: true,
  license: true,
  licenseExpiry: true,
  status: true,
  modality: true,
  rating: true,
  createdAt: true,
  updatedAt: true,
} as const

const driverDetailSelect = {
  ...driverSummarySelect,
  userAccount: { select: { id: true, profilePhoto: true, name: true, email: true } },
  email: true,
  commissionPct: true,
  baseSalary: true,
  documents: true,
  notes: true,
} as const

export async function listDrivers(filters: DriverFilters) {
  const where: Prisma.DriverWhereInput = {
    ...(filters.search && { name: { contains: filters.search, mode: 'insensitive' as const } }),
    ...(filters.status && { status: filters.status as never }),
    ...(filters.modality && { modality: filters.modality as never }),
  }

  const [total, data] = await prisma.$transaction([
    prisma.driver.count({ where }),
    prisma.driver.findMany({
      where,
      select: driverSummarySelect,
      orderBy: [{ status: 'asc' }, { name: 'asc' }],
      skip: (filters.page - 1) * filters.limit,
      take: filters.limit,
    }),
  ])

  return {
    data: data.map(withTalentPhoto),
    meta: {
      page: filters.page,
      limit: filters.limit,
      total,
      totalPages: Math.ceil(total / filters.limit),
    },
  }
}

export async function getDriver(id: string) {
  const driver = await prisma.driver.findUnique({
    where: { id },
    select: driverDetailSelect,
  })

  if (!driver) {
    throw Object.assign(new Error('Driver not found'), { statusCode: 404 })
  }

  return { ...withTalentPhoto(driver), identityManagedByTalent: Boolean(driver.userAccount),
    ...(driver.userAccount && { name: driver.userAccount.name, email: driver.userAccount.email }) }
}

const pendingSelect = { id: true, name: true, email: true, profilePhoto: true, active: true } as const

export async function listPendingDrivers(filters: Pick<DriverFilters, 'page' | 'limit' | 'search'>) {
  const where: Prisma.UserWhereInput = { role: 'driver', driverId: null,
    ...(filters.search && { OR: [
      { name: { contains: filters.search, mode: 'insensitive' as const } },
      { email: { contains: filters.search, mode: 'insensitive' as const } },
    ] }),
  }
  const [total, data] = await prisma.$transaction([
    prisma.user.count({ where }),
    prisma.user.findMany({ where, select: pendingSelect, orderBy: [{ name: 'asc' }, { id: 'asc' }],
      skip: (filters.page - 1) * filters.limit, take: filters.limit }),
  ])
  return { data, meta: { page: filters.page, limit: filters.limit, total, totalPages: Math.ceil(total / filters.limit) } }
}

export async function getPendingDriver(accountId: string) {
  const account = await prisma.user.findUnique({ where: { id: accountId },
    select: { ...pendingSelect, role: true, driverId: true } })
  if (!account || account.role !== 'driver') {
    throw Object.assign(new Error('La cuenta de conductor no existe'), { statusCode: 404 })
  }
  if (account.driverId) {
    throw Object.assign(new Error('Esta cuenta ya tiene expediente. Actualice Choferes.'), { statusCode: 409 })
  }
  const { role: _role, driverId: _driverId, ...pending } = account
  return pending
}

export async function completeDriver(accountId: string, data: CompleteDriverPayload, actorId: string, ip: string | null) {
  try {
    const driver = await prisma.$transaction(async tx => {
      const account = await tx.user.findUnique({ where: { id: accountId },
        select: { ...pendingSelect, role: true, driverId: true } })
      if (!account || account.role !== 'driver') {
        throw Object.assign(new Error('La cuenta de conductor no existe'), { statusCode: 404 })
      }
      if (account.driverId) {
        throw Object.assign(new Error('Esta cuenta ya tiene expediente. Actualice Choferes.'), { statusCode: 409 })
      }
      const created = await tx.driver.create({ data: {
        ...data, name: account.name, email: account.email,
        phone: data.phone?.trim(), license: data.license.trim().toUpperCase(),
        licenseExpiry: data.licenseExpiry ? new Date(data.licenseExpiry) : undefined,
        status: data.status ?? 'available', notes: data.notes?.trim(),
      }, select: { id: true } })
      // Conditional claim plus serializable isolation prevents concurrent completions,
      // role changes or deletions from leaving an orphan operational record.
      const claimed = await tx.user.updateMany({
        where: { id: accountId, role: 'driver', driverId: null }, data: { driverId: created.id },
      })
      if (claimed.count !== 1) {
        throw Object.assign(new Error('La cuenta cambió mientras se guardaba. Actualice Choferes.'), { statusCode: 409 })
      }
      await tx.auditLog.create({ data: { action: 'CREATE', resource: 'driver', resourceId: created.id,
        userId: actorId, ip: ip ?? undefined, payload: { accountId, license: data.license.trim().toUpperCase() } } })
      await tx.auditLog.create({ data: { action: 'UPDATE', resource: 'user_account', resourceId: accountId,
        userId: actorId, ip: ip ?? undefined, payload: { driverId: created.id, fields: ['driverId'] } } })
      return tx.driver.findUniqueOrThrow({ where: { id: created.id }, select: driverDetailSelect })
    }, { isolationLevel: 'Serializable' })
    publishRealtimeChange({ entity: 'driver', entityId: driver.id, operation: 'created',
      topics: ['drivers', 'audit'], audience: { ops: true, driverUserIds: [accountId] } })
    return { ...withTalentPhoto(driver), identityManagedByTalent: true }
  } catch (err) {
    handleKnownPrismaError(err)
    throw err
  }
}

export async function createDriver(
  data: CreateDriverPayload,
  userId: string,
  ip: string | null,
) {
  try {
    const driver = await prisma.driver.create({
      data: {
        name: data.name.trim(),
        phone: data.phone?.trim(),
        email: data.email?.trim().toLowerCase(),
        license: data.license.trim().toUpperCase(),
        licenseExpiry: data.licenseExpiry ? new Date(data.licenseExpiry) : undefined,
        documents: data.documents ?? undefined,
        status: (data.status ?? 'available') as never,
        modality: data.modality as never,
        commissionPct: data.commissionPct !== undefined
          ? new Prisma.Decimal(data.commissionPct)
          : undefined,
        baseSalary: data.baseSalary !== undefined
          ? new Prisma.Decimal(data.baseSalary)
          : undefined,
        notes: data.notes?.trim(),
      },
      select: driverDetailSelect,
    })

    await writeAuditLog('CREATE', driver.id, userId, ip, {
      name: driver.name,
      license: driver.license,
      modality: driver.modality,
      status: driver.status,
    } satisfies Prisma.InputJsonObject)

    return withTalentPhoto(driver)
  } catch (err) {
    handleKnownPrismaError(err)
    throw err
  }
}

export async function updateDriver(
  id: string,
  data: UpdateDriverPayload,
  userId: string,
  ip: string | null,
) {
  const existing = await prisma.driver.findUnique({
    where: { id },
    select: { id: true, status: true, name: true },
  })

  if (!existing) {
    throw Object.assign(new Error('Driver not found'), { statusCode: 404 })
  }

  try {
    const driver = await prisma.$transaction(async tx => {
      const account = await tx.user.findUnique({ where: { driverId: id }, select: { name: true, email: true } })
      if (account && ((data.name !== undefined && data.name.trim() !== account.name)
        || (data.email !== undefined && data.email.trim().toLowerCase() !== account.email))) {
        throw Object.assign(new Error('El nombre y correo de este conductor se administran desde Talento.'), { statusCode: 409 })
      }
      const updated = await tx.driver.update({
        where: { id },
        data: {
          ...(account ? { name: account.name, email: account.email } : {
            ...(data.name !== undefined && { name: data.name.trim() }),
            ...(data.email !== undefined && { email: data.email?.trim().toLowerCase() || null }),
          }),
          ...(data.phone !== undefined && { phone: data.phone?.trim() || null }),
          ...(data.license !== undefined && { license: data.license.trim().toUpperCase() }),
          ...(data.licenseExpiry !== undefined && {
            licenseExpiry: data.licenseExpiry ? new Date(data.licenseExpiry) : null,
          }),
          ...(data.documents !== undefined && { documents: data.documents ?? Prisma.JsonNull }),
          ...(data.status !== undefined && { status: data.status as never }),
          ...(data.modality !== undefined && { modality: data.modality as never }),
          ...(data.commissionPct !== undefined && {
            commissionPct: data.commissionPct !== null
              ? new Prisma.Decimal(data.commissionPct)
              : null,
          }),
          ...(data.baseSalary !== undefined && {
            baseSalary: data.baseSalary !== null
              ? new Prisma.Decimal(data.baseSalary)
              : null,
          }),
          ...(data.notes !== undefined && { notes: data.notes?.trim() || null }),
        },
        select: driverDetailSelect,
      })

      return updated
    }, { isolationLevel: 'Serializable' })

    await writeAuditLog('UPDATE', id, userId, ip, {
      fields: Object.keys(data),
    } satisfies Prisma.InputJsonObject)

    if (data.status !== undefined && data.status !== existing.status) {
      emitToOps('driver:status_changed', {
        id,
        name: existing.name,
        from: existing.status,
        to: data.status,
        timestamp: new Date().toISOString(),
      })
      emitDashboardUpdate('driver:status_changed')
    }

    return withTalentPhoto(driver)
  } catch (err) {
    handleKnownPrismaError(err)
    throw err
  }
}

export async function getDriverAvailability(id: string) {
  const driver = await prisma.driver.findUnique({
    where: { id },
    select: { id: true, name: true, status: true, licenseExpiry: true },
  })

  if (!driver) {
    throw Object.assign(new Error('Driver not found'), { statusCode: 404 })
  }

  const now = new Date()

  const [upcoming, upcomingPatrimonial, currentPatrimonial] = await Promise.all([
    prisma.reservation.findMany({
    where: {
      requestDraft: false,
      archivedAt: null,
      driverId: id,
      status: { in: ['confirmed', 'assigned', 'in_progress'] as never[] },
      scheduledAt: { gte: now },
    },
    select: {
      id: true,
      folio: true,
      passengerName: true,
      pickup: true,
      dropoff: true,
      scheduledAt: true,
      status: true,
    },
    orderBy: { scheduledAt: 'asc' },
    take: 5,
    }),
    prisma.patrimonialRecord.findMany({
      where: {
        status: { in: [...ACTIVE_PATRIMONIAL_STATUSES] as never[] },
        OR: [
          { dropoffDriverId: id, startedAt: { gte: now } },
          { pickupDriverId: id, estimatedEndAt: { gte: now } },
        ],
      },
      select: {
        id: true, type: true, destination: true, startedAt: true, estimatedEndAt: true,
        dropoffDriverId: true, dropoffDurationMinutes: true,
        pickupDriverId: true, pickupDurationMinutes: true,
        vehicle: { select: { id: true, plate: true } },
      },
      orderBy: { startedAt: 'asc' },
      take: 10,
    }),
    findDriverPatrimonialConflict(id, { start: now, end: new Date(now.getTime() + 1) }),
  ])

  const licenseExpired = driver.licenseExpiry
    ? new Date(driver.licenseExpiry) < now
    : false

  return {
    driverId: driver.id,
    name: driver.name,
    status: driver.status,
    licenseExpired,
    available: driver.status === 'available' && !licenseExpired && !currentPatrimonial,
    upcomingCount: upcoming.length + upcomingPatrimonial.length,
    nextReservation: upcoming[0] ?? null,
    upcomingReservations: upcoming,
    upcomingPatrimonialMovements: upcomingPatrimonial.flatMap(record => [
      ...(record.dropoffDriverId === id ? [{
        id: `${record.id}:dropoff`,
        recordId: record.id,
        movement: 'dropoff' as const,
        scheduledAt: record.startedAt,
        durationMinutes: record.dropoffDurationMinutes,
        destination: record.destination,
        vehicle: record.vehicle,
      }] : []),
      ...(record.pickupDriverId === id && record.estimatedEndAt ? [{
        id: `${record.id}:pickup`,
        recordId: record.id,
        movement: 'pickup' as const,
        scheduledAt: record.estimatedEndAt,
        durationMinutes: record.pickupDurationMinutes,
        destination: record.destination,
        vehicle: record.vehicle,
      }] : []),
    ]).sort((left, right) => left.scheduledAt.getTime() - right.scheduledAt.getTime()),
  }
}

function handleKnownPrismaError(err: unknown): void {
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2034') {
    throw Object.assign(new Error('El expediente cambió mientras se guardaba. Actualice Choferes e intente nuevamente.'), { statusCode: 409 })
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
    const fields = Array.isArray(err.meta?.target) ? err.meta.target.join(', ') : String(err.meta?.target ?? '')
    throw Object.assign(new Error(fields.includes('license') ? 'Ya existe un expediente con esa licencia.' : 'Esta cuenta o expediente ya está vinculado.'), { statusCode: 409 })
  }
}
