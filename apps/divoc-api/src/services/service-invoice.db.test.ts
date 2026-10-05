import { randomUUID } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { prisma, type Prisma } from '@divoc/db'
import { createReservationsBulk, getReservation } from './reservations.service'
import { previewServiceInvoice, closeServiceInvoice } from './service-invoice.service'
import { getItinerary } from './itineraries.service'
import { getInvoiceAccount, listInvoiceAccounts, listInvoiceAccountClients } from './invoice-accounts.service'
import { businessDateTimeToInstant } from '@divoc/shared-types'
import { createInvoice, recordInvoicePayment } from './invoices.service'
import type { PaymentType, ServiceInvoicePreviewInput } from '@divoc/shared-types'

const database = process.env.RUN_DB_INTEGRATION === '1' ? describe : describe.skip
async function fixture(paymentType: PaymentType = 'cxc', discounted = false, acceptedSnapshot?: Prisma.InputJsonValue) {
  const marker = 'invoice-' + randomUUID()
  const user = await prisma.user.create({ data: { name: marker, email: marker + '@example.test', role: 'ops', passwordHash: 'unusable' } })
  const rates = await prisma.rateGroup.create({ data: { name: marker, rates: { create: { vehicleClass: 'sedan', serviceType: 'waiting_hour', amount: 25 } } } })
  const customer = await prisma.client.create({ data: { name: marker, rfc: randomUUID().replaceAll('-', '').slice(0, 13).toUpperCase(), rateGroupId: rates.id, creditDays: 30 } })
  const vehicle = await prisma.vehicle.create({ data: { plate: marker, brand: 'Test', model: 'Test', year: 2026, capacity: 3 } })
  const rows = await createReservationsBulk({
    directCollectionMode: paymentType === 'direct' ? 'at_end' : 'per_segment', rateGroupId: rates.id,
    passengers: [{ key: 'p', name: 'Pasajero de prueba' }],
    reservations: [1, 2, 3, 4, 5, 6].map(n => ({
      passengerName: 'Pasajero de prueba', pickup: 'Origen de prueba', dropoff: 'Destino de prueba',
      scheduledAt: '2030-01-' + (10 + n) + 'T18:00:00.000Z', passengers: 1, luggage: 0, channel: 'phone',
      paymentType, isMultiDay: false, budgetAmount: 100, passengerKeys: ['p'], category: 'local', clientId: customer.id,
    })),
  }, user.id, null)
  const itineraryId = rows[0]!.itinerary.id
  await prisma.itinerary.update({ where: { id: itineraryId }, data: { designStatus: 'confirmed' } })
  for (const [i, row] of rows.entries()) {
    await prisma.reservation.update({ where: { id: row.id }, data: {
      status: i < 3 ? 'completed' : 'confirmed', operationalStatus: i < 3 ? 'completed' : null,
      completedAt: i < 3 ? new Date(row.scheduledAt) : null,
      vehicleId: vehicle.id, contractTypeSnapshot: 'without_service', vatRateSnapshot: 'standard_16',
    } })
    // Unused legs also contain marks: none may enter the financial cut.
    await prisma.reservationEvent.createMany({ data: Array.from({ length: i + 1 }, () => ({
      reservationId: row.id, type: 'waiting_time_registered' as const, source: 'system' as const,
    })) })
  }
  const quote = await prisma.serviceQuote.create({ data: {
    itineraryId, clientId: customer.id, folio: marker, version: 1, status: 'accepted', budgetTotal: 696,
    snapshot: acceptedSnapshot ?? (discounted ? { totals: { financialBreakdown: { discount: { amount: '50.00' } } } } : {}),
    schemaVersion: 1, templateVersion: 'test', validUntil: new Date('2030-02-01'),
    acceptedAt: new Date(), publishedById: user.id,
    lines: { create: rows.map((row, i) => ({
      reservationId: row.id, reservationFolio: row.folio, sequence: i + 1, scheduledAt: row.scheduledAt,
      passengerName: row.passengerName, pickup: row.pickup, dropoff: row.dropoff, passengers: 1,
      terminalStatus: 'confirmed', budgetAmount: 100, paymentMethod: paymentType === 'direct' ? 'cash' : null,
    })) },
  } })
  const input: ServiceInvoicePreviewInput = { mode: 'early', throughReservationId: rows[2]!.id, tipPercent: 0 }
  return { user, rows, itineraryId, input, quote, rates }
}
async function command(f: Awaited<ReturnType<typeof fixture>>) {
  const preview = await previewServiceInvoice(f.itineraryId, f.input)
  return { ...f.input, expectedVersion: preview.version, requestId: randomUUID(), reason: 'El cliente ya no requiere los siguientes tramos', confirmDirectPayment: false }
}
database('INVOICE against isolated PostgreSQL', () => {
  beforeAll(() => {
    const url = new URL(process.env.DATABASE_URL ?? '')
    if (!['localhost', '127.0.0.1'].includes(url.hostname) || !url.pathname.includes('invoice_test')) throw new Error('Dedicated local invoice_test database required')
  })
  it('filters by exact client, first acceptance date and business-day boundaries before ordering and pagination', async () => {
    const first = await fixture()
    const second = await fixture()
    const clientId = first.quote.clientId!
    await prisma.itinerary.update({ where: { id: second.itineraryId }, data: { clientId } })
    const early = businessDateTimeToInstant('2026-09-30', '23:59:59')
    const late = businessDateTimeToInstant('2026-10-01', '00:00:00')
    await prisma.serviceQuote.update({ where: { id: first.quote.id }, data: { acceptedAt: early } })
    await prisma.serviceQuote.update({ where: { id: second.quote.id }, data: { acceptedAt: late } })
    await prisma.serviceQuote.create({ data: { itineraryId: first.itineraryId, clientId, folio: 'revision-' + randomUUID(), version: 2,
      status: 'accepted', acceptedAt: businessDateTimeToInstant('2026-10-10', '12:00'), budgetTotal: 696,
      snapshot: {}, schemaVersion: 1, templateVersion: 'test', validUntil: new Date('2030-01-01'), publishedById: first.user.id } })
    const filters = { clientId, limit: 1 }
    const newest = await listInvoiceAccounts(filters)
    expect(newest.total).toBe(2)
    expect(newest.data[0]!.id).toBe(second.itineraryId)
    expect(newest.viewCounts).toMatchObject({ all: 2, operation: 2, closing: 2, collection: 0 })
    expect((await listInvoiceAccounts({ ...filters, sort: 'oldest' })).data[0]).toMatchObject({ id: first.itineraryId, openedAt: early.toISOString() })
    expect((await listInvoiceAccounts({ ...filters, page: 2 })).data[0]!.id).toBe(first.itineraryId)
    expect((await listInvoiceAccounts({ ...filters, from: '2026-10-01', to: '2026-10-01' })).data.map(r => r.id)).toEqual([second.itineraryId])
    expect((await listInvoiceAccounts({ clientId: second.quote.clientId! })).total).toBe(0)
    expect((await listInvoiceAccountClients()).some(c => c.id === clientId)).toBe(true)
    await prisma.itinerary.update({ where: { id: second.itineraryId }, data: { clientId: null } })
    expect((await listInvoiceAccounts({ search: second.quote.folio, clientId: 'unlinked' })).data[0]!.id).toBe(second.itineraryId)
    await prisma.serviceQuote.update({ where: { id: second.quote.id }, data: { acceptedAt: null } })
    expect((await listInvoiceAccounts({ search: second.quote.folio })).data[0]!.openedAt).toBeNull()
    expect((await listInvoiceAccounts({ search: second.quote.folio, from: '2026-01-01' })).total).toBe(0)
  }, 30000)
  it('totals all filtered accounts and distinguishes completed closes, debt and unapplied advances', async () => {
    const first = await fixture('prepaid_50')
    const second = await fixture()
    const clientId = first.quote.clientId!
    await prisma.itinerary.update({ where: { id: second.itineraryId }, data: { clientId } })
    for (const f of [first, second]) await closeServiceInvoice(f.itineraryId, await command(f), f.user.id, null)
    const request = await prisma.paymentRequest.findFirstOrThrow({ where: { reservationId: first.rows[4]!.id } })
    await prisma.payment.create({ data: { paymentRequestId: request.id, kind: 'advance', amount: 58, method: 'transfer', receivedAt: new Date(), recordedById: first.user.id } })
    const all = await listInvoiceAccounts({ clientId, limit: 1 })
    expect(all.data).toHaveLength(1)
    expect(all.summary).toEqual([{ currency: 'MXN', closed: '1044.00', paid: '0.00', outstanding: '1044.00', unappliedAdvances: '58.00' }])
    expect(all.viewCounts).toEqual({ all: 2, operation: 0, closing: 0, collection: 2, unbilled: 2, reconciliation: 1 })
    const reconcile = await listInvoiceAccounts({ clientId, view: 'reconciliation' })
    expect(reconcile.total).toBe(1)
    expect(reconcile.data[0]!.id).toBe(first.itineraryId)
    expect(reconcile.summary[0]!.closed).toBe('522.00')
    expect((await listInvoiceAccounts({ clientId, view: 'closing' })).total).toBe(0)
    expect((await listInvoiceAccounts({ clientId, view: 'collection', page: 2, limit: 1 })).data).toHaveLength(1)
  }, 30000)
  it('closes 1–3 plus their WT, cancels 4–6, preserves quote and does not create credit payments', async () => {
    const f = await fixture()
    const preview = await previewServiceInvoice(f.itineraryId, f.input)
    expect(preview.blocks).toEqual([])
    expect(preview.totals.selected).toBe('522.00')
    expect(preview.totals.newCharges).toBe('522.00')
    expect(preview.totals.waiting).toBe('150.00')
    if (process.env.INVOICE_FIXTURE_DIR) writeFileSync(join(process.env.INVOICE_FIXTURE_DIR, 'invoice-before.json'), JSON.stringify({
      itinerary: await getItinerary(f.itineraryId), reservation: await getReservation(f.rows[2]!.id), early: preview,
      partial: await previewServiceInvoice(f.itineraryId, { ...f.input, mode: 'partial' }),
    }))
    expect(await prisma.service.count({ where: { reservation: { itineraryId: f.itineraryId } } })).toBe(0)
    const cmd = await command(f)
    await closeServiceInvoice(f.itineraryId, cmd, f.user.id, null)
    expect(await prisma.service.count({ where: { reservation: { itineraryId: f.itineraryId } } })).toBe(3)
    expect(await prisma.reservation.count({ where: { itineraryId: f.itineraryId, status: 'cancelled' } })).toBe(3)
    expect(await prisma.payment.count({ where: { recordedById: f.user.id } })).toBe(0)
    expect(await prisma.serviceQuote.findUnique({ where: { id: f.quote.id } })).toEqual(f.quote)
    const after = await previewServiceInvoice(f.itineraryId, f.input)
    expect(after).toMatchObject({ terminatedEarly: true, totals: { closed: '522.00', outstanding: '522.00' } })
    expect((await getItinerary(f.itineraryId)).readyForFinalReceipt).toBe(true)
    if (process.env.INVOICE_FIXTURE_DIR) writeFileSync(join(process.env.INVOICE_FIXTURE_DIR, 'invoice-after.json'), JSON.stringify({
      itinerary: await getItinerary(f.itineraryId), reservation: await getReservation(f.rows[2]!.id), early: after,
      partial: await previewServiceInvoice(f.itineraryId, { ...f.input, mode: 'partial' }),
    }))
    expect(await closeServiceInvoice(f.itineraryId, cmd, f.user.id, null)).toMatchObject({ replayed: true })
  }, 30000)
  it('keeps future legs scheduled on partial close and preserves existing closes on the final cut', async () => {
    const f = await fixture()
    const partial = { ...f, input: { ...f.input, mode: 'partial' as const, throughReservationId: f.rows[0]!.id } }
    await closeServiceInvoice(f.itineraryId, await command(partial), f.user.id, null)
    const first = await prisma.service.findUnique({ where: { reservationId: f.rows[0]!.id } })
    const remaining = await previewServiceInvoice(f.itineraryId, f.input)
    expect(remaining.totals.selected).toBe('522.00')
    expect(remaining.totals.newCharges).toBe('377.00')
    expect(await prisma.reservation.count({ where: { itineraryId: f.itineraryId, status: 'cancelled' } })).toBe(0)
    await closeServiceInvoice(f.itineraryId, await command(f), f.user.id, null)
    expect(await prisma.service.findUnique({ where: { reservationId: f.rows[0]!.id } })).toEqual(first)
  }, 30000)
  it('rejects stale previews and started later segments without partial writes', async () => {
    const f = await fixture()
    const cmd = await command(f)
    await prisma.reservation.update({ where: { id: f.rows[4]!.id }, data: { status: 'in_progress', operationalStatus: 'in_transit', startedAt: new Date() } })
    await expect(closeServiceInvoice(f.itineraryId, cmd, f.user.id, null)).rejects.toMatchObject({ statusCode: 409 })
    expect((await previewServiceInvoice(f.itineraryId, f.input)).blocks.join(' ')).toContain('posterior ya inició')
    expect(await prisma.service.count({ where: { reservation: { itineraryId: f.itineraryId } } })).toBe(0)
    expect(await prisma.reservation.count({ where: { itineraryId: f.itineraryId, status: 'cancelled' } })).toBe(0)
  }, 30000)
  it('requires direct-payment acknowledgment and charges precisely the selected legs once', async () => {
    const f = await fixture('direct')
    const cmd = await command(f)
    await expect(closeServiceInvoice(f.itineraryId, cmd, f.user.id, null)).rejects.toThrow('Confirme expresamente')
    const confirmed = { ...cmd, confirmDirectPayment: true }
    const attempts = await Promise.allSettled([closeServiceInvoice(f.itineraryId, confirmed, f.user.id, null), closeServiceInvoice(f.itineraryId, confirmed, f.user.id, null)])
    expect(attempts.some(item => item.status === 'fulfilled')).toBe(true)
    await closeServiceInvoice(f.itineraryId, confirmed, f.user.id, null)
    const payments = await prisma.payment.findMany({ where: { recordedById: f.user.id } })
    expect(payments).toHaveLength(3)
    expect(payments.reduce((n, row) => n + Number(row.amount), 0)).toBe(522)
  }, 30000)
  it('blocks uncompleted earlier legs, a missing waiting tariff and absent accepted quote', async () => {
    const f = await fixture()
    await prisma.reservation.update({ where: { id: f.rows[0]!.id }, data: { operationalStatus: 'finishing' } })
    expect((await previewServiceInvoice(f.itineraryId, f.input)).blocks.join(' ')).toContain('anteriores')
    await prisma.tariffRate.deleteMany({ where: { rateGroupId: f.rates.id } })
    expect((await previewServiceInvoice(f.itineraryId, f.input)).blocks.join(' ')).toContain('Waiting Time')
    await prisma.serviceQuote.update({ where: { id: f.quote.id }, data: { status: 'published' } })
    expect((await previewServiceInvoice(f.itineraryId, f.input)).blocks.join(' ')).toContain('cotización aceptada')
  }, 30000)
  it('applies advances once, retains unused-leg receipts and exposes unapplied amounts', async () => {
    const f = await fixture('prepaid_50')
    for (const index of [0, 4]) {
      const request = await prisma.paymentRequest.findFirstOrThrow({ where: { reservationId: f.rows[index]!.id }, orderBy: { version: 'desc' } })
      await prisma.paymentRequest.update({ where: { id: request.id }, data: { status: 'paid' } })
      await prisma.payment.create({ data: { paymentRequestId: request.id, kind: 'advance', amount: 58, method: 'transfer', receivedAt: new Date(), recordedById: f.user.id } })
    }
    await closeServiceInvoice(f.itineraryId, await command(f), f.user.id, null)
    const view = await previewServiceInvoice(f.itineraryId, f.input)
    expect(view.totals).toMatchObject({ paid: '58.00', outstanding: '464.00', unappliedAdvances: '58.00' })
    expect(await prisma.payment.count({ where: { recordedById: f.user.id } })).toBe(2)
    expect(await prisma.paymentRequest.count({ where: { reservationId: f.rows[4]!.id, status: 'cancelled' } })).toBe(1)
    const account = await getInvoiceAccount(f.itineraryId, true)
    expect(account.paymentRequests.find(r => r.reservationId === f.rows[4]!.id)).toMatchObject({ status: 'cancelled', paidAmount: '58.00', unappliedAmount: '58.00' })
    const list = await listInvoiceAccounts({ search: f.quote.folio, state: 'closed', page: 1, limit: 1 })
    expect(list.data[0]).toMatchObject({ id: f.itineraryId, paid: '58.00', closed: '522.00', outstanding: '464.00', requiredCount: 3, closedCount: 3 })
  }, 30000)
  it('excludes unaccepted designs without closes, filters before pagination and updates the shared ledger after invoice payments', async () => {
    const f = await fixture()
    const filters = { search: f.quote.folio, state: 'open' as const, page: 1, limit: 1 }
    expect((await listInvoiceAccounts(filters)).data.map(r => r.id)).toEqual([f.itineraryId])
    await prisma.serviceQuote.update({ where: { id: f.quote.id }, data: { status: 'published' } })
    expect((await listInvoiceAccounts(filters)).total).toBe(0)
    await expect(getInvoiceAccount(f.itineraryId, true)).rejects.toMatchObject({ statusCode: 404 })
    await prisma.serviceQuote.update({ where: { id: f.quote.id }, data: { status: 'accepted' } })
    await closeServiceInvoice(f.itineraryId, await command(f), f.user.id, null)
    expect((await listInvoiceAccounts(filters)).total).toBe(0)
    const account = await getInvoiceAccount(f.itineraryId, true)
    const serviceIds = [...new Set(account.itinerary.billingAllocations.map(a => a.serviceId))]
    const clientId = f.quote.clientId!
    const invoice = await createInvoice({ billingScope: 'segment', serviceIds, clientId,
      recipient: { type: 'client', id: clientId }, responsible: { type: 'client', id: clientId },
      documentType: 'invoice', uuid: randomUUID(), issuedAt: new Date().toISOString(), dueAt: '2031-01-01T12:00:00.000Z', dueDateReason: 'Vencimiento documental acordado para los distintos tramos',
    }, f.user.id, null)
    await recordInvoicePayment(invoice.id, { amount: 100, method: 'transfer', receivedAt: new Date().toISOString(), idempotencyKey: randomUUID() }, f.user.id, null)
    const list = await listInvoiceAccounts({ ...filters, state: 'closed' })
    expect(list.total).toBe(1)
    expect(list.data[0]).toMatchObject({ closed: '522.00', paid: '100.00', outstanding: '422.00' })
    expect((await previewServiceInvoice(f.itineraryId, f.input)).totals).toMatchObject({ paid: '100.00', outstanding: '422.00', invoicePayments: '100.00' })
    expect((await getInvoiceAccount(f.itineraryId, true)).invoices.map(i => i.id)).toContain(invoice.id)
    const stored = await prisma.invoice.findUniqueOrThrow({ where: { id: invoice.id } })
    expect((await getInvoiceAccount(f.itineraryId, true)).invoices.find(i => i.id === invoice.id)).toMatchObject({
      documentType: 'invoice', purpose: 'standard', dueAt: '2031-01-01T12:00:00.000Z',
      issuedAt: stored.issuedAt.toISOString(), collectionStatus: 'pending', amountPaid: '100.00',
    })
    expect(await prisma.invoice.findUniqueOrThrow({ where: { id: invoice.id } })).toEqual(stored)
    expect((await getInvoiceAccount(f.itineraryId, false)).invoices).toEqual([])
    expect((await listInvoiceAccounts({ ...filters, state: 'closed', page: 2 })).data).toEqual([])
    await prisma.itinerary.update({ where: { id: f.itineraryId }, data: { mergedIntoId: (await fixture()).itineraryId } })
    expect((await listInvoiceAccounts({ ...filters, state: 'all' })).total).toBe(0)
  }, 30000)
  it('admits legacy closes without accepted quotes using capture date and never mutates their ledger', async () => {
    const f = await fixture()
    await closeServiceInvoice(f.itineraryId, await command(f), f.user.id, null)
    await prisma.serviceQuote.update({ where: { id: f.quote.id }, data: { status: 'published' } })
    const captured = businessDateTimeToInstant('2026-09-30', '23:59:59')
    await prisma.service.updateMany({ where: { reservation: { itineraryId: f.itineraryId } }, data: { createdAt: captured } })
    const snapshot = () => prisma.service.findMany({ where: { reservation: { itineraryId: f.itineraryId } },
      orderBy: { id: 'asc' }, include: { payment: true, passengerAllocations: { include: { charges: { include: { paymentApplications: true } } } } } })
    const before = await snapshot()
    const filter = { clientId: f.quote.clientId!, from: '2026-09-30', to: '2026-09-30', limit: 1 }
    const list = await listInvoiceAccounts(filter)
    expect(list.total).toBe(1)
    expect(list.data[0]).toMatchObject({ id: f.itineraryId, quoteFolio: null, quoted: null,
      currency: 'MXN', closed: '522.00', outstanding: '522.00', paid: '0.00',
      openedAt: captured.toISOString(), openedAtSource: 'financial_close' })
    expect(list.summary).toEqual([{ currency: 'MXN', closed: '522.00', paid: '0.00', outstanding: '522.00', unappliedAdvances: '0.00' }])
    expect(list.viewCounts).toMatchObject({ all: 1, collection: 1, operation: 0, closing: 0 })
    expect((await listInvoiceAccounts({ ...filter, from: '2026-10-01', to: '2026-10-01' })).total).toBe(0)
    expect((await listInvoiceAccounts({ ...filter, search: f.rows[0]!.folio })).total).toBe(1)
    expect((await listInvoiceAccounts({ ...filter, search: 'missing-' + randomUUID() })).total).toBe(0)
    expect((await listInvoiceAccountClients()).some(c => c.id === f.quote.clientId)).toBe(true)
    expect((await getInvoiceAccount(f.itineraryId, false)).itinerary.id).toBe(f.itineraryId)
    const preview = await previewServiceInvoice(f.itineraryId, f.input)
    expect(preview.quote).toBeNull()
    expect(preview.totals).toMatchObject({ closed: '522.00', paid: '0.00', outstanding: '522.00' })
    await expect(closeServiceInvoice(f.itineraryId, await command(f), f.user.id, null)).rejects.toMatchObject({ statusCode: 422 })
    expect(await snapshot()).toEqual(before)
    // Archived financial evidence cannot admit an otherwise unaccepted account.
    await prisma.reservation.updateMany({ where: { itineraryId: f.itineraryId }, data: { archivedAt: new Date() } })
    expect((await listInvoiceAccounts({ clientId: f.quote.clientId! })).total).toBe(0)
    await expect(getInvoiceAccount(f.itineraryId, true)).rejects.toMatchObject({ statusCode: 404 })
    expect((await listInvoiceAccountClients()).some(c => c.id === f.quote.clientId)).toBe(false)
  }, 30000)
  it('does not assign a shared invoice partial payment to both accounts and counts its full settlement only once', async () => {
    const first = await fixture()
    const second = await fixture()
    const clientId = first.quote.clientId!
    await prisma.itinerary.update({ where: { id: second.itineraryId }, data: { clientId } })
    await prisma.reservation.updateMany({ where: { itineraryId: second.itineraryId }, data: { clientId } })
    for (const f of [first, second]) await closeServiceInvoice(f.itineraryId, await command(f), f.user.id, null)
    const services = await prisma.service.findMany({ where: { reservation: { itineraryId: { in: [first.itineraryId, second.itineraryId] } } } })
    const invoice = await createInvoice({ billingScope: 'segment', serviceIds: services.map(s => s.id), clientId,
      recipient: { type: 'client', id: clientId }, responsible: { type: 'client', id: clientId },
      documentType: 'invoice', uuid: randomUUID(), issuedAt: new Date().toISOString(), dueAt: '2031-01-01T12:00:00.000Z', dueDateReason: 'Vencimiento documental acordado para los distintos tramos',
    }, first.user.id, null)
    await recordInvoicePayment(invoice.id, { amount: 100, method: 'transfer', receivedAt: new Date().toISOString(), idempotencyKey: randomUUID() }, first.user.id, null)
    for (const f of [first, second]) {
      expect((await previewServiceInvoice(f.itineraryId, f.input)).totals).toMatchObject({ paid: '0.00', outstanding: '522.00', sharedPartialInvoices: 1 })
      const account = await getInvoiceAccount(f.itineraryId, true)
      const document = account.invoices.find(i => i.id === invoice.id)!
      expect(document).toMatchObject({ amount: '1044.00', amountPaid: '100.00', coverage: {
        billingScope: 'segment', otherAccountCount: 1, accountLineAmount: '522.00',
      } })
      expect(document.coverage.segments).toHaveLength(3)
      expect(document.coverage.segments.every(s => f.rows.some(r => r.id === s.id))).toBe(true)
      expect((await getInvoiceAccount(f.itineraryId, false)).invoices).toEqual([])
    }
    await recordInvoicePayment(invoice.id, { amount: 944, method: 'transfer', receivedAt: new Date().toISOString(), idempotencyKey: randomUUID() }, first.user.id, null)
    for (const f of [first, second]) {
      expect((await previewServiceInvoice(f.itineraryId, f.input)).totals).toMatchObject({ paid: '522.00', outstanding: '0.00', sharedPartialInvoices: 0 })
    }
  }, 30000)
  it('rolls back the entire cut on a financial write failure', async () => {
    const f = await fixture()
    await prisma.serviceQuoteLine.updateMany({ where: { reservationId: f.rows[2]!.id }, data: { budgetAmount: 100000000 } })
    await expect(closeServiceInvoice(f.itineraryId, await command(f), f.user.id, null)).rejects.toThrow()
    expect(await prisma.service.count({ where: { reservation: { itineraryId: f.itineraryId } } })).toBe(0)
    expect(await prisma.reservation.count({ where: { itineraryId: f.itineraryId, status: 'cancelled' } })).toBe(0)
  }, 30000)
  it('rejects reusing an idempotency key for a different command', async () => {
    const f = await fixture()
    const cmd = await command(f)
    await closeServiceInvoice(f.itineraryId, cmd, f.user.id, null)
    await expect(closeServiceInvoice(f.itineraryId, { ...cmd, reason: 'Un motivo diferente' }, f.user.id, null)).rejects.toMatchObject({ statusCode: 409 })
  }, 30000)
  it('requires explicit allocation of global quote discounts instead of silently billing the undiscounted amount', async () => {
    const f = await fixture('cxc', true)
    const preview = await previewServiceInvoice(f.itineraryId, f.input)
    expect(preview.quotedGlobalConcepts).toEqual({ status: 'readable', items: [{ code: 'discount', amount: '50.00' }] })
    expect(preview.blocks.join(' ')).toContain('descuentos globales')
    expect(preview.blocks.join(' ')).not.toContain('cierres individuales')
    await expect(closeServiceInvoice(f.itineraryId, await command(f), f.user.id, null)).rejects.toThrow('descuentos globales')
    expect(await prisma.service.count({ where: { reservation: { itineraryId: f.itineraryId } } })).toBe(0)
  }, 30000)
  it('keeps diagnostics read-only and blocks legacy or unreadable globals before any closure', async () => {
    for (const snapshot of [
      { totals: { discount: '30.00' } },
      { totals: { financialBreakdown: { tolls: 'unreadable' } } },
    ]) {
      const f = await fixture('cxc', false, snapshot)
      const preview = await previewServiceInvoice(f.itineraryId, f.input)
      expect(preview.quotedGlobalConcepts?.items).toHaveLength(1)
      expect(preview.blocks.length).toBeGreaterThan(0)
      await expect(closeServiceInvoice(f.itineraryId, await command(f), f.user.id, null)).rejects.toMatchObject({ statusCode: 422 })
      expect(await prisma.service.count({ where: { reservation: { itineraryId: f.itineraryId } } })).toBe(0)
      expect(await prisma.reservation.count({ where: { itineraryId: f.itineraryId, status: 'cancelled' } })).toBe(0)
      expect(await prisma.payment.count({ where: { service: { reservation: { itineraryId: f.itineraryId } } } })).toBe(0)
      expect((await prisma.serviceQuote.findUniqueOrThrow({ where: { id: f.quote.id } })).snapshot).toEqual(snapshot)
    }
  }, 30000)
})
