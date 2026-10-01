import { Prisma } from '@divoc/db'

/** Invoice-level receipts have no invented allocation to individual tramos.
 * They can reduce a service account's balance only when the whole invoice belongs
 * to that account, or when a shared invoice is fully paid. Charge applications
 * and paid services already counted by callers are subtracted to avoid duplicates.
 */
export async function accountInvoiceCollections(db: Prisma.TransactionClient, itineraryIds: string[]) {
  const result = new Map(itineraryIds.map(id => [id, { additionalPaid: new Prisma.Decimal(0), sharedPartialInvoices: 0 }]))
  if (!itineraryIds.length) return result
  const invoices = await db.invoice.findMany({
    where: { documentType: 'invoice', status: { notIn: ['cancelled', 'draft'] }, OR: [
      { passengerCharges: { some: { allocation: { service: { reservation: { itineraryId: { in: itineraryIds } } } } } } },
      { services: { some: { reservation: { itineraryId: { in: itineraryIds } } } } },
    ] },
    select: {
      amount: true, amountPaid: true,
      passengerCharges: { select: { total: true, paymentApplications: { select: { amount: true } },
        allocation: { select: { service: { select: { id: true, paidAt: true, reservation: { select: { itineraryId: true } } } } } } } },
      services: { select: { id: true, total: true, paidAt: true, reservation: { select: { itineraryId: true } } } },
    },
  })
  for (const invoice of invoices) {
    const groups = new Map<string, { total: Prisma.Decimal; counted: Prisma.Decimal }>()
    const add = (id: string | null, total: Prisma.Decimal, counted: Prisma.Decimal) => {
      const key = id ?? 'unlinked'
      const group = groups.get(key) ?? { total: new Prisma.Decimal(0), counted: new Prisma.Decimal(0) }
      group.total = group.total.add(total); group.counted = group.counted.add(counted); groups.set(key, group)
    }
    for (const charge of invoice.passengerCharges) {
      const service = charge.allocation.service
      add(service.reservation.itineraryId, charge.total, service.paidAt ? charge.total
        : charge.paymentApplications.reduce((n, app) => n.add(app.amount), new Prisma.Decimal(0)))
    }
    for (const service of invoice.services) {
      if (!invoice.passengerCharges.some(c => c.allocation.service.id === service.id)) {
        add(service.reservation.itineraryId, service.total, service.paidAt ? service.total : new Prisma.Decimal(0))
      }
    }
    const counted = [...groups.values()].reduce((n, g) => n.add(g.counted), new Prisma.Decimal(0))
    const fullyPaid = invoice.amountPaid.gte(invoice.amount)
    for (const [id, group] of groups) {
      const account = result.get(id)
      if (!account) continue
      if (groups.size === 1 || fullyPaid) {
        const paid = fullyPaid ? group.total : Prisma.Decimal.min(invoice.amountPaid, group.total)
        account.additionalPaid = account.additionalPaid.add(Prisma.Decimal.max(0, paid.sub(group.counted)))
      } else if (invoice.amountPaid.gt(counted)) account.sharedPartialInvoices++
    }
  }
  return result
}
