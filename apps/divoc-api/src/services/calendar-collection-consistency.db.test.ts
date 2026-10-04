import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, it } from 'vitest'
import { prisma, Prisma } from '@divoc/db'
import { historicalPayload } from './historical-services.test-data'
import { createHistoricalService } from './historical-services.service'
import { getInvoiceAccount, listInvoiceAccounts } from './invoice-accounts.service'
import { previewServiceInvoice } from './service-invoice.service'
import { getScheduledCollections } from './dashboard-today.service'
import { getDashboardCalendar } from './dashboard-calendar.service'
import { createInvoice, recordInvoicePayment, updateInvoice } from './invoices.service'
import { previewInvoicePaymentAllocation } from './invoice-payment-allocation.service'

const database = process.env.RUN_DB_INTEGRATION === '1' ? describe : describe.skip
const range = { from: '2025-09-01', to: '2025-09-30' }
const from = new Date('2025-09-01T00:00:00Z'), to = new Date('2025-10-01T00:00:00Z')
const sum = (values: string[]) => values.reduce((n, value) => n.add(value), new Prisma.Decimal(0)).toFixed(2)

async function fixture(fare = 1000, paid = 0, existing?: { user: { id: string }; client: { id: string } }) {
  const marker = randomUUID()
  const user = existing?.user ?? await prisma.user.create({ data: { name: marker, email: marker + '@example.test', role: 'ops', passwordHash: 'unusable' } })
  const client = existing?.client ?? await prisma.client.create({ data: { name: marker, rfc: marker } })
  const driver = await prisma.driver.create({ data: { name: marker, license: marker, modality: 'salary' } })
  const vehicle = await prisma.vehicle.create({ data: { plate: marker, brand: 'Test', model: 'Test', year: 2026, capacity: 4 } })
  const data = historicalPayload(); data.clientId = client.id
  Object.assign(data.segments[0]!, { driverId: driver.id, vehicleId: vehicle.id, fare })
  if (paid) data.segments[0]!.payments = [{ kind: 'settlement', amount: paid, method: 'transfer', receivedAt: '2025-09-02T18:00:00Z' }]
  const result = await createHistoricalService(data, user.id, null)
  const service = await prisma.service.findUniqueOrThrow({ where: { reservationId: result.reservations[0]!.id }, include: { passengerAllocations: { include: { charges: { include: { paymentApplications: true } } } } } })
  return { user, client, result, service, data }
}
type Fixture = Awaited<ReturnType<typeof fixture>>
async function invoice(f: Fixture, serviceIds?: string[], allocationIds?: string[]) {
  return createInvoice({ billingScope: allocationIds ? 'passenger' : 'segment', serviceIds, allocationIds, documentType: 'invoice',
    recipient: { type: 'client', id: f.client.id }, responsible: { type: 'client', id: f.client.id },
    issuedAt: '2025-09-20T18:00:00Z', dueAt: f.service.scheduledCollectionAt?.toISOString() }, f.user.id, null)
}
async function pay(f: Fixture, id: string, amount: number) {
  const review = await previewInvoicePaymentAllocation(id, { amount })
  await recordInvoicePayment(id, { idempotencyKey: randomUUID(), amount, method: 'transfer', receivedAt: '2025-09-21T18:00:00Z',
    allocationReview: { previewHash: review.previewHash, allocations: review.lines.map(line => ({ passengerChargeId: line.passengerChargeId, amount: Number(line.amount) })) } }, f.user.id, null)
}
async function check(fixtures: Fixture[], ids: string[], expected: string, unbilled: string) {
  const accounts = await Promise.all(fixtures.map(f => getInvoiceAccount(f.result.itineraryId, true)))
  const previews = await Promise.all(fixtures.map(f => previewServiceInvoice(f.result.itineraryId, { mode: 'partial', tipPercent: 0 })))
  const rows = (await listInvoiceAccounts({ clientId: fixtures[0]!.client.id })).data.filter(row => fixtures.some(f => f.result.itineraryId === row.id))
  const scheduled = (await getScheduledCollections(from, to)).filter(row => fixtures.some(f => row.serviceId === f.service.id))
  const calendar = await getDashboardCalendar(range)
  const events = calendar.events.filter(event => (event.kind === 'invoice_due' && ids.includes(event.entityId)) || (event.kind === 'cxc_collection' && fixtures.some(f => f.service.id === event.entityId)))
  expect(sum(rows.map(row => row.outstanding))).toBe(expected)
  expect(sum(previews.map(row => row.totals.outstanding))).toBe(expected)
  expect(sum(events.map(event => event.amount!))).toBe(expected)
  expect(sum(accounts.flatMap(account => account.unbilledCollections.map(row => row.total)))).toBe(unbilled)
  expect(sum(scheduled.map(row => row.total))).toBe(unbilled)
  expect(events.every(event => event.currency === 'MXN' && event.status === 'overdue')).toBe(true)
  for (const f of fixtures) expect((await prisma.service.findUniqueOrThrow({ where: { id: f.service.id } })).scheduledCollectionAt).toEqual(f.service.scheduledCollectionAt)
  return events
}

database('B5.2 collection consistency on isolated PostgreSQL', () => {
  beforeAll(() => {
    const url = new URL(process.env.DATABASE_URL ?? '')
    if (url.hostname !== '127.0.0.1' || url.port !== '5556' || url.pathname !== '/calendar_consistency_historical_test') throw new Error('Dedicated calendar consistency database required')
  })
  it('reconciles later invoicing, reviewed partial payment, cancellation, replacement and full settlement without resetting dates', async () => {
    const f = await fixture(1000, 290)
    const allocation = f.service.passengerAllocations.find(a => a.charges.some(c => c.paymentApplications.length))!
    await check([f], [], '870.00', '870.00')
    const first = await invoice(f, undefined, [allocation.id])
    await check([f], [first.id], '870.00', '870.00')
    await updateInvoice(first.id, { uuid: randomUUID(), status: 'emitted' }, f.user.id, null)
    await check([f], [first.id], '870.00', '580.00')
    await pay(f, first.id, 145)
    await check([f], [first.id], '725.00', '580.00')
    await updateInvoice(first.id, { status: 'cancelled' }, f.user.id, null)
    await check([f], [first.id], '725.00', '725.00')
    const receipt = await prisma.payment.findFirstOrThrow({ where: { invoiceId: first.id }, include: { applications: true } })
    const replacement = await invoice(f, [f.service.id])
    expect(replacement.amountPaid.toFixed(2)).toBe('435.00')
    expect(await prisma.payment.findUnique({ where: { id: receipt.id }, include: { applications: true } })).toEqual(receipt)
    await updateInvoice(replacement.id, { uuid: randomUUID(), status: 'emitted' }, f.user.id, null)
    await check([f], [first.id, replacement.id], '725.00', '0.00')
    await pay(f, replacement.id, 725)
    expect(await check([f], [first.id, replacement.id], '0.00', '0.00')).toEqual([])
  }, 30000)

  it('counts one shared invoice and preserves explicit allocations when cancellation returns balances to two accounts', async () => {
    const a = await fixture(100), b = await fixture(200, 0, a)
    const shared = await invoice(a, [a.service.id, b.service.id])
    await updateInvoice(shared.id, { uuid: randomUUID(), status: 'emitted' }, a.user.id, null)
    expect(await check([a, b], [shared.id], '348.00', '0.00')).toHaveLength(1)
    await pay(a, shared.id, 87)
    expect(await check([a, b], [shared.id], '261.00', '0.00')).toHaveLength(1)
    const before = await prisma.paymentApplication.findMany({ where: { invoiceId: shared.id }, orderBy: { id: 'asc' } })
    await updateInvoice(shared.id, { status: 'cancelled' }, a.user.id, null)
    const events = await check([a, b], [shared.id], '261.00', '261.00')
    expect(events.map(e => e.amount).sort()).toEqual(['174.00', '87.00'])
    expect(await prisma.paymentApplication.findMany({ where: { invoiceId: shared.id }, orderBy: { id: 'asc' } })).toEqual(before)
  }, 30000)

  it('keeps undated debt in Account and requires an explicit date before invoicing', async () => {
    const f = await fixture(100)
    await prisma.service.update({ where: { id: f.service.id }, data: { scheduledCollectionAt: null } })
    f.service.scheduledCollectionAt = null
    const account = await getInvoiceAccount(f.result.itineraryId, true)
    expect(account.unbilledCollections).toMatchObject([{ total: '116.00', scheduledCollectionAt: null, collectionStatus: 'undated' }])
    expect((await getScheduledCollections(from, to)).some(row => row.serviceId === f.service.id)).toBe(false)
    // An operational schedule cannot substitute for the absent collection date.
    await expect(invoice(f, [f.service.id])).rejects.toThrow('Defina la fecha')
    expect((await getInvoiceAccount(f.result.itineraryId, true)).invoices).toEqual([])
    expect((await getDashboardCalendar(range)).events.some(event => event.entityId === f.service.id)).toBe(false)
    expect((await prisma.service.findUniqueOrThrow({ where: { id: f.service.id } })).scheduledCollectionAt).toBeNull()
    expect((await listInvoiceAccounts({ clientId: f.client.id })).data[0]!.outstanding).toBe('116.00')
  }, 30000)
})
