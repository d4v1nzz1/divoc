import { createHash, randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@divoc/db'
import { quotationDraftSchema, type QuotationDraft } from '@divoc/shared-types'
import { getQuotation, listQuotations, rejectQuotation, saveQuotation } from './quotations.service'
import { acceptServiceQuoteFromEmail, acceptServiceQuoteManually, getServiceQuotePdf, previewCommercialQuotationPdf, publishServiceQuote } from './service-quotes.service'
import { assignReservation, createReservationsBulk } from './reservations.service'
import { getItinerary, updateItineraryManifest } from './itineraries.service'
import { updateItineraryQuotePricing } from './quote-pricing.service'
import { saveForaneoPricing } from './foraneo-pricing.service'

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

  function designedFixture() {
    const draft = quotationFixture()
    draft.segments.push({ ...draft.segments[0]!, key: randomUUID(), passengers: 1, pickup: 'Hotel de prueba', dropoff: 'Oficinas cliente', amount: 600 })
    draft.serviceDesign = {
      passengers: [{ key: 'ana', name: 'Ana Prueba', email: 'ana@example.test', phone: '6565550101' }, { key: 'luis', name: 'Luis Prueba' }],
      directCollectionMode: 'at_end',
      reservations: draft.segments.map((segment, index) => ({
        passengerName: 'Ana Prueba', pickup: segment.pickup, dropoff: segment.dropoff,
        scheduledAt: segment.scheduledAt, passengers: segment.passengers, passengerKeys: index ? ['ana'] : ['ana', 'luis'],
        category: 'local', paymentType: 'direct', channel: 'whatsapp', luggage: 2, isMultiDay: false,
        requestedVehicleClass: 'sedan', waitingHours: 2, internalNotes: 'Nota privada del servicio',
        pickupLat: 31.7, pickupLng: -106.4, pickupCountryCode: 'MX', budgetAmount: segment.amount,
      })),
    }
    return quotationDraftSchema.parse(draft)
  }

  it('moves the complete passenger design into a quotation and preserves it when accepting', async () => {
    const saved = await create(designedFixture())
    const before = await prisma.reservation.findMany({ where: { itineraryId: saved.id }, orderBy: { itinerarySequence: 'asc' }, include: { passengerAssignments: { include: { itineraryPassenger: true } }, stops: true } })
    expect(before.every(row => row.requestDraft && row.folio.startsWith('DRF-'))).toBe(true)
    expect(before[0]).toMatchObject({ passengerName: 'Ana Prueba', luggage: 2, category: 'local', internalNotes: 'Nota privada del servicio' })
    expect(before[0]!.passengerAssignments.map(p => p.itineraryPassenger.name).sort()).toEqual(['Ana Prueba', 'Luis Prueba'])
    expect(before[1]!.passengerAssignments).toHaveLength(1)
    expect(before[0]!.stops.find(s => s.sequence === 1)?.lat?.toString()).toBe('31.7')
    expect((await getItinerary(saved.id)).directCollectionMode).toBe('at_end')
    const published = await publishServiceQuote(saved.id, userId, null)
    await accept(published.id)
    const after = await prisma.reservation.findMany({ where: { itineraryId: saved.id }, include: { passengerAssignments: true } })
    expect(after.every(row => !row.requestDraft && row.status === 'confirmed' && row.folio.startsWith('RSV-'))).toBe(true)
    expect(after.reduce((sum, row) => sum + row.passengerAssignments.length, 0)).toBe(3)
  })

  it('reopens and revises full designs, withdraws stale PDFs, and synchronizes financial changes', async () => {
    const saved = await create(designedFixture())
    const published = await publishServiceQuote(saved.id, userId, null)
    const edited = structuredClone(saved.draft)
    edited.serviceDesign!.passengers[0]!.name = 'Ana Nombre actualizado'
    edited.segments.pop()
    edited.serviceDesign!.reservations.pop()
    await saveQuotation({ id: saved.id, revision: saved.revision, draft: edited }, userId, null)
    await expect(accept(published.id)).rejects.toMatchObject({ statusCode: 409 })
    expect((await getItinerary(saved.id)).segmentCount).toBe(1)
    expect((await getItinerary(saved.id)).passengerManifest.map(p => p.name)).toContain('Ana Nombre actualizado')
    await updateItineraryQuotePricing(saved.id, { servicePercent: 0, vatPercent: 8, tolls: 75, floorFee: 0, pets: 0, additionalPurchases: 0, discount: { type: 'none', value: 0, reason: '' } }, userId, null)
    const updated = await getQuotation(saved.id)
    expect(updated.draft).toMatchObject({ tolls: 75, servicePercent: 0, vatPercent: 8 })
    expect(updated.total).toBe('1161.00')
    expect((await publishServiceQuote(saved.id, userId, null)).budgetTotal).toBe('1161.00')
  })

  it.each(['courtesy', 'prepaid_50', 'prepaid_100'] as const)('keeps the full designer payment type %s', async paymentType => {
    const draft = designedFixture()
    draft.paymentType = paymentType
    draft.serviceDesign!.directCollectionMode = 'per_segment'
    draft.serviceDesign!.reservations.forEach(row => { row.paymentType = paymentType })
    const saved = await create(quotationDraftSchema.parse(draft))
    const rows = await prisma.reservation.findMany({ where: { itineraryId: saved.id }, select: { paymentType: true, requestDraft: true } })
    expect(rows.every(row => row.paymentType === paymentType && row.requestDraft)).toBe(true)
  })

  it('opens incomplete foráneos and preserves each budget when reordering designed segments', async () => {
    const draft = designedFixture()
    draft.serviceDesign!.reservations.forEach(row => { row.category = 'foraneo' })
    const saved = await create(draft)
    const itinerary = await getItinerary(saved.id)
    expect(itinerary.quotePricing).toBeNull()
    await expect(publishServiceQuote(saved.id, userId, null)).rejects.toMatchObject({ statusCode: 422 })
    await saveForaneoPricing(itinerary.segments[0]!.id, { phase: 'quote', pricing: { distanceKm: 100, ratePerKm: 10, concepts: [] } }, userId, null)
    await saveForaneoPricing(itinerary.segments[1]!.id, { phase: 'quote', pricing: { distanceKm: 200, ratePerKm: 10, concepts: [] } }, userId, null)
    const current = await getQuotation(saved.id)
    current.draft.segments.reverse()
    current.draft.serviceDesign!.reservations.reverse()
    await saveQuotation({ id: saved.id, revision: current.revision, draft: current.draft }, userId, null)
    const reordered = await getItinerary(saved.id)
    expect(reordered.segments.map(row => row.id)).toEqual([...itinerary.segments].reverse().map(row => row.id))
    expect(reordered.segments.map(row => row.foraneoPricing?.subtotal)).toEqual(['2000.00', '1000.00'])
    expect((await publishServiceQuote(saved.id, userId, null)).status).toBe('published')
  })

  it('routes an incoming request through Cotizaciones and marks it converted only on acceptance', async () => {
    const draft = designedFixture()
    const request = await prisma.reservationRequest.create({ data: {
      folio: 'SOL-TEST-' + randomUUID(), submissionId: randomUUID(), status: 'in_review', passengerName: draft.customerName,
      passengerEmail: draft.customerEmail, passengerPhone: draft.customerPhone,
      pickup: draft.segments[0]!.pickup, dropoff: draft.segments[0]!.dropoff, scheduledAt: new Date(draft.segments[0]!.scheduledAt),
    } })
    const notification = await prisma.notification.create({ data: {
      type: 'public_reservation_request', status: 'in_progress', title: 'Solicitud de prueba', message: 'Prueba local',
      reservationRequestId: request.id, claimedById: userId,
    } })
    const rows = await createReservationsBulk({ ...draft.serviceDesign!, designContext: {
      requestId: request.id, notificationId: notification.id, clientId: null, rateGroupId: null,
      customerName: draft.customerName, customerEmail: draft.customerEmail, customerPhone: draft.customerPhone,
    } }, userId, null)
    const saved = await getQuotation(rows[0]!.itinerary.id)
    expect(saved.draft.sourceRequestId).toBe(request.id)
    expect(saved.state).toBe('draft')
    await updateItineraryQuotePricing(saved.id, { servicePercent: 0, vatPercent: 16, tolls: 0, floorFee: 0, pets: 0, additionalPurchases: 0 }, userId, null)
    // Complete the direct payment requirement through the same commercial save.
    const current = await getQuotation(saved.id)
    await saveQuotation({ id: saved.id, revision: current.revision, draft: current.draft }, userId, null)
    const quote = await publishServiceQuote(saved.id, userId, null)
    await accept(quote.id)
    expect((await prisma.reservationRequest.findUniqueOrThrow({ where: { id: request.id } })).status).toBe('converted')
    expect(await prisma.reservation.count({ where: { itineraryId: saved.id, sourceRequestId: request.id, requestDraft: false } })).toBe(2)
  })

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
