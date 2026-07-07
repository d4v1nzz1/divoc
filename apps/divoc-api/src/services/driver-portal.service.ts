import { prisma } from '@divoc/db'
import type { Prisma } from '@divoc/db'
import { createReservationEvent } from './reservation-events.service'
import { emitToOps } from '../realtime/socket'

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

const TRIP_SELECT = {
  id: true,
  folio: true,
  passengerName: true,
  passengerPhone: true,
  pickup: true,
  dropoff: true,
  scheduledAt: true,
  passengers: true,
  luggage: true,
  notes: true,
  status: true,
  operationalStatus: true,
  channel: true,
  startedAt: true,
  completedAt: true,
  vehicle: {
    select: {
      id: true,
      plate: true,
      brand: true,
      model: true,
      year: true,
      color: true,
      capacity: true,
    },
  },
  client: {
    select: { id: true, name: true, commercialName: true, phone: true },
  },
} as const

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
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const sevenDaysOut = new Date(startOfDay)
  sevenDaysOut.setDate(sevenDaysOut.getDate() + 7)

  return prisma.reservation.findMany({
    where: {
      driverId: user.driverId,
      scheduledAt: { gte: startOfDay, lte: sevenDaysOut },
      status: { notIn: ['cancelled', 'no_show'] },
    },
    select: TRIP_SELECT,
    orderBy: { scheduledAt: 'asc' },
  })
}

export async function getMyTrip(userId: string, reservationId: string) {
  const user = await getDriverContext(userId)
  if (!user?.driverId) return null

  return prisma.reservation.findFirst({
    where: { id: reservationId, driverId: user.driverId },
    select: TRIP_SELECT,
  })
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

  await prisma.driver.update({
    where: { id: user.driverId },
    data: { lastLat: location.lat, lastLng: location.lng, lastLocationAt: new Date() },
  })

  emitToOps('driver:location', { driverId: user.driverId, lat: location.lat, lng: location.lng })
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

function statusError(message: string, statusCode: number): Error & { statusCode: number } {
  return Object.assign(new Error(message), { statusCode })
}
