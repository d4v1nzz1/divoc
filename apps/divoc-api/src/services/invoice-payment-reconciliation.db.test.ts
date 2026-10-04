import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { prisma, Prisma } from '@divoc/db'
import { createReservationsBulk, completeReservation } from './reservations.service'
import { createInvoice, recordInvoicePayment, getInvoice } from './invoices.service'
import { previewInvoicePaymentAllocation } from './invoice-payment-allocation.service'
import { previewInvoiceReconciliation, confirmInvoiceReconciliation } from './invoice-payment-reconciliation.service'
import { invoiceServiceReceipts } from './service-receipts'
import { accountInvoiceCollections } from './account-collections.service'
import { getCommissionReport } from './commissions.service'
import { getBalanceSheet, getCashFlowStatement } from './accounting.service'
const database = process.env.RUN_RECONCILIATION_DB === '1' ? describe : describe.skip
vi.setConfig({ testTimeout: 30000, hookTimeout: 30000 })
async function fixture() {
  const marker = randomUUID()
  const user = await prisma.user.create({ data: { name: marker, email: `${marker}@example.test`, role: 'ops', passwordHash: 'test-only' } })
  const client = await prisma.client.create({ data: { name: marker, rfc: marker } })
  const driver = await prisma.driver.create({ data: { name: marker, license: marker, commissionPct: 30, modality: 'commission' } })
  const services = []
  for (let i = 0; i < 2; i++) {
    const rows = await createReservationsBulk({ passengers: [{ key: 'p', name: `Pasajero ${i}` }], reservations: [{
      passengerName: `Pasajero ${i}`, pickup: 'Origen', dropoff: 'Destino', scheduledAt: '2026-09-20T18:00:00Z', passengers: 1,
      luggage: 0, channel: 'phone', paymentType: 'cxc', isMultiDay: false, budgetAmount: 450, passengerKeys: ['p'], category: 'local', clientId: client.id,
    }] }, user.id, null)
    await prisma.reservation.update({ where: { id: rows[0]!.id }, data: { driverId: driver.id, status: 'completed', operationalStatus: 'completed', completedAt: new Date('2026-09-20T19:00:00Z') } })
    await completeReservation(rows[0]!.id, { fare: 450, tip: 0, tipPercent: 0, paymentMethod: 'credit' }, user.id, null)
    services.push(await prisma.service.update({ where: { reservationId: rows[0]!.id }, data: { commissionBase: 450, commissionPercent: 30, commissionDriverId: driver.id, commissionDriverName: driver.name }, include: { reservation: true } }))
  }
  const invoice = await createInvoice({ billingScope: 'segment', serviceIds: services.map(s => s.id), documentType: 'invoice', uuid: randomUUID(),
    recipient: { type: 'client', id: client.id }, responsible: { type: 'client', id: client.id },
    issuedAt: '2026-09-20T20:00:00Z', dueAt: services[0]!.scheduledCollectionAt!.toISOString() }, user.id, null)
  return { user, client, driver, services, invoice }
}
type Fixture = Awaited<ReturnType<typeof fixture>>
async function oldReceipt(f: Fixture, amount = 100, receivedAt = '2026-09-21T18:00:00.000Z') {
  const data = { idempotencyKey: randomUUID(), amount, method: 'transfer' as const, receivedAt, reference: 'OLD-RECEIPT' }
  await recordInvoicePayment(f.invoice.id, data, f.user.id, null)
  return data
}
async function command(f: Fixture, custom?: Parameters<typeof previewInvoiceReconciliation>[1]) {
  const p = await previewInvoiceReconciliation(f.invoice.id, custom ?? {})
  return { idempotencyKey: randomUUID(), previewHash: p.previewHash, reason: 'Reparto confirmado con el cliente',
    receipts: p.receipts.map(r => ({ applicationId: r.applicationId, allocations: r.lines.map(l => ({ passengerChargeId: l.passengerChargeId, amount: Number(l.amount) })) })) }
}
database('D09 historical reconciliation on isolated PostgreSQL', () => {
  beforeAll(() => { const url = new URL(process.env.DATABASE_URL ?? ''); if (url.hostname !== '127.0.0.1' || url.port !== '5555' || url.pathname !== '/reconciliation_test') throw new Error('Dedicated reconciliation_test at 5555 required') })
  it('preserves original receipts/applications, replaces estimates once and conserves cash, balance and recognition date', async () => {
    const f = await fixture(), paymentCommand = await oldReceipt(f)
    const before = await prisma.payment.findMany({ where: { invoiceId: f.invoice.id } })
    const originals = await prisma.paymentApplication.findMany({ where: { invoiceId: f.invoice.id } })
    const estimate = await previewInvoiceReconciliation(f.invoice.id, {})
    expect(estimate.receipts[0]!.previousEstimate.map(l => l.amount)).toEqual(['50.00', '50.00'])
    const data = await command(f)
    const result = await confirmInvoiceReconciliation(f.invoice.id, data, f.user.id, null)
    expect(await confirmInvoiceReconciliation(f.invoice.id, data, f.user.id, null)).toEqual(result)
    expect(await prisma.payment.findMany({ where: { invoiceId: f.invoice.id } })).toEqual(before)
    expect(await prisma.paymentApplication.findMany({ where: { id: { in: originals.map(a => a.id) } } })).toEqual(originals)
    const invoice = await getInvoice(f.invoice.id)
    expect(invoice.amountPaid.toFixed(2)).toBe('100.00'); expect(invoice.paymentApplications).toHaveLength(2)
    expect(invoice.paymentReconciliations).toHaveLength(1)
    expect((await invoiceServiceReceipts(f.services.map(s => s.id))).size).toBe(0)
    const collections = await accountInvoiceCollections(prisma, f.services.map(s => s.reservation.itineraryId))
    expect([...collections.values()].every(v => v.additionalPaid.eq(0) && v.sharedPartialInvoices === 0)).toBe(true)
    const commissions = await getCommissionReport(new Date('2026-09-01'), new Date('2026-10-01'), f.driver.id)
    expect(commissions.rows.map(r => r.collected)).toEqual(['50.00', '50.00']); expect(commissions.total).toBe('25.86')
    expect((await getCommissionReport(new Date('2026-10-01'), new Date('2026-11-01'), f.driver.id)).total).toBe('0.00')
    await recordInvoicePayment(f.invoice.id, paymentCommand, f.user.id, null)
    expect(await prisma.payment.count({ where: { invoiceId: f.invoice.id } })).toBe(1)
    expect((await previewInvoicePaymentAllocation(f.invoice.id, { amount: 100 })).lines.map(l => l.balance)).toEqual(['472.00', '472.00'])
    expect(await prisma.auditLog.count({ where: { resource: 'invoice_payment_reconciliation', resourceId: f.invoice.id } })).toBe(1)
  })
  it('reviews all old receipts chronologically, honors manual destinations and preserves original period amounts', async () => {
    const f = await fixture()
    await oldReceipt(f, 100, '2026-10-02T18:00:00Z'); await oldReceipt(f, 100)
    const p = await previewInvoiceReconciliation(f.invoice.id, {})
    expect(p.receipts.map(r => r.receivedAt)).toEqual(['2026-09-21T18:00:00.000Z', '2026-10-02T18:00:00.000Z'])
    const data = await command(f, { receipts: p.receipts.map((r, i) => ({ applicationId: r.applicationId,
      allocations: r.lines.map((l, j) => ({ passengerChargeId: l.passengerChargeId, amount: i ? (j ? 80 : 20) : (j ? 20 : 80) })) })) })
    await confirmInvoiceReconciliation(f.invoice.id, data, f.user.id, null)
    const report = await getCommissionReport(new Date('2026-09-01'), new Date('2026-10-01'), f.driver.id)
    expect(report.rows.map(r => r.collected).sort()).toEqual(['20.00', '80.00'])
    expect((await getInvoice(f.invoice.id)).amountPaid.toFixed(2)).toBe('200.00')
  })
  it('handles paid invoices without moving paidAt to the reconciliation date', async () => {
    const f = await fixture(); await oldReceipt(f, 1044)
    const before = await prisma.service.findMany({ where: { id: { in: f.services.map(s => s.id) } }, select: { id: true, paidAt: true }, orderBy: { id: 'asc' } })
    await confirmInvoiceReconciliation(f.invoice.id, await command(f), f.user.id, null)
    expect(await prisma.service.findMany({ where: { id: { in: f.services.map(s => s.id) } }, select: { id: true, paidAt: true }, orderBy: { id: 'asc' } })).toEqual(before)
    expect((await getInvoice(f.invoice.id)).status).toBe('paid')
  })
  it('reconciles later legacy receipts alongside existing reviewed allocations without duplicating either', async () => {
    const f = await fixture(), p = await previewInvoicePaymentAllocation(f.invoice.id, { amount: 100 })
    const first = { idempotencyKey: randomUUID(), amount: 100, method: 'cash' as const, receivedAt: '2026-09-21T18:00:00.000Z',
      allocationReview: { previewHash: p.previewHash, allocations: p.lines.map(l => ({ passengerChargeId: l.passengerChargeId, amount: Number(l.amount) })) } }
    await recordInvoicePayment(f.invoice.id, first, f.user.id, null)
    for (let i = 0; i < 2; i++) {
      await oldReceipt(f); await confirmInvoiceReconciliation(f.invoice.id, await command(f), f.user.id, null)
    }
    await recordInvoicePayment(f.invoice.id, first, f.user.id, null)
    const invoice = await getInvoice(f.invoice.id)
    expect(invoice.payments).toHaveLength(3); expect(invoice.paymentApplications).toHaveLength(6)
    expect(invoice.paymentReconciliations).toHaveLength(2); expect(invoice.amountPaid.toFixed(2)).toBe('300.00')
    expect((await getCommissionReport(new Date('2026-09-01'), new Date('2026-10-01'), f.driver.id)).rows.map(r => r.collected)).toEqual(['150.00', '150.00'])
    const saved = invoice.paymentReconciliations[0]!
    await expect(prisma.invoicePaymentReconciliation.update({ where: { id: saved.id }, data: { reason: 'Changed history' } })).rejects.toThrow('immutable')
  })
  it('marks a newly identified fully covered service paid on the original receipt date', async () => {
    const f = await fixture()
    const from = new Date('2026-09-01'), to = new Date('2026-10-01')
    const initialCash = (await getCashFlowStatement(from, to)).operating.in.total
    await oldReceipt(f, 522)
    const beforeCash = (await getCashFlowStatement(from, to)).operating.in.total
    const beforeBalance = (await getBalanceSheet(to)).assets
    expect(beforeCash - initialCash).toBe(522)
    const p = await previewInvoiceReconciliation(f.invoice.id, {})
    const data = await command(f, { receipts: p.receipts.map(r => ({ applicationId: r.applicationId,
      allocations: r.lines.map((l, i) => ({ passengerChargeId: l.passengerChargeId, amount: i ? 0 : 522 })) })) })
    await confirmInvoiceReconciliation(f.invoice.id, data, f.user.id, null)
    expect((await prisma.service.findUniqueOrThrow({ where: { id: p.receipts[0]!.lines[0]!.serviceId } })).paidAt?.toISOString()).toBe('2026-09-21T18:00:00.000Z')
    expect((await prisma.service.findUniqueOrThrow({ where: { id: p.receipts[0]!.lines[1]!.serviceId } })).paidAt).toBeNull()
    expect((await getCashFlowStatement(from, to)).operating.in.total).toBe(beforeCash)
    expect((await getBalanceSheet(to)).assets).toEqual(beforeBalance)
  })
  it('keeps genuine legacy cash without receipts and counts invoice-only full settlements once', async () => {
    const f = await fixture(), from = new Date('2026-09-01'), to = new Date('2026-10-01')
    const initialCash = (await getCashFlowStatement(from, to)).operating.in.total
    // Real legacy paid markers without receipts still supply the old fallback.
    await prisma.service.updateMany({ where: { id: { in: f.services.map(s => s.id) } }, data: { paidAt: new Date('2026-09-21') } })
    expect((await getCashFlowStatement(from, to)).operating.in.total - initialCash).toBe(1044)
    await oldReceipt(f, 1044)
    expect((await getCashFlowStatement(from, to)).operating.in.total - initialCash).toBe(1044)
    const before = (await getBalanceSheet(to)).assets
    await confirmInvoiceReconciliation(f.invoice.id, await command(f), f.user.id, null)
    expect((await getCashFlowStatement(from, to)).operating.in.total - initialCash).toBe(1044)
    expect((await getBalanceSheet(to)).assets).toEqual(before)
  })
  it('rejects incomplete/duplicate receipts, foreign/duplicate/overpaid/unbalanced destinations', async () => {
    const f = await fixture(); await oldReceipt(f, 600); await oldReceipt(f, 100)
    const data = await command(f), r = data.receipts[0]!, rows = r.allocations
    const bad = [data.receipts.slice(0, 1), [r, r], data.receipts.map((v, i) => i ? v : { ...v, applicationId: randomUUID() }),
      ...[rows.slice(0, 1), [rows[0]!, rows[0]!], rows.map(a => ({ ...a, amount: 1 })), [{ ...rows[0]!, passengerChargeId: randomUUID() }, rows[1]!],
        rows.map((a, i) => ({ ...a, amount: i ? 0 : 600 }))].map(allocations => [{ ...r, allocations }, data.receipts[1]!])]
    for (const receipts of bad) await expect(previewInvoiceReconciliation(f.invoice.id, { receipts })).rejects.toMatchObject({ statusCode: 422 })
    expect(await prisma.invoicePaymentReconciliation.count({ where: { invoiceId: f.invoice.id } })).toBe(0)
  })
  it('invalidates review after another receipt, and rejects modified idempotent replay', async () => {
    const f = await fixture(); await oldReceipt(f); const stale = await command(f); await oldReceipt(f, 50)
    await expect(confirmInvoiceReconciliation(f.invoice.id, stale, f.user.id, null)).rejects.toThrow()
    const data = await command(f); await confirmInvoiceReconciliation(f.invoice.id, data, f.user.id, null)
    await expect(confirmInvoiceReconciliation(f.invoice.id, { ...data, reason: 'Otro motivo diferente' }, f.user.id, null)).rejects.toMatchObject({ statusCode: 409 })
    await expect(previewInvoiceReconciliation(f.invoice.id, {})).rejects.toMatchObject({ statusCode: 409 })
  })
  it('serializes competing confirmations and replays the winner', async () => {
    const f = await fixture(); await oldReceipt(f); const a = await command(f), b = await command(f)
    const results = await Promise.allSettled([confirmInvoiceReconciliation(f.invoice.id, a, f.user.id, null), confirmInvoiceReconciliation(f.invoice.id, b, f.user.id, null)])
    expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1)
    await confirmInvoiceReconciliation(f.invoice.id, results[0]!.status === 'fulfilled' ? a : b, f.user.id, null)
    expect(await prisma.invoicePaymentReconciliation.count({ where: { invoiceId: f.invoice.id } })).toBe(1)
    expect(await prisma.paymentApplication.count({ where: { invoiceId: f.invoice.id } })).toBe(3)
  })
  it('rolls back children, command and paidAt on late audit failure', async () => {
    const f = await fixture(); await oldReceipt(f, 522); const p = await previewInvoiceReconciliation(f.invoice.id, {})
    const data = await command(f, { receipts: p.receipts.map(r => ({ applicationId: r.applicationId, allocations: r.lines.map((l, i) => ({ passengerChargeId: l.passengerChargeId, amount: i ? 0 : 522 })) })) })
    await prisma.$executeRawUnsafe(`CREATE FUNCTION fail_reconciliation_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.resource = 'invoice_payment_reconciliation' THEN RAISE EXCEPTION 'injected reconciliation failure'; END IF; RETURN NEW; END $$`)
    await prisma.$executeRawUnsafe('CREATE TRIGGER fail_reconciliation_audit BEFORE INSERT ON audit_logs FOR EACH ROW EXECUTE FUNCTION fail_reconciliation_audit()')
    try {
      await expect(confirmInvoiceReconciliation(f.invoice.id, data, f.user.id, null)).rejects.toThrow('injected reconciliation failure')
      expect(await prisma.invoicePaymentReconciliation.count({ where: { invoiceId: f.invoice.id } })).toBe(0)
      expect(await prisma.paymentApplication.count({ where: { invoiceId: f.invoice.id } })).toBe(1)
      expect((await prisma.service.findMany({ where: { id: { in: f.services.map(s => s.id) } } })).every(s => s.paidAt === null)).toBe(true)
    } finally { await prisma.$executeRawUnsafe('DROP TRIGGER fail_reconciliation_audit ON audit_logs'); await prisma.$executeRawUnsafe('DROP FUNCTION fail_reconciliation_audit()') }
  })
  it.each(['refund', 'mismatch', 'cancelled', 'currency', 'missing-lines'] as const)('blocks unsupported %s without replacing originals', async scenario => {
    const f = await fixture(); await oldReceipt(f)
    if (scenario === 'refund') await prisma.payment.updateMany({ where: { invoiceId: f.invoice.id }, data: { kind: 'refund' } })
    if (scenario === 'mismatch') await prisma.invoice.update({ where: { id: f.invoice.id }, data: { amountPaid: 110 } })
    if (scenario === 'cancelled') await prisma.invoice.update({ where: { id: f.invoice.id }, data: { status: 'cancelled' } })
    if (scenario === 'currency') await prisma.invoice.update({ where: { id: f.invoice.id }, data: { currency: 'USD' } })
    if (scenario === 'missing-lines') await prisma.invoiceLine.deleteMany({ where: { invoiceId: f.invoice.id } })
    await expect(previewInvoiceReconciliation(f.invoice.id, {})).rejects.toMatchObject({ statusCode: 422 })
    expect(await prisma.paymentApplication.count({ where: { invoiceId: f.invoice.id } })).toBe(1)
  })
})
