import { prisma, Prisma } from '@divoc/db'

async function writeAuditLog(
  resourceId: string,
  userId: string,
  ip: string | null,
  payload?: Prisma.InputJsonValue,
): Promise<void> {
  await prisma.auditLog.create({
    data: {
      action: 'UPDATE',
      resource: 'reservation',
      resourceId,
      userId,
      payload,
      ip,
    },
  })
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
  channel: true,
  startedAt: true,
  completedAt: true,
  vehicle: {
    select: { id: true, plate: true, brand: true, model: true, year: true, color: true, capacity: true },
  },
  client: {
    select: { id: true, name: true, commercialName: true, phone: true },
  },
} as const

function getDriverIdFromUserId(userId: string) {
  return prisma.user.findUnique({
    where: { id: userId },
    select: { driverId: true },
  })
}

export async function getMyTrips(userId: string) {
  const user = await getDriverIdFromUserId(userId)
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
  const user = await getDriverIdFromUserId(userId)
  if (!user?.driverId) return null

  return prisma.reservation.findFirst({
    where: { id: reservationId, driverId: user.driverId },
    select: TRIP_SELECT,
  })
}

export async function updateMyTripStatus(
  userId: string,
  reservationId: string,
  newStatus: 'in_progress' | 'completed',
  ip: string | null,
) {
  const user = await getDriverIdFromUserId(userId)
  if (!user?.driverId) return null

  const trip = await prisma.reservation.findFirst({
    where: { id: reservationId, driverId: user.driverId },
    select: { id: true, status: true, folio: true },
  })
  if (!trip) return null

  // Validate transition: assigned → in_progress → completed
  const validTransitions: Record<string, string> = {
    assigned: 'in_progress',
    in_progress: 'completed',
  }
  if (validTransitions[trip.status] !== newStatus) return null

  const now = new Date()
  const updated = await prisma.reservation.update({
    where: { id: reservationId },
    data: {
      status: newStatus,
      ...(newStatus === 'in_progress' ? { startedAt: now } : {}),
      ...(newStatus === 'completed' ? { completedAt: now } : {}),
    },
    select: TRIP_SELECT,
  })

  await writeAuditLog(reservationId, userId, ip, {
    folio: trip.folio,
    prevStatus: trip.status,
    newStatus,
    source: 'driver_portal',
  } satisfies Prisma.InputJsonObject)

  return updated
}

export async function getMyProfile(userId: string) {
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
