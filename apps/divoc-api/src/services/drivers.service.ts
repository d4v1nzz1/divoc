import { prisma, Prisma } from '@divoc/db'
import type {
  CreateDriverPayload,
  UpdateDriverPayload,
  DriverFilters,
} from '@divoc/shared-types'
import { emitToOps, emitDashboardUpdate } from '../realtime/socket'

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
  email: true,
  commissionPct: true,
  baseSalary: true,
  documents: true,
  notes: true,
} as const

export async function listDrivers(filters: DriverFilters) {
  const where: Prisma.DriverWhereInput = {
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
    data,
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

  return driver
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

    return driver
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
      const updated = await tx.driver.update({
        where: { id },
        data: {
          ...(data.name !== undefined && { name: data.name.trim() }),
          ...(data.phone !== undefined && { phone: data.phone?.trim() || null }),
          ...(data.email !== undefined && { email: data.email?.trim().toLowerCase() || null }),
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

      // Driver identity is mastered by the operational record. Keep a linked
      // access account aligned without making admins maintain the name twice.
      if (updated.name !== existing.name) {
        await tx.user.updateMany({
          where: { driverId: id },
          data: { name: updated.name },
        })
      }
      return updated
    })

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

    return driver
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

  const upcoming = await prisma.reservation.findMany({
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
  })

  const licenseExpired = driver.licenseExpiry
    ? new Date(driver.licenseExpiry) < now
    : false

  return {
    driverId: driver.id,
    name: driver.name,
    status: driver.status,
    licenseExpired,
    available: driver.status === 'available' && !licenseExpired,
    upcomingCount: upcoming.length,
    nextReservation: upcoming[0] ?? null,
    upcomingReservations: upcoming,
  }
}

function handleKnownPrismaError(err: unknown): void {
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
    const fields = Array.isArray(err.meta?.target) ? err.meta.target.join(', ') : 'unique field'
    throw Object.assign(new Error(`Duplicate value for ${fields}`), { statusCode: 409 })
  }
}
