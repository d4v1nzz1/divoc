import { prisma, type Prisma } from '@divoc/db'
import type { ChangeRequestPayload } from '@divoc/shared-types'
import { emitToOps } from '../realtime/socket'
import { notificationSelect } from './notifications.service'
import { driverPhotoSelect, withTalentPhoto } from './profile-photo'

const vehiclePhotoOrderBy: Prisma.VehiclePhotoOrderByWithRelationInput[] = [{ sortOrder: 'asc' }, { createdAt: 'asc' }]

const passengerSelect = {
  id: true,
  folio: true,
  status: true,
  scheduledAt: true,
  passengers: true,
  luggage: true,
  notes: true,
  cancellationReason: true,
  pickup: true,
  pickupLat: true,
  pickupLng: true,
  dropoff: true,
  dropoffLat: true,
  dropoffLng: true,
  passengerName: true,
  mergedIntoId: true,
  consolidation: { select: { operation: { select: { driver: { select: { name: true, phone: true, ...driverPhotoSelect } }, vehicle: { select: { brand: true, model: true, plate: true, color: true, capacity: true, photos: { select: { id: true }, orderBy: vehiclePhotoOrderBy, take: 1 } } } } } } },
  stops: {
    orderBy: { sequence: 'asc' },
    select: { id: true, sequence: true, address: true, plannedAt: true, status: true },
  },
  driver: { select: { name: true, phone: true, ...driverPhotoSelect } },
  vehicle: { select: {
    brand: true, model: true, plate: true, color: true, capacity: true,
    photos: { select: { id: true }, orderBy: vehiclePhotoOrderBy, take: 1 },
  } },
} as const

export async function getTripByToken(token: string) {
  const tokenReservation = await prisma.reservation.findUnique({
    where: { passengerToken: token },
    select: {
      ...passengerSelect,
      passengerTokenExpiresAt: true,
    },
  })

  if (!tokenReservation) return null

  if (tokenReservation.passengerTokenExpiresAt && tokenReservation.passengerTokenExpiresAt < new Date()) {
    return null
  }
  const reservation = tokenReservation.mergedIntoId
    ? await prisma.reservation.findUnique({
        where: { id: tokenReservation.mergedIntoId },
        select: { ...passengerSelect, passengerTokenExpiresAt: true },
      })
    : tokenReservation
  if (!reservation) return null

  const { passengerTokenExpiresAt: _, consolidation, ...originalTrip } = reservation
  const trip = consolidation ? { ...originalTrip, driver: consolidation.operation.driver, vehicle: consolidation.operation.vehicle } : originalTrip
  return {
    ...trip,
    driver: trip.driver ? {
      ...withTalentPhoto(trip.driver),
      phone: ['assigned', 'in_progress'].includes(trip.status) ? trip.driver.phone : null,
    } : null,
    vehicle: trip.vehicle ? {
      brand: trip.vehicle.brand,
      model: trip.vehicle.model,
      plate: trip.vehicle.plate,
      color: trip.vehicle.color,
      capacity: trip.vehicle.capacity,
      photoUrl: trip.vehicle.photos[0]
        ? `/api/public/passenger/${encodeURIComponent(token)}/vehicle-photo?v=${trip.vehicle.photos[0].id}`
        : null,
    } : null,
    pickupLat: trip.pickupLat ? Number(trip.pickupLat) : null,
    pickupLng: trip.pickupLng ? Number(trip.pickupLng) : null,
    dropoffLat: trip.dropoffLat ? Number(trip.dropoffLat) : null,
    dropoffLng: trip.dropoffLng ? Number(trip.dropoffLng) : null,
    redirectedFromFolio: tokenReservation.mergedIntoId ? tokenReservation.folio : null,
    stops: trip.stops.map(stop => ({ ...stop, plannedAt: stop.plannedAt.toISOString() })),
  }
}

// The passenger link grants access only to the current assigned vehicle's cover.
export async function getVehiclePhotoByToken(token: string) {
  const tokenReservation = await prisma.reservation.findUnique({
    where: { passengerToken: token },
    select: { passengerTokenExpiresAt: true, mergedIntoId: true, vehicleId: true, consolidation: { select: { operation: { select: { vehicleId: true } } } } },
  })
  if (!tokenReservation || (tokenReservation.passengerTokenExpiresAt && tokenReservation.passengerTokenExpiresAt < new Date())) {
    return null
  }
  const reservation = tokenReservation.mergedIntoId
    ? await prisma.reservation.findUnique({
        where: { id: tokenReservation.mergedIntoId },
        select: { vehicleId: true },
      })
    : tokenReservation
  const vehicleId = tokenReservation.consolidation?.operation.vehicleId ?? reservation?.vehicleId
  if (!vehicleId) return null
  return prisma.vehiclePhoto.findFirst({
    where: { vehicleId },
    select: { mimeType: true, data: true },
    orderBy: vehiclePhotoOrderBy,
  })
}

export async function submitChangeRequest(
  token: string,
  data: ChangeRequestPayload,
  ip: string | null,
) {
  const tokenReservation = await prisma.reservation.findUnique({
    where: { passengerToken: token },
    select: {
      id: true,
      folio: true,
      status: true,
      passengerName: true,
      clientId: true,
      mergedIntoId: true,
      passengerTokenExpiresAt: true,
    },
  })

  if (!tokenReservation) throw Object.assign(new Error('Not found'), { statusCode: 404 })
  if (tokenReservation.passengerTokenExpiresAt && tokenReservation.passengerTokenExpiresAt < new Date()) {
    throw Object.assign(new Error('Link expired'), { statusCode: 410 })
  }
  const reservation = tokenReservation.mergedIntoId
    ? await prisma.reservation.findUnique({
        where: { id: tokenReservation.mergedIntoId },
        select: {
          id: true,
          folio: true,
          status: true,
          passengerName: true,
          clientId: true,
          mergedIntoId: true,
          passengerTokenExpiresAt: true,
        },
      })
    : tokenReservation
  if (!reservation) throw Object.assign(new Error('Not found'), { statusCode: 404 })

  const TERMINAL = ['completed', 'cancelled', 'no_show', 'merged']
  if (TERMINAL.includes(reservation.status)) {
    throw Object.assign(new Error('Trip is no longer active'), { statusCode: 409 })
  }

  const result = await prisma.$transaction(async tx => {
    const changeRequest = await tx.passengerChangeRequest.create({
      data: {
        reservationId: reservation.id,
        message: data.message.trim(),
        newPickup: data.newPickup?.trim(),
        newDropoff: data.newDropoff?.trim(),
      },
    })
    const notification = await tx.notification.create({
      data: {
        type: 'passenger_change_request',
        severity: 'warning',
        title: 'Solicitud de cambio del pasajero',
        message: `${reservation.passengerName} solicita un cambio en ${reservation.folio}`,
        reservationId: reservation.id,
        clientId: reservation.clientId,
        changeRequestId: changeRequest.id,
        data: {
          passengerName: reservation.passengerName,
          requestedMessage: data.message.trim(),
          newPickup: data.newPickup?.trim() ?? null,
          newDropoff: data.newDropoff?.trim() ?? null,
        },
      },
      select: notificationSelect,
    })
    await tx.auditLog.create({
      data: {
        action: 'CREATE',
        resource: 'passenger_change_request',
        resourceId: changeRequest.id,
        ip: ip ?? undefined,
        payload: { source: 'passenger_portal', reservationId: reservation.id },
      },
    })
    return { changeRequest, notification }
  })

  emitToOps('notification:created', result.notification)
  return { ok: true, requestId: result.changeRequest.id }
}
