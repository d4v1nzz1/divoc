import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, it } from 'vitest'
import { Prisma, prisma } from '@divoc/db'
import { businessDateTimeToInstant, quotationDraftSchema, type PaymentType } from '@divoc/shared-types'
import { saveQuotation, getQuotation } from './quotations.service'
import { publishServiceQuote, acceptServiceQuoteManually } from './service-quotes.service'
import { getItinerary } from './itineraries.service'
import { updateItineraryQuotePricing } from './quote-pricing.service'
import { createReservationsBulk } from './reservations.service'
import { createFinancialCloseRecords } from './financial-close.service'
import { previewServiceInvoice, closeServiceInvoice } from './service-invoice.service'
import { getPaymentRequestsForItinerary } from './advance-payments.service'

const database = process.env.RUN_ORDINARY_PRICING_DB === '1' ? describe : describe.skip
const time = (clock = '02:00') => businessDateTimeToInstant('2030-01-10', clock).toISOString()
async function fixture(paymentType: PaymentType = 'prepaid_50', discount = false) {
  const marker = 'ordinary-' + randomUUID()
  const user = await prisma.user.create({ data: { name: marker, email: marker + '@example.test', role: 'ops', passwordHash: 'unusable' } })
  const client = await prisma.client.create({ data: { name: marker, rfc: randomUUID().slice(0, 13), contractType: 'service_included', vatRate: 'standard_16', creditDays: 30 } })
  const draft = quotationDraftSchema.parse({ clientId: client.id, customerName: marker, customerCompany: '', customerEmail: 'test@example.test', customerPhone: '6565550000',
    channel: 'phone', paymentType, paymentMethod: 'transfer', validUntil: new Date(Date.now() + 86400000).toISOString(),
    segments: [{ key: randomUUID(), pickup: 'Origen', dropoff: 'Destino', scheduledAt: time(), passengers: 1, vehicleClass: 'sedan', amount: 1000 }],
    servicePercent: 10, vatPercent: 16, tolls: 0, floorFee: 0, pets: 0, additionalPurchases: 0,
    discount: discount ? { type: 'percentage', value: 10, reason: 'Convenio' } : { type: 'none', value: 0, reason: '' },
    inclusions: '', exclusions: '', paymentConditions: '',
  })
  const saved = await saveQuotation({ id: randomUUID(), revision: 0, draft }, user.id, null)
  return { saved, user, client, draft }
}
async function accept(f: Awaited<ReturnType<typeof fixture>>, quote: Awaited<ReturnType<typeof publishServiceQuote>>) {
  return acceptServiceQuoteManually(quote.id, { channel: 'phone', note: 'Prueba de aceptación', acceptedAt: new Date(Date.parse(quote.publishedAt) + 1000).toISOString() }, f.user.id, null)
}
database('ordinary quote pricing against isolated PostgreSQL', () => {
  beforeAll(() => {
    const url = new URL(process.env.DATABASE_URL ?? '')
    if (url.hostname !== '127.0.0.1' || url.port !== '5549' || url.pathname !== '/ordinary_pricing_test') throw new Error('Dedicated ordinary_pricing_test database required')
  })
  it('keeps calculation, save, itinerary, publication and advance on the same gross nighttime total', async () => {
    const f = await fixture()
    expect(f.saved.pricing).toMatchObject({ calculationVersion: 'ordinary-quote.v2', nightAmount: '165.00', invoiceTotal: '1467.40' })
    expect((await getItinerary(f.saved.id)).quotePricing?.invoiceTotal).toBe('1467.40')
    const quote = await publishServiceQuote(f.saved.id, f.user.id, null)
    expect(quote.budgetTotal).toBe('1467.40')
    const before = await prisma.serviceQuote.findUniqueOrThrow({ where: { id: quote.id } })
    expect(before.snapshot).toMatchObject({ totals: { financialBreakdown: { calculationVersion: 'ordinary-quote.v2', nightAmount: '165.00' } } })
    await accept(f, quote)
    expect((await getPaymentRequestsForItinerary(f.saved.id))[0]).toMatchObject({ requiredAmount: '733.70' })
    const after = await prisma.serviceQuote.findUniqueOrThrow({ where: { id: quote.id } })
    expect(after.snapshot).toEqual(before.snapshot)
    expect(after.publishedPdfSha256).toBe(before.publishedPdfSha256)
    expect((await getQuotation(f.saved.id)).pricing.invoiceTotal).toBe('1467.40')
    const preview = await previewServiceInvoice(f.saved.id, { mode: 'partial', tipPercent: 0 })
    expect(preview.quoteAllocation).toMatchObject({ status: 'available', plan: { quoteId: quote.id, total: '1467.40' } })
  })
  it('agrees with the ordinary preview and committed financial close without extras or tips', async () => {
    const f = await fixture('cxc')
    const quote = await publishServiceQuote(f.saved.id, f.user.id, null)
    await accept(f, quote)
    const row = await prisma.reservation.findFirstOrThrow({ where: { itineraryId: f.saved.id } })
    await prisma.reservation.update({ where: { id: row.id }, data: { status: 'completed', operationalStatus: 'completed', completedAt: new Date(time('14:00')) } })
    const input = { mode: 'partial' as const, throughReservationId: row.id, tipPercent: 0 as const }
    const preview = await previewServiceInvoice(f.saved.id, input)
    expect(preview.rows[0]).toMatchObject({ total: quote.budgetTotal, nightAmount: '165.00' })
    await closeServiceInvoice(f.saved.id, { ...input, reason: 'Cierre de prueba', expectedVersion: preview.version, requestId: randomUUID(), confirmDirectPayment: false }, f.user.id, null)
    const closed = await prisma.service.findUniqueOrThrow({ where: { reservationId: row.id } })
    expect(closed.total.toFixed(2)).toBe(quote.budgetTotal)
  })
  it('uses actual registered waiting in the service base on save and every read path', async () => {
    const f = await fixture('cxc')
    const rows = await createReservationsBulk({ passengers: [{ key: 'p', name: 'Pasajero' }], reservations: [{
      passengerName: 'Pasajero', pickup: 'Origen', dropoff: 'Destino', scheduledAt: time('12:00'), passengers: 1, luggage: 0,
      channel: 'phone', paymentType: 'cxc', isMultiDay: false, budgetAmount: 1000, passengerKeys: ['p'], category: 'local', clientId: f.client.id,
    }] }, f.user.id, null)
    await prisma.$transaction(tx => createFinancialCloseRecords(tx, { reservationId: rows[0]!.id, fare: new Prisma.Decimal(1200), tip: new Prisma.Decimal(0),
      scheduledAt: new Date(time('12:00')), vatRate: 'standard_16', contractType: 'service_included', paymentMethod: 'transfer', paymentType: 'cxc',
      paidAt: null, scheduledCollectionAt: new Date(), source: 'ops', userId: f.user.id, ip: null,
      snapshot: { budgetAmountAtClose: '1000', waitingCostAtClose: '200', waitingMarksAtClose: 1 } }))
    const id = rows[0]!.itinerary.id
    await updateItineraryQuotePricing(id, { servicePercent: 10, vatPercent: 16, tolls: 0, floorFee: 0, pets: 0, additionalPurchases: 0 }, f.user.id, null)
    expect((await getItinerary(id)).quotePricing).toMatchObject({ waitingTime: '200.00', serviceAmount: '120.00', invoiceTotal: '1531.20' })
    const quote = await publishServiceQuote(id, f.user.id, null)
    expect(quote.budgetTotal).toBe('1531.20')
    const stored = await prisma.serviceQuote.findUniqueOrThrow({ where: { id: quote.id } })
    expect(stored.snapshot).toMatchObject({ lines: [{ quotedWaiting: { version: 'registered-waiting.v1', amount: '200.00' } }] })
    await accept(f, quote)
    expect((await previewServiceInvoice(id, { mode: 'partial', tipPercent: 0 })).quoteAllocation)
      .toMatchObject({ status: 'available', plan: { total: '1531.20', rows: [{ waiting: '200.00' }] } })
  })
  it('preserves global discount before VAT and the existing close distribution block', async () => {
    const f = await fixture('cxc', true)
    expect(f.saved.pricing).toMatchObject({ nightAmount: '165.00', discount: { amount: '126.50' }, invoiceTotal: '1320.66' })
    const quote = await publishServiceQuote(f.saved.id, f.user.id, null); await accept(f, quote)
    const row = await prisma.reservation.findFirstOrThrow({ where: { itineraryId: f.saved.id } })
    await prisma.reservation.update({ where: { id: row.id }, data: { status: 'completed', operationalStatus: 'completed' } })
    const preview = await previewServiceInvoice(f.saved.id, { mode: 'partial', throughReservationId: row.id, tipPercent: 0 })
    expect(JSON.stringify(preview)).toContain('extras o descuentos globales')
    expect(preview.quoteAllocation).toMatchObject({ status: 'available', plan: { total: '1320.66', rows: [{ discount: '126.50' }] } })
    const frozen = await prisma.serviceQuote.findUniqueOrThrow({ where: { id: quote.id } })
    // Later live changes must not rewrite the quoted proposal or enable its close.
    await prisma.client.update({ where: { id: f.client.id }, data: { contractType: 'without_service', vatRate: 'reduced_8' } })
    await prisma.reservationEvent.create({ data: { reservationId: row.id, type: 'waiting_time_registered', source: 'system' } })
    const changed = await previewServiceInvoice(f.saved.id, { mode: 'partial', throughReservationId: row.id, tipPercent: 0 })
    expect(changed.quoteAllocation).toEqual(preview.quoteAllocation)
    await expect(closeServiceInvoice(f.saved.id, { mode: 'partial', throughReservationId: row.id, tipPercent: 0,
      expectedVersion: changed.version, requestId: randomUUID(), reason: 'No aplicar propuesta de consulta', confirmDirectPayment: false }, f.user.id, null)).rejects.toMatchObject({ statusCode: 422 })
    expect(await prisma.service.count({ where: { reservation: { itineraryId: f.saved.id } } })).toBe(0)
    expect((await prisma.serviceQuote.findUniqueOrThrow({ where: { id: quote.id } })).snapshot).toEqual(frozen.snapshot)
    await prisma.reservation.update({ where: { id: row.id }, data: { archivedAt: new Date() } })
    expect((await previewServiceInvoice(f.saved.id, { mode: 'partial', tipPercent: 0 })).quoteAllocation).toEqual(preview.quoteAllocation)
  })
  it('keeps an unversioned nighttime quote and its PDF unchanged when reading and accepting', async () => {
    const f = await fixture()
    const row = await prisma.itinerary.findUniqueOrThrow({ where: { id: f.saved.id } })
    const legacy = { ...(row.quotePricing as Prisma.JsonObject) }; delete legacy.calculationVersion
    await prisma.itinerary.update({ where: { id: row.id }, data: { quotePricing: legacy as Prisma.InputJsonObject } })
    const quote = await publishServiceQuote(row.id, f.user.id, null)
    expect(quote.budgetTotal).toBe('1276.00')
    const before = await prisma.serviceQuote.findUniqueOrThrow({ where: { id: quote.id } })
    expect((await getQuotation(row.id)).pricing.invoiceTotal).toBe('1276.00')
    await accept(f, quote)
    const after = await prisma.serviceQuote.findUniqueOrThrow({ where: { id: quote.id } })
    expect(after.snapshot).toEqual(before.snapshot); expect(after.publishedPdfSha256).toBe(before.publishedPdfSha256)
  })
  it('rejects a schedule changed after publication and an unknown stored version', async () => {
    const f = await fixture()
    const quote = await publishServiceQuote(f.saved.id, f.user.id, null)
    await prisma.reservation.updateMany({ where: { itineraryId: f.saved.id }, data: { scheduledAt: new Date(time('12:00')) } })
    await expect(accept(f, quote)).rejects.toMatchObject({ statusCode: 409 })
    const row = await prisma.itinerary.findUniqueOrThrow({ where: { id: f.saved.id } })
    await prisma.itinerary.update({ where: { id: row.id }, data: { quotePricing: { ...(row.quotePricing as Prisma.InputJsonObject), calculationVersion: 'future' } } })
    await expect(getQuotation(row.id)).rejects.toThrow('Versión')
  })
  it('upgrades an unchanged legacy draft only on explicit save and keeps retry idempotent', async () => {
    const f = await fixture()
    const row = await prisma.itinerary.findUniqueOrThrow({ where: { id: f.saved.id } })
    const legacy = { ...(row.quotePricing as Prisma.JsonObject) }; delete legacy.calculationVersion
    await prisma.itinerary.update({ where: { id: row.id }, data: { quotePricing: legacy as Prisma.InputJsonObject } })
    expect((await getQuotation(row.id)).pricing.invoiceTotal).toBe('1276.00')
    const next = await saveQuotation({ id: row.id, revision: f.saved.revision, draft: f.draft }, f.user.id, null)
    expect(next.pricing.invoiceTotal).toBe('1467.40')
    const repeated = await saveQuotation({ id: row.id, revision: next.revision, draft: f.draft }, f.user.id, null)
    expect(repeated.revision).toBe(next.revision)
  })
})
