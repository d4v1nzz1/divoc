import { randomUUID } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@divoc/db'
import { createReservationsBulk, getReservation } from './reservations.service'
import { previewServiceInvoice, closeServiceInvoice } from './service-invoice.service'
import { getItinerary } from './itineraries.service'
import type { PaymentType, ServiceInvoicePreviewInput } from '@divoc/shared-types'

const database = process.env.RUN_DB_INTEGRATION === '1' ? describe : describe.skip
async function fixture(paymentType: PaymentType = 'cxc', discounted = false) {
  const marker = 'invoice-' + randomUUID()
  const user = await prisma.user.create({ data: { name: marker, email: marker + '@example.test', role: 'ops', passwordHash: 'unusable' } })
  const rates = await prisma.rateGroup.create({ data: { name: marker, rates: { create: { vehicleClass: 'sedan', serviceType: 'waiting_hour', amount: 25 } } } })
  const customer = await prisma.client.create({ data: { name: marker, rfc: randomUUID().replaceAll('-', '').slice(0, 13).toUpperCase(), rateGroupId: rates.id, creditDays: 30 } })
  const vehicle = await prisma.vehicle.create({ data: { plate: marker, brand: 'Test', model: 'Test', year: 2026, capacity: 3 } })
  const rows = await createReservationsBulk({
    directCollectionMode: paymentType === 'direct' ? 'at_end' : 'per_segment', rateGroupId: rates.id,
    passengers: [{ key: 'p', name: 'Pasajero de prueba' }],
    reservations: [1, 2, 3, 4, 5, 6].map(n => ({
      passengerName: 'Pasajero de prueba', pickup: 'Origen de prueba', dropoff: 'Destino de prueba',
      scheduledAt: '2030-01-' + (10 + n) + 'T18:00:00.000Z', passengers: 1, luggage: 0, channel: 'phone',
      paymentType, isMultiDay: false, budgetAmount: 100, passengerKeys: ['p'], category: 'local', clientId: customer.id,
    })),
  }, user.id, null)
  const itineraryId = rows[0]!.itinerary.id
  await prisma.itinerary.update({ where: { id: itineraryId }, data: { designStatus: 'confirmed' } })
  for (const [i, row] of rows.entries()) {
    await prisma.reservation.update({ where: { id: row.id }, data: {
      status: i < 3 ? 'completed' : 'confirmed', operationalStatus: i < 3 ? 'completed' : null,
      vehicleId: vehicle.id, contractTypeSnapshot: 'without_service', vatRateSnapshot: 'standard_16',
    } })
    // Unused legs also contain marks: none may enter the financial cut.
    await prisma.reservationEvent.createMany({ data: Array.from({ length: i + 1 }, () => ({
      reservationId: row.id, type: 'waiting_time_registered' as const, source: 'system' as const,
    })) })
  }
  const quote = await prisma.serviceQuote.create({ data: {
    itineraryId, clientId: customer.id, folio: marker, version: 1, status: 'accepted', budgetTotal: 696,
    snapshot: discounted ? { totals: { financialBreakdown: { discount: { amount: '50.00' } } } } : {},
    schemaVersion: 1, templateVersion: 'test', validUntil: new Date('2030-02-01'),
    acceptedAt: new Date(), publishedById: user.id,
    lines: { create: rows.map((row, i) => ({
      reservationId: row.id, reservationFolio: row.folio, sequence: i + 1, scheduledAt: row.scheduledAt,
      passengerName: row.passengerName, pickup: row.pickup, dropoff: row.dropoff, passengers: 1,
      terminalStatus: 'confirmed', budgetAmount: 100, paymentMethod: paymentType === 'direct' ? 'cash' : null,
    })) },
  } })
  const input: ServiceInvoicePreviewInput = { mode: 'early', throughReservationId: rows[2]!.id, tipPercent: 0 }
  return { user, rows, itineraryId, input, quote, rates }
}
async function command(f: Awaited<ReturnType<typeof fixture>>) {
  const preview = await previewServiceInvoice(f.itineraryId, f.input)
  return { ...f.input, expectedVersion: preview.version, requestId: randomUUID(), reason: 'El cliente ya no requiere los siguientes tramos', confirmDirectPayment: false }
}
database('INVOICE against isolated PostgreSQL', () => {
  beforeAll(() => {
    const url = new URL(process.env.DATABASE_URL ?? '')
    if (!['localhost', '127.0.0.1'].includes(url.hostname) || !url.pathname.includes('invoice_test')) throw new Error('Dedicated local invoice_test database required')
  })
  it('closes 1–3 plus their WT, cancels 4–6, preserves quote and does not create credit payments', async () => {
    const f = await fixture()
    const preview = await previewServiceInvoice(f.itineraryId, f.input)
    expect(preview.blocks).toEqual([])
    expect(preview.totals.selected).toBe('522.00')
    expect(preview.totals.waiting).toBe('150.00')
    if (process.env.INVOICE_FIXTURE_DIR) writeFileSync(join(process.env.INVOICE_FIXTURE_DIR, 'invoice-before.json'), JSON.stringify({
      itinerary: await getItinerary(f.itineraryId), reservation: await getReservation(f.rows[2]!.id), early: preview,
      partial: await previewServiceInvoice(f.itineraryId, { ...f.input, mode: 'partial' }),
    }))
    expect(await prisma.service.count({ where: { reservation: { itineraryId: f.itineraryId } } })).toBe(0)
    const cmd = await command(f)
    await closeServiceInvoice(f.itineraryId, cmd, f.user.id, null)
    expect(await prisma.service.count({ where: { reservation: { itineraryId: f.itineraryId } } })).toBe(3)
    expect(await prisma.reservation.count({ where: { itineraryId: f.itineraryId, status: 'cancelled' } })).toBe(3)
    expect(await prisma.payment.count({ where: { recordedById: f.user.id } })).toBe(0)
    expect(await prisma.serviceQuote.findUnique({ where: { id: f.quote.id } })).toEqual(f.quote)
    const after = await previewServiceInvoice(f.itineraryId, f.input)
    expect(after).toMatchObject({ terminatedEarly: true, totals: { closed: '522.00', outstanding: '522.00' } })
    expect((await getItinerary(f.itineraryId)).readyForFinalReceipt).toBe(true)
    if (process.env.INVOICE_FIXTURE_DIR) writeFileSync(join(process.env.INVOICE_FIXTURE_DIR, 'invoice-after.json'), JSON.stringify({
      itinerary: await getItinerary(f.itineraryId), reservation: await getReservation(f.rows[2]!.id), early: after,
      partial: await previewServiceInvoice(f.itineraryId, { ...f.input, mode: 'partial' }),
    }))
    expect(await closeServiceInvoice(f.itineraryId, cmd, f.user.id, null)).toMatchObject({ replayed: true })
  }, 30000)
  it('keeps future legs scheduled on partial close and preserves existing closes on the final cut', async () => {
    const f = await fixture()
    const partial = { ...f, input: { ...f.input, mode: 'partial' as const, throughReservationId: f.rows[0]!.id } }
    await closeServiceInvoice(f.itineraryId, await command(partial), f.user.id, null)
    const first = await prisma.service.findUnique({ where: { reservationId: f.rows[0]!.id } })
    expect(await prisma.reservation.count({ where: { itineraryId: f.itineraryId, status: 'cancelled' } })).toBe(0)
    await closeServiceInvoice(f.itineraryId, await command(f), f.user.id, null)
    expect(await prisma.service.findUnique({ where: { reservationId: f.rows[0]!.id } })).toEqual(first)
  }, 30000)
  it('rejects stale previews and started later segments without partial writes', async () => {
    const f = await fixture()
    const cmd = await command(f)
    await prisma.reservation.update({ where: { id: f.rows[4]!.id }, data: { status: 'in_progress', operationalStatus: 'in_transit', startedAt: new Date() } })
    await expect(closeServiceInvoice(f.itineraryId, cmd, f.user.id, null)).rejects.toMatchObject({ statusCode: 409 })
    expect((await previewServiceInvoice(f.itineraryId, f.input)).blocks.join(' ')).toContain('posterior ya inició')
    expect(await prisma.service.count({ where: { reservation: { itineraryId: f.itineraryId } } })).toBe(0)
    expect(await prisma.reservation.count({ where: { itineraryId: f.itineraryId, status: 'cancelled' } })).toBe(0)
  }, 30000)
  it('requires direct-payment acknowledgment and charges precisely the selected legs once', async () => {
    const f = await fixture('direct')
    const cmd = await command(f)
    await expect(closeServiceInvoice(f.itineraryId, cmd, f.user.id, null)).rejects.toThrow('Confirme expresamente')
    const confirmed = { ...cmd, confirmDirectPayment: true }
    const attempts = await Promise.allSettled([closeServiceInvoice(f.itineraryId, confirmed, f.user.id, null), closeServiceInvoice(f.itineraryId, confirmed, f.user.id, null)])
    expect(attempts.some(item => item.status === 'fulfilled')).toBe(true)
    await closeServiceInvoice(f.itineraryId, confirmed, f.user.id, null)
    const payments = await prisma.payment.findMany({ where: { recordedById: f.user.id } })
    expect(payments).toHaveLength(3)
    expect(payments.reduce((n, row) => n + Number(row.amount), 0)).toBe(522)
  }, 30000)
  it('blocks uncompleted earlier legs, a missing waiting tariff and absent accepted quote', async () => {
    const f = await fixture()
    await prisma.reservation.update({ where: { id: f.rows[0]!.id }, data: { operationalStatus: 'finishing' } })
    expect((await previewServiceInvoice(f.itineraryId, f.input)).blocks.join(' ')).toContain('anteriores')
    await prisma.tariffRate.deleteMany({ where: { rateGroupId: f.rates.id } })
    expect((await previewServiceInvoice(f.itineraryId, f.input)).blocks.join(' ')).toContain('Waiting Time')
    await prisma.serviceQuote.update({ where: { id: f.quote.id }, data: { status: 'published' } })
    expect((await previewServiceInvoice(f.itineraryId, f.input)).blocks.join(' ')).toContain('cotización aceptada')
  }, 30000)
  it('applies advances once, retains unused-leg receipts and exposes unapplied amounts', async () => {
    const f = await fixture('prepaid_50')
    for (const index of [0, 4]) {
      const request = await prisma.paymentRequest.findFirstOrThrow({ where: { reservationId: f.rows[index]!.id }, orderBy: { version: 'desc' } })
      await prisma.paymentRequest.update({ where: { id: request.id }, data: { status: 'paid' } })
      await prisma.payment.create({ data: { paymentRequestId: request.id, kind: 'advance', amount: 58, method: 'transfer', receivedAt: new Date(), recordedById: f.user.id } })
    }
    await closeServiceInvoice(f.itineraryId, await command(f), f.user.id, null)
    const view = await previewServiceInvoice(f.itineraryId, f.input)
    expect(view.totals).toMatchObject({ paid: '58.00', outstanding: '464.00', unappliedAdvances: '58.00' })
    expect(await prisma.payment.count({ where: { recordedById: f.user.id } })).toBe(2)
    expect(await prisma.paymentRequest.count({ where: { reservationId: f.rows[4]!.id, status: 'cancelled' } })).toBe(1)
  }, 30000)
  it('rolls back the entire cut on a financial write failure', async () => {
    const f = await fixture()
    await prisma.serviceQuoteLine.updateMany({ where: { reservationId: f.rows[2]!.id }, data: { budgetAmount: 100000000 } })
    await expect(closeServiceInvoice(f.itineraryId, await command(f), f.user.id, null)).rejects.toThrow()
    expect(await prisma.service.count({ where: { reservation: { itineraryId: f.itineraryId } } })).toBe(0)
    expect(await prisma.reservation.count({ where: { itineraryId: f.itineraryId, status: 'cancelled' } })).toBe(0)
  }, 30000)
  it('rejects reusing an idempotency key for a different command', async () => {
    const f = await fixture()
    const cmd = await command(f)
    await closeServiceInvoice(f.itineraryId, cmd, f.user.id, null)
    await expect(closeServiceInvoice(f.itineraryId, { ...cmd, reason: 'Un motivo diferente' }, f.user.id, null)).rejects.toMatchObject({ statusCode: 409 })
  }, 30000)
  it('requires explicit allocation of global quote discounts instead of silently billing the undiscounted amount', async () => {
    const f = await fixture('cxc', true)
    expect((await previewServiceInvoice(f.itineraryId, f.input)).blocks.join(' ')).toContain('descuentos globales')
    await expect(closeServiceInvoice(f.itineraryId, await command(f), f.user.id, null)).rejects.toThrow('descuentos globales')
    expect(await prisma.service.count({ where: { reservation: { itineraryId: f.itineraryId } } })).toBe(0)
  }, 30000)
})
