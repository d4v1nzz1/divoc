import crypto from 'crypto'
import { prisma, Prisma } from '@divoc/db'
import {
  ACTIVE_PATRIMONIAL_STATUSES,
  type ReservationEventSource,
  type ReservationStatus,
} from '@divoc/shared-types'
import { emitToOps, emitDashboardUpdate, emitToDriver, emitToPassenger } from '../realtime/socket'
import { assertValidTransition } from '../lib/reservation-transitions'
import { findSchedulingConflicts, buildConflictWarnings } from '../lib/conflict-detection'
import { transitionOperationalStatus } from './operational-flow.service'
import { createReservationEvent } from './reservation-events.service'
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
  operationalStatus: true,
  channel: true,
  passengerName: true,
  passengerPhone: true,
  scheduledAt: true,
  scheduledEndAt: true,
  isMultiDay: true,
  category: true,
  directPayment: true,
  pickup: true,
  pickupLat: true,
  pickupLng: true,
  dropoff: true,
  dropoffLat: true,
  dropoffLng: true,
  passengers: true,
  luggage: true,
  createdAt: true,
  driver: { select: { id: true, name: true } },
  vehicle: { select: { id: true, plate: true, brand: true, model: true } },
  client: { select: { id: true, name: true } },
  passenger: { select: { id: true, name: true, frequent: true } },
  service: { select: { id: true } },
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
    select: { id: true, fare: true, tip: true, total: true, paymentMethod: true, paidAt: true, notes: true },
  },
} as const

// ---- Service functions ----

export async function createReservation(
  data: Omit<CreateReservationPayload, 'channel' | 'directPayment' | 'isMultiDay'> & {
    channel: string
    directPayment?: boolean
    isMultiDay?: boolean
  },
  createdById: string | null,
  ip: string | null,
  source: ReservationEventSource = createdById ? 'ops' : 'public',
) {
  if (data.passengerId) {
    const passenger = await prisma.passenger.findUnique({
      where: { id: data.passengerId },
      select: { id: true },
    })
    if (!passenger) throw Object.assign(new Error('Passenger not found'), { statusCode: 404 })
  }

  let folio = await generateFolio()

  // Retry on folio collision (extremely rare but handle it)
  let reservation
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      reservation = await prisma.$transaction(async tx => {
        const created = await tx.reservation.create({
          data: {
            folio,
            passengerId: data.passengerId,
            passengerName: data.passengerName,
            passengerPhone: data.passengerPhone,
            passengerEmail: data.passengerEmail,
            pickup: data.pickup,
            dropoff: data.dropoff,
            scheduledAt: new Date(data.scheduledAt),
            scheduledEndAt: data.scheduledEndAt ? new Date(data.scheduledEndAt) : undefined,
            isMultiDay: data.isMultiDay ?? false,
            category: data.category as never,
            directPayment: data.directPayment ?? false,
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
        await createReservationEvent(tx, {
          reservationId: created.id,
          type: 'service_created',
          source,
          actorUserId: createdById,
          newValue: created.status,
          metadata: { channel: data.channel },
        })
        return created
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
  const { status, operationalStatus, driverId, clientId, from, to, page, limit } = filters

  const where: Prisma.ReservationWhereInput = {
    ...(status && { status: status as never }),
    ...(operationalStatus && { operationalStatus: operationalStatus as never }),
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
  const existing = await prisma.reservation.findUnique({
    where: { id },
    select: {
      id: true,
      status: true,
      operationalStatus: true,
      scheduledAt: true,
      dropoff: true,
    },
  })
  if (!existing) throw Object.assign(new Error('Reservation not found'), { statusCode: 404 })

  if (['completed', 'cancelled', 'no_show'].includes(existing.status)) {
    throw Object.assign(new Error('Cannot update a finalized reservation'), { statusCode: 422 })
  }

  if (
    data.scheduledAt !== undefined
    && existing.operationalStatus
    && !['assigned', 'en_route_pickup'].includes(existing.operationalStatus)
  ) {
    throw Object.assign(new Error('Scheduled time cannot be changed after pickup'), { statusCode: 422 })
  }
  if (
    data.dropoff !== undefined
    && ['completed', 'cancelled'].includes(existing.operationalStatus ?? '')
  ) {
    throw Object.assign(new Error('Destination cannot be changed after the service is finalized'), {
      statusCode: 422,
    })
  }

  const updated = await prisma.$transaction(async tx => {
    const reservation = await tx.reservation.update({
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
        ...(data.category !== undefined && { category: data.category as never }),
        ...(data.directPayment !== undefined && { directPayment: data.directPayment }),
        ...(data.scheduledEndAt !== undefined && { scheduledEndAt: new Date(data.scheduledEndAt) }),
        ...(data.isMultiDay !== undefined && { isMultiDay: data.isMultiDay }),
      },
      select: reservationDetailSelect,
    })

    if (data.scheduledAt && new Date(data.scheduledAt).getTime() !== existing.scheduledAt.getTime()) {
      await createReservationEvent(tx, {
        reservationId: id,
        type: 'scheduled_at_changed',
        source: 'ops',
        actorUserId: userId,
        previousValue: existing.scheduledAt.toISOString(),
        newValue: new Date(data.scheduledAt).toISOString(),
      })
    }
    if (data.dropoff && data.dropoff !== existing.dropoff) {
      await createReservationEvent(tx, {
        reservationId: id,
        type: 'destination_changed',
        source: 'ops',
        actorUserId: userId,
        previousValue: existing.dropoff,
        newValue: data.dropoff,
      })
    }
    return reservation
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
    select: {
      status: true,
      operationalStatus: true,
      scheduledAt: true,
      scheduledEndAt: true,
      driverId: true,
      vehicleId: true,
      driver: { select: { name: true } },
      vehicle: { select: { plate: true } },
      passengerToken: true,
      passengerTokenExpiresAt: true,
      folio: true,
    },
  })
  if (!existing) throw Object.assign(new Error('Reservation not found'), { statusCode: 404 })

  const firstAssignment = existing.status === 'confirmed'
  const reassignment = existing.status === 'assigned'
    && ['assigned', 'en_route_pickup'].includes(existing.operationalStatus ?? '')
  if (!firstAssignment && !reassignment) {
    throw Object.assign(new Error('Reservation cannot be assigned or reassigned at this stage'), {
      statusCode: 422,
    })
  }

  const driver = await prisma.driver.findUnique({
    where: { id: data.driverId },
    select: { id: true, name: true, status: true },
  })
  if (!driver) throw Object.assign(new Error('Driver not found'), { statusCode: 404 })
  if (data.driverId !== existing.driverId && driver.status !== 'available') {
    throw Object.assign(new Error('Driver is not available for assignment'), { statusCode: 409 })
  }

  const vehicle = await prisma.vehicle.findUnique({
    where: { id: data.vehicleId },
    select: {
      status: true,
      plate: true,
      patrimonialRecords: {
        where: { status: { in: [...ACTIVE_PATRIMONIAL_STATUSES] as never[] } },
        select: { id: true },
        take: 1,
      },
    },
  })
  if (!vehicle) throw Object.assign(new Error('Vehicle not found'), { statusCode: 404 })
  if (
    data.vehicleId !== existing.vehicleId
    && (vehicle.status !== 'available' || vehicle.patrimonialRecords.length > 0)
  ) {
    throw Object.assign(new Error('Vehicle is not available for assignment'), { statusCode: 409 })
  }

  // Non-blocking: warn (don't crash) on driver/vehicle schedule overlap — client
  // explicitly wants multi-assignment to remain possible with a preventive alert.
  const conflicts = await findSchedulingConflicts({
    driverId: data.driverId,
    vehicleId: data.vehicleId,
    scheduledAt: existing.scheduledAt,
    scheduledEndAt: existing.scheduledEndAt,
    excludeReservationId: id,
  })
  const warnings = buildConflictWarnings(conflicts, data.driverId, data.vehicleId)

  const passengerToken = existing.passengerToken ?? crypto.randomBytes(32).toString('hex')
  const passengerTokenExpiresAt = existing.passengerTokenExpiresAt
    ?? new Date(existing.scheduledAt.getTime() + 48 * 60 * 60 * 1000)
  const nextOperationalStatus = existing.operationalStatus ?? 'assigned'
  const resourcesActive = nextOperationalStatus === 'en_route_pickup'

  const updated = await prisma.$transaction(async tx => {
    const reservation = await tx.reservation.update({
      where: { id },
      data: {
        status: resourcesActive ? 'in_progress' : 'assigned',
        operationalStatus: nextOperationalStatus,
        driverId: data.driverId,
        vehicleId: data.vehicleId,
        passengerToken,
        passengerTokenExpiresAt,
      },
      select: reservationDetailSelect,
    })

    if (existing.driverId && existing.driverId !== data.driverId) {
      await tx.driver.update({ where: { id: existing.driverId }, data: { status: 'available' } })
    }
    if (existing.driverId !== data.driverId) {
      // Atomic compare-and-swap: only claims the driver if it's still available at
      // commit time. Closes the TOCTOU gap from the findUnique check above — two
      // concurrent assignments targeting the same driver can no longer both succeed.
      const claimedDriver = await tx.driver.updateMany({
        where: { id: data.driverId, status: 'available' },
        data: { status: resourcesActive ? 'busy' : 'available' },
      })
      if (claimedDriver.count === 0) {
        throw Object.assign(new Error('Driver is not available for assignment'), { statusCode: 409 })
      }
    } else {
      await tx.driver.update({
        where: { id: data.driverId },
        data: { status: resourcesActive ? 'busy' : 'available' },
      })
    }

    if (existing.vehicleId && existing.vehicleId !== data.vehicleId) {
      const oldPatrimonialBlock = await tx.patrimonialRecord.findFirst({
        where: {
          vehicleId: existing.vehicleId,
          status: { in: [...ACTIVE_PATRIMONIAL_STATUSES] as never[] },
        },
        select: { id: true },
      })
      await tx.vehicle.update({
        where: { id: existing.vehicleId },
        data: { status: oldPatrimonialBlock ? 'maintenance' : 'available' },
      })
    }
    if (existing.vehicleId !== data.vehicleId) {
      const newVehiclePatrimonialBlock = await tx.patrimonialRecord.findFirst({
        where: {
          vehicleId: data.vehicleId,
          status: { in: [...ACTIVE_PATRIMONIAL_STATUSES] as never[] },
        },
        select: { id: true },
      })
      if (newVehiclePatrimonialBlock) {
        throw Object.assign(new Error('Vehicle is not available for assignment'), { statusCode: 409 })
      }
      // Same atomic compare-and-swap as the driver claim above.
      const claimedVehicle = await tx.vehicle.updateMany({
        where: { id: data.vehicleId, status: 'available' },
        data: { status: resourcesActive ? 'in_service' : 'available' },
      })
      if (claimedVehicle.count === 0) {
        throw Object.assign(new Error('Vehicle is not available for assignment'), { statusCode: 409 })
      }
    } else {
      await tx.vehicle.update({
        where: { id: data.vehicleId },
        data: { status: resourcesActive ? 'in_service' : 'available' },
      })
    }

    if (existing.driverId !== data.driverId) {
      await createReservationEvent(tx, {
        reservationId: id,
        type: existing.driverId ? 'driver_reassigned' : 'driver_assigned',
        source: 'ops',
        actorUserId: userId,
        previousValue: existing.driver?.name,
        newValue: driver.name,
        metadata: {
          previousDriverId: existing.driverId,
          newDriverId: data.driverId,
        },
      })
    }
    if (existing.vehicleId !== data.vehicleId) {
      await createReservationEvent(tx, {
        reservationId: id,
        type: existing.vehicleId ? 'vehicle_reassigned' : 'vehicle_assigned',
        source: 'ops',
        actorUserId: userId,
        previousValue: existing.vehicle?.plate,
        newValue: vehicle.plate,
        metadata: {
          previousVehicleId: existing.vehicleId,
          newVehicleId: data.vehicleId,
        },
      })
    }
    if (!existing.operationalStatus) {
      await createReservationEvent(tx, {
        reservationId: id,
        type: 'operational_status_changed',
        source: 'ops',
        actorUserId: userId,
        newValue: 'assigned',
      })
    }
    await tx.auditLog.create({
      data: {
        action: 'UPDATE',
        resource: 'reservation',
        resourceId: id,
        userId,
        ip: ip ?? undefined,
        payload: {
          status: resourcesActive ? 'in_progress' : 'assigned',
          operationalStatus: nextOperationalStatus,
          driverId: data.driverId,
          vehicleId: data.vehicleId,
        },
      },
    })
    return reservation
  })

  emitToOps('reservation:status_changed', {
    id: updated.id,
    folio: updated.folio,
    from: existing.status,
    to: updated.status,
    operationalStatus: updated.operationalStatus,
    driverId: data.driverId,
    vehicleId: data.vehicleId,
    timestamp: new Date().toISOString(),
  })

  if (existing.driverId && existing.driverId !== data.driverId) {
    const previousDriverUser = await prisma.user.findFirst({
      where: { driverId: existing.driverId },
      select: { id: true },
    })
    if (previousDriverUser) {
      emitToDriver(previousDriverUser.id, 'trip:unassigned', {
        id: updated.id,
        folio: updated.folio,
      })
    }
  }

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

  return { ...updated, warnings }
}

export async function startReservation(id: string, userId: string, ip: string | null) {
  void ip
  return transitionOperationalStatus({
    reservationId: id,
    nextStatus: 'en_route_pickup',
    userId,
    source: 'ops',
    allowBackward: false,
    driverOwnedOnly: false,
  })
}

export async function completeReservation(
  id: string,
  data: CompleteReservationPayload,
  userId: string,
  ip: string | null,
) {
  const existing = await prisma.reservation.findUnique({
    where: { id },
    select: { status: true, operationalStatus: true, service: { select: { id: true } } },
  })
  if (!existing) throw Object.assign(new Error('Reservation not found'), { statusCode: 404 })
  if (existing.status !== 'completed' || existing.operationalStatus !== 'completed') {
    throw Object.assign(new Error('Service must be operationally completed before financial close'), {
      statusCode: 422,
    })
  }
  if (existing.service) {
    throw Object.assign(new Error('Financial close already exists for this service'), { statusCode: 409 })
  }

  const total = data.fare + data.tip

  const updated = await prisma.$transaction(async tx => {
    await tx.service.create({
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
    })
    await createReservationEvent(tx, {
      reservationId: id,
      type: 'financial_closed',
      source: 'ops',
      actorUserId: userId,
      newValue: String(total),
      metadata: {
        fare: data.fare,
        tip: data.tip,
        paymentMethod: data.paymentMethod,
      },
    })
    await tx.auditLog.create({
      data: {
        action: 'UPDATE',
        resource: 'reservation',
        resourceId: id,
        userId,
        ip: ip ?? undefined,
        payload: {
          financialClosed: true,
          fare: data.fare,
          tip: data.tip,
          paymentMethod: data.paymentMethod,
        },
      },
    })
    return tx.reservation.findUniqueOrThrow({
      where: { id },
      select: reservationDetailSelect,
    })
  })

  emitToOps('reservation:financial_closed', {
    id,
    total,
    timestamp: new Date().toISOString(),
  })
  emitDashboardUpdate('reservation:financial_closed')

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

export async function noShowReservation(
  id: string,
  userId: string,
  ip: string | null,
) {
  return transitionStatus(id, 'no_show', userId, ip, {
    cancelledAt: new Date(),
    cancellationReason: 'Pasajero no se presentó',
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
    select: {
      status: true,
      operationalStatus: true,
      folio: true,
      driverId: true,
      vehicleId: true,
    },
  })
  if (!existing) throw Object.assign(new Error('Reservation not found'), { statusCode: 404 })

  const from = existing.status as ReservationStatus
  assertValidTransition(from, next)

  const terminal = next === 'cancelled' || next === 'no_show'
  const updated = await prisma.$transaction(async tx => {
    const reservation = await tx.reservation.update({
      where: { id },
      data: {
        status: next as never,
        ...(terminal && { operationalStatus: 'cancelled' }),
        ...extra,
      },
      select: reservationDetailSelect,
    })

    if (terminal) {
      if (existing.driverId) {
        await tx.driver.update({
          where: { id: existing.driverId },
          data: { status: 'available' },
        })
      }
      if (existing.vehicleId) {
        const patrimonialBlock = await tx.patrimonialRecord.findFirst({
          where: {
            vehicleId: existing.vehicleId,
            status: { in: [...ACTIVE_PATRIMONIAL_STATUSES] as never[] },
          },
          select: { id: true },
        })
        await tx.vehicle.update({
          where: { id: existing.vehicleId },
          data: { status: patrimonialBlock ? 'maintenance' : 'available' },
        })
      }
      await createReservationEvent(tx, {
        reservationId: id,
        type: next === 'no_show' ? 'service_no_show' : 'service_cancelled',
        source: 'ops',
        actorUserId: userId,
        previousValue: existing.operationalStatus ?? existing.status,
        newValue: next === 'no_show' ? 'no_show' : 'cancelled',
        reason: String((extra as Record<string, unknown>).cancellationReason ?? ''),
      })
    }
    await tx.auditLog.create({
      data: {
        action: 'UPDATE',
        resource: 'reservation',
        resourceId: id,
        userId,
        ip: ip ?? undefined,
        payload: { status: next },
      },
    })
    return reservation
  })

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
