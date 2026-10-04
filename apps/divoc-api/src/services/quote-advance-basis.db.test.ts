import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, it } from 'vitest'
import { prisma, Prisma } from '@divoc/db'
import { quotationDraftSchema, type PaymentType } from '@divoc/shared-types'
import { createReservationsBulk } from './reservations.service'
import { publishServiceQuote, acceptServiceQuoteManually } from './service-quotes.service'
import { updateItineraryQuotePricing } from './quote-pricing.service'
import { getPaymentRequestsForItinerary, recordAdvancePayment, syncPaymentRequestForReservation } from './advance-payments.service'
import { readQuoteAdvanceBasis } from './quote-advance-basis'
import { saveQuotation } from './quotations.service'

const database = process.env.RUN_ADVANCE_BASIS_DB === '1' ? describe : describe.skip
async function fixture(paymentTypes: PaymentType[] = ['prepaid_50']) {
  const marker = 'advance-basis-' + randomUUID()
  const user = await prisma.user.create({ data: { name: marker, email: marker + '@example.test', role: 'ops', passwordHash: 'unusable' } })
  const customer = await prisma.client.create({ data: { name: marker, rfc: randomUUID().replaceAll('-', '').slice(0, 13).toUpperCase(), creditDays: 30 } })
  const rows = await createReservationsBulk({ passengers: [{ key: 'p', name: 'Pasajero de prueba' }],
    reservations: paymentTypes.map((paymentType, i) => ({
      passengerName: 'Pasajero de prueba', pickup: 'Origen de prueba', dropoff: 'Destino de prueba',
      scheduledAt: `2030-01-${String(10 + i).padStart(2, '0')}T18:00:00.000Z`, passengers: 1, luggage: 0,
      channel: 'phone', paymentType, isMultiDay: false, budgetAmount: 1000, passengerKeys: ['p'], category: 'local', clientId: customer.id,
    })),
  }, user.id, null)
  const itineraryId = rows[0]!.itinerary.id
  await updateItineraryQuotePricing(itineraryId, { servicePercent: 0, tolls: 0, floorFee: 0, pets: 0, additionalPurchases: 0, vatPercent: 16 }, user.id, null)
  return { user, rows, itineraryId }
}
async function publishAndAccept(f: Awaited<ReturnType<typeof fixture>>) {
  const quote = await publishServiceQuote(f.itineraryId, f.user.id, null)
  await acceptServiceQuoteManually(quote.id, { channel: 'phone', acceptedAt: new Date(Date.parse(quote.publishedAt) + 1000).toISOString(), note: 'Aceptación de prueba aislada' }, f.user.id, null)
  return quote
}

database('quoted-total requests against isolated PostgreSQL', () => {
  beforeAll(() => {
    const url = new URL(process.env.DATABASE_URL ?? '')
    if (url.hostname !== '127.0.0.1' || url.port !== '5548' || url.pathname !== '/advance_basis_test') throw new Error('Dedicated local advance_basis_test database required')
  })
  it('publishes gross basis and atomically replaces unpaid requests, then retries without duplicates', async () => {
    const f = await fixture(['prepaid_50', 'prepaid_100'])
    const previous = await getPaymentRequestsForItinerary(f.itineraryId)
    const quote = await publishAndAccept(f)
    const frozen = await prisma.serviceQuote.findUniqueOrThrow({ where: { id: quote.id } })
    const basis = readQuoteAdvanceBasis(frozen.snapshot)!
    expect(basis.total).toBe('2320.00')
    expect(basis.lines.map(line => line.requiredAmount)).toEqual(['580.00', '1160.00'])
    const requests = await getPaymentRequestsForItinerary(f.itineraryId)
    const active = requests.filter(row => row.status !== 'cancelled').sort((a, b) => a.percentage - b.percentage)
    expect(active.map(row => row.requiredAmount)).toEqual(['580.00', '1160.00'])
    expect(active.every(row => row.baseAmount === '1160.00')).toBe(true)
    for (const request of active) {
      const audit = await prisma.auditLog.findFirstOrThrow({ where: { resource: 'payment_request', resourceId: request.id, action: 'CREATE' } })
      expect(audit.payload).toMatchObject({ basisVersion: 'quoted-total.v1', quoteId: quote.id })
    }
    for (const old of previous) expect(requests.find(row => row.id === old.id)).toMatchObject({ status: 'cancelled', baseAmount: old.baseAmount, requiredAmount: old.requiredAmount })
    for (const row of f.rows) await syncPaymentRequestForReservation(row.id, f.user.id, null)
    expect(await prisma.paymentRequest.count({ where: { reservation: { itineraryId: f.itineraryId }, status: { not: 'cancelled' } } })).toBe(2)
    expect(await prisma.payment.count({ where: { paymentRequest: { reservation: { itineraryId: f.itineraryId } } } })).toBe(0)
    expect((await prisma.serviceQuote.findUniqueOrThrow({ where: { id: quote.id } })).snapshot).toEqual(frozen.snapshot)
  })
  it('does not rewrite legacy quote bases or the historical half-cent rounding', async () => {
    const f = await fixture()
    const quote = await publishServiceQuote(f.itineraryId, f.user.id, null)
    const stored = await prisma.serviceQuote.findUniqueOrThrow({ where: { id: quote.id }, include: { lines: true } })
    const snapshot = stored.snapshot as Prisma.JsonObject
    delete snapshot.advancePaymentBasis
    const { id: oldId, lines, ...historical } = stored
    await prisma.serviceQuote.create({ data: { ...historical, folio: stored.folio + '-legacy', version: 2,
      status: 'accepted', snapshot: snapshot as Prisma.InputJsonObject,
      lines: { create: lines.map(({ id, quoteId, ...line }) => line) },
    } })
    await prisma.reservation.update({ where: { id: f.rows[0]!.id }, data: { budgetAmount: '100.01' } })
    const request = await syncPaymentRequestForReservation(f.rows[0]!.id, f.user.id, null)
    expect(request).toMatchObject({ baseAmount: '100.01', requiredAmount: '50.01' })
  })
  it('rolls back acceptance completely when an existing receipt would need rebasing', async () => {
    const f = await fixture()
    const request = await syncPaymentRequestForReservation(f.rows[0]!.id, f.user.id, null)
    const receipt = { idempotencyKey: randomUUID(), amount: 100, method: 'transfer' as const, receivedAt: new Date().toISOString() }
    await recordAdvancePayment(request!.id, receipt, f.user.id, null)
    const quote = await publishServiceQuote(f.itineraryId, f.user.id, null)
    const before = await prisma.reservation.findUniqueOrThrow({ where: { id: f.rows[0]!.id } })
    await expect(acceptServiceQuoteManually(quote.id, { channel: 'phone', acceptedAt: new Date(Date.parse(quote.publishedAt) + 1000).toISOString(), note: 'Aceptación que debe revertirse' }, f.user.id, null)).rejects.toThrow('no puede recalcularse')
    expect(await prisma.serviceQuote.findUniqueOrThrow({ where: { id: quote.id } })).toMatchObject({ status: 'published', acceptedAt: null })
    expect(await prisma.reservation.findUniqueOrThrow({ where: { id: before.id } })).toMatchObject({ status: before.status, confirmedAt: before.confirmedAt })
    expect(await prisma.paymentRequest.findUniqueOrThrow({ where: { id: request!.id } })).toMatchObject({ status: 'partially_paid' })
    expect(await prisma.payment.count({ where: { paymentRequestId: request!.id } })).toBe(1)
    expect(await prisma.notification.count({ where: { dedupeKey: `service-quote-accepted:${quote.id}` } })).toBe(0)
  })
  it('keeps later extras outside the frozen request and records the new amount only once', async () => {
    const f = await fixture()
    await publishAndAccept(f)
    const initial = (await getPaymentRequestsForItinerary(f.itineraryId)).find(row => row.status !== 'cancelled')!
    await prisma.reservation.update({ where: { id: f.rows[0]!.id }, data: { budgetAmount: 1400, waitingHours: 2 } })
    const after = await syncPaymentRequestForReservation(f.rows[0]!.id, f.user.id, null)
    expect(after).toMatchObject({ id: initial.id, baseAmount: '1160.00', requiredAmount: '580.00' })
    const payload = { idempotencyKey: randomUUID(), amount: 580, method: 'transfer' as const, receivedAt: new Date().toISOString() }
    await recordAdvancePayment(after!.id, payload, f.user.id, null)
    await recordAdvancePayment(after!.id, payload, f.user.id, null)
    expect(await prisma.payment.count({ where: { paymentRequestId: after!.id } })).toBe(1)
  })
  it('rejects changed payment percentages after publication instead of silently requoting', async () => {
    const f = await fixture()
    const quote = await publishServiceQuote(f.itineraryId, f.user.id, null)
    await prisma.reservation.update({ where: { id: f.rows[0]!.id }, data: { paymentType: 'prepaid_100' } })
    await expect(acceptServiceQuoteManually(quote.id, { channel: 'phone', acceptedAt: new Date(Date.parse(quote.publishedAt) + 1000).toISOString(), note: 'Condiciones modificadas' }, f.user.id, null)).rejects.toThrow('condiciones de anticipo cambiaron')
    expect((await prisma.serviceQuote.findUniqueOrThrow({ where: { id: quote.id } })).status).toBe('published')
  })
  it('conserves required cents for several legs and leaves the CxC leg without a request', async () => {
    const f = await fixture(['prepaid_50', 'prepaid_50', 'cxc'])
    await updateItineraryQuotePricing(f.itineraryId, { servicePercent: 10, tolls: 10.01, floorFee: 0, pets: 0, additionalPurchases: 0, vatPercent: 16, discount: { type: 'fixed', value: 2.01, reason: 'Descuento acordado de prueba' } }, f.user.id, null)
    const quote = await publishAndAccept(f)
    const frozen = readQuoteAdvanceBasis((await prisma.serviceQuote.findUniqueOrThrow({ where: { id: quote.id } })).snapshot)!
    const requests = (await getPaymentRequestsForItinerary(f.itineraryId)).filter(row => row.status !== 'cancelled')
    expect(requests).toHaveLength(2)
    const expected = frozen.lines.reduce((sum, row) => sum.add(row.requiredAmount), new Prisma.Decimal(0))
    expect(requests.reduce((sum, row) => sum.add(row.requiredAmount), new Prisma.Decimal(0)).toFixed(2)).toBe(expected.toFixed(2))
  })
  it('rejects zero requests before publication without inventing a receipt or changing existing requests', async () => {
    const f = await fixture()
    const previous = await getPaymentRequestsForItinerary(f.itineraryId)
    await updateItineraryQuotePricing(f.itineraryId, { servicePercent: 0, tolls: 0, floorFee: 0, pets: 0, additionalPurchases: 0, vatPercent: 16,
      discount: { type: 'fixed', value: 1000, reason: 'Bonificación completa de prueba' } }, f.user.id, null)
    await expect(publishServiceQuote(f.itineraryId, f.user.id, null)).rejects.toThrow('anticipo de cada tramo debe ser mayor a cero')
    expect(await prisma.serviceQuote.count({ where: { itineraryId: f.itineraryId } })).toBe(0)
    expect(await getPaymentRequestsForItinerary(f.itineraryId)).toEqual(previous)
  })
  it('creates requests inside the commercial draft conversion using the gross accepted total', async () => {
    const f = await fixture()
    const draft = quotationDraftSchema.parse({ clientId: null, customerName: 'Cliente de prueba', customerCompany: '', customerEmail: 'quote@example.test', customerPhone: '6565550000',
      channel: 'phone', paymentType: 'prepaid_50', paymentMethod: 'transfer', validUntil: new Date(Date.now() + 86400000).toISOString(),
      segments: [{ key: randomUUID(), pickup: 'Origen', dropoff: 'Destino', scheduledAt: '2030-01-10T18:00:00Z', passengers: 1, vehicleClass: 'sedan', amount: 1000 }],
      servicePercent: 10, vatPercent: 16, tolls: 100, floorFee: 0, pets: 0, additionalPurchases: 0,
      discount: { type: 'none', value: 0, reason: '' }, inclusions: '', exclusions: '', paymentConditions: 'Anticipo por transferencia',
    })
    const saved = await saveQuotation({ id: randomUUID(), revision: 0, draft }, f.user.id, null)
    expect(await getPaymentRequestsForItinerary(saved.id)).toHaveLength(0)
    const quote = await publishServiceQuote(saved.id, f.user.id, null)
    await acceptServiceQuoteManually(quote.id, { channel: 'phone', acceptedAt: new Date(Date.parse(quote.publishedAt) + 1000).toISOString(), note: 'Prueba de conversión' }, f.user.id, null)
    const rows = await prisma.reservation.findMany({ where: { itineraryId: saved.id } })
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ requestDraft: false, status: 'confirmed' })
    const requests = await getPaymentRequestsForItinerary(saved.id)
    expect(requests).toHaveLength(1)
    expect(requests[0]).toMatchObject({ baseAmount: quote.budgetTotal, requiredAmount: new Prisma.Decimal(quote.budgetTotal).div(2).toDecimalPlaces(2, Prisma.Decimal.ROUND_DOWN).toFixed(2) })
  })
  it('keeps one active request after concurrent sync and explicit retry of serialization conflicts', async () => {
    const f = await fixture()
    await publishAndAccept(f)
    const count = await prisma.paymentRequest.count({ where: { reservationId: f.rows[0]!.id } })
    await prisma.reservation.update({ where: { id: f.rows[0]!.id }, data: { scheduledAt: new Date('2030-02-01T18:00:00Z') } })
    const results = await Promise.allSettled(Array.from({ length: 3 }, () => syncPaymentRequestForReservation(f.rows[0]!.id, f.user.id, null)))
    for (const result of results) if (result.status === 'rejected') {
      expect(result.reason.code).toBe('P2034')
      await syncPaymentRequestForReservation(f.rows[0]!.id, f.user.id, null)
    }
    const requests = await getPaymentRequestsForItinerary(f.itineraryId)
    expect(requests).toHaveLength(count + 1)
    expect(requests.filter(row => row.status !== 'cancelled')).toHaveLength(1)
    expect(requests.find(row => row.status !== 'cancelled')).toMatchObject({ requiredAmount: '580.00' })
  })
})
