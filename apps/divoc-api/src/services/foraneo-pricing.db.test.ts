import { registerDriverPayment } from './driver-portal.service'
import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, it } from 'vitest'
import { prisma, Prisma } from '@divoc/db'
import { createReservationsBulk, completeReservation } from './reservations.service'
import { saveForaneoPricing, getForaneoClosePricing } from './foraneo-pricing.service'
import { updateItineraryQuotePricing } from './quote-pricing.service'
import { publishServiceQuote, acceptServiceQuoteManually, currentQuoteHasUnpublishedChanges, getLatestQuoteForItinerary } from './service-quotes.service'
import { issueServiceNote } from './service-notes.service'
import { createInvoice } from './invoices.service'
import { buildServiceNote } from './exports.service'
import { getItinerary } from './itineraries.service'

const database = process.env.RUN_FORANEO_DB === '1' ? describe : describe.skip
const pricing = { distanceKm: 700, ratePerKm: 12, concepts: [{ description: 'Hospedaje', amount: 1200 }, { description: 'Viáticos', amount: 600 }] }

async function fixture(mixed = false) {
  const marker = randomUUID()
  const user = await prisma.user.create({ data: { name: marker, email: `${marker}@example.test`, role: 'ops', passwordHash: 'unusable' } })
  const client = await prisma.client.create({ data: { name: marker, rfc: marker, contractType: 'without_service' } })
  const segment = { passengerName: marker, pickup: 'Ciudad Juárez', dropoff: 'Chihuahua', scheduledAt: '2026-09-25T18:00:00.000Z',
    passengers: 1, luggage: 0, channel: 'phone' as const, paymentType: 'cxc' as const, isMultiDay: false,
    passengerKeys: ['p1'], clientId: client.id, category: 'foraneo' as const }
  const rows = await createReservationsBulk({ passengers: [{ key: 'p1', name: marker }], reservations: [segment,
    ...(mixed ? [{ ...segment, category: 'local' as const, dropoff: 'Aeropuerto Juárez', budgetAmount: 1000 }] : [])] }, user.id, null)
  return { user, client, rows, id: rows[0]!.id, itineraryId: rows[0]!.itinerary.id }
}

async function saveQuote(f: Awaited<ReturnType<typeof fixture>>, extras = false) {
  await saveForaneoPricing(f.id, { phase: 'quote', pricing }, f.user.id, null)
  await updateItineraryQuotePricing(f.itineraryId, { servicePercent: extras ? 10 : 0, vatPercent: 16,
    tolls: extras ? 100 : 0, floorFee: extras ? 50 : 0, pets: extras ? 25 : 0, additionalPurchases: extras ? 25 : 0,
    discount: extras ? { type: 'percentage', value: 10, reason: 'Convenio' } : { type: 'none', value: 0, reason: '' },
  }, f.user.id, null)
  return publishServiceQuote(f.itineraryId, f.user.id, null)
}

database('Foráneo on a dedicated migrated PostgreSQL', () => {
  beforeAll(() => {
    const url = new URL(process.env.DATABASE_URL ?? '')
    if (!['localhost', '127.0.0.1'].includes(url.hostname) || !url.pathname.includes('foraneo_test')) throw new Error('Dedicated local foraneo_test database required')
  })
  it('creates without CORP, publishes mixed pricing and detects description-only changes', async () => {
    const f = await fixture(true)
    const quote = await saveQuote(f)
    expect(quote.budgetTotal).toBe('12992.00')
    const view = await getItinerary(f.itineraryId)
    expect(view.quotePricing).toMatchObject({ distanceTotal: '8400.00', foraneoConceptsTotal: '1800.00', tariffOnlyCost: '1000.00' })
    await saveForaneoPricing(f.id, { phase: 'quote', pricing: { ...pricing, concepts: [{ description: 'Hotel confirmado', amount: 1200 }, pricing.concepts[1]!] } }, f.user.id, null)
    expect(await currentQuoteHasUnpublishedChanges(f.itineraryId, await getLatestQuoteForItinerary(f.itineraryId))).toBe(true)
  })
  it('freezes accepted COT while final expenses flow through close, note and invoice', async () => {
    const f = await fixture()
    const quote = await saveQuote(f, true)
    expect(quote.budgetTotal).toBe('11943.36')
    await acceptServiceQuoteManually(quote.id, { acceptedAt: new Date().toISOString(), channel: 'phone', note: 'Confirmado por cliente' }, f.user.id, null)
    await expect(saveForaneoPricing(f.id, { phase: 'quote', pricing }, f.user.id, null)).rejects.toMatchObject({ statusCode: 409 })
    await saveForaneoPricing(f.id, { phase: 'final', pricing: { ...pricing, distanceKm: 710 }, reason: 'Desvío confirmado' }, f.user.id, null)
    const final = await getForaneoClosePricing(f.id)
    expect(final?.chargeSubtotal).toBe('10520.00')
    await prisma.reservation.update({ where: { id: f.id }, data: { status: 'completed', operationalStatus: 'completed', completedAt: new Date() } })
    await expect(completeReservation(f.id, { fare: 10400, tip: 0, tipPercent: 0, paymentMethod: 'credit' }, f.user.id, null)).rejects.toMatchObject({ statusCode: 409 })
    const closed = await completeReservation(f.id, { fare: 10520, tip: 0, tipPercent: 0, paymentMethod: 'credit' }, f.user.id, null)
    expect(Number(closed.service!.total)).toBe(12081.16)
    const note = await issueServiceNote(f.itineraryId, f.user.id, null, { billingScope: 'segment', serviceIds: [closed.service!.id], recipient: { type: 'client', id: f.client.id } })
    expect(note.total).toBe('12081.16')
    const exported = await buildServiceNote(note.id)
    expect(JSON.stringify(exported)).toContain('710 km')
    const invoice = await createInvoice({ documentType: 'invoice', billingScope: 'segment', serviceIds: [closed.service!.id], recipient: { type: 'client', id: f.client.id },
      responsible: { type: 'client', id: f.client.id }, folio: randomUUID(), issuedAt: new Date().toISOString(), dueAt: new Date().toISOString() }, f.user.id, null)
    expect(Number(invoice.amount)).toBe(12081.16)
    expect(await prisma.serviceQuote.findUnique({ where: { id: quote.id }, select: { budgetTotal: true } })).toEqual({ budgetTotal: new Prisma.Decimal('11943.36') })
    await expect(saveForaneoPricing(f.id, { phase: 'final', pricing, reason: 'Cambio tardío' }, f.user.id, null)).rejects.toMatchObject({ statusCode: 409 })
  })
  it('rejects edits for a local segment and incomplete publication', async () => {
    const f = await fixture(true)
    await expect(publishServiceQuote(f.itineraryId, f.user.id, null)).rejects.toMatchObject({ statusCode: 422 })
    await expect(saveForaneoPricing(f.rows[1]!.id, { phase: 'quote', pricing }, f.user.id, null)).rejects.toMatchObject({ statusCode: 422 })
  })
  it.each(['per_segment', 'at_end'] as const)('collects %s using final concepts and survives retries', async mode => {
    const f = await fixture(mode === 'at_end')
    const driver = await prisma.user.create({ data: { name: randomUUID(), email: `${randomUUID()}@example.test`, role: 'driver', passwordHash: 'unusable',
      driver: { create: { name: 'Chofer prueba', license: randomUUID(), modality: 'salary' } } } })
    await prisma.itinerary.update({ where: { id: f.itineraryId }, data: { directCollectionMode: mode } })
    await prisma.reservation.updateMany({ where: { itineraryId: f.itineraryId }, data: { paymentType: 'direct', category: 'foraneo', authorizedPaymentMethod: 'cash', driverId: driver.driverId } })
    if (mode === 'at_end') await saveForaneoPricing(f.rows[1]!.id, { phase: 'quote', pricing }, f.user.id, null)
    const quote = await saveQuote(f, mode === 'per_segment')
    await acceptServiceQuoteManually(quote.id, { channel: 'phone', acceptedAt: new Date().toISOString(), note: 'Aceptado para prueba' }, f.user.id, null)
    await saveForaneoPricing(f.id, { phase: 'final', pricing, reason: 'Gastos confirmados' }, f.user.id, null)
    await prisma.reservation.updateMany({ where: { itineraryId: f.itineraryId }, data: { status: 'completed', operationalStatus: 'completed', completedAt: new Date() } })
    const last = f.rows.at(-1)!
    await prisma.reservation.update({ where: { id: last.id }, data: { status: 'in_progress', operationalStatus: 'finishing' } })
    await registerDriverPayment(driver.id, last.id, { tip: 0, tipPercent: 0, paymentMethod: 'cash' })
    await registerDriverPayment(driver.id, last.id, { tip: 0, tipPercent: 0, paymentMethod: 'cash' })
    const services = await prisma.service.findMany({ where: { reservation: { itineraryId: f.itineraryId } } })
    expect(services).toHaveLength(f.rows.length)
    expect(services.reduce((sum, row) => sum.add(row.total), new Prisma.Decimal(0)).toFixed(2)).toBe(mode === 'per_segment' ? '11943.36' : '23664.00')
    expect(services.every(row => row.paidAt && row.foraneoPricing)).toBe(true)
  })

})
