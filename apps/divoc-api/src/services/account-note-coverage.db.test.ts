import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@divoc/db'
import { createHistoricalService } from './historical-services.service'
import { historicalPayload } from './historical-services.test-data'
import { issueServiceNote, cancelServiceNote } from './service-notes.service'
import { createInvoice, updateInvoice } from './invoices.service'
import { getInvoiceAccount } from './invoice-accounts.service'

const database = process.env.RUN_DB_INTEGRATION === '1' ? describe : describe.skip
database('note documentary links on isolated PostgreSQL', () => {
  beforeAll(() => {
    const url = new URL(process.env.DATABASE_URL ?? '')
    if (!['localhost', '127.0.0.1'].includes(url.hostname) || !url.pathname.includes('account_notes_test')) throw new Error('Dedicated local account_notes_test database required')
  })
  it('retains note snapshots and partial charge evidence across draft and cancelled invoices without receipts', async () => {
    const marker = randomUUID()
    const user = await prisma.user.create({ data: { name: marker, email: marker + '@example.test', role: 'ops', passwordHash: 'unusable' } })
    const client = await prisma.client.create({ data: { name: 'Original recipient', rfc: marker } })
    const driver = await prisma.driver.create({ data: { name: marker, license: marker, modality: 'salary' } })
    const vehicle = await prisma.vehicle.create({ data: { plate: marker, brand: 'Test', model: 'Test', year: 2026, capacity: 4 } })
    const payload = historicalPayload(); payload.clientId = client.id
    payload.segments[0]!.driverId = driver.id; payload.segments[0]!.vehicleId = vehicle.id
    const result = await createHistoricalService(payload, user.id, null)
    const service = await prisma.service.findUniqueOrThrow({ where: { reservationId: result.reservations[0]!.id }, include: { passengerAllocations: true } })
    const note = await issueServiceNote(result.itineraryId, user.id, null, { billingScope: 'segment', serviceIds: [service.id], recipient: { type: 'client', id: client.id } })
    expect(note.lines).toHaveLength(2)
    expect(note.lines.every(line => !!line.passengerChargeId)).toBe(true)
    await prisma.client.update({ where: { id: client.id }, data: { name: 'Current name differs' } })
    const invoice = await createInvoice({ billingScope: 'passenger', allocationIds: [service.passengerAllocations[0]!.id], documentType: 'invoice',
      recipient: { type: 'client', id: client.id }, responsible: { type: 'client', id: client.id }, issuedAt: payload.segments[0]!.completedAt,
      dueAt: payload.segments[0]!.dueAt }, user.id, null)
    const account = await getInvoiceAccount(result.itineraryId, true)
    expect(account.itinerary.notes[0]).toMatchObject({ id: note.id, invoiceId: null, total: '116.00', recipient: { name: 'Original recipient' } })
    const ids = account.invoices[0]!.coverage.passengerChargeIds!
    expect(ids).toHaveLength(1)
    expect(note.lines.some(line => line.passengerChargeId === ids[0])).toBe(true)
    expect(account.invoices[0]!.status).toBe('draft')
    expect((await getInvoiceAccount(result.itineraryId, false)).invoices).toEqual([])
    await updateInvoice(invoice.id, { status: 'cancelled' }, user.id, null)
    await cancelServiceNote(note.id, 'Cancellation for documentary test', user.id, null)
    const cancelled = await getInvoiceAccount(result.itineraryId, true)
    expect(cancelled.itinerary.notes[0]).toMatchObject({ status: 'cancelled', total: '116.00', recipient: { name: 'Original recipient' } })
    expect(cancelled.invoices[0]).toMatchObject({ status: 'cancelled', coverage: { passengerChargeIds: ids } })
    expect(await prisma.payment.count({ where: { serviceId: service.id } })).toBe(0)
    expect(await prisma.service.findUnique({ where: { id: service.id }, select: { total: true, paidAt: true } })).toMatchObject({ total: service.total, paidAt: null })
  }, 30000)
})
