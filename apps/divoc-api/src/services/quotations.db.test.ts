import { createHash, randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@divoc/db'
import { quotationDraftSchema, type QuotationDraft } from '@divoc/shared-types'
import { getQuotation, listQuotations, rejectQuotation, saveQuotation } from './quotations.service'
import { acceptServiceQuoteFromEmail, acceptServiceQuoteManually, getServiceQuotePdf, previewCommercialQuotationPdf, publishServiceQuote } from './service-quotes.service'
import { assignReservation } from './reservations.service'
import { getItinerary, updateItineraryManifest } from './itineraries.service'

const database = process.env.RUN_QUOTATION_DB === '1' ? describe : describe.skip
export function quotationFixture(): QuotationDraft {
  return quotationDraftSchema.parse({
    clientId: null, customerName: 'Contacto de prueba', customerCompany: 'Empresa de prueba', customerEmail: 'quote@example.test', customerPhone: '6565550000',
    channel: 'whatsapp', paymentType: 'direct', paymentMethod: 'transfer', validUntil: new Date(Date.now() + 86400000).toISOString(),
    segments: [{ key: randomUUID(), pickup: 'Aeropuerto de Ciudad Juarez', dropoff: 'Hotel de prueba', scheduledAt: new Date(Date.now() + 7 * 86400000).toISOString(), passengers: 2, vehicleClass: 'sedan', amount: 1000 }],
    servicePercent: 10, vatPercent: 16, tolls: 100, floorFee: 0, pets: 0, additionalPurchases: 0,
    discount: { type: 'percentage', value: 10, reason: 'Convenio de prueba' }, inclusions: 'Traslado ejecutivo', exclusions: 'Espera adicional', paymentConditions: 'Transferencia al finalizar',
  })
}

database('commercial quotations against isolated PostgreSQL', () => {
  let userId: string
  beforeAll(async () => {
    const url = new URL(process.env.DATABASE_URL ?? '')
    if (!['localhost', '127.0.0.1'].includes(url.hostname) || url.pathname !== '/divoc_quotations_test') throw new Error('Dedicated local quotations test database required')
    userId = (await prisma.user.create({ data: { email: `${randomUUID()}@example.test`, name: 'Quotation tester', role: 'ops', passwordHash: 'unusable' } })).id
  })
  async function create(draft = quotationFixture()) { return saveQuotation({ id: randomUUID(), revision: 0, draft }, userId, null) }
  const accept = (id: string) => acceptServiceQuoteManually(id, { channel: 'whatsapp', note: 'Cliente confirma por WhatsApp', acceptedAt: new Date().toISOString() }, userId, null)

  it('saves quantities without passenger identities or operational RSVs, and previews without publishing', async () => {
    const saved = await create()
    expect(saved).toMatchObject({ state: 'draft', total: '1263.24', revision: 1, reservationId: null })
    expect(await prisma.reservation.count({ where: { itineraryId: saved.id, requestDraft: false } })).toBe(0)
    expect(await prisma.itineraryPassenger.count({ where: { itineraryId: saved.id } })).toBe(0)
    expect((await previewCommercialQuotationPdf(saved.id)).subarray(0, 4).toString()).toBe('%PDF')
    expect(await prisma.serviceQuote.count({ where: { itineraryId: saved.id } })).toBe(0)
    const retry = await saveQuotation({ id: saved.id, revision: 0, draft: saved.draft }, userId, null)
    expect(retry.revision).toBe(1)
    expect((await listQuotations({ search: saved.folio, state: 'draft', page: 1, limit: 25 })).data.map(r => r.id)).toEqual([saved.id])
  })

  it('publishes once, preserves old PDFs on edits, invalidates stale acceptance, and keeps contact and conditions', async () => {
    const saved = await create()
    const first = await publishServiceQuote(saved.id, userId, null)
    expect((await publishServiceQuote(saved.id, userId, null)).id).toBe(first.id)
    expect(first.validUntil).toBe(saved.draft.validUntil)
    const artifact = await getServiceQuotePdf(first.id)
    const snapshot = (await prisma.serviceQuote.findUniqueOrThrow({ where: { id: first.id } })).snapshot
    expect(snapshot).toMatchObject({ customer: { contactName: saved.draft.customerName }, terms: { paymentTerms: saved.draft.paymentConditions } })
    await saveQuotation({ id: saved.id, revision: saved.revision, draft: { ...saved.draft, segments: [{ ...saved.draft.segments[0]!, amount: 1200 }] } }, userId, null)
    await expect(accept(first.id)).rejects.toMatchObject({ statusCode: 409 })
    expect((await getServiceQuotePdf(first.id)).sha256).toBe(artifact.sha256)
    await expect(saveQuotation({ id: saved.id, revision: saved.revision, draft: saved.draft }, userId, null)).rejects.toMatchObject({ statusCode: 409 })
    const second = await publishServiceQuote(saved.id, userId, null)
    expect(second.version).toBe(2)
    expect(second.id).not.toBe(first.id)
    expect((await getQuotation(saved.id)).history).toHaveLength(2)
  })

  it('converts once on acceptance, freezes price, and requires a manifest before assignment', async () => {
    const saved = await create()
    const quote = await publishServiceQuote(saved.id, userId, null)
    const outcomes = await Promise.allSettled([accept(quote.id), accept(quote.id)])
    expect(outcomes.filter(result => result.status === 'fulfilled')).toHaveLength(1)
    const current = await getQuotation(saved.id)
    expect(current.state).toBe('accepted')
    const rows = await prisma.reservation.findMany({ where: { itineraryId: saved.id, requestDraft: false } })
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ status: 'confirmed', passengers: 2, driverId: null, vehicleId: null })
    expect(rows[0]!.folio).toMatch(/^RSV-/)
    await expect(saveQuotation({ id: saved.id, revision: current.revision, draft: saved.draft }, userId, null)).rejects.toMatchObject({ statusCode: 409 })
    await expect(rejectQuotation(saved.id, current.revision, 'Late rejection', userId, null)).rejects.toMatchObject({ statusCode: 409 })
    await expect(assignReservation(rows[0]!.id, { driverId: randomUUID(), vehicleId: randomUUID() }, userId, null)).rejects.toMatchObject({ statusCode: 422 })
    const acceptedPdf = await getServiceQuotePdf(quote.id)
    await updateItineraryManifest(saved.id, {
      passengers: [{ key: 'one', name: 'Pasajero Uno' }, { key: 'two', name: 'Pasajero Dos' }],
      segments: [{ reservationId: rows[0]!.id, passengerKeys: ['one', 'two'] }],
    }, userId, null)
    expect((await getServiceQuotePdf(quote.id)).sha256).toBe(acceptedPdf.sha256)
    expect(await prisma.reservationPassenger.count({ where: { reservationId: rows[0]!.id } })).toBe(2)
    expect(await prisma.auditLog.count({ where: { resource: 'reservation', resourceId: rows[0]!.id } })).toBeGreaterThan(1)
  })

  it('rejects without RSVs, prevents reopening, and supports independent duplicates', async () => {
    const saved = await create()
    const quote = await publishServiceQuote(saved.id, userId, null)
    const rejected = await rejectQuotation(saved.id, saved.revision, 'El cliente no requiere el traslado', userId, null)
    expect(rejected.state).toBe('rejected')
    await expect(accept(quote.id)).rejects.toMatchObject({ statusCode: 409 })
    expect(await prisma.reservation.count({ where: { itineraryId: saved.id, requestDraft: false } })).toBe(0)
    const duplicate = await create(saved.draft)
    expect(duplicate.folio).not.toBe(saved.folio)
    expect(duplicate.state).toBe('draft')
  })

  it('requires renewal for expired proposals and validates discounts atomically', async () => {
    const draft = quotationFixture()
    draft.validUntil = new Date(Date.now() - 86400000).toISOString()
    const saved = await create(draft)
    await expect(publishServiceQuote(saved.id, userId, null)).rejects.toMatchObject({ statusCode: 422 })
    await expect(create({ ...draft, discount: { type: 'fixed', value: 99999, reason: 'Invalid' } })).rejects.toMatchObject({ statusCode: 422 })
  })

  it('converts through the secure client link and excludes removed segments from the manifest', async () => {
    const draft = quotationFixture()
    draft.segments.push({ ...draft.segments[0]!, key: randomUUID(), pickup: 'Hotel de regreso' })
    const first = await create(draft)
    await publishServiceQuote(first.id, userId, null)
    const updated = await saveQuotation({ id: first.id, revision: first.revision, draft: { ...draft, segments: [draft.segments[0]!] } }, userId, null)
    const quote = await publishServiceQuote(updated.id, userId, null)
    const selector = randomUUID(), secret = randomUUID()
    await prisma.quoteDelivery.create({ data: { quoteId: quote.id, channel: 'email', status: 'sent', recipient: 'quote@example.test', sentAt: new Date(), acceptanceTokenHash: createHash('sha256').update(`${selector}.${secret}`).digest('hex'), acceptanceTokenExpiresAt: new Date(Date.now() + 86400000) } })
    expect((await listQuotations({ search: updated.folio, state: 'sent', page: 1, limit: 25 })).data).toHaveLength(1)
    expect((await acceptServiceQuoteFromEmail(selector, secret, null)).state).toBe('accepted')
    expect((await acceptServiceQuoteFromEmail(selector, secret, null)).state).toBe('accepted')
    const itinerary = await getItinerary(updated.id)
    expect(itinerary.segments).toHaveLength(1)
    const reservationId = itinerary.segments[0]!.id
    await expect(updateItineraryManifest(updated.id, { passengers: [{ key: 'one', name: 'Uno' }], segments: [{ reservationId, passengerKeys: ['one'] }] }, userId, null)).rejects.toMatchObject({ statusCode: 422 })
    const complete = await updateItineraryManifest(updated.id, { passengers: [{ key: 'one', name: 'Uno' }, { key: 'two', name: 'Dos' }], segments: [{ reservationId, passengerKeys: ['one', 'two'] }] }, userId, null)
    expect(complete.manifestComplete).toBe(true)
    expect(await prisma.reservation.count({ where: { itineraryId: updated.id, requestDraft: false } })).toBe(1)
  })
})
