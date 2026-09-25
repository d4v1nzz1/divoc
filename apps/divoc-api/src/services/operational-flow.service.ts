import { getDeferredCollectionPosition } from './deferred-direct-collection.service'
import { prisma, Prisma } from '@divoc/db'
import {
  isPrepaidPaymentType,
  type OperationalStatus,
  type OperationalStatusChangedEvent,
  type ReservationEventSource,
} from '@divoc/shared-types'
import { findCurrentVehicleImmediateHold } from '../lib/resource-availability'
import {
  administrativeStatusForOperational,
  assertOperationalTransition,
} from '../lib/operational-transitions'
import {
  emitDashboardUpdate,
  emitToDriver,
  emitToOps,
  emitToPassenger,
} from '../realtime/socket'
import { createReservationEvent, getOpenWaitingSession } from './reservation-events.service'
import { attachWaitingTimeState } from './waiting-time.service'
import { DRIVER_TRIP_SELECT } from './driver-trip-select'
import { createCompletionNotification, lockCompletionItinerary, type CompletionNotification } from './completion-notifications.service'

const operationalTripSelect = {
  ...DRIVER_TRIP_SELECT,
  budgetAmount: true,
  itinerarySequence: true,
  itinerary: { select: { id: true, folio: true, directCollectionMode: true, _count: { select: { reservations: true } } } },
} as const

// Same flattening as reservations.service.ts::withItinerary — kept as a local
// copy rather than a shared import since this file uses its own narrower
// select shape, not reservationDetailSelect.
function withItinerary<T extends { itinerary: { id: string; folio: string; directCollectionMode?: 'per_segment' | 'at_end'; _count: { reservations: number } } }>(
  row: T,
): Omit<T, 'itinerary'> & { itinerary: { id: string; folio: string; segmentCount: number; directCollectionMode: 'per_segment' | 'at_end' } } {
  const { itinerary, ...rest } = row
  return {
    ...rest,
    itinerary: { id: itinerary.id, folio: itinerary.folio, segmentCount: itinerary._count.reservations, directCollectionMode: itinerary.directCollectionMode ?? 'per_segment' },
  }
}

interface TransitionOptions {
  reservationId: string
  nextStatus: OperationalStatus
  userId: string
  source: ReservationEventSource
  reason?: string
  allowBackward: boolean
  driverOwnedOnly: boolean
  location?: { lat: number; lng: number } | null
}

export async function transitionOperationalStatus(options: TransitionOptions) {
  const actor = await prisma.user.findUnique({
    where: { id: options.userId },
    select: { id: true, name: true, email: true, driverId: true },
  })
  if (!actor) throw statusError('User not found', 404)

  const existing = await prisma.reservation.findUnique({
    where: { id: options.reservationId },
    select: {
      id: true,
      requestDraft: true,
      consolidationId: true,
      operationOnly: true,
      operatedConsolidation: { select: { status: true } },
      folio: true,
      status: true,
      operationalStatus: true,
      driverId: true,
      vehicleId: true,
      startedAt: true,
      paymentType: true,
      itineraryId: true,
      itinerary: { select: { directCollectionMode: true } },
      advanceOverrideAt: true,
      paymentRequests: {
        where: { status: { in: ['pending', 'partially_paid', 'paid'] } },
        orderBy: { version: 'desc' },
        take: 1,
        select: {
          status: true,
          requiredAmount: true,
          payments: {
            where: { kind: 'advance' },
            select: { amount: true },
          },
        },
      },
      service: { select: { id: true } },
    },
  })
  if (!existing) throw statusError('Reservation not found', 404)
  if (existing.operatedConsolidation && existing.operatedConsolidation.status !== 'active') throw statusError('La consolidación está cerrada o deshecha', 409)
  if (existing.consolidationId) throw statusError('Actualice el viaje consolidado, no sus reservaciones individuales', 409)
  if (existing.requestDraft) throw statusError('Una SOL no admite flujo operativo', 409)
  if (options.driverOwnedOnly && (!actor.driverId || existing.driverId !== actor.driverId)) {
    throw statusError('Trip not found or not yours', 404)
  }
  if (!existing.operationalStatus) {
    throw statusError('Reservation has not been assigned', 422)
  }
  if (options.nextStatus === 'cancelled') {
    throw statusError('Cancellation is only available through the operations cancellation flow', 403)
  }
  if (options.nextStatus === 'completed' && existing.paymentType === 'direct' && !existing.service) {
    const deferred = existing.itinerary?.directCollectionMode === 'at_end'
      && (await getDeferredCollectionPosition(existing.itineraryId, existing.id)).deferred
    if (!deferred) throw statusError('Debe registrar el cobro antes de completar el servicio (cobro directo)', 422)
  }
  if (
    options.nextStatus === 'en_route_pickup'
    && isPrepaidPaymentType(existing.paymentType)
    && !existing.advanceOverrideAt
    && existing.paymentRequests[0]?.status !== 'paid'
  ) {
    const request = existing.paymentRequests[0]
    const paidAmount = request?.payments.reduce((sum, payment) => sum + Number(payment.amount), 0) ?? 0
    const requiredAmount = request ? Number(request.requiredAmount) : 0
    throw statusError(
      request
        ? `El anticipo debe estar cubierto antes de iniciar el servicio (${paidAmount.toFixed(2)} de ${requiredAmount.toFixed(2)})`
        : 'Debe generar y cubrir la solicitud de anticipo antes de iniciar el servicio',
      422,
    )
  }

  const current = existing.operationalStatus as OperationalStatus
  const normalizedReason = options.reason?.trim()
  if (
    options.source === 'driver'
    && current === 'in_transit'
    && options.nextStatus === 'waiting'
    && (!normalizedReason || normalizedReason.length < 3 || normalizedReason.length > 500)
  ) {
    throw statusError('El concepto del Waiting Time debe tener entre 3 y 500 caracteres', 400)
  }
  assertOperationalTransition(
    current,
    options.nextStatus,
    options.allowBackward,
    normalizedReason,
  )

  const nextAdministrativeStatus = administrativeStatusForOperational(options.nextStatus)
  const now = new Date()
  let completionNotification: CompletionNotification | null = null

  const updated = await prisma.$transaction(async tx => {
    if (options.nextStatus === 'completed') await lockCompletionItinerary(tx, existing.itineraryId)
    const reservation = await tx.reservation.update({
      where: { id: options.reservationId, ...(existing.itinerary?.directCollectionMode === 'at_end'
        ? { status: existing.status, operationalStatus: existing.operationalStatus } : {}) },
      data: {
        operationalStatus: options.nextStatus as never,
        status: nextAdministrativeStatus as never,
        ...(options.nextStatus === 'en_route_pickup' && !existing.startedAt
          ? { startedAt: now }
          : {}),
        ...(options.nextStatus === 'completed' ? { completedAt: now } : {}),
      },
      select: operationalTripSelect,
    }).catch(error => {
      if ((error as { code?: string }).code === 'P2025') throw statusError('El tramo cambió o fue cancelado. Recargue el servicio.', 409)
      throw error
    })

    if (existing.operationOnly) {
      await tx.$queryRaw`SELECT set_config('divoc.consolidation_write', 'on', true)`
      await tx.reservation.updateMany({ where: { consolidation: { operationReservationId: existing.id } }, data: { status: nextAdministrativeStatus as never, operationalStatus: options.nextStatus as never, ...(options.nextStatus === 'en_route_pickup' ? { startedAt: now } : {}), ...(options.nextStatus === 'completed' ? { completedAt: now } : {}) } })
    }
    await synchronizeResources(
      tx,
      existing.driverId,
      existing.vehicleId,
      options.nextStatus,
    )

    const waitingSession = current === 'waiting'
      ? await getOpenWaitingSession(tx, options.reservationId)
      : null
    const durationSeconds = waitingSession
      ? Math.max(0, Math.round((now.getTime() - waitingSession.startedAt.getTime()) / 1000))
      : null
    // Carry the entry concept onto the exit event so both rows describe the
    // same WT session. Historical sessions may legitimately have no concept.
    const eventReason = current === 'waiting'
      ? waitingSession?.reason ?? normalizedReason
      : normalizedReason

    await createReservationEvent(tx, {
      reservationId: options.reservationId,
      type: 'operational_status_changed',
      source: options.source,
      actorUserId: options.userId,
      actorName: actor.name,
      previousValue: current,
      newValue: options.nextStatus,
      reason: eventReason,
      location: options.location,
      durationSeconds,
    })

    await tx.auditLog.create({
      data: {
        action: 'UPDATE',
        resource: 'reservation',
        resourceId: options.reservationId,
        userId: options.userId,
        userEmail: actor.email,
        payload: {
          operationalStatus: options.nextStatus,
          previousOperationalStatus: current,
          source: options.source,
          reason: eventReason,
        },
      },
    })

    if (options.nextStatus === 'completed') {
      completionNotification = await createCompletionNotification(tx, existing.itineraryId, existing.id)
    }
    return withItinerary(reservation)
  })

  if (completionNotification) emitToOps('notification:created', completionNotification)

  const payload: OperationalStatusChangedEvent = {
    id: existing.id,
    folio: existing.folio,
    from: current,
    to: options.nextStatus,
    administrativeStatus: nextAdministrativeStatus,
    source: options.source,
    timestamp: now.toISOString(),
  }
  emitToOps('reservation:operational_status_changed', payload)
  emitDashboardUpdate('reservation:operational_status_changed')

  if (existing.driverId) {
    const driverUser = await prisma.user.findFirst({
      where: { driverId: existing.driverId },
      select: { id: true },
    })
    if (driverUser) emitToDriver(driverUser.id, 'trip:operational_status_changed', payload)
  }

  if (options.nextStatus === 'en_route_pickup') {
    emitToPassenger(existing.id, 'trip:status_changed', {
      status: 'in_progress',
      timestamp: now.toISOString(),
    })
  }
  if (options.nextStatus === 'completed') {
    emitToPassenger(existing.id, 'trip:status_changed', {
      status: 'completed',
      timestamp: now.toISOString(),
    })
  }

  if (existing.operationOnly) {
    const members = await prisma.reservation.findMany({ where: { consolidation: { operationReservationId: existing.id } }, select: { id: true } })
    for (const member of members) emitToPassenger(member.id, 'trip:status_changed', { status: nextAdministrativeStatus, timestamp: now.toISOString() })
  }
  const withWaitingTime = await attachWaitingTimeState(updated)
  if (existing.paymentType === 'direct' && existing.itinerary?.directCollectionMode === 'at_end') {
    const { deferred } = await getDeferredCollectionPosition(existing.itineraryId, existing.id)
    return { ...withWaitingTime, directCollectionDeferred: deferred }
  }
  return withWaitingTime
}

export async function synchronizeResources(
  tx: Prisma.TransactionClient,
  driverId: string | null,
  vehicleId: string | null,
  nextStatus: OperationalStatus,
): Promise<void> {
  const active = !['assigned', 'completed', 'cancelled'].includes(nextStatus)
  if (driverId) {
    await tx.driver.update({
      where: { id: driverId },
      data: { status: active ? 'busy' : 'available' },
    })
  }
  if (!vehicleId) return

  if (active) {
    await tx.vehicle.update({
      where: { id: vehicleId },
      data: { status: 'in_service' },
    })
    return
  }

  const patrimonialBlock = await findCurrentVehicleImmediateHold(vehicleId, tx)
  await tx.vehicle.update({
    where: { id: vehicleId },
    data: { status: patrimonialBlock ? 'maintenance' : 'available' },
  })
}

function statusError(message: string, statusCode: number): Error & { statusCode: number } {
  return Object.assign(new Error(message), { statusCode })
}
