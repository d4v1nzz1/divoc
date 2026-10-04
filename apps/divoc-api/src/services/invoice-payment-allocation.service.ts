import { createHash } from 'node:crypto'
import { prisma, Prisma } from '@divoc/db'
import { previewInvoicePaymentSchema, proportionalPaymentCents, type PreviewInvoicePayment, type InvoicePaymentAllocationPreview } from '@divoc/shared-types'

const fail = (message: string, statusCode = 409) => Object.assign(new Error(message), { statusCode })
const sum = (v: Prisma.Decimal[]) => v.reduce((n, x) => n.add(x), new Prisma.Decimal(0))
export async function prepareInvoicePaymentAllocation(invoiceId: string, input: PreviewInvoicePayment, db: Prisma.TransactionClient): Promise<InvoicePaymentAllocationPreview> {
  const data = previewInvoicePaymentSchema.parse(input)
  const invoice = await db.invoice.findUnique({ where: { id: invoiceId }, include: {
    lines: { orderBy: { passengerChargeId: 'asc' }, include: { passengerCharge: { include: { paymentApplications: { include: { payment: { select: { kind: true } } } } } } } },
    paymentApplications: { where: { replacements: { none: {} } } },
  } })
  if (!invoice) throw fail('Factura no encontrada', 404)
  if (invoice.documentType !== 'invoice' || !['emitted', 'overdue'].includes(invoice.status)) throw fail('La factura debe estar emitida y tener saldo para revisar un abono.', 422)
  if (invoice.currency !== 'MXN') throw fail('Este reparto requiere una factura en MXN; concilie la moneda antes de continuar.', 422)
  const balance = invoice.amount.sub(invoice.amountPaid), amount = new Prisma.Decimal(data.amount)
  if (balance.lte(0) || amount.gt(balance)) throw fail('El importe excede el saldo disponible de la factura.', 422)
  if (!invoice.lines.length || invoice.paymentApplications.some(a => a.passengerChargeId === null)) {
    throw fail('La factura requiere conciliación: faltan cargos o existen abonos anteriores sin atribuir. No se repartirá dinero histórico automáticamente.', 422)
  }
  if (invoice.lines.some(l => l.passengerCharge.activeInvoiceId !== invoiceId || !l.total.eq(l.passengerCharge.total)
    || l.passengerCharge.paymentApplications.some(a => a.payment.kind === 'refund'))) throw fail('Los cargos requieren conciliación antes de repartir este pago.', 422)
  const rows = invoice.lines.map(line => ({ line, balance: line.total.sub(sum(line.passengerCharge.paymentApplications.map(a => a.amount))) }))
  if (rows.some(r => r.balance.lt(0)) || !sum(rows.map(r => r.balance)).eq(balance)) throw fail('Los saldos de los cargos y la factura no coinciden. Revise la conciliación.', 422)
  let cents: Map<string, number>
  if (data.allocations) {
    cents = new Map(data.allocations.map(a => [a.passengerChargeId, Math.round(a.amount * 100)]))
    if (cents.size !== data.allocations.length || cents.size !== rows.length || rows.some(r => !cents.has(r.line.passengerChargeId))
      || !sum(data.allocations.map(a => new Prisma.Decimal(a.amount))).eq(amount)) throw fail('El reparto debe incluir cada cargo una vez y sumar el importe recibido.', 422)
  } else cents = proportionalPaymentCents(Math.round(data.amount * 100), rows.map(r => ({ id: r.line.passengerChargeId, balance: r.balance.mul(100).toNumber() })))
  const lines = rows.map(({ line, balance }) => {
    const applied = new Prisma.Decimal(cents.get(line.passengerChargeId)!).div(100)
    if (applied.gt(balance)) throw fail('El reparto excede el saldo de un cargo.', 422)
    return { passengerChargeId: line.passengerChargeId, serviceId: line.serviceId, itineraryFolio: line.itineraryFolio,
      reservationFolio: line.reservationFolio, passengerName: line.passengerName, balance: balance.toFixed(2), amount: applied.toFixed(2), remaining: balance.sub(applied).toFixed(2) }
  })
  const version = 'invoice-payment-allocation.v1' as const
  const previewHash = createHash('sha256').update(JSON.stringify({ version, invoiceId, updatedAt: invoice.updatedAt, amount: amount.toFixed(2), balance: balance.toFixed(2), lines })).digest('hex')
  return { version, previewHash, amount: amount.toFixed(2), balance: balance.toFixed(2), lines }
}
export async function previewInvoicePaymentAllocation(invoiceId: string, input: PreviewInvoicePayment) {
  return prisma.$transaction(tx => prepareInvoicePaymentAllocation(invoiceId, input, tx), { isolationLevel: 'RepeatableRead' })
}
