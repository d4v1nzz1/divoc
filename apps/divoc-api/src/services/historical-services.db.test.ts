import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@divoc/db'
import { createHistoricalService } from './historical-services.service'
import { historicalPayload } from './historical-services.test-data'
import { getInvoiceAccount, listInvoiceAccounts, listInvoiceAccountClients } from './invoice-accounts.service'
import { previewServiceInvoice } from './service-invoice.service'
import { getDashboardCalendar } from './dashboard-calendar.service'
import { getCashFlowStatement, getBalanceSheet } from './accounting.service'
import { getScheduledCollections } from './dashboard-today.service'
import { calculateCreditExposure } from './credit-alerts.service'
import { getTripsReport, getRevenueReport } from './reports.service'
import { createInvoice, recordInvoicePayment, updateInvoice } from './invoices.service'

const database = process.env.RUN_DB_INTEGRATION === '1' ? describe : describe.skip

async function fixture() {
  const marker = randomUUID()
  const user = await prisma.user.create({ data: { name: marker, email: `${marker}@example.test`, role: 'ops', passwordHash: 'unusable-test-hash' } })
  const client = await prisma.client.create({ data: { name: marker, rfc: marker } })
  const driver = await prisma.driver.create({ data: { name: marker, license: marker, modality: 'salary', status: 'busy' } })
  const vehicle = await prisma.vehicle.create({ data: { plate: marker, brand: 'Test', model: 'Test', year: 2026, capacity: 4, status: 'maintenance', currentOdometerKm: 99000 } })
  const data = historicalPayload(); data.clientId = client.id
  data.segments[0]!.driverId = driver.id; data.segments[0]!.vehicleId = vehicle.id
  return { user, client, driver, vehicle, data }
}

database('historical intake against migrated PostgreSQL', () => {
  it('keeps draft and partial invoice debt visible once across Account and calendar, preserving the stored deadline', async () => {
    const { data, user, client } = await fixture()
    data.segments[0]!.fare = 1000
    data.segments[0]!.payments = [{ kind: 'settlement', amount: 290, method: 'transfer', receivedAt: '2025-09-02T18:00:00.000Z' }]
    const result = await createHistoricalService(data, user.id, null)
    const svc = await prisma.service.findUniqueOrThrow({ where: { reservationId: result.reservations[0]!.id }, include: { passengerAllocations: { include: { charges: { include: { paymentApplications: true } } } } } })
    // Historical receipts already have explicit applications; invoicing must preserve them.
    const paidAllocation = svc.passengerAllocations.find(a => a.charges.some(c => c.paymentApplications.length))!
    const collection = async () => (await getInvoiceAccount(result.itineraryId, false)).unbilledCollections
    const queue = () => listInvoiceAccounts({ clientId: client.id, view: 'unbilled', limit: 1 })
    expect(await queue()).toMatchObject({ total: 1, viewCounts: { unbilled: 1 }, data: [{ id: result.itineraryId, unbilledCloses: 1, outstanding: '870.00' }] })
    expect(await collection()).toMatchObject([{ total: '870.00', scheduledCollectionAt: data.segments[0]!.dueAt }])
    const inv = await createInvoice({ billingScope: 'passenger', allocationIds: [paidAllocation.id], clientId: client.id,
      recipient: { type: 'client', id: client.id }, responsible: { type: 'client', id: client.id }, documentType: 'invoice',
      issuedAt: '2025-09-03T18:00:00.000Z', dueAt: data.segments[0]!.dueAt }, user.id, null)
    expect(inv.status).toBe('draft')
    expect((await queue()).data[0]).toMatchObject({ unbilledCloses: 1, outstanding: '870.00' })
    expect(await collection()).toMatchObject([{ total: '870.00' }])
    const events = async () => (await getDashboardCalendar({ from: '2025-09-01', to: '2025-09-30' })).events
      .filter(e => e.id === 'cxc_collection:' + svc.id || e.id === 'invoice_due:' + inv.id)
    expect(await events()).toMatchObject([{ kind: 'cxc_collection', amount: '870.00', href: '/invoice?account=' + result.itineraryId }])
    await updateInvoice(inv.id, { uuid: randomUUID(), status: 'emitted' }, user.id, null)
    expect((await queue()).data[0]).toMatchObject({ unbilledCloses: 1, outstanding: '870.00' })
    expect(await collection()).toMatchObject([{ total: '580.00' }])
    expect((await events()).map(e => e.amount).sort()).toEqual(['290.00', '580.00'])
    await updateInvoice(inv.id, { status: 'cancelled' }, user.id, null)
    expect(await collection()).toMatchObject([{ total: '870.00' }])
    expect(await events()).toMatchObject([{ kind: 'cxc_collection', amount: '870.00' }])
    expect((await prisma.service.findUniqueOrThrow({ where: { id: svc.id } })).scheduledCollectionAt).toEqual(svc.scheduledCollectionAt)
    await prisma.service.update({ where: { id: svc.id }, data: { scheduledCollectionAt: null } })
    expect(await collection()).toMatchObject([{ total: '870.00', scheduledCollectionAt: null, collectionStatus: 'undated' }])
    expect(await events()).toEqual([])
    expect((await queue()).data[0]).toMatchObject({ unbilledCloses: 1, outstanding: '870.00' })
    const remaining = svc.passengerAllocations.find(a => a.id !== paidAllocation.id)!
    const second = await createInvoice({ billingScope: 'passenger', allocationIds: [remaining.id], clientId: client.id,
      dueDateReason: 'Explicit document deadline for an undated close',
      recipient: { type: 'client', id: client.id }, responsible: { type: 'client', id: client.id }, documentType: 'invoice',
      issuedAt: '2025-09-03T18:00:00.000Z', dueAt: data.segments[0]!.dueAt }, user.id, null)
    await updateInvoice(second.id, { uuid: randomUUID(), status: 'emitted' }, user.id, null)
    // Cancelled first invoice leaves its unpaid portion; a replacement then covers it.
    expect((await queue()).total).toBe(1)
    const replacement = await createInvoice({ billingScope: 'passenger', allocationIds: [paidAllocation.id], clientId: client.id,
      dueDateReason: 'Explicit document deadline for an undated close',
      recipient: { type: 'client', id: client.id }, responsible: { type: 'client', id: client.id }, documentType: 'invoice',
      issuedAt: '2025-09-03T18:00:00.000Z', dueAt: data.segments[0]!.dueAt }, user.id, null)
    await updateInvoice(replacement.id, { uuid: randomUUID(), status: 'emitted' }, user.id, null)
    expect(await queue()).toMatchObject({ total: 0, data: [], viewCounts: { all: 1, collection: 1, unbilled: 0 } })
    expect((await listInvoiceAccounts({ clientId: client.id })).data[0]).toMatchObject({ outstanding: '870.00', unbilledCloses: 0 })
  }, 30000)
  it('opens an unquoted historical account with actual partial receipts and preserves execution and maturity', async () => {
    const { data, user, client } = await fixture()
    data.segments[0]!.fare = 1000
    data.segments[0]!.payments = [{ kind: 'settlement', amount: 290, method: 'transfer', receivedAt: '2025-09-02T18:00:00.000Z' }]
    const result = await createHistoricalService(data, user.id, null)
    const snapshot = () => prisma.reservation.findUniqueOrThrow({ where: { id: result.reservations[0]!.id },
      include: { service: { include: { payment: true, passengerAllocations: { include: { charges: { include: { paymentApplications: true } } } } } } } })
    const before = await snapshot()
    const list = await listInvoiceAccounts({ clientId: client.id })
    expect(list.total).toBe(1)
    expect(list.data[0]).toMatchObject({ id: result.itineraryId, quoted: null, quoteFolio: null, currency: 'MXN',
      closed: '1160.00', paid: '290.00', outstanding: '870.00', openedAtSource: 'financial_close',
      openedAt: before.service!.createdAt.toISOString(), inOperation: false, pendingClosure: 0 })
    expect((await listInvoiceAccountClients()).some(c => c.id === client.id)).toBe(true)
    const detail = await getInvoiceAccount(result.itineraryId, false)
    expect(detail.itinerary.id).toBe(result.itineraryId)
    expect(detail.itinerary.quote).toBeNull()
    expect(detail.invoices).toEqual([])
    expect(detail.history.some(e => e.type === 'historical_registered')).toBe(true)
    const preview = await previewServiceInvoice(result.itineraryId, { mode: 'partial', tipPercent: 0 })
    expect(preview.quote).toBeNull()
    expect(preview.totals).toMatchObject({ closed: '1160.00', paid: '290.00', outstanding: '870.00' })
    expect(await snapshot()).toEqual(before)
    expect(before.completedAt?.toISOString()).toBe(data.segments[0]!.completedAt)
    expect(before.service!.scheduledCollectionAt?.toISOString()).toBe(data.segments[0]!.dueAt)
  })
  beforeAll(() => {
    const url = new URL(process.env.DATABASE_URL ?? '')
    if (!['localhost', '127.0.0.1'].includes(url.hostname) || !url.pathname.includes('historical_test')) throw new Error('Dedicated local historical_test database required')
  })

  it.each(['cxc', 'direct', 'courtesy', 'prepaid_50', 'prepaid_100'] as const)('registers %s, preserving resources and canonical charges', async paymentType => {
    const { data, user, driver, vehicle } = await fixture(); const s = data.segments[0]!
    s.paymentType = paymentType
    if (paymentType === 'courtesy') s.fare = 0
    if (paymentType === 'direct') s.payments.push({ kind: 'settlement', amount: 116, method: 'cash', receivedAt: s.completedAt })
    if (paymentType.startsWith('prepaid_')) {
      s.agreedAmount = 116
      s.payments.push({ kind: 'advance', amount: paymentType === 'prepaid_50' ? 58 : 116, method: 'transfer', receivedAt: '2025-07-15T18:00:00.000Z' })
    }
    const result = await createHistoricalService(data, user.id, null)
    const r = await prisma.reservation.findUniqueOrThrow({ where: { id: result.reservations[0]!.id }, include: { service: { include: { passengerAllocations: { include: { charges: { include: { paymentApplications: true } } } } } }, events: true } })
    expect(r).toMatchObject({ status: 'completed', operationalStatus: 'completed', registrationMode: 'historical', completedAt: new Date(s.completedAt) })
    expect(r.createdAt.getTime()).toBeGreaterThan(r.completedAt!.getTime())
    const charges = r.service!.passengerAllocations.flatMap(a => a.charges)
    expect(charges.reduce((n, c) => n + Number(c.total), 0).toFixed(2)).toBe(result.preview.total)
    expect(charges.flatMap(c => c.paymentApplications).reduce((n, a) => n + Number(a.amount), 0).toFixed(2)).toBe(result.preview.paid)
    expect(r.events.filter(e => e.type === 'historical_registered')).toHaveLength(1)
    expect(await prisma.driver.findUnique({ where: { id: driver.id } })).toMatchObject({ status: 'busy' })
    expect(await prisma.vehicle.findUnique({ where: { id: vehicle.id } })).toMatchObject({ status: 'maintenance', currentOdometerKm: 99000 })
    expect(await prisma.notification.count({ where: { reservationId: r.id } })).toBe(0)
    const execution = await getRevenueReport({ from: new Date('2025-09-01'), to: new Date('2025-10-01'), clientId: data.clientId, dateBasis: 'completed' })
    expect(execution.summary.count).toBe(1)
    const scheduled = await getTripsReport({ from: new Date('2025-09-01'), to: new Date('2025-10-01'), clientId: data.clientId, dateBasis: 'scheduled' })
    expect(scheduled.summary.total).toBe(0)
  })

  it('handles concurrent retries and rejects key reuse with changed content', async () => {
    const { data, user } = await fixture()
    const [a, b] = await Promise.all([createHistoricalService(data, user.id, null), createHistoricalService(data, user.id, null)])
    expect(a).toEqual(b)
    expect(await prisma.reservation.count({ where: { itineraryId: a.itineraryId } })).toBe(1)
    expect(await createHistoricalService(data, user.id, null)).toEqual(a)
    await expect(createHistoricalService({ ...data, reason: 'Otro motivo distinto' }, user.id, null)).rejects.toMatchObject({ statusCode: 409 })
  })

  it('rolls back the whole intake on a late audit failure', async () => {
    const { data, user } = await fixture()
    const before = await prisma.itinerary.count()
    // Force a database failure only after all business rows have been written.
    await prisma.$executeRawUnsafe(`CREATE FUNCTION fail_historical_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.resource = 'historical_service' THEN RAISE EXCEPTION 'injected audit failure'; END IF; RETURN NEW; END $$`)
    await prisma.$executeRawUnsafe(`CREATE TRIGGER fail_historical_audit BEFORE INSERT ON audit_logs FOR EACH ROW EXECUTE FUNCTION fail_historical_audit()`)
    try {
      await expect(createHistoricalService(data, user.id, null)).rejects.toThrow('injected audit failure')
      expect(await prisma.itinerary.count()).toBe(before)
      expect(await prisma.historicalRegistration.findUnique({ where: { id: data.idempotencyKey } })).toBeNull()
    } finally {
      await prisma.$executeRawUnsafe('DROP TRIGGER fail_historical_audit ON audit_logs')
      await prisma.$executeRawUnsafe('DROP FUNCTION fail_historical_audit()')
    }
  })

  it('carries both halves into the invoice and cash once, then preserves receipts on cancellation', async () => {
    const { data, user, client } = await fixture(); const s = data.segments[0]!
    s.paymentType = 'prepaid_50'; s.agreedAmount = 116
    s.payments = [
      { kind: 'advance', amount: 58, method: 'transfer', receivedAt: '2025-07-15T18:00:00.000Z' },
      { kind: 'settlement', amount: 58, method: 'cash', receivedAt: '2025-09-02T18:00:00.000Z' },
    ]
    const from = new Date('2025-01-01'), to = new Date('2025-12-31')
    const before = await getCashFlowStatement(from, to)
    const result = await createHistoricalService(data, user.id, null)
    const service = await prisma.service.findUniqueOrThrow({ where: { reservationId: result.reservations[0]!.id } })
    expect(service.paidAt).toEqual(new Date('2025-09-02T18:00:00.000Z'))
    const invoice = await createInvoice({ billingScope: 'segment', serviceIds: [service.id], documentType: 'invoice', uuid: randomUUID(),
      recipient: { type: 'client', id: client.id }, responsible: { type: 'client', id: client.id },
      issuedAt: '2025-09-03T18:00:00.000Z', dueAt: '2025-09-15T18:00:00.000Z', dueDateReason: 'Fecha de documento acordada para el servicio histórico' }, user.id, null)
    expect(Number(invoice.amountPaid)).toBe(116)
    expect(invoice.status).toBe('paid')
    const after = await getCashFlowStatement(from, to)
    expect(after.operating.in.total - before.operating.in.total).toBe(116)
    await expect(recordInvoicePayment(invoice.id, { idempotencyKey: randomUUID(), amount: 1, method: 'cash', receivedAt: '2025-09-04T18:00:00.000Z' }, user.id, null)).rejects.toThrow()
    await updateInvoice(invoice.id, { status: 'cancelled' }, user.id, null)
    expect(await prisma.paymentApplication.count({ where: { invoiceId: invoice.id } })).toBe(0)
    expect((await getCashFlowStatement(from, to)).operating.in.total).toBe(after.operating.in.total)
  })

  it('shows only the unbilled balance and continues collecting through a later invoice', async () => {
    const { data, user, client } = await fixture(); const s = data.segments[0]!
    s.paymentType = 'prepaid_50'; s.agreedAmount = 116
    s.payments = [{ kind: 'advance', amount: 58, method: 'transfer', receivedAt: '2025-07-15T18:00:00.000Z' }]
    const asOf = new Date('2025-12-31'), from = new Date('2025-01-01')
    const before = await getBalanceSheet(asOf)
    const result = await createHistoricalService(data, user.id, null)
    const id = result.reservations[0]!.id
    const service = await prisma.service.findUniqueOrThrow({ where: { reservationId: id } })
    expect((await getBalanceSheet(asOf)).assets.accountsReceivable - before.assets.accountsReceivable).toBe(58)
    expect((await getScheduledCollections(from, asOf)).find(r => r.id === id)?.total).toBe('58.00')
    const invoice = await createInvoice({ billingScope: 'segment', serviceIds: [service.id], documentType: 'invoice', uuid: randomUUID(),
      recipient: { type: 'client', id: client.id }, responsible: { type: 'client', id: client.id },
      issuedAt: '2025-09-03T18:00:00.000Z', dueAt: '2025-09-15T18:00:00.000Z', dueDateReason: 'Fecha de documento acordada para el servicio histórico' }, user.id, null)
    expect(Number(invoice.amountPaid)).toBe(58)
    expect((await getBalanceSheet(asOf)).assets.accountsReceivable - before.assets.accountsReceivable).toBe(58)
    await recordInvoicePayment(invoice.id, { idempotencyKey: randomUUID(), amount: 58, method: 'cash', receivedAt: '2025-09-04T18:00:00.000Z' }, user.id, null)
    expect((await prisma.service.findUniqueOrThrow({ where: { id: service.id } })).paidAt).toEqual(new Date('2025-09-04T18:00:00.000Z'))
    expect((await getBalanceSheet(asOf)).assets.accountsReceivable).toBe(before.assets.accountsReceivable)
    expect((await calculateCreditExposure(client.id)).total.toFixed(2)).toBe('0.00')
  })

  it('creates multiple legs atomically and reports only remaining CxC credit exposure', async () => {
    const { data, user, client } = await fixture()
    data.segments[0]!.payments = [{ kind: 'settlement', amount: 58, method: 'cash', receivedAt: '2025-09-02T18:00:00.000Z' }]
    data.segments.push({ ...data.segments[0]!, paymentType: 'courtesy', fare: 0, payments: [] })
    const result = await createHistoricalService(data, user.id, null)
    expect(result.reservations).toHaveLength(2)
    expect(result.preview).toMatchObject({ total: '116.00', paid: '58.00', balance: '58.00' })
    expect((await calculateCreditExposure(client.id)).unbilledBalance.toFixed(2)).toBe('58.00')
  })

  it('records a single shared receipt for a direct collection covering two legs', async () => {
    const { data, user } = await fixture(); const s = data.segments[0]!
    s.paymentType = 'direct'
    s.payments = [{ kind: 'settlement', amount: 116, method: 'cash', receivedAt: s.completedAt, collectionGroup: 'Cobro final' }]
    data.segments.push({ ...s })
    const result = await createHistoricalService(data, user.id, null)
    const payments = await prisma.payment.findMany({ where: { applications: { some: { passengerCharge: { allocation: { service: { reservation: { itineraryId: result.itineraryId } } } } } } }, include: { applications: true } })
    expect(payments).toHaveLength(1)
    expect(Number(payments[0]!.amount)).toBe(232)
    expect(payments[0]!.applications.reduce((n, a) => n + Number(a.amount), 0)).toBe(232)
    expect(result.preview).toMatchObject({ total: '232.00', paid: '232.00', balance: '0.00' })
  })
})
