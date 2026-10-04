import { prisma, Prisma } from '@divoc/db'
import type { ServiceCollectionView } from '@divoc/shared-types'

const document = { documentType: true, purpose: true, status: true } as const
const select = {
  id: true, total: true, scheduledCollectionAt: true,
  invoice: { select: document },
  passengerAllocations: { select: { charges: { select: {
    total: true, activeInvoice: { select: document }, paymentApplications: { select: { amount: true } },
  } } } },
  reservation: { select: { id: true, itineraryId: true, folio: true, client: { select: { name: true, commercialName: true } } } },
} satisfies Prisma.ServiceSelect

const representedByInvoice = (invoice: { documentType: string; purpose: string; status: string } | null) =>
  !!invoice && invoice.documentType === 'invoice' && ['standard', 'final'].includes(invoice.purpose)
  && ['emitted', 'overdue', 'paid'].includes(invoice.status)

export type UnbilledCollection = Omit<ServiceCollectionView, 'scheduledCollectionAt'> & { scheduledCollectionAt: Date | null }

/** One reader for Account, the CxC calendar and the upcoming-collection table.
 * Drafts reserve documentary coverage but do not extinguish a charge.
 * Emitted invoices own their billed portion in the calendar; never count it twice.
 */
export async function getUnbilledCollections(input: { itineraryId?: string; itineraryIds?: string[]; from?: Date; to?: Date; datedOnly?: boolean; limit?: number } = {}, db: Pick<Prisma.TransactionClient, 'service'> = prisma): Promise<UnbilledCollection[]> {
  const result: UnbilledCollection[] = []
  const now = new Date()
  let cursor: string | undefined
  for (;;) {
    const rows = await db.service.findMany({
      where: { paidAt: null,
        ...(input.from || input.to || input.datedOnly ? { scheduledCollectionAt: {
          ...(input.datedOnly ? { not: null } : {}), ...(input.from ? { gte: input.from } : {}), ...(input.to ? { lte: input.to } : {}),
        } } : {}),
        reservation: { archivedAt: null, requestDraft: false, itinerary: { mergedIntoId: null },
          ...(input.itineraryId ? { itineraryId: input.itineraryId } : input.itineraryIds ? { itineraryId: { in: input.itineraryIds } } : {}) },
      }, select, take: 200,
      orderBy: [{ scheduledCollectionAt: { sort: 'asc', nulls: 'last' } }, { id: 'asc' }],
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    })
    if (!rows.length) break
    cursor = rows.at(-1)!.id
    for (const row of rows) {
      const outstanding = row.passengerAllocations.length
        ? row.passengerAllocations.flatMap(a => a.charges).reduce((sum, charge) =>
          representedByInvoice(charge.activeInvoice) ? sum : sum.add(Prisma.Decimal.max(0,
            charge.total.sub(charge.paymentApplications.reduce((paid, app) => paid.add(app.amount), new Prisma.Decimal(0))))), new Prisma.Decimal(0))
        : representedByInvoice(row.invoice) ? new Prisma.Decimal(0) : row.total
      if (outstanding.lte(0)) continue
      const r = row.reservation
      result.push({ id: r.id, serviceId: row.id, itineraryId: r.itineraryId, folio: r.folio,
        client: r.client?.commercialName ?? r.client?.name ?? 'Sin cliente',
        total: outstanding.toFixed(2), scheduledCollectionAt: row.scheduledCollectionAt,
        collectionStatus: !row.scheduledCollectionAt ? 'undated' : row.scheduledCollectionAt < now ? 'overdue' : 'pending' })
      if (input.limit && result.length >= input.limit) return result
    }
    if (rows.length < 200) break
  }
  return result
}
