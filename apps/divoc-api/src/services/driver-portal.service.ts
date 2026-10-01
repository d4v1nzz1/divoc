import { closeConsolidation } from './consolidations.service'
import { getForaneoClosePricing, calculateForaneoFinancials } from './foraneo-pricing.service'
import { cancelEarlyClosureSegments, closeDeferredCollection, deferredCollectionPreview, getDeferredCollectionPosition, getEarlyClosureSegments, prepareDeferredCollection } from './deferred-direct-collection.service'
import { prisma, Prisma } from '@divoc/db'
import {
  addBusinessDateDays,
  businessDateKey,
  businessDateTimeToInstant,
  DIRECT_PAYMENT_METHODS,
  type DirectPaymentMethod,
  type DriverCollectPaymentPayload,
} from '@divoc/shared-types'
import { createReservationEvent } from './reservation-events.service'
import { attachWaitingTimeState, attachWaitingTimeStateToMany } from './waiting-time.service'
import { emitDashboardUpdate, emitToDriver, emitToOps, emitToPassenger } from '../realtime/socket'
import { createFinancialCloseRecords, getFinancialCloseSnapshot } from './financial-close.service'
import { DRIVER_TRIP_SELECT } from './driver-trip-select'
import { synchronizeResources } from './operational-flow.service'
import { resolveTipSelection } from './financial-calculation'
import { createCompletionNotification, lockCompletionItinerary, type CompletionNotification } from './completion-notifications.service'

interface DriverProfileResult {
  id: string
  name: string
  phone: string | null
  email: string
  license: string
  licenseExpiry: Date | null
  status: string
  modality: string
  rating: Prisma.Decimal | null
  documents: Prisma.JsonValue
}

function getDriverContext(userId: string) {
  return prisma.user.findUnique({
    where: { id: userId },
    select: { driverId: true, email: true },
  })
}

function asDirectPaymentMethod(value: string | null | undefined): DirectPaymentMethod | null {
  return value && DIRECT_PAYMENT_METHODS.includes(value as DirectPaymentMethod)
    ? value as DirectPaymentMethod
    : null
}

async function getAcceptedQuoteLine(reservationId: string) {
  const quote = await prisma.serviceQuote.findFirst({
    where: {
      status: 'accepted',
      lines: { some: { reservationId } },
    },
    orderBy: { acceptedAt: 'desc' },
    select: {
      id: true,
      folio: true,
      lines: {
        where: { reservationId },
        take: 1,
        select: { budgetAmount: true, paymentMethod: true },
      },
    },
  })
  const line = quote?.lines[0]
  return quote && line ? { quoteId: quote.id, quoteFolio: quote.folio, ...line } : null
}

async function attachDirectCollectionPreview<T extends {
  operatedConsolidation?: { id: string; status: string; total: Prisma.Decimal; financials: Prisma.JsonValue; closedAt: Date | null } | null
  id: string
  paymentType: string
  operationalStatus: string | null
  service: unknown | null
  budgetAmount: Prisma.Decimal | null
  category: string | null
  contractTypeSnapshot?: 'service_included' | 'without_service'
  authorizedPaymentMethod?: string | null
  itineraryId?: string
  itinerary: { rateGroupId: string | null; directCollectionMode?: string }
  client: { rateGroupId?: string | null } | null
  vehicle: { capacity: number } | null
}>(trip: T) {
  if (trip.operatedConsolidation?.status === 'closed') {
    const c = trip.operatedConsolidation
    const f = c.financials as Record<string, string>
    return { ...trip, service: { id: c.id, fare: f.fare, tip: '0.00', tipPercent: null,
      baseAmount: f.baseAmount, servicePercent: f.servicePercent, serviceAmount: f.serviceAmount,
      nightPercent: f.nightPercent, nightAmount: f.nightAmount, taxBase: f.taxBase,
      vatRate: (trip as T & { vatRateSnapshot?: string }).vatRateSnapshot, vatAmount: f.vatAmount,
      total: c.total.toFixed(2), paymentMethod: f.closedPaymentMethod,
      paidAt: trip.paymentType === 'direct' ? c.closedAt : null }, directCollection: null, directCollectionBlockReason: null }
  }
  if (trip.operatedConsolidation && trip.paymentType === 'direct' && trip.operationalStatus === 'finishing') {
    const c = trip.operatedConsolidation
    const f = c.financials as Record<string, string>
    return { ...trip, directCollectionBlockReason: null, directCollection: { quoteId: c.id, quoteFolio: 'Consolidación autorizada', quotedAmount: f.fare!, waitingAmount: '0.00', waitingMarks: 0, subtotal: f.fare!, paymentMethod: asDirectPaymentMethod(trip.authorizedPaymentMethod)!, allowsTip: false, totalsByTipPercent: { 0: c.total.toFixed(2), 10: c.total.toFixed(2), 15: c.total.toFixed(2), 20: c.total.toFixed(2) } } }
  }
  if (trip.paymentType === 'direct' && trip.itinerary?.directCollectionMode === 'at_end' && trip.itineraryId) {
    const { deferred } = await getDeferredCollectionPosition(trip.itineraryId, trip.id)
    if (deferred || !['finishing', 'completed'].includes(trip.operationalStatus ?? '') || trip.service) {
      return { ...trip, directCollectionDeferred: deferred, directCollection: null, directCollectionBlockReason: null }
    }
    try {
      const lines = await prepareDeferredCollection(trip.itineraryId, trip.id)
      return { ...trip, directCollectionDeferred: false, directCollection: deferredCollectionPreview(lines), directCollectionBlockReason: null }
    } catch (error) {
      if ((error as { statusCode?: number }).statusCode !== 422) throw error
      return { ...trip, directCollectionDeferred: false, directCollection: null, directCollectionBlockReason: (error as Error).message }
    }
  }
  if (trip.paymentType !== 'direct' || trip.operationalStatus !== 'finishing' || trip.service) {
    return { ...trip, directCollection: null, directCollectionBlockReason: null }
  }

  const [quoteLine, snapshot] = await Promise.all([
    getAcceptedQuoteLine(trip.id),
    getFinancialCloseSnapshot({
      reservationId: trip.id,
      budgetAmount: trip.budgetAmount,
      category: trip.category,
      rateGroupId: trip.itinerary.rateGroupId ?? trip.client?.rateGroupId ?? null,
      vehicleCapacity: trip.vehicle?.capacity ?? null,
    }),
  ])
  if (!quoteLine) {
    return { ...trip, directCollection: null, directCollectionBlockReason: 'El tramo no tiene una cotización aceptada.' }
  }
  const paymentMethod = asDirectPaymentMethod(quoteLine.paymentMethod ?? trip.authorizedPaymentMethod)
  if (!paymentMethod) {
    return { ...trip, directCollection: null, directCollectionBlockReason: 'La cotización no tiene una forma de pago definida.' }
  }
  if (snapshot.waitingMarksAtClose > 0 && snapshot.waitingCostAtClose == null) {
    return { ...trip, directCollection: null, directCollectionBlockReason: 'No hay una tarifa de Waiting Time configurada para este tramo.' }
  }
  const waitingAmount = new Prisma.Decimal(snapshot.waitingCostAtClose ?? 0)
  const foraneoPricing = trip.category === 'foraneo' ? await getForaneoClosePricing(trip.id) : null
  const subtotal = foraneoPricing ? new Prisma.Decimal(foraneoPricing.chargeSubtotal ?? foraneoPricing.subtotal) : quoteLine.budgetAmount.plus(waitingAmount)
  return {
    ...trip,
    directCollection: {
      quoteId: quoteLine.quoteId,
      quoteFolio: quoteLine.quoteFolio,
      quotedAmount: quoteLine.budgetAmount.toFixed(2),
      waitingAmount: waitingAmount.toFixed(2),
      waitingMarks: snapshot.waitingMarksAtClose,
      subtotal: subtotal.toFixed(2),
      ...(foraneoPricing ? {
        allowsTip: foraneoPricing.settlement?.servicePercent !== 10 && trip.contractTypeSnapshot !== 'service_included',
        totalsByTipPercent: Object.fromEntries(([0, 10, 15, 20] as const).map(percent => [percent,
          calculateForaneoFinancials(foraneoPricing, foraneoPricing.settlement?.servicePercent === 10 || trip.contractTypeSnapshot === 'service_included'
            ? new Prisma.Decimal(0) : subtotal.mul(percent).div(100).toDecimalPlaces(2, Prisma.Decimal.ROUND_DOWN)).total.toFixed(2)])),
      } : {}),
      paymentMethod,
    },
    directCollectionBlockReason: null,
  }
}

export async function getMyTrips(userId: string) {
  const user = await getDriverContext(userId)
  if (!user?.driverId) return []

  const now = new Date()
  const todayKey = businessDateKey(now)
  const startOfDay = businessDateTimeToInstant(todayKey, '00:00')
  const sevenDaysOut = businessDateTimeToInstant(addBusinessDateDays(todayKey, 7), '00:00')

  const trips = await prisma.reservation.findMany({
    where: {
      requestDraft: false,
      archivedAt: null,
      driverId: user.driverId,
      consolidationId: null,
      scheduledAt: { gte: startOfDay, lte: sevenDaysOut },
      status: { notIn: ['cancelled', 'no_show', 'merged'] },
    },
    select: DRIVER_TRIP_SELECT,
    orderBy: { scheduledAt: 'asc' },
  })
  return attachWaitingTimeStateToMany(trips)
}

export async function getMyTrip(userId: string, reservationId: string) {
  const user = await getDriverContext(userId)
  if (!user?.driverId) return null

  const trip = await prisma.reservation.findFirst({
    where: { id: reservationId, driverId: user.driverId, requestDraft: false, archivedAt: null },
    select: DRIVER_TRIP_SELECT,
  })
  if (!trip) return null
  const withWaitingTime = await attachWaitingTimeState(trip)
  return attachDirectCollectionPreview(withWaitingTime)
}

export async function getEarlyCollectionPreview(userId: string, reservationId: string) {
  const trip = await getMyTrip(userId, reservationId)
  if (!trip) throw statusError('Trip not found or not yours', 404)
  try {
    if (trip.paymentType !== 'direct' || trip.itinerary.directCollectionMode !== 'at_end') {
      throw statusError('El cierre anticipado solo está disponible para servicios Todo al Final.', 422)
    }
    const remaining = await getEarlyClosureSegments(trip.itineraryId, reservationId)
    const lines = await prepareDeferredCollection(trip.itineraryId, reservationId, prisma, true)
    return { ...trip, directCollection: deferredCollectionPreview(lines), directCollectionBlockReason: null,
      earlyClosure: { remainingSegments: remaining.map(row => ({ id: row.id, folio: row.folio, sequence: row.itinerarySequence })) } }
  } catch (error) {
    if ((error as { statusCode?: number }).statusCode !== 422) throw error
    return { ...trip, directCollection: null, directCollectionBlockReason: (error as Error).message }
  }
}

export async function updateMyTripStop(
  userId: string,
  reservationId: string,
  stopId: string,
  nextStatus: 'arrived' | 'completed',
) {
  const user = await getDriverContext(userId)
  if (!user?.driverId) throw statusError('Driver profile not found', 404)
  const stop = await prisma.reservationStop.findFirst({
    where: { id: stopId, reservationId, reservation: { driverId: user.driverId } },
    select: {
      id: true,
      sourceStopId: true,
      sequence: true,
      status: true,
      reservation: {
        select: {
          status: true,
          operationalStatus: true,
          stops: { orderBy: { sequence: 'asc' }, select: { id: true, sequence: true, status: true } },
        },
      },
    },
  })
  if (!stop) throw statusError('Stop not found or trip not yours', 404)
  if (stop.reservation.status !== 'in_progress'
    || !stop.reservation.operationalStatus
    || ['assigned', 'completed', 'cancelled'].includes(stop.reservation.operationalStatus)) {
    throw statusError('El servicio debe estar en curso para actualizar sus paradas', 409)
  }
  const priorStops = stop.reservation.stops.filter(item => item.sequence < stop.sequence)
  if (priorStops.some(item => item.status !== 'completed')) {
    throw statusError('Debe completar las paradas anteriores en orden', 409)
  }
  if (stop.status === nextStatus || stop.status === 'completed') {
    const closed = await getMyTrip(userId, reservationId)
    if (!closed) throw statusError('Trip not found', 404)
    return closed
  }
  if (nextStatus === 'completed' && stop.status !== 'arrived') {
    throw statusError('Primero debe registrar la llegada a la parada', 409)
  }
  if (nextStatus === 'arrived' && stop.status !== 'planned') {
    throw statusError('La parada ya fue atendida', 409)
  }
  const now = new Date()
  await prisma.$transaction([
    ...(stop.sourceStopId ? [prisma.reservationStop.update({ where: { id: stop.sourceStopId }, data: nextStatus === 'arrived' ? { status: 'arrived', arrivedAt: now } : { status: 'completed', completedAt: now } })] : []),
    prisma.reservationStop.update({
      where: { id: stop.id },
      data: nextStatus === 'arrived'
        ? { status: 'arrived', arrivedAt: now }
        : { status: 'completed', completedAt: now },
    }),
    prisma.auditLog.create({
      data: {
        action: 'UPDATE',
        resource: 'reservation_stop',
        resourceId: stop.id,
        userId,
        payload: { reservationId, status: nextStatus },
      },
    }),
  ])
  emitToOps('reservation:stop_updated', { reservationId, stopId, status: nextStatus })
  emitDashboardUpdate('reservation:stop_updated')
  return getMyTrip(userId, reservationId)
}

export async function getMyProfile(userId: string): Promise<DriverProfileResult | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      driver: {
        select: {
          id: true,
          name: true,
          phone: true,
          license: true,
          licenseExpiry: true,
          status: true,
          modality: true,
          rating: true,
          documents: true,
        },
      },
    },
  })
  if (!user?.driver) return null
  return { ...user.driver, name: user.name, email: user.email }
}

/**
 * Live position update while the driver is en route — throttled client-side
 * (see divoc-drivers). Broadcast to /ops so the operations map can show a
 * real marker instead of the pickup/dropoff midpoint approximation.
 */
export async function updateMyLocation(
  userId: string,
  location: { lat: number; lng: number },
): Promise<void> {
  const user = await getDriverContext(userId)
  if (!user?.driverId) throw statusError('Driver profile not found', 404)

  const reportedAt = new Date()
  const activeReservations = await prisma.$transaction(async tx => {
    await tx.driver.update({
      where: { id: user.driverId! },
      data: { lastLat: location.lat, lastLng: location.lng, lastLocationAt: reportedAt },
    })
    const active = await tx.reservation.findMany({
      where: {
        driverId: user.driverId,
        status: { in: ['assigned', 'in_progress'] },
        operationalStatus: { notIn: ['completed', 'cancelled'] },
      },
      select: { id: true, operatedConsolidation: { select: { members: { select: { id: true } } } } },
    }) ?? []
    if (active.length > 0) {
      await tx.tripLocationPoint.createMany({
        data: active.map(reservation => ({
          reservationId: reservation.id,
          driverId: user.driverId!,
          lat: location.lat,
          lng: location.lng,
          reportedAt,
        })),
      })
    }
    return active
  })

  const payload = {
    driverId: user.driverId,
    lat: location.lat,
    lng: location.lng,
    reportedAt: reportedAt.toISOString(),
  }
  emitToOps('driver:location', payload)
  for (const reservation of activeReservations) {
    emitToPassenger(reservation.id, 'driver:location', payload)
    for (const member of reservation.operatedConsolidation?.members ?? []) emitToPassenger(member.id, 'driver:location', payload)
  }
}

/**
 * Marks the first contact with the passenger — the client's notes define this
 * as the real start of the operation (section 3.1), distinct from the
 * `assigned`/`en_route_pickup` operational states, and idempotent per trip.
 */
export async function recordFirstPassengerContact(
  userId: string,
  reservationId: string,
  location?: { lat: number; lng: number },
) {
  const user = await getDriverContext(userId)
  if (!user?.driverId) throw statusError('Driver profile not found', 404)

  const trip = await prisma.reservation.findFirst({
    where: { id: reservationId, driverId: user.driverId },
    select: { id: true },
  })
  if (!trip) throw statusError('Trip not found or not yours', 404)

  const alreadyContacted = await prisma.reservationEvent.findFirst({
    where: { reservationId, type: 'first_passenger_contact' },
    select: { id: true },
  })
  if (alreadyContacted) {
    throw statusError('First contact was already recorded for this trip', 409)
  }

  const event = await prisma.$transaction(tx => createReservationEvent(tx, {
    reservationId,
    type: 'first_passenger_contact',
    source: 'driver',
    actorUserId: userId,
    location,
  }))

  emitToOps('reservation:first_passenger_contact', {
    reservationId,
    timestamp: event.createdAt.toISOString(),
  })

  return event
}

/**
 * Driver acknowledges a newly assigned trip so ops knows they're aware of it —
 * drives the "new trips" badge on the Próximos viajes tab. Idempotent: confirming
 * an already-confirmed trip is a no-op, not an error.
 */
export async function confirmTrip(userId: string, reservationId: string) {
  const user = await getDriverContext(userId)
  if (!user?.driverId) throw statusError('Driver profile not found', 404)

  const trip = await prisma.reservation.findFirst({
    where: { id: reservationId, driverId: user.driverId },
    select: { id: true, driverConfirmedAt: true },
  })
  if (!trip) throw statusError('Trip not found or not yours', 404)
  if (trip.driverConfirmedAt) {
    return getMyTrip(userId, reservationId)
  }

  const now = new Date()
  const updated = await prisma.$transaction(async tx => {
    const reservation = await tx.reservation.update({
      where: { id: reservationId },
      data: { driverConfirmedAt: now },
      select: DRIVER_TRIP_SELECT,
    })
    await createReservationEvent(tx, {
      reservationId,
      type: 'driver_trip_confirmed',
      source: 'driver',
      actorUserId: userId,
    })
    return reservation
  })

  emitToOps('reservation:driver_confirmed', { id: reservationId, timestamp: now.toISOString() })

  return attachWaitingTimeState(updated)
}

/**
 * Driver closes the financial record for a 'direct' payment trip on the spot —
 * fare is derived from the accepted quote line plus registered Waiting Time;
 * the driver may record the actual collection method without changing the quote.
 * This creates the Service row
 * directly, unlike CxC/courtesy trips whose financial close stays ops-only
 * (completeReservation, done later in back-office).
 */
export async function registerDriverPayment(
  userId: string,
  reservationId: string,
  data: DriverCollectPaymentPayload,
) {
  let completionNotification: CompletionNotification | null = null
  const user = await getDriverContext(userId)
  if (!user?.driverId) throw statusError('Driver profile not found', 404)

  const trip = await prisma.reservation.findFirst({
    where: { id: reservationId, driverId: user.driverId },
    select: {
      id: true,
      operatedConsolidation: { select: { id: true } },
      itineraryId: true,
      driverId: true,
      vehicleId: true,
      folio: true,
      paymentType: true,
      operationalStatus: true,
      authorizedPaymentMethod: true,
      budgetAmount: true,
      category: true,
      scheduledAt: true,
      vatRateSnapshot: true,
      contractTypeSnapshot: true,
      tipAllowedSnapshot: true,
      service: { select: { id: true } },
      client: { select: { tipAllowed: true, rateGroupId: true } },
      itinerary: { select: { rateGroupId: true, directCollectionMode: true } },
      vehicle: { select: { capacity: true } },
    },
  })
  if (!trip) throw statusError('Trip not found or not yours', 404)
  if (trip.operatedConsolidation) {
    if (data.tip || data.tipPercent) throw statusError('La consolidación ya tiene un total autorizado; no admite propina adicional', 422)
    await closeConsolidation(trip.operatedConsolidation.id, userId, data.paymentMethod ?? asDirectPaymentMethod(trip.authorizedPaymentMethod) ?? 'cash', data.notes, user.driverId)
    const closed = await getMyTrip(userId, reservationId)
    if (!closed) throw statusError('Trip not found', 404)
    return closed
  }
  if (trip.paymentType !== 'direct') {
    throw statusError('Este viaje no requiere registrar cobro', 422)
  }
  if (data.paymentMethod !== undefined && !asDirectPaymentMethod(data.paymentMethod)) {
    throw statusError('Seleccione una forma de pago válida para Cobro Directo', 422)
  }
  const earlyClosureReason = data.earlyClosureReason?.trim()
  if (data.earlyClosureReason !== undefined && (!earlyClosureReason || earlyClosureReason.length < 3 || earlyClosureReason.length > 500)) {
    throw statusError('Indique el motivo del cierre anticipado (3 a 500 caracteres).', 422)
  }
  if (earlyClosureReason && trip.itinerary?.directCollectionMode !== 'at_end') {
    throw statusError('El cierre anticipado solo está disponible para servicios Todo al Final.', 422)
  }
  if (trip.operationalStatus !== 'finishing' && !(trip.operationalStatus === 'completed' && (trip.service || trip.itinerary?.directCollectionMode === 'at_end'))) {
    throw statusError('El recorrido debe estar finalizado antes de registrar el cobro', 422)
  }
  if (trip.service) {
    const existing = await prisma.reservation.findFirstOrThrow({
      where: { id: reservationId, driverId: user.driverId },
      select: DRIVER_TRIP_SELECT,
    })
    return attachWaitingTimeState(existing)
  }
  if (trip.itinerary?.directCollectionMode === 'at_end') {
    if (data.tip !== 0) throw statusError('Seleccione un porcentaje de propina para el cobro de todos los tramos.', 422)
    const now = new Date()
    let cancelledSegments: Awaited<ReturnType<typeof getEarlyClosureSegments>> = []
    let collectedIds: string[] = []
    const updated = await prisma.$transaction(async tx => {
      await tx.itinerary.update({ where: { id: trip.itineraryId }, data: { updatedAt: now } })
      const current = await tx.reservation.findFirstOrThrow({ where: { id: reservationId, driverId: user.driverId }, select: DRIVER_TRIP_SELECT })
      if (current.service) return current
      if (!['finishing', 'completed'].includes(current.operationalStatus ?? '')) throw statusError('El recorrido debe estar finalizado antes de registrar el cobro', 422)
      const remaining = earlyClosureReason ? await getEarlyClosureSegments(trip.itineraryId, reservationId, tx) : []
      const lines = await prepareDeferredCollection(trip.itineraryId, reservationId, tx, Boolean(earlyClosureReason))
      if (earlyClosureReason) {
        await cancelEarlyClosureSegments(tx, remaining, { reservationId, userId, reason: earlyClosureReason, now })
      }
      await closeDeferredCollection(tx, lines, { userId, ip: null, source: 'driver', tipPercent: data.tipPercent,
        notes: data.notes, paidAt: now, paymentMethod: data.paymentMethod, paymentMethodChangeReason: data.paymentMethodChangeReason })
      await tx.reservation.update({ where: { id: reservationId, operationalStatus: current.operationalStatus },
        data: { status: 'completed', operationalStatus: 'completed', completedAt: current.completedAt ?? now } })
      await synchronizeResources(tx, trip.driverId, trip.vehicleId, 'completed')
      // Cancelling a future assignment must not release a resource serving another trip.
      for (const driverId of new Set(remaining.map(row => row.driverId).filter((value): value is string => Boolean(value)))) {
        const active = await tx.reservation.findFirst({ where: { driverId, status: 'in_progress' }, select: { id: true } })
        await synchronizeResources(tx, driverId, null, active ? 'in_transit' : 'cancelled')
      }
      for (const vehicleId of new Set(remaining.map(row => row.vehicleId).filter((value): value is string => Boolean(value)))) {
        const active = await tx.reservation.findFirst({ where: { vehicleId, status: 'in_progress' }, select: { id: true } })
        await synchronizeResources(tx, null, vehicleId, active ? 'in_transit' : 'cancelled')
      }
      await createReservationEvent(tx, { reservationId, type: 'operational_status_changed', source: 'driver', actorUserId: userId,
        previousValue: current.operationalStatus, newValue: 'completed', reason: earlyClosureReason,
        metadata: { experience: data.experience ?? null, earlyClosure: Boolean(earlyClosureReason), cancelledReservationIds: remaining.map(row => row.id) } })
      await tx.auditLog.create({ data: { action: 'UPDATE', resource: 'reservation', resourceId: reservationId, userId,
        payload: { operationalStatus: 'completed', directCollectionMode: 'at_end', experience: data.experience ?? null,
          earlyClosureReason: earlyClosureReason ?? null, collectedReservationIds: lines.map(line => line.segment.id), cancelledReservationIds: remaining.map(row => row.id) } } })
      cancelledSegments = remaining
      collectedIds = lines.map(line => line.segment.id)
      completionNotification = await createCompletionNotification(tx, trip.itineraryId, reservationId)
      return tx.reservation.findUniqueOrThrow({ where: { id: reservationId }, select: DRIVER_TRIP_SELECT })
    }, { timeout: 30000 })
    if (completionNotification) emitToOps('notification:created', completionNotification)
    for (const id of collectedIds) emitToOps('reservation:financial_closed', { id, timestamp: now.toISOString() })
    for (const segment of cancelledSegments) {
      emitToOps('reservation:status_changed', { id: segment.id, folio: segment.folio, from: segment.status, to: 'cancelled', timestamp: now.toISOString() })
      emitToPassenger(segment.id, 'trip:status_changed', { status: 'cancelled', reason: earlyClosureReason, timestamp: now.toISOString() })
      if (segment.driverId) {
        const driverUser = await prisma.user.findFirst({ where: { driverId: segment.driverId }, select: { id: true } })
        if (driverUser) emitToDriver(driverUser.id, 'trip:cancelled', { id: segment.id, folio: segment.folio })
      }
    }
    emitDashboardUpdate('reservation:financial_closed')
    const statusPayload = { id: reservationId, folio: trip.folio, from: 'finishing', to: 'completed', administrativeStatus: 'completed', source: 'driver', timestamp: now.toISOString() }
    emitToOps('reservation:operational_status_changed', statusPayload)
    emitToDriver(userId, 'trip:operational_status_changed', statusPayload)
    emitToPassenger(reservationId, 'trip:status_changed', { status: 'completed', timestamp: now.toISOString() })
    return attachWaitingTimeState(updated)
  }
  const [quoteLine, baseSnapshot] = await Promise.all([
    getAcceptedQuoteLine(reservationId),
    getFinancialCloseSnapshot({
      reservationId,
      budgetAmount: trip.budgetAmount,
      category: trip.category,
      rateGroupId: trip.itinerary?.rateGroupId ?? trip.client?.rateGroupId ?? null,
      vehicleCapacity: trip.vehicle?.capacity ?? null,
    }),
  ])
  if (!quoteLine) throw statusError('El tramo no tiene una cotización aceptada', 422)
  const quotedPaymentMethod = asDirectPaymentMethod(quoteLine.paymentMethod ?? trip.authorizedPaymentMethod)
  if (!quotedPaymentMethod) throw statusError('La cotización no tiene una forma de pago definida', 422)
  const paymentMethod = data.paymentMethod ?? quotedPaymentMethod
  if (baseSnapshot.waitingMarksAtClose > 0 && baseSnapshot.waitingCostAtClose == null) {
    throw statusError('No hay una tarifa de Waiting Time configurada para este tramo', 422)
  }
  const waitingAmount = new Prisma.Decimal(baseSnapshot.waitingCostAtClose ?? 0)
  const foraneoPricing = trip.category === 'foraneo' ? await getForaneoClosePricing(reservationId) : null
  const fare = foraneoPricing ? new Prisma.Decimal(foraneoPricing.chargeSubtotal ?? foraneoPricing.subtotal) : quoteLine.budgetAmount.plus(waitingAmount)
  const tipSelection = resolveTipSelection({
    subtotal: fare,
    submittedTip: data.tip,
    tipPercent: data.tipPercent,
    contractType: trip.contractTypeSnapshot ?? 'without_service',
    tipAllowed: trip.tipAllowedSnapshot ?? trip.client?.tipAllowed ?? true,
    requiresPercent: false,
  })
  const now = new Date()
  const snapshot = {
    ...baseSnapshot,
    budgetAmountAtClose: quoteLine.budgetAmount.toFixed(2),
    acceptedQuoteIdAtClose: quoteLine.quoteId,
    acceptedQuoteFolioAtClose: quoteLine.quoteFolio,
    quotedPaymentMethodAtClose: quotedPaymentMethod,
  }

  let updated
  try {
    updated = await prisma.$transaction(async tx => {
      await lockCompletionItinerary(tx, trip.itineraryId)
      const current = await tx.reservation.findFirstOrThrow({
        where: { id: reservationId, driverId: user.driverId }, select: DRIVER_TRIP_SELECT,
      })
      if (current.service) return current
      if (current.paymentType !== 'direct' || current.operationalStatus !== 'finishing') {
        throw statusError('El viaje cambió. Recargue el servicio antes de confirmar el cobro.', 409)
      }
      await createFinancialCloseRecords(tx, {
        reservationId,
        fare,
        tip: tipSelection.tip,
        tipPercent: tipSelection.tipPercent,
        scheduledAt: trip.scheduledAt ?? new Date(),
        vatRate: trip.vatRateSnapshot ?? 'standard_16',
        contractType: trip.contractTypeSnapshot ?? 'without_service',
        paymentMethod,
        paymentMethodChangeReason: data.paymentMethodChangeReason,
        paymentType: 'direct',
        paidAt: now,
        scheduledCollectionAt: null,
        notes: data.notes,
        source: 'driver',
        userId,
        ip: null,
        snapshot,
      })
      await tx.reservation.update({
        where: { id: reservationId },
        data: { status: 'completed', operationalStatus: 'completed', completedAt: now },
      })
      await synchronizeResources(tx, trip.driverId, trip.vehicleId, 'completed')
      await createReservationEvent(tx, {
        reservationId,
        type: 'operational_status_changed',
        source: 'driver',
        actorUserId: userId,
        previousValue: 'finishing',
        newValue: 'completed',
        metadata: { experience: data.experience ?? null },
      })
      await tx.auditLog.create({
        data: {
          action: 'UPDATE', resource: 'reservation', resourceId: reservationId,
          userId, userEmail: user.email,
          payload: { operationalStatus: 'completed', previousOperationalStatus: 'finishing', source: 'driver', experience: data.experience ?? null },
        },
      })
      completionNotification = await createCompletionNotification(tx, trip.itineraryId, reservationId)
      return tx.reservation.findUniqueOrThrow({ where: { id: reservationId }, select: DRIVER_TRIP_SELECT })
    })
  } catch (error) {
    // Service.reservationId is unique. If two taps race, the winner owns the
    // financial close and the loser returns that same result instead of asking
    // the driver to risk a second collection.
    if ((error as { code?: string }).code !== 'P2002') throw error
    completionNotification = null
    updated = await prisma.reservation.findFirstOrThrow({
      where: { id: reservationId, driverId: user.driverId, service: { isNot: null } },
      select: DRIVER_TRIP_SELECT,
    })
  }

  if (completionNotification) emitToOps('notification:created', completionNotification)
  emitToOps('reservation:financial_closed', { id: reservationId, total: Number(updated.service?.total ?? 0), timestamp: now.toISOString() })
  emitDashboardUpdate('reservation:financial_closed')
  const statusPayload = { id: reservationId, folio: trip.folio, from: 'finishing', to: 'completed', administrativeStatus: 'completed', source: 'driver', timestamp: now.toISOString() }
  emitToOps('reservation:operational_status_changed', statusPayload)
  emitToDriver(userId, 'trip:operational_status_changed', statusPayload)
  emitToPassenger(reservationId, 'trip:status_changed', { status: 'completed', timestamp: now.toISOString() })

  return attachWaitingTimeState(updated)
}

function statusError(message: string, statusCode: number): Error & { statusCode: number } {
  return Object.assign(new Error(message), { statusCode })
}
