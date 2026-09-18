import { prisma } from '@divoc/db'
import { updateRouteEndpointsSchema, type UpdateRouteEndpointsPayload } from '@divoc/shared-types'
import { emitToOps } from '../realtime/socket'

export async function updateReservationRouteEndpoints(
  reservationId: string,
  input: UpdateRouteEndpointsPayload,
  userId: string,
  ip: string | null,
) {
  const payload = updateRouteEndpointsSchema.parse(input)
  const reservation = await prisma.$transaction(async tx => {
    const existing = await tx.reservation.findUnique({
      where: { id: reservationId },
      select: {
        id: true, folio: true, status: true, archivedAt: true,
        pickupLat: true, pickupLng: true, dropoffLat: true, dropoffLng: true,
        stops: { orderBy: { sequence: 'asc' }, select: { id: true } },
      },
    })
    if (!existing) throw Object.assign(new Error('Reservación no encontrada'), { statusCode: 404 })
    if (existing.archivedAt || !['pending', 'confirmed', 'assigned', 'in_progress'].includes(existing.status)) {
      throw Object.assign(new Error('Esta reservación ya no admite cambios de ubicación'), { statusCode: 409 })
    }

    // Only geodata changes: reservation and stop descriptions remain untouched.
    const data = {
      ...(payload.pickup && {
        pickupLat: payload.pickup.lat, pickupLng: payload.pickup.lng,
        pickupPlaceId: null, pickupCountryCode: null,
      }),
      ...(payload.dropoff && {
        dropoffLat: payload.dropoff.lat, dropoffLng: payload.dropoff.lng,
        dropoffPlaceId: null, dropoffCountryCode: null,
      }),
    }
    await tx.reservation.update({ where: { id: reservationId }, data })
    // Legacy reservations may have no stops. Intermediate stops are never changed.
    const first = existing.stops[0]
    const last = existing.stops.at(-1)
    if (payload.pickup && first) {
      await tx.reservationStop.update({ where: { id: first.id }, data: { ...payload.pickup, placeId: null, countryCode: null } })
    }
    if (payload.dropoff && last && last.id !== first?.id) {
      await tx.reservationStop.update({ where: { id: last.id }, data: { ...payload.dropoff, placeId: null, countryCode: null } })
    }
    await tx.auditLog.create({ data: {
      action: 'UPDATE', resource: 'reservation', resourceId: reservationId, userId, ip: ip ?? undefined,
      payload: {
        source: 'manual_route_endpoints',
        previous: {
          pickupLat: existing.pickupLat?.toString() ?? null, pickupLng: existing.pickupLng?.toString() ?? null,
          dropoffLat: existing.dropoffLat?.toString() ?? null, dropoffLng: existing.dropoffLng?.toString() ?? null,
        },
        points: payload,
      },
    } })
    return { id: existing.id, folio: existing.folio, fields: Object.keys(data) }
  })
  emitToOps('reservation:updated', reservation)
}
