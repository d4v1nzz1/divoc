import { prisma, Prisma } from '@divoc/db'

export interface ServiceReceipt { id: string; at: Date; amount: Prisma.Decimal }
/** Existing invoice receipts can cover several services. Attribute each once,
 * using the residual line value after receipts already attached to charges. */
export async function invoiceServiceReceipts(serviceIds: string[], db: Prisma.TransactionClient = prisma) {
  const result = new Map<string, ServiceReceipt[]>()
  if (!serviceIds.length) return result
  const invoices = await db.invoice.findMany({ where: { OR: [{ lines: { some: { serviceId: { in: serviceIds } } } }, { services: { some: { id: { in: serviceIds } } } }] },
    include: { lines: true, services: { select: { id: true, total: true } }, paymentApplications: { where: { replacements: { none: {} } }, include: { payment: true } } } })
  for (const invoice of invoices) {
    const weights = new Map<string, Prisma.Decimal>()
    for (const line of invoice.lines) {
      const attached = invoice.paymentApplications.filter(a => a.passengerChargeId === line.passengerChargeId)
        .reduce((n,a) => n.add(a.amount), new Prisma.Decimal(0))
      weights.set(line.serviceId, (weights.get(line.serviceId) ?? new Prisma.Decimal(0)).add(Prisma.Decimal.max(0,line.total.sub(attached))))
    }
    if (!invoice.lines.length) for (const service of invoice.services) weights.set(service.id,service.total)
    const denominator = [...weights.values()].reduce((n,v) => n.add(v), new Prisma.Decimal(0))
    if (denominator.lte(0)) continue
    const targets = [...weights.entries()].sort(([a],[b]) => a.localeCompare(b))
    for (const app of invoice.paymentApplications.filter(a => a.passengerChargeId === null)) {
      let assigned = new Prisma.Decimal(0)
      for (const [i,[serviceId,weight]] of targets.entries()) {
        const share = i === targets.length - 1 ? app.amount.sub(assigned) : app.amount.mul(weight).div(denominator).toDecimalPlaces(2)
        assigned = assigned.add(share)
        if (!serviceIds.includes(serviceId)) continue
        const receipts = result.get(serviceId) ?? []
        receipts.push({ id: app.paymentId, at: app.payment.receivedAt, amount: app.payment.kind === 'refund' ? share.neg() : share })
        result.set(serviceId,receipts)
      }
    }
  }
  return result
}
