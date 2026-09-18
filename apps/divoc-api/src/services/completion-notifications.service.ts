import { Prisma } from '@divoc/db'
import { formatBusinessDateTime } from '@divoc/shared-types'
import { notificationSelect } from './notifications.service'

// Every completion writer locks the itinerary before changing its segments.
// Concurrent completions then see each other and exactly one sees the last leg.
export async function lockCompletionItinerary(tx: Prisma.TransactionClient, itineraryId: string) {
  await tx.itinerary.update({ where: { id: itineraryId }, data: { updatedAt: new Date() } })
}

export type CompletionNotification = Prisma.NotificationGetPayload<{ select: typeof notificationSelect }>

export async function createCompletionNotification(
  tx: Prisma.TransactionClient,
  itineraryId: string,
  reservationId: string,
): Promise<CompletionNotification | null> {
  const itinerary = await tx.itinerary.findUniqueOrThrow({
    where: { id: itineraryId },
    select: {
      id: true, folio: true, clientId: true,
      reservations: {
        where: { requestDraft: false, archivedAt: null, status: { notIn: ['cancelled', 'no_show', 'merged'] } },
        orderBy: { itinerarySequence: 'asc' },
        select: {
          id: true, folio: true, status: true, operationalStatus: true,
          itinerarySequence: true, scheduledAt: true, pickup: true, dropoff: true, completedAt: true,
        },
      },
    },
  })
  const current = itinerary.reservations.find(row => row.id === reservationId)
  if (!current || current.status !== 'completed' || current.operationalStatus !== 'completed') return null
  const remaining = itinerary.reservations.filter(row => row.status !== 'completed' || row.operationalStatus !== 'completed')
  const next = remaining.find(row => row.itinerarySequence > current.itinerarySequence) ?? remaining[0]
  const data: Prisma.InputJsonObject = {
    itineraryId, itineraryFolio: itinerary.folio,
    completedReservationId: current.id, completedReservationFolio: current.folio,
    completedAt: current.completedAt?.toISOString() ?? null,
    segmentCount: itinerary.reservations.length,
    remainingSegmentCount: remaining.length,
  }
  let message: string
  let collectedAmount: string | null = null
  if (next) {
    Object.assign(data, {
      nextReservationId: next.id, nextReservationFolio: next.folio,
      nextScheduledAt: next.scheduledAt.toISOString(), nextPickup: next.pickup, nextDropoff: next.dropoff,
    })
    message = `${current.folio} completado. Siguiente tramo: ${next.folio}, ${next.pickup} → ${next.dropoff}, ${formatBusinessDateTime(next.scheduledAt.toISOString())}.`
  } else {
    const reservationIds = itinerary.reservations.map(row => row.id)
    // Receipts are the source of truth, never the quote or an unpaid balance.
    // Invoice receipts may span services: count only applications to these legs.
    // Advance applications are excluded here because their receipts count above.
    const receipts = await tx.payment.aggregate({
      where: { OR: [
        { kind: 'direct', service: { reservationId: { in: reservationIds } } },
        { kind: 'advance', paymentRequest: { reservationId: { in: reservationIds } } },
      ] },
      _sum: { amount: true },
    })
    const invoiceApplications = await tx.paymentApplication.aggregate({
      where: {
        payment: { kind: 'invoice' },
        passengerCharge: { allocation: { service: { reservationId: { in: reservationIds } } } },
      },
      _sum: { amount: true },
    })
    collectedAmount = new Prisma.Decimal(receipts._sum.amount ?? 0).add(invoiceApplications._sum.amount ?? 0).toFixed(2)
    Object.assign(data, { collectedAmount, currency: 'MXN' })
    message = `${itinerary.folio} completado. Monto cobrado: $${collectedAmount} MXN.`
  }
  const type = next ? 'segment_completed' : 'service_completed'
  const dedupeKey = next ? `segment-completed:${reservationId}` : `service-completed:${itineraryId}`
  const created = await tx.notification.createMany({
    data: [{
      type, dedupeKey, audience: 'shared', status: 'pending', severity: 'info',
      title: next ? 'Tramo completado' : 'Servicio completado', message, data,
      reservationId, clientId: itinerary.clientId,
    }],
    skipDuplicates: true,
  })
  if (created.count === 0) return null
  return tx.notification.findUniqueOrThrow({ where: { dedupeKey }, select: notificationSelect })
}
