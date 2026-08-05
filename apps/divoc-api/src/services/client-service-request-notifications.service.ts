import type { Prisma } from '@divoc/db'
import { notificationSelect } from './notifications.service'

interface ClientServiceRequestReservation {
  id: string
  folio: string
  pickup: string
  dropoff: string
  scheduledAt: Date
}

interface CreateClientServiceRequestNotificationInput {
  itinerary: { id: string; folio: string }
  reservations: ClientServiceRequestReservation[]
  clientId: string
}

export function createClientServiceRequestNotification(
  tx: Prisma.TransactionClient,
  input: CreateClientServiceRequestNotificationInput,
): Prisma.PrismaPromise<Prisma.NotificationGetPayload<{ select: typeof notificationSelect }>> {
  const { itinerary, reservations, clientId } = input
  if (reservations.length === 0) {
    throw new Error('Cannot notify an empty client service request')
  }

  const orderedDates = reservations.map(item => item.scheduledAt.getTime()).sort((a, b) => a - b)
  const first = reservations[0]!

  return tx.notification.create({
    data: {
      type: 'client_service_request',
      status: 'pending',
      severity: 'warning',
      title: 'Nueva solicitud de servicio',
      message: `El cliente envió el servicio ${itinerary.folio} con ${reservations.length} tramo${reservations.length === 1 ? '' : 's'} para revisión.`,
      reservationId: first.id,
      clientId,
      dedupeKey: `client-service-request:${itinerary.id}`,
      data: {
        itineraryId: itinerary.id,
        itineraryFolio: itinerary.folio,
        segmentCount: reservations.length,
        reservationFolios: reservations.map(item => item.folio),
        scheduledFrom: new Date(orderedDates[0]!).toISOString(),
        scheduledTo: new Date(orderedDates.at(-1)!).toISOString(),
        routeFrom: first.pickup,
        routeTo: reservations.at(-1)!.dropoff,
      },
    },
    select: notificationSelect,
  })
}
