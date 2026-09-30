import { Prisma } from '@divoc/db'
import { allocateReservationFolios } from './reservations.service'
import { createReservationEvent } from './reservation-events.service'

export async function convertCommercialQuotation(tx: Prisma.TransactionClient, itineraryId: string, userId: string | null, ip: string | null, confirmedAt: Date) {
  const itinerary = await tx.itinerary.findUnique({ where: { id: itineraryId }, select: { commercialDraft: true, quotationRejectionReason: true, designStatus: true } })
  if (!itinerary?.commercialDraft) return []
  const claim = await tx.itinerary.updateMany({ where: { id: itineraryId, designStatus: { not: 'confirmed' }, quotationRejectionReason: null }, data: { designStatus: 'confirmed', commercialRevision: { increment: 1 } } })
  if (claim.count !== 1) throw Object.assign(new Error('La cotización ya fue convertida o rechazada'), { statusCode: 409 })
  const drafts = await tx.reservation.findMany({ where: { itineraryId, requestDraft: true, status: 'pending', archivedAt: null }, orderBy: { itinerarySequence: 'asc' }, select: { id: true, folio: true } })
  if (!drafts.length) throw Object.assign(new Error('La cotización no tiene tramos vigentes'), { statusCode: 422 })
  await tx.reservationRequest.updateMany({ where: { itineraryId, status: 'quote_approved' }, data: { status: 'converted' } })
  const folios = await allocateReservationFolios(tx, drafts.length, confirmedAt)
  const converted: Array<{ id: string; folio: string }> = []
  for (const [index, draft] of drafts.entries()) {
    const folio = folios[index]!
    await tx.reservation.update({ where: { id: draft.id }, data: { folio, requestDraft: false, status: 'confirmed', confirmedAt } })
    await tx.auditLog.create({ data: { resource: 'reservation', resourceId: draft.id, action: 'UPDATE', userId, ip: ip ?? undefined, payload: { operation: 'quotation_conversion', previousFolio: draft.folio, folio, itineraryId } } })
    await createReservationEvent(tx, { reservationId: draft.id, type: 'service_created', source: 'system', actorUserId: userId, newValue: 'confirmed', metadata: { operation: 'quotation_conversion', itineraryId } })
    converted.push({ id: draft.id, folio })
  }
  return converted
}
