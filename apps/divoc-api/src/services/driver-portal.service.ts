import { prisma, Prisma } from '@divoc/db'
import { addBusinessDateDays, businessDateKey, businessDateTimeToInstant } from '@divoc/shared-types'
import { createReservationEvent } from './reservation-events.service'
import { attachWaitingTimeState, attachWaitingTimeStateToMany } from './waiting-time.service'
import { emitDashboardUpdate, emitToOps, emitToPassenger } from '../realtime/socket'
import { createFinancialCloseRecords, getFinancialCloseSnapshot } from './financial-close.service'
import { DRIVER_TRIP_SELECT } from './driver-trip-select'
import { resolveTipSelection } from './financial-calculation'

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
  return trip ? attachWaitingTimeState(trip) : null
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
    return getMyTrip(userId, reservationId)
  }
  if (nextStatus === 'completed' && stop.status !== 'arrived') {
    throw statusError('Primero debe registrar la llegada a la parada', 409)
  }
  if (nextStatus === 'arrived' && stop.status !== 'planned') {
    throw statusError('La parada ya fue atendida', 409)
  }
  const now = new Date()
  await prisma.$transaction([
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
  return { ...user.driver, email: user.email }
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
      select: { id: true },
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
 * fare is fixed to whatever ops authorized (Reservation.authorizedAmount), the
 * driver only supplies tip/notes. The payment method is also fixed by OPS on
 * the reservation. This creates the Service row
 * directly, unlike CxC/courtesy trips whose financial close stays ops-only
 * (completeReservation, done later in back-office).
 */
export async function registerDriverPayment(
  userId: string,
  reservationId: string,
  data: { tip: number; tipPercent?: 0 | 10 | 15 | 20; notes?: string },
) {
  const user = await getDriverContext(userId)
  if (!user?.driverId) throw statusError('Driver profile not found', 404)

  const trip = await prisma.reservation.findFirst({
    where: { id: reservationId, driverId: user.driverId },
    select: {
      id: true,
      paymentType: true,
      operationalStatus: true,
      authorizedAmount: true,
      authorizedPaymentMethod: true,
      budgetAmount: true,
      category: true,
      scheduledAt: true,
      vatRateSnapshot: true,
      contractTypeSnapshot: true,
      tipAllowedSnapshot: true,
      service: { select: { id: true } },
      client: { select: { tipAllowed: true, rateGroupId: true } },
      itinerary: { select: { rateGroupId: true } },
      vehicle: { select: { capacity: true } },
    },
  })
  if (!trip) throw statusError('Trip not found or not yours', 404)
  if (trip.paymentType !== 'direct') {
    throw statusError('Este viaje no requiere registrar cobro', 422)
  }
  if (trip.operationalStatus !== 'finishing') {
    throw statusError('El recorrido debe estar finalizado antes de registrar el cobro', 422)
  }
  if (trip.service) {
    const existing = await prisma.reservation.findFirstOrThrow({
      where: { id: reservationId, driverId: user.driverId },
      select: DRIVER_TRIP_SELECT,
    })
    return attachWaitingTimeState(existing)
  }
  if (trip.authorizedAmount == null) {
    throw statusError('Operaciones aún no ha autorizado el monto de este viaje', 422)
  }
  if (trip.authorizedPaymentMethod == null) {
    throw statusError('Operaciones aún no ha definido la forma de pago de este viaje', 422)
  }
  const fare = trip.authorizedAmount
  const paymentMethod = trip.authorizedPaymentMethod
  const tipSelection = resolveTipSelection({
    subtotal: fare,
    submittedTip: data.tip,
    tipPercent: data.tipPercent,
    contractType: trip.contractTypeSnapshot ?? 'without_service',
    tipAllowed: trip.tipAllowedSnapshot ?? trip.client?.tipAllowed ?? true,
    requiresPercent: false,
  })
  const now = new Date()
  const snapshot = await getFinancialCloseSnapshot({
    reservationId,
    budgetAmount: trip.budgetAmount,
    category: trip.category,
    rateGroupId: trip.itinerary?.rateGroupId ?? trip.client?.rateGroupId ?? null,
    vehicleCapacity: trip.vehicle?.capacity ?? null,
  })

  let updated
  try {
    updated = await prisma.$transaction(async tx => {
      await createFinancialCloseRecords(tx, {
        reservationId,
        fare,
        tip: tipSelection.tip,
        tipPercent: tipSelection.tipPercent,
        scheduledAt: trip.scheduledAt ?? new Date(),
        vatRate: trip.vatRateSnapshot ?? 'standard_16',
        contractType: trip.contractTypeSnapshot ?? 'without_service',
        paymentMethod,
        paymentType: 'direct',
        paidAt: now,
        scheduledCollectionAt: null,
        notes: data.notes,
        source: 'driver',
        userId,
        ip: null,
        snapshot,
      })
      return tx.reservation.findUniqueOrThrow({ where: { id: reservationId }, select: DRIVER_TRIP_SELECT })
    })
  } catch (error) {
    // Service.reservationId is unique. If two taps race, the winner owns the
    // financial close and the loser returns that same result instead of asking
    // the driver to risk a second collection.
    if ((error as { code?: string }).code !== 'P2002') throw error
    updated = await prisma.reservation.findFirstOrThrow({
      where: { id: reservationId, driverId: user.driverId, service: { isNot: null } },
      select: DRIVER_TRIP_SELECT,
    })
  }

  emitToOps('reservation:financial_closed', { id: reservationId, total: Number(updated.service?.total ?? 0), timestamp: now.toISOString() })
  emitDashboardUpdate('reservation:financial_closed')

  return attachWaitingTimeState(updated)
}

function statusError(message: string, statusCode: number): Error & { statusCode: number } {
  return Object.assign(new Error(message), { statusCode })
}
