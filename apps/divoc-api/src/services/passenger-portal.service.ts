import { prisma } from '@divoc/db'
import type { ChangeRequestPayload } from '@divoc/shared-types'
import { emitToOps } from '../realtime/socket'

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
  driver: { select: { name: true } },
  vehicle: { select: { brand: true, model: true, plate: true, color: true, capacity: true } },
} as const

export async function getTripByToken(token: string) {
  const reservation = await prisma.reservation.findUnique({
    where: { passengerToken: token },
    select: {
      ...passengerSelect,
      passengerTokenExpiresAt: true,
    },
  })

  if (!reservation) return null

  if (reservation.passengerTokenExpiresAt && reservation.passengerTokenExpiresAt < new Date()) {
    return null
  }

  const { passengerTokenExpiresAt: _, ...trip } = reservation
  return {
    ...trip,
    pickupLat: trip.pickupLat ? Number(trip.pickupLat) : null,
    pickupLng: trip.pickupLng ? Number(trip.pickupLng) : null,
    dropoffLat: trip.dropoffLat ? Number(trip.dropoffLat) : null,
    dropoffLng: trip.dropoffLng ? Number(trip.dropoffLng) : null,
  }
}

export async function submitChangeRequest(
  token: string,
  data: ChangeRequestPayload,
  ip: string | null,
) {
  const reservation = await prisma.reservation.findUnique({
    where: { passengerToken: token },
    select: {
      id: true,
      folio: true,
      status: true,
      passengerName: true,
      notes: true,
      passengerTokenExpiresAt: true,
    },
  })

  if (!reservation) throw Object.assign(new Error('Not found'), { statusCode: 404 })
  if (reservation.passengerTokenExpiresAt && reservation.passengerTokenExpiresAt < new Date()) {
    throw Object.assign(new Error('Link expired'), { statusCode: 410 })
  }

  const TERMINAL = ['completed', 'cancelled', 'no_show']
  if (TERMINAL.includes(reservation.status)) {
    throw Object.assign(new Error('Trip is no longer active'), { statusCode: 409 })
  }

  const timestamp = new Date().toISOString().replace('T', ' ').slice(0, 16)
  const requestLines = [
    `[Pasajero ${timestamp}]: ${data.message}`,
    ...(data.newPickup ? [`  Nuevo origen: ${data.newPickup}`] : []),
    ...(data.newDropoff ? [`  Nuevo destino: ${data.newDropoff}`] : []),
  ]
  const appendedNote = requestLines.join('\n')
  const updatedNotes = reservation.notes
    ? `${reservation.notes}\n\n${appendedNote}`
    : appendedNote

  await prisma.reservation.update({
    where: { id: reservation.id },
    data: { notes: updatedNotes },
  })

  await prisma.auditLog.create({
    data: {
      action: 'UPDATE',
      resource: 'reservation',
      resourceId: reservation.id,
      ip: ip ?? undefined,
      payload: { source: 'passenger_portal', message: data.message },
    },
  })

  emitToOps('reservation:change_request', {
    id: reservation.id,
    folio: reservation.folio,
    passengerName: reservation.passengerName,
    message: data.message,
    newPickup: data.newPickup ?? null,
    newDropoff: data.newDropoff ?? null,
    timestamp: new Date().toISOString(),
  })

  return { ok: true }
}
