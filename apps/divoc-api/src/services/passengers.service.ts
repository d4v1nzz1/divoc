import { prisma, Prisma } from '@divoc/db'
import type {
  CreatePassengerPayload,
  UpdatePassengerPayload,
  PassengerFilters,
} from '@divoc/shared-types'

export async function writeAuditLog(
  action: 'CREATE' | 'UPDATE',
  resourceId: string,
  userId: string,
  ip: string | null,
  payload?: Prisma.InputJsonValue,
): Promise<void> {
  await prisma.auditLog.create({
    data: {
      action,
      resource: 'passenger',
      resourceId,
      userId,
      ip: ip ?? undefined,
      payload,
    },
  })
}

export const passengerSummarySelect = {
  id: true,
  name: true,
  phone: true,
  email: true,
  frequent: true,
  active: true,
  position: true,
  department: true,
  costCenter: true,
  costCenterId: true,
  costCenterRecord: {
    select: { id: true, code: true, name: true, color: true, active: true },
  },
  clientId: true,
  client: { select: { id: true, name: true } },
  createdAt: true,
} as const

export const passengerDetailSelect = {
  ...passengerSummarySelect,
  documentType: true,
  documentNumber: true,
  nationality: true,
  emergencyContactName: true,
  emergencyContactPhone: true,
  notes: true,
  updatedAt: true,
} as const

export async function listPassengers(filters: PassengerFilters) {
  const where: Prisma.PassengerWhereInput = {
    ...(filters.frequent !== undefined && { frequent: filters.frequent }),
    ...(filters.active !== undefined && { active: filters.active }),
    ...(filters.clientId && { clientId: filters.clientId }),
    ...(filters.search && {
      OR: [
        { name: { contains: filters.search, mode: 'insensitive' } },
        { phone: { contains: filters.search } },
        { email: { contains: filters.search, mode: 'insensitive' } },
      ],
    }),
  }

  const [total, data] = await prisma.$transaction([
    prisma.passenger.count({ where }),
    prisma.passenger.findMany({
      where,
      select: passengerSummarySelect,
      orderBy: [{ frequent: 'desc' }, { name: 'asc' }],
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

export async function getPassenger(id: string) {
  const passenger = await prisma.passenger.findUnique({
    where: { id },
    select: passengerDetailSelect,
  })
  if (!passenger) throw Object.assign(new Error('Passenger not found'), { statusCode: 404 })
  return passenger
}

export async function getPassengerTrips(id: string) {
  const exists = await prisma.passenger.findUnique({ where: { id }, select: { id: true } })
  if (!exists) throw Object.assign(new Error('Passenger not found'), { statusCode: 404 })

  return prisma.reservation.findMany({
    where: { passengerId: id, requestDraft: false, archivedAt: null },
    select: {
      id: true,
      folio: true,
      status: true,
      operationalStatus: true,
      category: true,
      scheduledAt: true,
      pickup: true,
      dropoff: true,
      driver: { select: { id: true, name: true } },
      vehicle: { select: { id: true, plate: true } },
      service: { select: { fare: true, tip: true, total: true } },
    },
    orderBy: { scheduledAt: 'desc' },
    take: 100,
  })
}

export async function createPassenger(
  data: CreatePassengerPayload,
  userId: string,
  ip: string | null,
) {
  const passenger = await prisma.passenger.create({
    data: {
      name: data.name.trim(),
      phone: data.phone?.trim(),
      email: data.email?.trim().toLowerCase(),
      clientId: data.clientId,
      frequent: data.frequent,
      active: data.active,
      position: data.position?.trim(),
      department: data.department?.trim(),
      documentType: data.documentType,
      documentNumber: data.documentNumber?.trim(),
      nationality: data.nationality?.trim(),
      costCenter: data.costCenter?.trim(),
      emergencyContactName: data.emergencyContactName?.trim(),
      emergencyContactPhone: data.emergencyContactPhone?.trim(),
      notes: data.notes?.trim(),
    },
    select: passengerDetailSelect,
  })

  await writeAuditLog('CREATE', passenger.id, userId, ip, {
    name: passenger.name,
  } satisfies Prisma.InputJsonObject)

  return passenger
}

export async function updatePassenger(
  id: string,
  data: UpdatePassengerPayload,
  userId: string,
  ip: string | null,
) {
  const existing = await prisma.passenger.findUnique({ where: { id }, select: { id: true } })
  if (!existing) throw Object.assign(new Error('Passenger not found'), { statusCode: 404 })

  const passenger = await prisma.passenger.update({
    where: { id },
    data: {
      ...(data.name !== undefined && { name: data.name.trim() }),
      ...(data.phone !== undefined && { phone: data.phone?.trim() || null }),
      ...(data.email !== undefined && { email: data.email?.trim().toLowerCase() || null }),
      ...(data.clientId !== undefined && { clientId: data.clientId || null }),
      ...(data.frequent !== undefined && { frequent: data.frequent }),
      ...(data.active !== undefined && { active: data.active }),
      ...(data.position !== undefined && { position: data.position?.trim() || null }),
      ...(data.department !== undefined && { department: data.department?.trim() || null }),
      ...(data.documentType !== undefined && { documentType: data.documentType }),
      ...(data.documentNumber !== undefined && { documentNumber: data.documentNumber?.trim() || null }),
      ...(data.nationality !== undefined && { nationality: data.nationality?.trim() || null }),
      ...(data.costCenter !== undefined && { costCenter: data.costCenter?.trim() || null }),
      ...(data.emergencyContactName !== undefined && { emergencyContactName: data.emergencyContactName?.trim() || null }),
      ...(data.emergencyContactPhone !== undefined && { emergencyContactPhone: data.emergencyContactPhone?.trim() || null }),
      ...(data.notes !== undefined && { notes: data.notes?.trim() || null }),
    },
    select: passengerDetailSelect,
  })

  await writeAuditLog('UPDATE', id, userId, ip, {
    fields: Object.keys(data),
  } satisfies Prisma.InputJsonObject)

  return passenger
}
