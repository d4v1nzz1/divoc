import crypto from 'crypto'
import { prisma, Prisma } from '@divoc/db'
import { ACTIVE_PATRIMONIAL_STATUSES, type ReservationStatus } from '@divoc/shared-types'
import { emitToOps, emitDashboardUpdate, emitToDriver, emitToPassenger } from '../realtime/socket'
import { assertValidTransition } from '../lib/reservation-transitions'
import type {
  CreateReservationPayload,
  UpdateReservationPayload,
  AssignPayload,
  CompleteReservationPayload,
  ReservationFilters,
} from '@divoc/shared-types'


async function generateFolio(): Promise<string> {
  const d = new Date()
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase()
  return `DIV-${ymd}-${suffix}`
}

async function writeAuditLog(
  action: 'CREATE' | 'UPDATE' | 'DELETE',
  resourceId: string,
  userId: string | null,
  ip: string | null,
  payload?: Prisma.InputJsonValue,
): Promise<void> {
  await prisma.auditLog.create({
    data: {
      action,
      resource: 'reservation',
      resourceId,
      userId: userId ?? undefined,
      ip: ip ?? undefined,
      payload,
    },
  })
}


// ---- Selects ----

const reservationSummarySelect = {
  id: true,
  folio: true,
  status: true,
  channel: true,
  passengerName: true,
  passengerPhone: true,
  scheduledAt: true,
  pickup: true,
  dropoff: true,
  passengers: true,
  luggage: true,
  createdAt: true,
  driver: { select: { id: true, name: true } },
  vehicle: { select: { id: true, plate: true, brand: true, model: true } },
  client: { select: { id: true, name: true } },
} as const

const reservationDetailSelect = {
  ...reservationSummarySelect,
  passengerEmail: true,
  notes: true,
  internalNotes: true,
  confirmedAt: true,
  startedAt: true,
  completedAt: true,
  cancelledAt: true,
  cancellationReason: true,
  passengerToken: true,
  passengerTokenExpiresAt: true,
  updatedAt: true,
  createdBy: { select: { id: true, name: true } },
  service: {
    select: { fare: true, tip: true, total: true, paymentMethod: true, paidAt: true, notes: true },
  },
} as const

// ---- Service functions ----

export async function createReservation(
  data: Omit<CreateReservationPayload, 'channel'> & { channel: string },
  createdById: string | null,
  ip: string | null,
) {
  let folio = await generateFolio()

  // Retry on folio collision (extremely rare but handle it)
  let reservation
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      reservation = await prisma.reservation.create({
        data: {
          folio,
          passengerName: data.passengerName,
          passengerPhone: data.passengerPhone,
          passengerEmail: data.passengerEmail,
          pickup: data.pickup,
          dropoff: data.dropoff,
          scheduledAt: new Date(data.scheduledAt),
          passengers: data.passengers,
          luggage: data.luggage,
          notes: data.notes,
          internalNotes: data.internalNotes,
          channel: data.channel as never,
          clientId: data.clientId,
          createdById: createdById ?? undefined,
        },
        select: reservationDetailSelect,
      })
      break
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002' && attempt < 2) {
        folio = await generateFolio()
        continue
      }
      throw err
    }
  }

  if (!reservation) throw new Error('Failed to create reservation')

  await writeAuditLog('CREATE', reservation.id, createdById, ip)

  emitToOps('reservation:created', {
    id: reservation.id,
    folio: reservation.folio,
    passengerName: reservation.passengerName,
    pickup: reservation.pickup,
    dropoff: reservation.dropoff,
    scheduledAt: reservation.scheduledAt,
    channel: reservation.channel,
    status: reservation.status,
  })
  emitDashboardUpdate('reservation:created')

  return reservation
}

export async function listReservations(filters: ReservationFilters) {
  const { status, driverId, clientId, from, to, page, limit } = filters

  const where: Prisma.ReservationWhereInput = {
    ...(status && { status: status as never }),
    ...(driverId && { driverId }),
    ...(clientId && { clientId }),
    ...(from || to
      ? {
          scheduledAt: {
            ...(from && { gte: new Date(from) }),
            ...(to && { lte: new Date(to) }),
          },
        }
      : {}),
  }

  const [total, data] = await prisma.$transaction([
    prisma.reservation.count({ where }),
    prisma.reservation.findMany({
      where,
      select: reservationSummarySelect,
      orderBy: { scheduledAt: 'asc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
  ])

  return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } }
}

export async function getReservation(id: string) {
  const reservation = await prisma.reservation.findFirst({
    where: { OR: [{ id }, { folio: id }] },
    select: reservationDetailSelect,
  })
  if (!reservation) throw Object.assign(new Error('Reservation not found'), { statusCode: 404 })
  return reservation
}

export async function updateReservation(
  id: string,
  data: UpdateReservationPayload,
  userId: string,
  ip: string | null,
) {
  const existing = await prisma.reservation.findUnique({ where: { id }, select: { id: true, status: true } })
  if (!existing) throw Object.assign(new Error('Reservation not found'), { statusCode: 404 })

  if (['completed', 'cancelled', 'no_show'].includes(existing.status)) {
    throw Object.assign(new Error('Cannot update a finalized reservation'), { statusCode: 422 })
  }

  const updated = await prisma.reservation.update({
    where: { id },
    data: {
      ...(data.passengerName && { passengerName: data.passengerName }),
      ...(data.passengerPhone !== undefined && { passengerPhone: data.passengerPhone }),
      ...(data.passengerEmail !== undefined && { passengerEmail: data.passengerEmail }),
      ...(data.pickup && { pickup: data.pickup }),
      ...(data.dropoff && { dropoff: data.dropoff }),
      ...(data.scheduledAt && { scheduledAt: new Date(data.scheduledAt) }),
      ...(data.passengers !== undefined && { passengers: data.passengers }),
      ...(data.luggage !== undefined && { luggage: data.luggage }),
      ...(data.notes !== undefined && { notes: data.notes }),
      ...(data.internalNotes !== undefined && { internalNotes: data.internalNotes }),
      ...(data.clientId !== undefined && { clientId: data.clientId }),
    },
    select: reservationDetailSelect,
  })

  await writeAuditLog('UPDATE', id, userId, ip, { fields: Object.keys(data) } satisfies Prisma.InputJsonObject)

  emitToOps('reservation:updated', {
    id: updated.id,
    folio: updated.folio,
    fields: Object.keys(data),
  })

  return updated
}

export async function confirmReservation(id: string, userId: string, ip: string | null) {
  return transitionStatus(id, 'confirmed', userId, ip, { confirmedAt: new Date() })
}

export async function assignReservation(
  id: string,
  data: AssignPayload,
  userId: string,
  ip: string | null,
) {
  const existing = await prisma.reservation.findUnique({
    where: { id },
    select: { status: true, scheduledAt: true },
  })
  if (!existing) throw Object.assign(new Error('Reservation not found'), { statusCode: 404 })

  assertValidTransition(existing.status as ReservationStatus, 'assigned')

  const vehicle = await prisma.vehicle.findUnique({
    where: { id: data.vehicleId },
    select: {
      status: true,
      patrimonialRecords: {
        where: { status: { in: [...ACTIVE_PATRIMONIAL_STATUSES] as never[] } },
        select: { id: true },
        take: 1,
      },
    },
  })
  if (!vehicle) throw Object.assign(new Error('Vehicle not found'), { statusCode: 404 })
  if (vehicle.status !== 'available' || vehicle.patrimonialRecords.length > 0) {
    throw Object.assign(new Error('Vehicle is not available for assignment'), { statusCode: 409 })
  }

  const passengerToken = crypto.randomBytes(32).toString('hex')
  const passengerTokenExpiresAt = new Date(existing.scheduledAt.getTime() + 48 * 60 * 60 * 1000)

  const updated = await prisma.reservation.update({
    where: { id },
    data: {
      status: 'assigned',
      driverId: data.driverId,
      vehicleId: data.vehicleId,
      passengerToken,
      passengerTokenExpiresAt,
    },
    select: reservationDetailSelect,
  })

  await writeAuditLog('UPDATE', id, userId, ip, {
    status: 'assigned',
    driverId: data.driverId,
    vehicleId: data.vehicleId,
  } satisfies Prisma.InputJsonObject)

  emitToOps('reservation:status_changed', {
    id: updated.id,
    folio: updated.folio,
    from: existing.status,
    to: 'assigned',
    driverId: data.driverId,
    vehicleId: data.vehicleId,
    timestamp: new Date().toISOString(),
  })

  // Notify the assigned driver in real time
  const driverUser = await prisma.user.findFirst({
    where: { driverId: data.driverId },
    select: { id: true },
  })
  if (driverUser) {
    emitToDriver(driverUser.id, 'trip:assigned', {
      id: updated.id,
      folio: updated.folio,
      passengerName: updated.passengerName,
      pickup: updated.pickup,
      dropoff: updated.dropoff,
      scheduledAt: updated.scheduledAt,
    })
  }

  return updated
}

export async function startReservation(id: string, userId: string, ip: string | null) {
  return transitionStatus(id, 'in_progress', userId, ip, { startedAt: new Date() })
}

export async function completeReservation(
  id: string,
  data: CompleteReservationPayload,
  userId: string,
  ip: string | null,
) {
  const existing = await prisma.reservation.findUnique({ where: { id }, select: { status: true } })
  if (!existing) throw Object.assign(new Error('Reservation not found'), { statusCode: 404 })
  assertValidTransition(existing.status as ReservationStatus, 'completed')

  const total = data.fare + data.tip

  const [updated] = await prisma.$transaction([
    prisma.reservation.update({
      where: { id },
      data: { status: 'completed', completedAt: new Date() },
      select: reservationDetailSelect,
    }),
    prisma.service.create({
      data: {
        reservationId: id,
        fare: new Prisma.Decimal(data.fare),
        tip: new Prisma.Decimal(data.tip),
        total: new Prisma.Decimal(total),
        paymentMethod: data.paymentMethod as never,
        startOdometer: data.startOdometer,
        endOdometer: data.endOdometer,
        notes: data.notes,
      },
    }),
  ])

  await writeAuditLog('UPDATE', id, userId, ip, {
    status: 'completed', fare: data.fare, tip: data.tip, paymentMethod: data.paymentMethod,
  } satisfies Prisma.InputJsonObject)

  emitToPassenger(id, 'trip:status_changed', {
    status: 'completed',
    timestamp: new Date().toISOString(),
  })

  return updated
}

export async function cancelReservation(
  id: string,
  reason: string,
  userId: string,
  ip: string | null,
) {
  return transitionStatus(id, 'cancelled', userId, ip, {
    cancelledAt: new Date(),
    cancellationReason: reason,
  })
}

// ---- Internal helpers ----

async function transitionStatus(
  id: string,
  next: ReservationStatus,
  userId: string,
  ip: string | null,
  extra: Record<string, unknown> = {},
) {
  const existing = await prisma.reservation.findUnique({
    where: { id },
    select: { status: true, folio: true, driverId: true },
  })
  if (!existing) throw Object.assign(new Error('Reservation not found'), { statusCode: 404 })

  const from = existing.status as ReservationStatus
  assertValidTransition(from, next)

  const updated = await prisma.reservation.update({
    where: { id },
    data: { status: next as never, ...extra },
    select: reservationDetailSelect,
  })

  await writeAuditLog('UPDATE', id, userId, ip, { status: next } satisfies Prisma.InputJsonObject)

  emitToOps('reservation:status_changed', {
    id,
    folio: existing.folio,
    from,
    to: next,
    timestamp: new Date().toISOString(),
  })
  emitDashboardUpdate('reservation:status_changed')

  // Notify passenger in real time for relevant status changes
  if (next === 'in_progress' || next === 'completed' || next === 'cancelled') {
    emitToPassenger(id, 'trip:status_changed', {
      status: next,
      ...(next === 'cancelled' && { reason: (extra as Record<string, unknown>).cancellationReason ?? null }),
      timestamp: new Date().toISOString(),
    })
  }

  // Notify the driver if the trip is cancelled while they were assigned
  if (next === 'cancelled' && existing.driverId) {
    const driverUser = await prisma.user.findFirst({
      where: { driverId: existing.driverId },
      select: { id: true },
    })
    if (driverUser) {
      emitToDriver(driverUser.id, 'trip:cancelled', { id, folio: existing.folio })
    }
  }

  return updated
}
