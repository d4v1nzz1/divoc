import { Prisma } from '@divoc/db'
import { quotationDraftSchema } from '@divoc/shared-types'

/** Keep the designer and commercial controls on the same revision and revoke obsolete offers. */
export async function syncCommercialDraft(tx: Prisma.TransactionClient, itineraryId: string, userId: string) {
  const row = await tx.itinerary.findUniqueOrThrow({ where: { id: itineraryId }, select: {
    commercialDraft: true, quotationRejectionReason: true, quotePricing: true,
    serviceQuotes: { where: { status: 'accepted' }, take: 1, select: { id: true } },
    reservations: { where: { archivedAt: null, status: { not: 'cancelled' } }, orderBy: { itinerarySequence: 'asc' }, select: { budgetAmount: true } },
  } })
  if (!row.commercialDraft) return
  if (row.quotationRejectionReason || row.serviceQuotes.length) throw Object.assign(new Error('La cotización está cerrada'), { statusCode: 409 })
  const draft = quotationDraftSchema.parse(row.commercialDraft)
  const pricing = row.quotePricing as Record<string, unknown> | null
  const updated = quotationDraftSchema.parse({
    ...draft,
    ...(pricing ? Object.fromEntries(['servicePercent', 'vatPercent', 'tolls', 'floorFee', 'pets', 'additionalPurchases', 'discount'].map(key => [key, pricing[key]])) : {}),
    segments: draft.segments.map((segment, index) => ({ ...segment, amount: Number(row.reservations[index]?.budgetAmount ?? segment.amount) })),
  })
  await tx.itinerary.update({ where: { id: itineraryId }, data: { commercialDraft: updated as unknown as Prisma.InputJsonObject, commercialRevision: { increment: 1 } } })
  await tx.quoteDelivery.updateMany({ where: { quote: { itineraryId }, acceptanceTokenUsedAt: null, acceptanceTokenRevokedAt: null }, data: { acceptanceTokenRevokedAt: new Date() } })
  await tx.serviceQuote.updateMany({ where: { itineraryId, status: 'published' }, data: { status: 'cancelled', cancelledAt: new Date(), cancelledById: userId, cancellationReason: 'Diseño actualizado desde Cotizaciones' } })
}
