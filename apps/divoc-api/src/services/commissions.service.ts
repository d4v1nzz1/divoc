import { invoiceServiceReceipts } from './service-receipts'
import { prisma, Prisma } from '@divoc/db'

// Recognition follows cash received. Cumulative rounding makes partial receipts
// add up to the full commission, and a report never records a payout to a driver.
export function commissionForWindow(base: Prisma.Decimal, percent: Prisma.Decimal, total: Prisma.Decimal, before: Prisma.Decimal, through: Prisma.Decimal) {
  if (total.lte(0)) return new Prisma.Decimal(0)
  const recognized = (cash: Prisma.Decimal) => base.mul(percent).div(100).mul(Prisma.Decimal.min(total, Prisma.Decimal.max(0, cash))).div(total).toDecimalPlaces(2)
  return recognized(through).sub(recognized(before))
}
export async function getCommissionReport(from: Date, to: Date, driverId?: string) {
  const services = await prisma.service.findMany({ where: { reservation: { status: 'completed', ...(driverId ? { driverId } : {}) } },
    include: { reservation: { select: { id: true, folio: true, manuallyRegularizedAt: true, driver: { select: { name: true } } } },
      payment: true, passengerAllocations: { include: { charges: { include: { paymentApplications: { include: { payment: true } } } } } } } })
  const invoiceReceipts = await invoiceServiceReceipts(services.map(s => s.id))
  const rows = services.map(s => {
    const receipts = new Map<string, { at: Date; amount: Prisma.Decimal }>()
    for (const a of s.passengerAllocations.flatMap(v => v.charges.flatMap(c => c.paymentApplications))) {
      const prior = receipts.get(a.paymentId)
      const signed = a.payment.kind === 'refund' ? a.amount.neg() : a.amount
      receipts.set(a.paymentId, { at: a.payment.receivedAt, amount: (prior?.amount ?? new Prisma.Decimal(0)).add(signed) })
    }
    if (s.payment && !receipts.has(s.payment.id)) receipts.set(s.payment.id, { at: s.payment.receivedAt, amount: s.payment.amount })
    for (const receipt of invoiceReceipts.get(s.id) ?? []) {
      const prior = receipts.get(receipt.id)
      receipts.set(receipt.id, { at: receipt.at, amount: (prior?.amount ?? new Prisma.Decimal(0)).add(receipt.amount) })
    }
    const list = [...receipts.values()]
    const before = list.filter(p => p.at < from).reduce((n,p) => n.add(p.amount), new Prisma.Decimal(0))
    const through = list.filter(p => p.at <= to).reduce((n,p) => n.add(p.amount), new Prisma.Decimal(0))
    const known = s.commissionPercent !== null && s.commissionBase !== null
    return { serviceId: s.id, reservationId: s.reservation.id, folio: s.reservation.folio,
      driver: s.commissionDriverName ?? s.reservation.driver?.name ?? 'Sin chofer', regularized: !!s.reservation.manuallyRegularizedAt,
      total: s.total.toFixed(2), collected: through.sub(before).toFixed(2), base: s.commissionBase?.toFixed(2) ?? null,
      percent: s.commissionPercent?.toFixed(2) ?? null,
      commission: known ? commissionForWindow(s.commissionBase!, s.commissionPercent!, s.total, before, through).toFixed(2) : null,
      state: known ? (through.lte(0) ? 'Pendiente de cobro' : 'Reconocida al cobrar') : 'Sin regla histórica confirmada' }
  }).filter(r => Number(r.collected) !== 0 || (r.regularized && r.state === 'Pendiente de cobro'))
  return { rows, total: rows.reduce((n,r) => n.add(r.commission ?? 0), new Prisma.Decimal(0)).toFixed(2),
    rule: 'Tarifa cobrada sin IVA ni propina; proporcional a cada abono. No representa pago al chofer.' }
}
