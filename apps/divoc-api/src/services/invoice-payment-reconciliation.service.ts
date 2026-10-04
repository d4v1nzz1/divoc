import { createHash } from 'node:crypto'
import { prisma, Prisma } from '@divoc/db'
import {
  confirmInvoiceReconciliationSchema, previewInvoiceReconciliationSchema, proportionalPaymentCents,
  type ConfirmInvoiceReconciliation, type PreviewInvoiceReconciliation,
  type InvoiceReconciliationPreview, type InvoiceReconciliationResult,
} from '@divoc/shared-types'
import { invoiceServiceReceipts } from './service-receipts'

const fail = (message: string, statusCode = 422) => Object.assign(new Error(message), { statusCode })
const hash = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex')
const sum = (values: Prisma.Decimal[]) => values.reduce((n, v) => n.add(v), new Prisma.Decimal(0))
const active = { replacements: { none: {} } } as const

async function prepare(invoiceId: string, input: PreviewInvoiceReconciliation, tx: Prisma.TransactionClient): Promise<InvoiceReconciliationPreview> {
  const data = previewInvoiceReconciliationSchema.parse(input)
  const invoice = await tx.invoice.findUnique({ where: { id: invoiceId }, include: {
    lines: { orderBy: { passengerChargeId: 'asc' }, include: { passengerCharge: { include: {
      paymentApplications: { include: { payment: true }, orderBy: { id: 'asc' } },
    } } } },
    paymentApplications: { where: active, include: { payment: { include: { applications: true } } } },
  } })
  if (!invoice) throw fail('Factura no encontrada', 404)
  if (invoice.documentType !== 'invoice' || !['standard', 'final'].includes(invoice.purpose)
    || !['emitted', 'overdue', 'paid'].includes(invoice.status) || invoice.currency !== 'MXN') {
    throw fail('La conciliación requiere una factura ordinaria emitida en MXN, vigente y con cargos identificados.')
  }
  const originals = invoice.paymentApplications.filter(a => a.passengerChargeId === null)
    .sort((a, b) => a.payment.receivedAt.getTime() - b.payment.receivedAt.getTime() || a.id.localeCompare(b.id))
  if (!originals.length) throw fail('Ya no hay abonos sin atribuir. Actualice la factura.', 409)
  if (originals.length > 1000 || invoice.lines.length > 1000) throw fail('Este volumen requiere conciliación asistida.')
  if (!invoice.lines.length || !sum(invoice.lines.map(l => l.total)).eq(invoice.amount)
    || !sum(invoice.paymentApplications.map(a => a.amount)).eq(invoice.amountPaid)
    || invoice.amountPaid.gt(invoice.amount) || invoice.amountPaid.lt(0)
    || invoice.paymentApplications.some(a => a.payment.kind === 'refund')
    || invoice.lines.some(l => l.passengerCharge.activeInvoiceId !== invoiceId || !l.total.eq(l.passengerCharge.total)
      || l.passengerCharge.paymentApplications.some(a => a.payment.kind === 'refund'))
    || originals.some(a => a.payment.kind !== 'invoice' || a.payment.invoiceId !== invoiceId || a.sourceApplicationId !== null
      || a.payment.applications.length !== 1 || !a.amount.eq(a.payment.amount))) {
    throw fail('Los cargos o recibos tienen diferencias que requieren revisión contable antes de conciliar.')
  }
  const pending = sum(originals.map(a => a.amount))
  const balances = new Map(invoice.lines.map(l => [l.passengerChargeId, l.total.sub(sum(l.passengerCharge.paymentApplications.map(a => a.amount)))]))
  if ([...balances.values()].some(b => b.lt(0)) || !sum([...balances.values()]).eq(invoice.amount.sub(invoice.amountPaid).add(pending))) {
    throw fail('El saldo de los cargos no coincide con la factura y sus abonos pendientes de atribuir.')
  }
  const supplied = new Map(data.receipts?.map(r => [r.applicationId, r.allocations]))
  if (data.receipts && (supplied.size !== data.receipts.length || supplied.size !== originals.length || originals.some(a => !supplied.has(a.id)))) {
    throw fail('Revise todos los recibos pendientes una sola vez, sin agregar recibos ajenos.')
  }
  const serviceIds = [...new Set(invoice.lines.map(l => l.serviceId))]
  const previous = await invoiceServiceReceipts(serviceIds, tx)
  const receipts: InvoiceReconciliationPreview['receipts'] = []
  for (const original of originals) {
    const custom = supplied.get(original.id)
    const cents = custom ? new Map(custom.map(a => [a.passengerChargeId, Math.round(a.amount * 100)]))
      : proportionalPaymentCents(original.amount.mul(100).toNumber(), [...balances].map(([id, balance]) => ({ id, balance: balance.mul(100).toNumber() })))
    if (custom && (cents.size !== custom.length || cents.size !== balances.size || [...balances.keys()].some(id => !cents.has(id))
      || !sum(custom.map(a => new Prisma.Decimal(a.amount))).eq(original.amount))) {
      throw fail('Cada recibo debe incluir todos los cargos una vez y conservar exactamente su importe.')
    }
    const lines = invoice.lines.map(line => {
      const balance = balances.get(line.passengerChargeId)!, amount = new Prisma.Decimal(cents.get(line.passengerChargeId)!).div(100)
      if (amount.gt(balance)) throw fail('Un reparto excede el saldo disponible del cargo. Revise los recibos en orden.')
      balances.set(line.passengerChargeId, balance.sub(amount))
      return { passengerChargeId: line.passengerChargeId, serviceId: line.serviceId, itineraryFolio: line.itineraryFolio,
        reservationFolio: line.reservationFolio, passengerName: line.passengerName,
        balance: balance.toFixed(2), amount: amount.toFixed(2), remaining: balance.sub(amount).toFixed(2) }
    })
    receipts.push({ applicationId: original.id, paymentId: original.paymentId, amount: original.amount.toFixed(2),
      receivedAt: original.payment.receivedAt.toISOString(), method: original.payment.method, reference: original.payment.reference,
      previousEstimate: serviceIds.map(serviceId => ({ serviceId, reservationFolio: invoice.lines.find(l => l.serviceId === serviceId)!.reservationFolio,
        amount: sum((previous.get(serviceId) ?? []).filter(r => r.id === original.paymentId).map(r => r.amount)).toFixed(2) })), lines })
  }
  const result = { version: 'invoice-payment-reconciliation.v1' as const, amount: pending.toFixed(2), invoiceBalance: invoice.amount.sub(invoice.amountPaid).toFixed(2), receipts }
  return { ...result, previewHash: hash({ ...result, invoiceId, updatedAt: invoice.updatedAt, ledger: invoice.lines.map(l => l.passengerCharge.paymentApplications) }) }
}

export async function previewInvoiceReconciliation(invoiceId: string, input: PreviewInvoiceReconciliation) {
  return prisma.$transaction(tx => prepare(invoiceId, input, tx), { isolationLevel: 'RepeatableRead' })
}

export async function confirmInvoiceReconciliation(invoiceId: string, input: ConfirmInvoiceReconciliation, userId: string, ip: string | null): Promise<InvoiceReconciliationResult> {
  const data = confirmInvoiceReconciliationSchema.parse(input)
  const requestHash = hash({ invoiceId, ...data, receipts: [...data.receipts].sort((a, b) => a.applicationId.localeCompare(b.applicationId))
    .map(r => ({ ...r, allocations: [...r.allocations].sort((a, b) => a.passengerChargeId.localeCompare(b.passengerChargeId)) })) })
  try {
    return await prisma.$transaction(async tx => {
      const replay = await tx.invoicePaymentReconciliation.findUnique({ where: { id: data.idempotencyKey } })
      if (replay) {
        if (replay.requestHash !== requestHash || replay.invoiceId !== invoiceId) throw fail('La clave ya corresponde a otra conciliación. Recupere la solicitud original.', 409)
        return replay.result as unknown as InvoiceReconciliationResult
      }
      const preview = await prepare(invoiceId, { receipts: data.receipts }, tx)
      if (preview.previewHash !== data.previewHash) throw fail('Los recibos o saldos cambiaron. Revise de nuevo la conciliación.', 409)
      const actor = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { name: true } })
      const createdAt = new Date()
      const result: InvoiceReconciliationResult = { id: data.idempotencyKey, actorName: actor.name, reason: data.reason, createdAt: createdAt.toISOString(), preview }
      await tx.invoicePaymentReconciliation.create({ data: { id: result.id, invoiceId, requestHash, actorId: userId, actorName: actor.name,
        reason: data.reason, createdAt, result: result as unknown as Prisma.InputJsonValue } })
      for (const receipt of preview.receipts) {
        await tx.paymentApplication.createMany({ data: receipt.lines.filter(l => Number(l.amount) > 0).map(line => ({
          paymentId: receipt.paymentId, invoiceId, passengerChargeId: line.passengerChargeId, amount: new Prisma.Decimal(line.amount),
          sourceApplicationId: receipt.applicationId, reconciliationId: result.id, createdById: userId,
        })) })
      }
      // Coordinate with receipt/cancellation writers and invalidate their existing reviews.
      await tx.invoice.update({ where: { id: invoiceId }, data: { updatedAt: createdAt } })
      for (const serviceId of new Set(preview.receipts.flatMap(r => r.lines.filter(l => Number(l.amount) > 0).map(l => l.serviceId)))) {
        const charges = await tx.passengerCharge.findMany({ where: { allocation: { serviceId } }, include: { paymentApplications: { include: { payment: true } } } })
        if (charges.length && charges.every(c => sum(c.paymentApplications.map(a => a.payment.kind === 'refund' ? a.amount.neg() : a.amount)).gte(c.total))) {
          const dates = charges.flatMap(c => c.paymentApplications.map(a => a.payment.receivedAt.getTime()))
          if (dates.length) await tx.service.updateMany({ where: { id: serviceId, paidAt: null }, data: { paidAt: new Date(Math.max(...dates)) } })
        }
      }
      await tx.auditLog.create({ data: { userId, action: 'UPDATE', resource: 'invoice_payment_reconciliation', resourceId: invoiceId, ip,
        payload: result as unknown as Prisma.InputJsonValue } })
      return result
    }, { isolationLevel: 'Serializable', timeout: 30000 })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && ['P2034', 'P2002'].includes(error.code)) throw fail('Otra operación cambió los recibos. Verifique la misma solicitud antes de revisar de nuevo.', 409)
    throw error
  }
}
