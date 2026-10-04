import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { prisma, Prisma } from '@divoc/db'
import { createReservationsBulk, completeReservation } from './reservations.service'
import { createInvoice, recordInvoicePayment } from './invoices.service'
import { previewInvoicePaymentAllocation } from './invoice-payment-allocation.service'
import { invoiceServiceReceipts } from './service-receipts'
import { accountInvoiceCollections } from './account-collections.service'
import { getCommissionReport } from './commissions.service'

const database = process.env.RUN_PAYMENT_ALLOCATION_DB === '1' ? describe : describe.skip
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
async function command(f: Awaited<ReturnType<typeof fixture>>, amount: number, allocations?: Array<{ passengerChargeId: string; amount: number }>) {
  const preview = await previewInvoicePaymentAllocation(f.invoice.id, { amount, allocations })
  return { idempotencyKey: randomUUID(), amount, method: 'transfer' as const, receivedAt: '2026-09-21T18:00:00.000Z', reference: 'TEST-RECEIPT',
    allocationReview: { previewHash: preview.previewHash, allocations: preview.lines.map(l => ({ passengerChargeId: l.passengerChargeId, amount: Number(l.amount) })) } }
}
database('D09 reviewed invoice payments on isolated PostgreSQL', () => {
  beforeAll(() => { const url = new URL(process.env.DATABASE_URL ?? ''); if (url.hostname !== '127.0.0.1' || url.port !== '5553' || url.pathname !== '/payment_allocation_test') throw new Error('Dedicated payment_allocation_test at 5553 required') })
  it('persists N05 once, reconciles account receipts and recognizes commission from the same applications', async () => {
    const f = await fixture(), data = await command(f, 100)
    expect(data.allocationReview.allocations.map(a => a.amount)).toEqual([50, 50])
    await recordInvoicePayment(f.invoice.id, data, f.user.id, null)
    await recordInvoicePayment(f.invoice.id, data, f.user.id, null)
    const payments = await prisma.payment.findMany({ where: { invoiceId: f.invoice.id }, include: { applications: true } })
    expect(payments).toHaveLength(1); expect(payments[0]!.applications).toHaveLength(2)
    expect(payments[0]!.applications.every(a => a.invoiceId === f.invoice.id && a.passengerChargeId)).toBe(true)
    const invoice = await prisma.invoice.findUniqueOrThrow({ where: { id: f.invoice.id } })
    expect(invoice.amount.sub(invoice.amountPaid).toFixed(2)).toBe('944.00')
    const extra = await invoiceServiceReceipts(f.services.map(s => s.id))
    expect(extra.size).toBe(0)
    const collections = await accountInvoiceCollections(prisma, f.services.map(s => s.reservation.itineraryId))
    expect([...collections.values()].every(v => v.additionalPaid.eq(0) && v.sharedPartialInvoices === 0)).toBe(true)
    const commissions = await getCommissionReport(new Date('2026-09-01'), new Date('2026-10-01'), f.driver.id)
    expect(commissions.rows.map(r => r.collected)).toEqual(['50.00', '50.00'])
    expect(commissions.total).toBe('25.86')
    const audit = await prisma.auditLog.findFirstOrThrow({ where: { resource: 'payment', resourceId: f.invoice.id, payload: { path: ['paymentId'], equals: payments[0]!.id } } })
    expect(audit.payload).toMatchObject({ allocationReview: { version: 'invoice-payment-allocation.v1' } })
  })
  it('honors a reviewed manual allocation and refuses a changed retry', async () => {
    const f = await fixture(), proposal = await command(f, 100)
    const allocations = proposal.allocationReview.allocations.map((a, i) => ({ ...a, amount: i ? 20 : 80 }))
    const data = await command(f, 100, allocations)
    await recordInvoicePayment(f.invoice.id, data, f.user.id, null)
    await expect(recordInvoicePayment(f.invoice.id, { ...data, allocationReview: { ...data.allocationReview, allocations: proposal.allocationReview.allocations } }, f.user.id, null)).rejects.toMatchObject({ statusCode: 409 })
    const next = await previewInvoicePaymentAllocation(f.invoice.id, { amount: 100 })
    expect(next.lines.map(l => l.balance).sort()).toEqual(['442.00', '502.00'])
  })
  it('rejects stale reviews after a competing receipt and conserves amounts on retry', async () => {
    const f = await fixture(), first = await command(f, 100), stale = await command(f, 100)
    await recordInvoicePayment(f.invoice.id, first, f.user.id, null)
    await expect(recordInvoicePayment(f.invoice.id, stale, f.user.id, null)).rejects.toMatchObject({ statusCode: 409 })
    expect(await prisma.payment.count({ where: { invoiceId: f.invoice.id } })).toBe(1)
  })
  it('rejects missing, duplicate, foreign, over-limit and unbalanced destinations', async () => {
    const f = await fixture(), proposal = await command(f, 100), rows = proposal.allocationReview.allocations
    for (const allocations of [rows.slice(0, 1), [rows[0]!, rows[0]!], [{ ...rows[0]!, passengerChargeId: randomUUID() }, rows[1]!], rows.map(a => ({ ...a, amount: 51 }))]) {
      await expect(previewInvoicePaymentAllocation(f.invoice.id, { amount: 100, allocations })).rejects.toMatchObject({ statusCode: 422 })
    }
    await expect(previewInvoicePaymentAllocation(f.invoice.id, { amount: 600, allocations: rows.map((a, i) => ({ ...a, amount: i ? 0 : 600 })) })).rejects.toMatchObject({ statusCode: 422 })
    expect(await prisma.payment.count({ where: { invoiceId: f.invoice.id } })).toBe(0)
  })
  it('keeps historical unallocated receipts intact and asks for reconciliation', async () => {
    const f = await fixture()
    await recordInvoicePayment(f.invoice.id, { idempotencyKey: randomUUID(), amount: 100, method: 'cash', receivedAt: '2026-09-21T18:00:00Z' }, f.user.id, null)
    await expect(previewInvoicePaymentAllocation(f.invoice.id, { amount: 50 })).rejects.toMatchObject({ statusCode: 422 })
    expect(await prisma.paymentApplication.count({ where: { invoiceId: f.invoice.id, passengerChargeId: null } })).toBe(1)
  })
  it('marks only fully covered services paid even before the invoice is liquidated', async () => {
    const f = await fixture(), preview = await previewInvoicePaymentAllocation(f.invoice.id, { amount: 522 })
    const data = await command(f, 522, preview.lines.map((l, i) => ({ passengerChargeId: l.passengerChargeId, amount: i ? 0 : 522 })))
    await recordInvoicePayment(f.invoice.id, data, f.user.id, null)
    expect((await prisma.service.findMany({ where: { id: { in: f.services.map(s => s.id) } } })).filter(s => s.paidAt)).toHaveLength(1)
    const rest = await command(f, 522); await recordInvoicePayment(f.invoice.id, rest, f.user.id, null)
    expect((await prisma.service.findMany({ where: { id: { in: f.services.map(s => s.id) } } })).every(s => s.paidAt)).toBe(true)
  })
  it('rolls back receipt, allocations and invoice balance on a late audit failure', async () => {
    const f = await fixture(), data = await command(f, 100)
    await prisma.$executeRawUnsafe(`CREATE FUNCTION fail_allocation_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.resource = 'payment' THEN RAISE EXCEPTION 'injected allocation failure'; END IF; RETURN NEW; END $$`)
    await prisma.$executeRawUnsafe('CREATE TRIGGER fail_allocation_audit BEFORE INSERT ON audit_logs FOR EACH ROW EXECUTE FUNCTION fail_allocation_audit()')
    try {
      await expect(recordInvoicePayment(f.invoice.id, data, f.user.id, null)).rejects.toThrow('injected allocation failure')
      expect(await prisma.payment.count({ where: { invoiceId: f.invoice.id } })).toBe(0)
      expect((await prisma.invoice.findUniqueOrThrow({ where: { id: f.invoice.id } })).amountPaid.eq(0)).toBe(true)
    } finally { await prisma.$executeRawUnsafe('DROP TRIGGER fail_allocation_audit ON audit_logs'); await prisma.$executeRawUnsafe('DROP FUNCTION fail_allocation_audit()') }
  })
  it('does not treat a refunded separate charge as paid when settling an invoice line', async () => {
    const f = await fixture(), preview = await previewInvoicePaymentAllocation(f.invoice.id, { amount: 522 })
    const first = preview.lines[0]!
    const original = await prisma.passengerCharge.findUniqueOrThrow({ where: { id: first.passengerChargeId } })
    const extra = await prisma.passengerCharge.create({ data: { allocationId: original.allocationId, kind: 'adjustment', total: 20, reason: 'Cargo posterior con devolución' } })
    await prisma.service.update({ where: { id: first.serviceId }, data: { total: { increment: 20 } } })
    for (const kind of ['historical', 'refund'] as const) await prisma.payment.create({ data: { kind, amount: 20, method: 'cash',
      receivedAt: new Date('2026-09-20T21:00:00Z'), recordedById: f.user.id,
      applications: { create: { passengerChargeId: extra.id, amount: 20, createdById: f.user.id } } } })
    const data = await command(f, 522, preview.lines.map((l, i) => ({ passengerChargeId: l.passengerChargeId, amount: i ? 0 : 522 })))
    await recordInvoicePayment(f.invoice.id, data, f.user.id, null)
    expect((await prisma.service.findUniqueOrThrow({ where: { id: first.serviceId } })).paidAt).toBeNull()
  })
  it('serializes two payments against the same review and allows the winner to replay', async () => {
    const f = await fixture(), a = await command(f, 100), b = await command(f, 100)
    const outcomes = await Promise.allSettled([recordInvoicePayment(f.invoice.id, a, f.user.id, null), recordInvoicePayment(f.invoice.id, b, f.user.id, null)])
    expect(outcomes.filter(o => o.status === 'fulfilled')).toHaveLength(1)
    const loser = outcomes.find(o => o.status === 'rejected') as PromiseRejectedResult
    expect(loser.reason).toMatchObject({ statusCode: 409 })
    await recordInvoicePayment(f.invoice.id, outcomes[0]!.status === 'fulfilled' ? a : b, f.user.id, null)
    expect(await prisma.payment.count({ where: { invoiceId: f.invoice.id } })).toBe(1)
  })
})
