import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@divoc/db'
import { getInvoiceAccountCosts } from './invoice-account-costs.service'
import { createHistoricalService } from './historical-services.service'
import { historicalPayload } from './historical-services.test-data'

const database = process.env.RUN_DB_INTEGRATION === '1' ? describe : describe.skip
database('linked account costs on isolated PostgreSQL', () => {
  let id: string, emptyId: string, first: string, second: string
  beforeAll(async () => {
    const url = new URL(process.env.DATABASE_URL ?? '')
    if (!['localhost', '127.0.0.1'].includes(url.hostname) || !url.pathname.includes('account_costs_test')) throw new Error('Dedicated local account_costs_test database required')
    const marker = randomUUID()
    const user = await prisma.user.create({ data: { name: marker, email: marker + '@example.test', role: 'ops', passwordHash: 'unusable' } })
    const client = await prisma.client.create({ data: { name: marker, rfc: marker } })
    const driver = await prisma.driver.create({ data: { name: marker, license: marker, modality: 'salary' } })
    const vehicle = await prisma.vehicle.create({ data: { plate: marker, brand: 'Test', model: 'Test', year: 2026, capacity: 4 } })
    const payload = historicalPayload(); payload.clientId = client.id
    payload.segments = Array.from({ length: 4 }, () => ({ ...payload.segments[0]!, vehicleId: vehicle.id, driverId: driver.id }))
    const account = await createHistoricalService(payload, user.id, null); id = account.itineraryId
    first = account.reservations[0]!.id; second = account.reservations[1]!.id
    await prisma.reservation.update({ where: { id: second }, data: { status: 'cancelled' } })
    await prisma.reservation.update({ where: { id: account.reservations[2]!.id }, data: { archivedAt: new Date() } })
    await prisma.reservation.update({ where: { id: account.reservations[3]!.id }, data: { requestDraft: true } })
    const other = await createHistoricalService({ ...payload, idempotencyKey: randomUUID(), segments: [payload.segments[0]!] }, user.id, null)
    emptyId = (await createHistoricalService({ ...payload, idempotencyKey: randomUUID(), segments: [payload.segments[0]!] }, user.id, null)).itineraryId
    const base = { vehicleId: vehicle.id, driverId: driver.id, filledAt: new Date('2025-09-01T18:00:00Z'), liters: '1.01', status: 'complete' as const }
    await prisma.fuelLog.createMany({ data: [
      ...Array.from({ length: 21 }, () => ({ ...base, reservationId: first, cost: '10.01' })),
      { ...base, reservationId: second, cost: '2.02' },
      { ...base, reservationId: account.reservations[2]!.id, cost: '700' },
      { ...base, reservationId: account.reservations[3]!.id, cost: '800' },
      { ...base, reservationId: other.reservations[0]!.id, cost: '600' },
      { ...base, cost: '500' },
    ] })
    // The same log can have both the legacy pointer and performance links.
    await prisma.fuelLog.create({ data: { ...base, cost: '3.03', reservationId: first, services: { create: [{ reservationId: first }, { reservationId: second }] } } })
    await prisma.fuelLog.create({ data: { ...base, cost: '900', reservationId: first, status: 'needs_review', services: { create: [{ reservationId: first }, { reservationId: other.reservations[0]!.id }] } } })
    await prisma.fuelLog.create({ data: { ...base, cost: '901', services: { create: [{ reservationId: second }, { reservationId: account.reservations[2]!.id }] } } })
    await prisma.accountingEntry.create({ data: { type: 'expense', category: 'driver_commission', amount: 6000, description: marker, occurredAt: base.filledAt, driverId: driver.id, vehicleId: vehicle.id } })
    const service = await prisma.service.findUniqueOrThrow({ where: { reservationId: first } })
    await prisma.tipSettlement.create({ data: { serviceId: service.id, amount: 30, settledAt: base.filledAt, recordedById: user.id } })
  }, 30000)
  it('includes only explicit eligible links, preserving decimal totals over all pages', async () => {
    const firstPage = await getInvoiceAccountCosts(id, {})
    const secondPage = await getInvoiceAccountCosts(id, { page: 2 })
    expect(firstPage).toMatchObject({ total: 25, page: 1, limit: 20, summary: { amount: '215.26', currency: 'MXN', totalSegments: 2, linkedSegments: 2, sharedRecords: 2, exclusiveRecords: 23, reviewRecords: 1 } })
    expect(firstPage.data).toHaveLength(20); expect(secondPage.data).toHaveLength(5)
    expect(secondPage.summary).toEqual(firstPage.summary)
    const all = [...firstPage.data, ...secondPage.data]
    expect(new Set(all.map(row => row.id)).size).toBe(25)
    expect(new Set(all.flatMap(row => row.segments.map(s => s.id)))).toEqual(new Set([first, second]))
    expect(all.flatMap(row => row.segments).find(s => s.id === second)?.status).toBe('cancelled')
    expect(all.find(row => row.amount === '3.03')).toMatchObject({ shared: false, segments: expect.arrayContaining([{ id: first, folio: expect.any(String), status: 'completed' }, { id: second, folio: expect.any(String), status: 'cancelled' }]) })
    expect(all.filter(row => row.shared)).toHaveLength(2)
  })
  it('reports missing attribution without borrowing costs from the same vehicle or driver', async () => {
    expect(await getInvoiceAccountCosts(emptyId, {})).toMatchObject({ data: [], total: 0, summary: { amount: '0.00', totalSegments: 1, linkedSegments: 0 } })
  })
  it('keeps totals on an empty out-of-range page and does not create financial movements', async () => {
    const counts = () => Promise.all([prisma.fuelLog.count(), prisma.payment.count(), prisma.accountingEntry.count(), prisma.tipSettlement.count()])
    const before = await counts()
    expect(await getInvoiceAccountCosts(id, { page: 9 })).toMatchObject({ total: 25, data: [], summary: { amount: '215.26' } })
    expect(await counts()).toEqual(before)
  })
  it('rejects a missing or ineligible account', async () => {
    await expect(getInvoiceAccountCosts(randomUUID(), {})).rejects.toMatchObject({ statusCode: 404 })
    const draft = await prisma.itinerary.create({ data: { folio: randomUUID() } })
    await expect(getInvoiceAccountCosts(draft.id, {})).rejects.toMatchObject({ statusCode: 404 })
  })
  it('keeps full totals and coverage across the 200-record scan boundary', async () => {
    const vehicleId = (await prisma.fuelLog.findFirstOrThrow({ where: { reservationId: first } })).vehicleId
    const reservationId = (await prisma.reservation.findFirstOrThrow({ where: { itineraryId: emptyId } })).id
    await prisma.fuelLog.createMany({ data: Array.from({ length: 201 }, () => ({ vehicleId, reservationId, cost: '1.01', liters: 1, filledAt: new Date() })) })
    const result = await getInvoiceAccountCosts(emptyId, { page: 11 })
    expect(result).toMatchObject({ total: 201, summary: { amount: '203.01', linkedSegments: 1, totalSegments: 1, reviewRecords: 201, sharedRecords: 0 } })
    expect(result.data).toHaveLength(1)
    expect(result.data[0]?.needsReview).toBe(true)
  })
})
