import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@divoc/db'
import { businessDateKey, type UpdateServiceCreditTerms } from '@divoc/shared-types'
import { completeReservation, createReservationsBulk, getReservation } from './reservations.service'
import { updateServiceCreditTerms } from './service-credit-terms.service'
import { closeServiceInvoice, previewServiceInvoice } from './service-invoice.service'

const database = process.env.RUN_CREDIT_AGREEMENTS_DB === '1' ? describe : describe.skip
const actual = new Date('2026-10-03T18:00:00Z')
const due = '2026-10-20T17:30:00.000Z'
async function fixture(completedAt: Date | null = actual) {
  const marker = 'credit-agreement-' + randomUUID()
  const user = await prisma.user.create({ data: { name: marker, email: marker + '@example.test', role: 'ops', passwordHash: 'unusable' } })
  const client = await prisma.client.create({ data: { name: marker, rfc: randomUUID().slice(0, 13), creditDays: 30 } })
  const rows = await createReservationsBulk({ passengers: [{ key: 'p', name: 'Pasajero' }], reservations: [{
    passengerName: 'Pasajero', pickup: 'Origen', dropoff: 'Destino', scheduledAt: '2026-09-30T18:00:00Z',
    passengers: 1, luggage: 0, channel: 'phone', paymentType: 'cxc', isMultiDay: false, budgetAmount: 1000,
    passengerKeys: ['p'], category: 'local', clientId: client.id,
  }] }, user.id, null)
  const row = await prisma.reservation.update({ where: { id: rows[0]!.id }, data: { status: 'completed', operationalStatus: 'completed', completedAt,
    startedAt: new Date('2026-10-03T16:00:00Z'), actualServiceAt: new Date('2026-10-03T17:00:00Z') } })
  return { user, client, row }
}
type Fixture = Awaited<ReturnType<typeof fixture>>
const command = (f: Fixture, agreedDueAt: string | null = due): UpdateServiceCreditTerms => ({ kind: 'agreement', agreedDueAt,
  expectedUpdatedAt: f.row.updatedAt.toISOString(), reason: 'Acuerdo confirmado con el cliente', reference: 'Correo de aceptación 03/10' })
const evidence = (f: Fixture, completedAt = actual.toISOString()): UpdateServiceCreditTerms => ({ kind: 'completion_evidence', completedAt,
  expectedUpdatedAt: f.row.updatedAt.toISOString(), reason: 'Se verificó el reporte del recorrido', reference: 'Bitácora de viaje firmada', confirmed: true })
const close = (f: Fixture) => completeReservation(f.row.id, { fare: 1000, tip: 0, tipPercent: 0, paymentMethod: 'credit' }, f.user.id, null)
const latest = (f: Fixture) => prisma.reservation.findUniqueOrThrow({ where: { id: f.row.id } })
database('D06 credit agreements and completion evidence on isolated PostgreSQL', () => {
  beforeAll(() => {
    const url = new URL(process.env.DATABASE_URL ?? '')
    if (url.hostname !== '127.0.0.1' || url.port !== '5551' || url.pathname !== '/credit_agreements_test') throw new Error('Dedicated credit_agreements_test required')
  })
  it('preserves exact agreed time, actor/reference and the agreement used by the financial close', async () => {
    const f = await fixture()
    await updateServiceCreditTerms(f.row.id, command(f), f.user.id, null)
    expect((await getReservation(f.row.id)).creditAgreement).toMatchObject({ version: 'service-credit-agreement.v1', agreedDueAt: due, recordedById: f.user.id })
    const result = await close(f)
    expect(result.service?.scheduledCollectionAt?.toISOString()).toBe(due)
    const event = await prisma.reservationEvent.findFirstOrThrow({ where: { reservationId: f.row.id, type: 'financial_closed' } })
    expect(event.metadata).toMatchObject({ creditTermsAtClose: { basis: 'agreement', agreement: { agreedDueAt: due, reference: 'Correo de aceptación 03/10' } } })
  }, 30000)
  it('withdraws a date with a new reason/history and returns to actual completion plus civil credit days', async () => {
    const f = await fixture()
    await updateServiceCreditTerms(f.row.id, command(f), f.user.id, null)
    f.row = await latest(f)
    await updateServiceCreditTerms(f.row.id, { ...command(f, null), reason: 'Cliente confirma regreso al crédito habitual' }, f.user.id, null)
    expect(await prisma.reservationEvent.count({ where: { reservationId: f.row.id, type: 'credit_agreement_changed' } })).toBe(2)
    expect(businessDateKey((await close(f)).service!.scheduledCollectionAt!)).toBe('2026-11-02')
  }, 30000)
  it('requires reconfirmation if the customer changes, even when keeping the same date', async () => {
    const f = await fixture(); const other = await fixture()
    await updateServiceCreditTerms(f.row.id, command(f), f.user.id, null)
    f.row = await prisma.reservation.update({ where: { id: f.row.id }, data: { clientId: other.client.id } })
    await expect(close(f)).rejects.toMatchObject({ statusCode: 409 })
    await updateServiceCreditTerms(f.row.id, { ...command(f), reference: 'Convenio del nuevo cliente' }, f.user.id, null)
    expect((await close(f)).service!.scheduledCollectionAt?.toISOString()).toBe(due)
    expect((await latest(f)).creditAgreement).toMatchObject({ clientId: other.client.id, reference: 'Convenio del nuevo cliente' })
  }, 30000)
  it('uses a known agreement without fabricating a missing realization date', async () => {
    const f = await fixture(null)
    await updateServiceCreditTerms(f.row.id, command(f), f.user.id, null)
    expect((await close(f)).service!.scheduledCollectionAt?.toISOString()).toBe(due)
    expect((await latest(f)).completedAt).toBeNull()
  }, 30000)
  it('fills missing completion from attested evidence without changing scheduled/start timestamps and unlocks the default close', async () => {
    const f = await fixture(null)
    await expect(close(f)).rejects.toMatchObject({ statusCode: 422 })
    await updateServiceCreditTerms(f.row.id, evidence(f), f.user.id, null)
    const row = await latest(f)
    expect(row.completedAt).toEqual(actual)
    expect(row.scheduledAt).toEqual(f.row.scheduledAt); expect(row.startedAt).toEqual(f.row.startedAt); expect(row.actualServiceAt).toEqual(f.row.actualServiceAt)
    const event = await prisma.reservationEvent.findFirstOrThrow({ where: { reservationId: row.id, type: 'completed_at_evidenced' } })
    expect(event.metadata).toMatchObject({ reference: 'Bitácora de viaje firmada', confirmed: true })
    expect(businessDateKey((await close(f)).service!.scheduledCollectionAt!)).toBe('2026-11-02')
  }, 30000)
  it('rejects future completion and an end earlier than either recorded start, without partial writes', async () => {
    const f = await fixture(null)
    for (const value of ['2026-10-03T16:30:00Z', new Date(Date.now() + 86400000).toISOString()]) {
      await expect(updateServiceCreditTerms(f.row.id, evidence(f, value), f.user.id, null)).rejects.toMatchObject({ statusCode: 422 })
    }
    expect((await latest(f)).completedAt).toBeNull()
    expect(await prisma.reservationEvent.count({ where: { reservationId: f.row.id, type: 'completed_at_evidenced' } })).toBe(0)
  }, 30000)
  it('refuses to replace an existing completion and refuses to alter financially closed agreements', async () => {
    const f = await fixture()
    await expect(updateServiceCreditTerms(f.row.id, evidence(f), f.user.id, null)).rejects.toMatchObject({ statusCode: 409 })
    const service = (await close(f)).service!
    f.row = await latest(f)
    await expect(updateServiceCreditTerms(f.row.id, command(f), f.user.id, null)).rejects.toMatchObject({ statusCode: 409 })
    expect((await prisma.service.findUniqueOrThrow({ where: { id: service.id } })).scheduledCollectionAt).toEqual(service.scheduledCollectionAt)
  }, 30000)
  it('rejects direct/prepaid agreement changes and unauthorized or inactive actors', async () => {
    const f = await fixture()
    for (const paymentType of ['direct', 'prepaid_50', 'prepaid_100'] as const) {
      f.row = await prisma.reservation.update({ where: { id: f.row.id }, data: { paymentType } })
      await expect(updateServiceCreditTerms(f.row.id, command(f), f.user.id, null)).rejects.toMatchObject({ statusCode: 409 })
    }
    for (const data of [{ role: 'driver' as const }, { role: 'ops' as const, active: false }]) {
      await prisma.user.update({ where: { id: f.user.id }, data })
      await expect(updateServiceCreditTerms(f.row.id, command(f), f.user.id, null)).rejects.toMatchObject({ statusCode: 403 })
    }
  }, 30000)
  it('accepts only one competing agreement with the same version and rejects a stale retry', async () => {
    const f = await fixture()
    const results = await Promise.allSettled([due, '2026-10-21T17:30:00.000Z'].map(date => updateServiceCreditTerms(f.row.id, command(f, date), f.user.id, null)))
    expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1)
    expect(results.find(result => result.status === 'rejected')).toMatchObject({ reason: { statusCode: 409 } })
    expect(await prisma.reservationEvent.count({ where: { reservationId: f.row.id, type: 'credit_agreement_changed' } })).toBe(1)
    await expect(updateServiceCreditTerms(f.row.id, command(f), f.user.id, null)).rejects.toMatchObject({ statusCode: 409 })
  }, 30000)
  it('serializes an agreement racing with financial close; any retry uses the final stored agreement', async () => {
    const f = await fixture()
    const results = await Promise.allSettled([updateServiceCreditTerms(f.row.id, command(f), f.user.id, null), close(f)])
    for (const result of results) if (result.status === 'rejected') expect(result.reason).toMatchObject({ statusCode: 409 })
    if (!await prisma.service.findUnique({ where: { reservationId: f.row.id } })) await close(f)
    const row = await latest(f)
    const service = await prisma.service.findUniqueOrThrow({ where: { reservationId: f.row.id } })
    expect(service.scheduledCollectionAt?.toISOString()).toBe(row.creditAgreement ? due : '2026-11-03T06:59:59.999Z')
    expect(await prisma.service.count({ where: { reservationId: f.row.id } })).toBe(1)
  }, 30000)
  it('rolls back agreement and event if the final audit write fails', async () => {
    const f = await fixture()
    await prisma.$executeRawUnsafe(`CREATE FUNCTION reject_credit_terms_test() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.payload->>'field' = 'creditAgreement' THEN RAISE EXCEPTION 'credit_terms_test_failure'; END IF; RETURN NEW; END $$`)
    await prisma.$executeRawUnsafe('CREATE TRIGGER reject_credit_terms_test BEFORE INSERT ON audit_logs FOR EACH ROW EXECUTE FUNCTION reject_credit_terms_test()')
    try {
      await expect(updateServiceCreditTerms(f.row.id, command(f), f.user.id, null)).rejects.toThrow()
      expect((await latest(f)).creditAgreement).toBeNull()
      expect(await prisma.reservationEvent.count({ where: { reservationId: f.row.id, type: 'credit_agreement_changed' } })).toBe(0)
    } finally {
      await prisma.$executeRawUnsafe('DROP TRIGGER reject_credit_terms_test ON audit_logs')
      await prisma.$executeRawUnsafe('DROP FUNCTION reject_credit_terms_test()')
    }
  }, 30000)
  it('invalidates an INVOICE preview after changing the agreement and closes only the refreshed date', async () => {
    const f = await fixture(); const r = f.row
    await prisma.serviceQuote.create({ data: { itineraryId: r.itineraryId, clientId: f.client.id, folio: 'COT-' + randomUUID(), version: 1, status: 'accepted',
      budgetTotal: 1160, snapshot: {}, schemaVersion: 1, templateVersion: 'test', validUntil: new Date('2030-01-01'), acceptedAt: actual, publishedById: f.user.id,
      lines: { create: [{ reservationId: r.id, reservationFolio: r.folio, sequence: 1, scheduledAt: r.scheduledAt, passengerName: r.passengerName,
        pickup: r.pickup, dropoff: r.dropoff, passengers: 1, terminalStatus: 'confirmed', budgetAmount: 1000 }] } } })
    const input = { mode: 'partial' as const, throughReservationId: r.id, tipPercent: 0 as const }
    const preview = await previewServiceInvoice(r.itineraryId, input)
    await updateServiceCreditTerms(r.id, command(f), f.user.id, null)
    const confirm = { ...input, reason: 'Cierre confirmado', expectedVersion: preview.version, requestId: randomUUID(), confirmDirectPayment: false }
    await expect(closeServiceInvoice(r.itineraryId, confirm, f.user.id, null)).rejects.toMatchObject({ statusCode: 409 })
    const fresh = await previewServiceInvoice(r.itineraryId, input)
    await closeServiceInvoice(r.itineraryId, { ...confirm, expectedVersion: fresh.version }, f.user.id, null)
    expect((await prisma.service.findUniqueOrThrow({ where: { reservationId: r.id } })).scheduledCollectionAt?.toISOString()).toBe(due)
  }, 30000)
})
