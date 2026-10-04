import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { prisma, PrismaClient, type Prisma } from '@divoc/db'
import { historicalPayload } from './historical-services.test-data'
import { createHistoricalService } from './historical-services.service'
import { issueServiceNote } from './service-notes.service'
import { createInvoice } from './invoices.service'
import { getInvoiceAccount, getInvoiceAccountAccess } from './invoice-accounts.service'

const database = process.env.RUN_DB_INTEGRATION === '1' ? describe : describe.skip
async function fixture() {
  const marker = randomUUID()
  const user = await prisma.user.create({ data: { name: marker, email: marker + '@example.test', role: 'ops', passwordHash: 'unusable' } })
  const group = await prisma.rateGroup.create({ data: { name: marker } })
  const client = await prisma.client.create({ data: { name: marker, rfc: marker, rateGroupId: group.id } })
  const driver = await prisma.driver.create({ data: { name: marker, license: marker, modality: 'salary' } })
  const vehicle = await prisma.vehicle.create({ data: { plate: marker, brand: 'Test', model: 'Test', year: 2026, capacity: 4 } })
  const payload = historicalPayload(); payload.clientId = client.id
  payload.segments[0]!.driverId = driver.id; payload.segments[0]!.vehicleId = vehicle.id
  const result = await createHistoricalService(payload, user.id, null)
  const service = await prisma.service.findUniqueOrThrow({ where: { reservationId: result.reservations[0]!.id } })
  const note = await issueServiceNote(result.itineraryId, user.id, null, { billingScope: 'segment', serviceIds: [service.id], recipient: { type: 'client', id: client.id } })
  const invoice = await createInvoice({ billingScope: 'segment', serviceIds: [service.id], documentType: 'invoice',
    recipient: { type: 'client', id: client.id }, responsible: { type: 'client', id: client.id },
    issuedAt: payload.segments[0]!.completedAt, dueAt: payload.segments[0]!.dueAt }, user.id, null)
  const open = await prisma.reservation.create({ data: { folio: 'OPEN-' + marker, itineraryId: result.itineraryId, itinerarySequence: 2,
    clientId: client.id, vehicleId: vehicle.id, passengerName: 'Pending passenger', pickup: 'Origin', dropoff: 'Destination',
    scheduledAt: new Date('2026-10-15T18:00:00Z'), category: 'local', channel: 'phone', paymentType: 'cxc', budgetAmount: 100 } })
  const rate = await prisma.tariffRate.create({ data: { rateGroupId: group.id, vehicleClass: 'suv', serviceType: 'waiting_hour', amount: 10 } })
  await prisma.reservationEvent.create({ data: { reservationId: open.id, type: 'waiting_time_registered', source: 'system' } })
  const request = await prisma.paymentRequest.create({ data: { folio: 'ANT-' + marker, reservationId: open.id, version: 1,
    clientId: client.id, percentage: 100, baseAmount: 116, requiredAmount: 116, dueAt: new Date('2026-10-15T18:00:00Z'), createdById: user.id } })
  const quoteData = { itineraryId: result.itineraryId, clientId: client.id, snapshot: {}, schemaVersion: 2, templateVersion: 'test',
    validUntil: new Date('2026-11-01T18:00:00Z'), publishedById: user.id, designFingerprint: '0'.repeat(64) }
  await prisma.serviceQuote.create({ data: { ...quoteData, folio: 'COT-' + marker, version: 1, budgetTotal: 116 } })
  return { marker, user, result, note, invoice, open, rate, request, quoteData }
}

database('Account detail snapshot on isolated PostgreSQL', () => {
  beforeAll(() => {
    const url = new URL(process.env.DATABASE_URL ?? '')
    if (url.hostname !== '127.0.0.1' || url.port !== '5556' || url.pathname !== '/account_snapshot_historical_test') throw new Error('Dedicated account snapshot database required')
  })

  it('offers access only with accepted-quote or active financial-close evidence', async () => {
    const f = await fixture(), id = f.result.itineraryId
    expect(await getInvoiceAccountAccess(id)).toEqual({ accountId: id })
    const closedId = f.result.reservations[0]!.id
    await prisma.reservation.update({ where: { id: closedId }, data: { archivedAt: new Date() } })
    expect(await getInvoiceAccountAccess(id)).toEqual({ accountId: null })
    await prisma.reservation.update({ where: { id: closedId }, data: { archivedAt: null, requestDraft: true } })
    expect(await getInvoiceAccountAccess(id)).toEqual({ accountId: null })
    const quote = await prisma.serviceQuote.findFirstOrThrow({ where: { itineraryId: id } })
    await prisma.serviceQuote.update({ where: { id: quote.id }, data: { status: 'accepted', acceptedAt: new Date() } })
    // Acceptance remains evidence even when a later quote is merely published.
    await prisma.serviceQuote.create({ data: { ...f.quoteData, folio: 'LATER-' + f.marker, version: 2, budgetTotal: 232 } })
    expect(await getInvoiceAccountAccess(id)).toEqual({ accountId: id })
    const destination = await prisma.itinerary.create({ data: { folio: 'DEST-' + f.marker } })
    await prisma.itinerary.update({ where: { id }, data: { mergedIntoId: destination.id } })
    expect(await getInvoiceAccountAccess(id)).toEqual({ accountId: null })
    expect(await getInvoiceAccountAccess(destination.id)).toEqual({ accountId: null })
    expect(await getInvoiceAccountAccess(randomUUID())).toEqual({ accountId: null })
  })

  it.each([true, false])('keeps all detail readers on the same snapshot with fiscal access %s', async fiscal => {
    const f = await fixture(), id = f.result.itineraryId
    const baseline = await getInvoiceAccount(id, fiscal)
    expect(baseline.itinerary.segments.find(s => s.id === f.open.id)?.waitingCost).toBe('10')
    const writer = new PrismaClient()
    let arrived!: () => void, release!: () => void
    const established = new Promise<void>(resolve => { arrived = resolve })
    const resume = new Promise<void>(resolve => { release = resolve })
    const original = prisma.$transaction.bind(prisma)
    // Pause after a real database read establishes the PostgreSQL snapshot.
    const transaction = vi.spyOn(prisma, '$transaction').mockImplementation((async (callback: (tx: Prisma.TransactionClient) => Promise<unknown>, options: object) =>
      original(async tx => callback(new Proxy(tx, { get(target, property) {
        if (property !== 'itinerary') return Reflect.get(target, property)
        return new Proxy(target.itinerary, { get(model, method) {
          if (method !== 'findFirst') return Reflect.get(model, method)
          return async (args: Parameters<typeof model.findFirst>[0]) => {
            const result = await model.findFirst(args); arrived(); await resume; return result
          }
        } })
      } })), options)) as typeof prisma.$transaction)
    const delegates = ['itinerary', 'reservation', 'itineraryPassenger', 'reservationEvent', 'serviceNote', 'passengerServiceAllocation',
      'serviceQuote', 'quoteTermsTemplate', 'mergeOperation', 'paymentRequest', 'invoice', 'service', 'tariffRate', 'passengerCharge', 'payment'] as const
    // The second connection is the writer. Any reader accidentally using the
    // global client could escape the snapshot and is captured here.
    const escaped: string[] = []
    const restoreDelegates: Array<() => void> = []
    for (const model of delegates) for (const method of ['findFirst', 'findUnique', 'findMany', 'count']) {
      const delegate = prisma[model] as any
      const originalQuery = delegate[method]
      delegate[method] = (...args: unknown[]) => { escaped.push(model + '.' + method); return originalQuery(...args) }
      restoreDelegates.push(() => { delegate[method] = originalQuery })
    }
    const pending = getInvoiceAccount(id, fiscal)
    try {
      await established
      await writer.$transaction(async tx => {
        await tx.invoice.update({ where: { id: f.invoice.id }, data: { status: 'emitted', uuid: randomUUID() } })
        await tx.serviceNote.update({ where: { id: f.note.id }, data: { status: 'cancelled', cancelledAt: new Date(), cancellationReason: 'Concurrent fixture update' } })
        await tx.itinerary.update({ where: { id }, data: { customerName: 'Updated customer' } })
        await tx.itineraryPassenger.updateMany({ where: { itineraryId: id }, data: { name: 'Updated passenger' } })
        await tx.passengerServiceAllocation.updateMany({ where: { service: { reservation: { itineraryId: id } } }, data: { passengerName: 'Updated allocation' } })
        await tx.tariffRate.update({ where: { id: f.rate.id }, data: { amount: 20 } })
        await tx.reservationEvent.create({ data: { reservationId: f.open.id, type: 'waiting_time_registered', source: 'system', reason: 'Concurrent mark' } })
        await tx.payment.create({ data: { paymentRequestId: f.request.id, kind: 'advance', amount: 50, method: 'transfer', receivedAt: new Date(), recordedById: f.user.id } })
        await tx.paymentRequest.update({ where: { id: f.request.id }, data: { status: 'partially_paid' } })
        await tx.serviceQuote.create({ data: { ...f.quoteData, folio: 'COT-NEXT-' + f.marker, version: 2, budgetTotal: 232 } })
      })
      release()
      expect(await pending).toEqual(baseline)
      expect(escaped).toEqual([])
      expect(transaction).toHaveBeenCalledWith(expect.any(Function), { isolationLevel: 'RepeatableRead', timeout: 30000 })
    } finally {
      release(); await pending.catch(() => undefined); transaction.mockRestore(); restoreDelegates.forEach(restore => restore()); await writer.$disconnect()
    }
    const after = await getInvoiceAccount(id, fiscal)
    expect(after.itinerary.notes[0]).toMatchObject({ status: 'cancelled' })
    expect(after.itinerary.quote).toMatchObject({ version: 2, budgetTotal: '232.00' })
    expect(after.itinerary.passengerManifest.every(p => p.name === 'Updated passenger')).toBe(true)
    expect(after.itinerary.billingAllocations.every(a => a.passengerName === 'Updated allocation')).toBe(true)
    expect(after.itinerary.segments.find(s => s.id === f.open.id)?.waitingCost).toBe('40')
    expect(after.paymentRequests[0]).toMatchObject({ paidAmount: '50.00', unappliedAmount: '50.00', status: 'partially_paid' })
    expect(after.history).toHaveLength(baseline.history.length + 1)
    expect(after.unbilledCollections).toEqual([])
    expect(after.overview?.totals.unappliedAdvances).toBe('50.00')
    expect(baseline.overview?.totals.unappliedAdvances).toBe('0.00')
    if (fiscal) expect(after.invoices[0]).toMatchObject({ status: 'emitted' })
    else expect(after.invoices).toEqual([])
  }, 30000)

  it('returns 404 for an ineligible account and releases its transaction', async () => {
    await expect(getInvoiceAccount(randomUUID(), true)).rejects.toMatchObject({ statusCode: 404 })
    expect(await prisma.itinerary.count()).toBeGreaterThan(0)
  })
})
