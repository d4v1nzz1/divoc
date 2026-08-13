import { Prisma } from '@divoc/db'
import { notificationSelect } from './notifications.service'

interface ClientServiceRequestReservation {
  id: string
  folio: string
  pickup: string
  dropoff: string
  scheduledAt: Date
  budgetAmount?: Prisma.Decimal | null
  pricingStatus?: string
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
  const hasCompleteBudget = reservations.every(item => item.budgetAmount != null)
  const budgetTotal = hasCompleteBudget
    ? reservations.reduce((sum, item) => sum.add(item.budgetAmount!), new Prisma.Decimal(0))
    : null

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
        pricingStatus: hasCompleteBudget ? 'calculated' : 'requires_review',
        budgetTotal: budgetTotal?.toFixed(2) ?? null,
        currency: 'MXN',
      },
    },
    select: notificationSelect,
  })
}
