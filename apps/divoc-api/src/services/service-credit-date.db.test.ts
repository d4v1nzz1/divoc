import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@divoc/db'
import { businessDateKey, businessDayRange } from '@divoc/shared-types'
import { completeReservation, createReservationsBulk } from './reservations.service'
import { createInvoice, updateInvoice } from './invoices.service'
import { listSegmentBillingAvailability } from './passenger-billing.service'
import { closeServiceInvoice, previewServiceInvoice } from './service-invoice.service'

const database = process.env.RUN_CREDIT_DATES_DB === '1' ? describe : describe.skip
const actual = new Date('2026-10-03T18:00:00Z')
async function fixture(completedAt: Date | null = actual) {
  const marker = 'credit-date-' + randomUUID()
  const user = await prisma.user.create({ data: { name: marker, email: marker + '@example.test', role: 'ops', passwordHash: 'unusable' } })
  const client = await prisma.client.create({ data: { name: marker, rfc: randomUUID().slice(0, 13), creditDays: 30 } })
  const rows = await createReservationsBulk({ passengers: [{ key: 'p', name: 'Pasajero' }], reservations: [{
    passengerName: 'Pasajero', pickup: 'Origen', dropoff: 'Destino', scheduledAt: '2026-09-30T18:00:00Z',
    passengers: 1, luggage: 0, channel: 'phone', paymentType: 'cxc', isMultiDay: false, budgetAmount: 1000,
    passengerKeys: ['p'], category: 'local', clientId: client.id,
  }] }, user.id, null)
  const row = await prisma.reservation.update({ where: { id: rows[0]!.id }, data: { status: 'completed', operationalStatus: 'completed', completedAt } })
  return { user, client, row }
}
async function close(f: Awaited<ReturnType<typeof fixture>>) {
  await completeReservation(f.row.id, { fare: 1000, tip: 0, tipPercent: 0, paymentMethod: 'credit' }, f.user.id, null)
  return prisma.service.findUniqueOrThrow({ where: { reservationId: f.row.id } })
}
function invoiceInput(f: Awaited<ReturnType<typeof fixture>>, serviceId: string, dueAt = businessDayRange('2026-11-02').to.toISOString()) {
  return { billingScope: 'segment' as const, serviceIds: [serviceId], clientId: f.client.id,
    recipient: { type: 'client' as const, id: f.client.id }, responsible: { type: 'client' as const, id: f.client.id },
    issuedAt: '2026-11-10T18:00:00Z', dueAt,
  }
}
database('D06 with isolated PostgreSQL', () => {
  beforeAll(() => {
    const url = new URL(process.env.DATABASE_URL ?? '')
    if (url.hostname !== '127.0.0.1' || url.port !== '5550' || url.pathname !== '/credit_dates_test') throw new Error('Dedicated credit_dates_test database required')
  })
  it('closes from actual completion, freezes credit days, and exposes the stored deadline for invoicing', async () => {
    const f = await fixture(); const service = await close(f)
    expect(businessDateKey(service.scheduledCollectionAt!)).toBe('2026-11-02')
    expect((await listSegmentBillingAvailability(f.client.id))[0]?.scheduledCollectionAt).toBe(service.scheduledCollectionAt!.toISOString())
    const event = await prisma.reservationEvent.findFirstOrThrow({ where: { reservationId: f.row.id, type: 'financial_closed' } })
    expect(event.metadata).toMatchObject({ creditTermsAtClose: { version: 'service-credit-date.v1', completedAt: actual.toISOString(), creditDays: 30 } })
    await prisma.client.update({ where: { id: f.client.id }, data: { creditDays: 60 } })
    const invoice = await createInvoice(invoiceInput(f, service.id), f.user.id, null)
    expect(invoice.dueAt).toEqual(service.scheduledCollectionAt)
    expect((await prisma.service.findUniqueOrThrow({ where: { id: service.id } })).scheduledCollectionAt).toEqual(service.scheduledCollectionAt)
  }, 30000)
  it('rejects missing realization without a service or financial audit', async () => {
    const f = await fixture(null)
    await expect(close(f)).rejects.toMatchObject({ statusCode: 422 })
    expect(await prisma.service.count({ where: { reservationId: f.row.id } })).toBe(0)
    expect(await prisma.reservationEvent.count({ where: { reservationId: f.row.id, type: 'financial_closed' } })).toBe(0)
  }, 30000)
  it('previews missing evidence as a block, then closes INVOICE from completion and rejects a stale term preview', async () => {
    const f = await fixture(null)
    const r = f.row
    await prisma.serviceQuote.create({ data: {
      itineraryId: r.itineraryId, clientId: f.client.id, folio: 'COT-' + randomUUID(), version: 1, status: 'accepted', budgetTotal: 1160,
      snapshot: {}, schemaVersion: 1, templateVersion: 'test', validUntil: new Date('2030-01-01'), acceptedAt: actual, publishedById: f.user.id,
      lines: { create: [{ reservationId: r.id, reservationFolio: r.folio, sequence: 1, scheduledAt: r.scheduledAt, passengerName: r.passengerName,
        pickup: r.pickup, dropoff: r.dropoff, passengers: 1, terminalStatus: 'confirmed', budgetAmount: 1000 }] },
    } })
    const input = { mode: 'partial' as const, throughReservationId: r.id, tipPercent: 0 as const }
    expect((await previewServiceInvoice(r.itineraryId, input)).blocks.join(' ')).toContain('evidencia')
    await prisma.reservation.update({ where: { id: r.id }, data: { completedAt: actual } })
    const preview = await previewServiceInvoice(r.itineraryId, input)
    expect(preview.blocks).toEqual([])
    await prisma.client.update({ where: { id: f.client.id }, data: { creditDays: 31 } })
    await expect(closeServiceInvoice(r.itineraryId, { ...input, reason: 'Cierre confirmado por operaciones', expectedVersion: preview.version, requestId: randomUUID(), confirmDirectPayment: false }, f.user.id, null)).rejects.toMatchObject({ statusCode: 409 })
    const refreshed = await previewServiceInvoice(r.itineraryId, input)
    await closeServiceInvoice(r.itineraryId, { ...input, reason: 'Cierre confirmado por operaciones', expectedVersion: refreshed.version, requestId: randomUUID(), confirmDirectPayment: false }, f.user.id, null)
    expect(businessDateKey((await prisma.service.findUniqueOrThrow({ where: { reservationId: r.id } })).scheduledCollectionAt!)).toBe('2026-11-03')
  }, 30000)
  it('preserves an earlier explicit service deadline and records an agreed document exception without moving CxC', async () => {
    const f = await fixture(); const service = await close(f)
    const agreed = new Date('2026-10-20T17:30:00Z')
    await prisma.service.update({ where: { id: service.id }, data: { scheduledCollectionAt: agreed } })
    await expect(createInvoice(invoiceInput(f, service.id), f.user.id, null)).rejects.toMatchObject({ statusCode: 422 })
    const invoice = await createInvoice({ ...invoiceInput(f, service.id), dueDateReason: 'Cliente confirma fecha del documento' }, f.user.id, null)
    expect((await prisma.service.findUniqueOrThrow({ where: { id: service.id } })).scheduledCollectionAt).toEqual(agreed)
    const audit = await prisma.auditLog.findFirstOrThrow({ where: { resource: 'invoice', resourceId: invoice.id, action: 'CREATE' } })
    expect(audit.payload).toMatchObject({ creditTerms: { basis: 'document_agreement', serviceDates: [{ serviceId: service.id, dueAt: agreed.toISOString() }] } })
  }, 30000)
  it('requires a reason for an invoice date correction and audits old/new atomically; emitting later preserves it', async () => {
    const f = await fixture(); const service = await close(f)
    const invoice = await createInvoice(invoiceInput(f, service.id), f.user.id, null)
    const dueAt = businessDayRange('2026-11-15').to.toISOString()
    await expect(updateInvoice(invoice.id, { dueAt }, f.user.id, null)).rejects.toMatchObject({ statusCode: 422 })
    await updateInvoice(invoice.id, { dueAt, dueDateReason: 'Acuerdo de prórroga documentado' }, f.user.id, null)
    const emitted = await updateInvoice(invoice.id, { uuid: randomUUID(), status: 'emitted' }, f.user.id, null)
    expect(emitted.dueAt?.toISOString()).toBe(dueAt)
    const changes = await prisma.auditLog.findMany({ where: { resourceId: invoice.id, payload: { path: ['dueDateChange', 'dueAt'], equals: dueAt } } })
    expect(changes).toHaveLength(1)
    expect(changes[0]!.payload).toMatchObject({ dueDateChange: { previous: service.scheduledCollectionAt!.toISOString(), dueAt, reason: 'Acuerdo de prórroga documentado' } })
  }, 30000)
})
