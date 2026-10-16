import { randomUUID } from 'node:crypto'
import { getInvoiceAccount, listInvoiceAccounts } from './invoice-accounts.service'
import { previewServiceInvoice } from './service-invoice.service'
import { beforeAll, describe, expect, it } from 'vitest'
import { prisma, Prisma } from '@divoc/db'
import type { RegularizationProposal } from '@divoc/shared-types'
import { regularizationContext, previewRegularization, confirmRegularization, collectRegularizedService } from './regularization.service'
import { getCommissionReport } from './commissions.service'
import { getTripsReport, getRevenueReport } from './reports.service'
import { getBalanceSheet, getCashFlowStatement } from './accounting.service'
import { createInvoice, recordInvoicePayment } from './invoices.service'
import { closeDeferredCollection, deferredCollectionPreview, prepareDeferredCollection } from './deferred-direct-collection.service'

const db = process.env.RUN_REGULARIZATION_DB === '1' ? describe : describe.skip
async function fixture(paymentType: 'cxc' | 'direct' | 'prepaid_50' | 'prepaid_100' | 'courtesy' = 'cxc') {
  const marker = randomUUID()
  const actor = await prisma.user.create({ data: { name: marker, email: `${marker}@example.test`, role: 'admin', passwordHash: 'test-only' } })
  const driver = await prisma.driver.create({ data: { name: marker, license: marker, modality: 'commission', commissionPct: 30, status: 'busy' } })
  const vehicle = await prisma.vehicle.create({ data: { plate: marker, brand: 'Test', model: 'Test', year: 2026, capacity: 10, status: 'maintenance', currentOdometerKm: 99000 } })
  const client = await prisma.client.create({ data: { name: marker, rfc: marker } })
  const itinerary = await prisma.itinerary.create({ data: { folio: marker, clientId: client.id, designStatus: 'confirmed' } })
  const reservation = await prisma.reservation.create({ data: { folio: marker, itineraryId: itinerary.id, clientId: client.id,
    passengerName: 'Pasajero original', pickup: 'Hotel', dropoff: 'Aeropuerto', channel: 'phone', paymentType,
    status: 'cancelled', operationalStatus: 'cancelled', scheduledAt: new Date('2025-08-01T15:00:00Z'), cancelledAt: new Date('2025-08-02'), cancellationReason: 'No programado', budgetAmount: 100 } })
  await prisma.reservationEvent.create({ data: { reservationId: reservation.id, source: 'ops', type: 'service_cancelled', reason: 'No programado' } })
  const p: RegularizationProposal = { driverId: driver.id, vehicleId: vehicle.id, clientId: client.id,
    startedAt: '2025-08-01T15:00:00.000Z', completedAt: '2025-08-01T16:00:00.000Z', pickup: 'Hotel real', dropoff: 'Aeropuerto real', category: 'local',
    passengers: [{ name: 'Pasajero real' }], fare: paymentType === 'courtesy' ? 0 : 100, waitingMinutes: 0, waitingAmount: 0, extraKm: 0, extraKmAmount: 0, extras: [],
    servicePercent: 0, nightPercent: 0, commissionPercent: 30, dueAt: '2025-08-15T18:00:00.000Z', reason: 'El servicio se realizó sin programación', notes: '', evidenceIds: [] }
  return { actor, driver, vehicle, client, itinerary, reservation, p }
}
async function confirm(f: Awaited<ReturnType<typeof fixture>>) {
  const preview = await previewRegularization(f.reservation.id,f.p,f.actor.id)
  const command = { idempotencyKey: randomUUID(), previewHash: preview.previewHash, proposal: f.p }
  const result = await confirmRegularization(f.reservation.id,command,f.actor.id,null)
  return { preview,command,result }
}

db('manual regularization on isolated PostgreSQL', () => {
  it('exposes a regularized account without a quote and keeps its stored close and audit unchanged', async () => {
    const f = await fixture()
    await confirm(f)
    const snapshot = () => prisma.reservation.findUniqueOrThrow({ where: { id: f.reservation.id },
      include: { regularization: true, service: { include: { payment: true } }, events: { orderBy: { id: 'asc' } } } })
    const before = await snapshot()
    const list = await listInvoiceAccounts({ clientId: f.client.id })
    expect(list.data).toHaveLength(1)
    expect(list.data[0]).toMatchObject({ id: f.itinerary.id, quoted: null, quoteFolio: null, currency: 'MXN',
      openedAtSource: 'financial_close', closed: '116.00', paid: '0.00', outstanding: '116.00' })
    expect((await getInvoiceAccount(f.itinerary.id, true)).history.some(e => e.type === 'service_manually_regularized')).toBe(true)
    expect((await previewServiceInvoice(f.itinerary.id, { mode: 'partial', tipPercent: 0 })).totals)
      .toMatchObject({ closed: '116.00', paid: '0.00', outstanding: '116.00' })
    expect(await snapshot()).toEqual(before)
    expect(before.service!.scheduledCollectionAt?.toISOString()).toBe(f.p.dueAt)
  })
  beforeAll(() => { const url = new URL(process.env.DATABASE_URL ?? ''); if (url.hostname !== '127.0.0.1' || !url.pathname.includes('regularization_test')) throw new Error('Dedicated local regularization_test DB required') })
  it('leaves missing actual times blank despite a scheduled end and offers completion-based credit', async () => {
    const f = await fixture()
    await prisma.reservation.update({ where: { id: f.reservation.id }, data: { scheduledEndAt: new Date('2025-08-01T16:00:00Z') } })
    const context = await regularizationContext(f.reservation.id, f.actor.id)
    expect(context.proposal).toMatchObject({ startedAt: '', completedAt: '', dueAt: '', dueDateBasis: 'completedAt' })
    await expect(previewRegularization(f.reservation.id, { ...f.p, completedAt: '', dueDateBasis: 'completedAt', dueAt: '' }, f.actor.id)).rejects.toThrow()
  })
  it('uses reviewed completion plus civil credit days, stores the decision and rejects a stale client term', async () => {
    const f = await fixture()
    await prisma.client.update({ where: { id: f.client.id }, data: { creditDays: 30 } })
    f.p = { ...f.p, startedAt: '2025-10-03T16:00:00.000Z', completedAt: '2025-10-03T18:00:00.000Z', dueDateBasis: 'completedAt', dueAt: '' }
    const preview = await previewRegularization(f.reservation.id, f.p, f.actor.id)
    expect(preview).toMatchObject({ dueAt: '2025-11-03T06:59:59.999Z', dueDateBasis: 'completedAt', creditDays: 30 })
    await prisma.client.update({ where: { id: f.client.id }, data: { creditDays: 31 } })
    await expect(confirmRegularization(f.reservation.id, { proposal: f.p, previewHash: preview.previewHash, idempotencyKey: randomUUID() }, f.actor.id, null)).rejects.toMatchObject({ statusCode: 409 })
    expect(await prisma.service.count({ where: { reservationId: f.reservation.id } })).toBe(0)
    const { command } = await confirm(f)
    const saved = await prisma.reservationRegularization.findUniqueOrThrow({ where: { reservationId: f.reservation.id } })
    expect(saved.proposal).toMatchObject({ dueAt: '2025-11-04T06:59:59.999Z', dueDateBasis: 'completedAt' })
    const service = await prisma.service.findUniqueOrThrow({ where: { reservationId: f.reservation.id } })
    expect(service.scheduledCollectionAt?.toISOString()).toBe('2025-11-04T06:59:59.999Z')
    expect(await confirmRegularization(f.reservation.id, command, f.actor.id, null)).toMatchObject({ reservationId: f.reservation.id })
  })
  it('prefills a client-bound agreement and preserves an explicit instant', async () => {
    const f = await fixture()
    await prisma.reservation.update({ where: { id: f.reservation.id }, data: { creditAgreement: {
      version: 'service-credit-agreement.v1', clientId: f.client.id, agreedDueAt: f.p.dueAt,
      reason: 'Convenio previo documentado', reference: 'REF-TEST', recordedById: f.actor.id, recordedAt: '2025-08-01T10:00:00.000Z',
    } } })
    expect((await regularizationContext(f.reservation.id, f.actor.id)).proposal).toMatchObject({ dueAt: f.p.dueAt, dueDateBasis: 'agreement' })
    const { preview } = await confirm(f)
    expect(preview).toMatchObject({ dueAt: f.p.dueAt, dueDateBasis: 'agreement' })
    expect((await prisma.service.findUniqueOrThrow({ where: { reservationId: f.reservation.id } })).scheduledCollectionAt?.toISOString()).toBe(f.p.dueAt)
  })
  it.each([null, '2025-08-09T17:32:43.123Z'])('preserves existing close deadline %s and rejects attempts to change it', async storedDate => {
    const f = await fixture()
    f.p.passengers = [{ name: 'Pasajero original' }]
    await prisma.service.create({ data: { reservationId: f.reservation.id, fare: 100, total: 116, scheduledCollectionAt: storedDate ? new Date(storedDate) : null } })
    const context = await regularizationContext(f.reservation.id, f.actor.id)
    expect(context.proposal).toMatchObject({ dueDateBasis: 'stored', dueAt: storedDate ?? '' })
    await expect(previewRegularization(f.reservation.id, f.p, f.actor.id)).rejects.toMatchObject({ statusCode: 409 })
    f.p = { ...f.p, dueDateBasis: 'stored', dueAt: storedDate ?? '' }
    const { preview } = await confirm(f)
    expect(preview).toMatchObject({ dueDateBasis: 'stored', dueAt: storedDate })
    expect((await prisma.service.findUniqueOrThrow({ where: { reservationId: f.reservation.id } })).scheduledCollectionAt?.toISOString() ?? null).toBe(storedDate)
  })
  it.each(['cxc','direct','courtesy'] as const)('recovers %s preserving identity, audit, resources and unpaid cash', async kind => {
    const f = await fixture(kind), beforeCash = await getCashFlowStatement(new Date('2025-01-01'),new Date('2025-12-31'))
    const { result,preview,command } = await confirm(f)
    expect(result.reservationId).toBe(f.reservation.id); expect(result.folio).toBe(f.reservation.folio)
    const r = await prisma.reservation.findUniqueOrThrow({ where: { id: result.reservationId }, include: { service: true, events: true, regularization: true } })
    expect(r).toMatchObject({ status: 'completed', operationalStatus: 'completed', cancellationReason: 'No programado', cancelledAt: f.reservation.cancelledAt, scheduledAt: f.reservation.scheduledAt })
    expect(r.service?.paidAt).toBeNull(); expect(r.service?.total.toFixed(2)).toBe(kind === 'courtesy' ? '0.00' : '116.00')
    expect(r.events.filter(e => e.type === 'service_cancelled')).toHaveLength(1)
    expect(r.events.filter(e => e.type === 'service_manually_regularized')).toHaveLength(1)
    expect(r.regularization?.actorId).toBe(f.actor.id)
    expect(await confirmRegularization(r.id,command,f.actor.id,null)).toEqual(result)
    expect(await prisma.reservation.count({ where: { itineraryId: f.itinerary.id } })).toBe(1)
    expect(await prisma.driver.findUnique({ where: { id: f.driver.id } })).toMatchObject({ status: 'busy' })
    expect(await prisma.vehicle.findUnique({ where: { id: f.vehicle.id } })).toMatchObject({ status: 'maintenance', currentOdometerKm: 99000 })
    const report = await getTripsReport({ from: new Date('2025-08-01'),to: new Date('2025-09-01'),clientId: f.client.id,dateBasis:'completed' })
    expect(report.summary).toMatchObject({ total:1, completed:1, cancelled:0 })
    expect((await getRevenueReport({ from:new Date('2025-08-01'),to:new Date('2025-09-01'),clientId:f.client.id,dateBasis:'completed' })).summary.totalRevenue.toFixed(2)).toBe(preview.total)
    const afterCash = await getCashFlowStatement(new Date('2025-01-01'),new Date('2025-12-31'))
    expect(afterCash.operating.in.total).toBe(beforeCash.operating.in.total)
  })
  it('records partial receipts once and recognizes proportional commissions in receipt periods', async () => {
    const f = await fixture('direct'); await confirm(f)
    const payment = { idempotencyKey:randomUUID(), amount:58, method:'cash' as const, receivedAt:'2025-09-02T18:00:00.000Z', reference:'Recibo de prueba 1' }
    expect(await collectRegularizedService(f.reservation.id,payment,f.actor.id)).toMatchObject({ balance:'58.00' })
    await collectRegularizedService(f.reservation.id,payment,f.actor.id)
    expect(await prisma.payment.count({ where: { idempotencyKey:payment.idempotencyKey } })).toBe(1)
    expect((await getCommissionReport(new Date('2025-08-01'),new Date('2025-08-31'),f.driver.id)).total).toBe('0.00')
    expect((await getCommissionReport(new Date('2025-09-01'),new Date('2025-09-30'),f.driver.id)).total).toBe('15.00')
    await collectRegularizedService(f.reservation.id,{ ...payment,idempotencyKey:randomUUID(),receivedAt:'2025-10-02T18:00:00.000Z' },f.actor.id)
    expect((await getCommissionReport(new Date('2025-10-01'),new Date('2025-10-31'),f.driver.id)).total).toBe('15.00')
    expect((await regularizationContext(f.reservation.id,f.actor.id)).reservation.balance).toBe('0.00')
  })
  it('preserves receipt applications through invoicing and recognizes invoice collections', async () => {
    const f=await fixture(); await confirm(f)
    await collectRegularizedService(f.reservation.id,{ idempotencyKey:randomUUID(),amount:58,method:'transfer',receivedAt:'2025-09-01T18:00:00.000Z',reference:'Anticipo recibido' },f.actor.id)
    const service=await prisma.service.findUniqueOrThrow({ where:{ reservationId:f.reservation.id } })
    const invoice=await createInvoice({ billingScope:'segment',serviceIds:[service.id],documentType:'invoice',uuid:randomUUID(),recipient:{type:'client',id:f.client.id},responsible:{type:'client',id:f.client.id},issuedAt:'2025-09-02T18:00:00.000Z',dueAt:'2025-10-01T18:00:00.000Z',dueDateReason:'Fecha del documento pactada después de regularizar' },f.actor.id,null)
    expect(Number(invoice.amountPaid)).toBe(58)
    await recordInvoicePayment(invoice.id,{idempotencyKey:randomUUID(),amount:58,method:'cash',receivedAt:'2025-10-02T18:00:00.000Z'},f.actor.id,null)
    expect((await getCommissionReport(new Date('2025-10-01'),new Date('2025-10-31'),f.driver.id)).total).toBe('15.00')
    expect((await regularizationContext(f.reservation.id,f.actor.id)).reservation.balance).toBe('0.00')
  })
  it.each(['prepaid_50','prepaid_100'] as const)('applies existing %s without recreating cash', async kind => {
    const f=await fixture(kind),amount=kind==='prepaid_50'?58:116
    const request=await prisma.paymentRequest.create({data:{folio:randomUUID(),reservationId:f.reservation.id,clientId:f.client.id,version:1,percentage:kind==='prepaid_50'?50:100,baseAmount:116,requiredAmount:amount,dueAt:new Date('2025-07-01'),status:'paid',createdById:f.actor.id}})
    await prisma.payment.create({data:{paymentRequestId:request.id,kind:'advance',amount,method:'transfer',receivedAt:new Date('2025-07-01'),recordedById:f.actor.id}})
    const {preview}=await confirm(f); expect(preview.paid).toBe(amount.toFixed(2))
    expect(await prisma.payment.count({where:{paymentRequestId:request.id}})).toBe(1)
  })
  it('rejects drivers even with a stale admin token and detects preview changes', async () => {
    const f=await fixture(); const preview=await previewRegularization(f.reservation.id,f.p,f.actor.id)
    await prisma.user.update({where:{id:f.actor.id},data:{role:'driver'}})
    await expect(confirmRegularization(f.reservation.id,{proposal:f.p,previewHash:preview.previewHash,idempotencyKey:randomUUID()},f.actor.id,null)).rejects.toMatchObject({statusCode:403})
    await prisma.user.update({where:{id:f.actor.id},data:{role:'admin'}})
    await prisma.reservation.update({where:{id:f.reservation.id},data:{pickup:'Otro origen'}})
    await expect(confirmRegularization(f.reservation.id,{proposal:f.p,previewHash:preview.previewHash,idempotencyKey:randomUUID()},f.actor.id,null)).rejects.toMatchObject({statusCode:409})
  })
  it('serializes retries and refuses a second independent command', async () => {
    const f=await fixture(), preview=await previewRegularization(f.reservation.id,f.p,f.actor.id)
    const command={proposal:f.p,previewHash:preview.previewHash,idempotencyKey:randomUUID()}
    const results=await Promise.all([confirmRegularization(f.reservation.id,command,f.actor.id,null),confirmRegularization(f.reservation.id,command,f.actor.id,null)])
    expect(results[0]).toEqual(results[1])
    await expect(confirmRegularization(f.reservation.id,{...command,idempotencyKey:randomUUID()},f.actor.id,null)).rejects.toMatchObject({statusCode:409})
    await expect(prisma.reservation.update({where:{id:f.reservation.id},data:{status:'assigned'}})).rejects.toThrow('REGULARIZATION_LOCKED')
  })
  it('rolls back a late audit failure including reservation, close, passengers and history', async () => {
    const f=await fixture(), preview=await previewRegularization(f.reservation.id,f.p,f.actor.id)
    await prisma.$executeRawUnsafe(`CREATE FUNCTION fail_regularization_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.resource = 'reservation_regularization' THEN RAISE EXCEPTION 'injected regularization failure'; END IF; RETURN NEW; END $$`)
    await prisma.$executeRawUnsafe(`CREATE TRIGGER fail_regularization_audit BEFORE INSERT ON audit_logs FOR EACH ROW EXECUTE FUNCTION fail_regularization_audit()`)
    try {
      await expect(confirmRegularization(f.reservation.id,{proposal:f.p,previewHash:preview.previewHash,idempotencyKey:randomUUID()},f.actor.id,null)).rejects.toThrow('injected regularization failure')
      expect(await prisma.reservation.findUnique({where:{id:f.reservation.id}})).toMatchObject({status:'cancelled',driverId:null,manuallyRegularizedAt:null})
      expect(await prisma.service.count({where:{reservationId:f.reservation.id}})).toBe(0)
      expect(await prisma.reservationRegularization.count({where:{reservationId:f.reservation.id}})).toBe(0)
    } finally { await prisma.$executeRawUnsafe('DROP TRIGGER fail_regularization_audit ON audit_logs'); await prisma.$executeRawUnsafe('DROP FUNCTION fail_regularization_audit()') }
  })
  it('keeps additional charges and immutable evidence without multiplying passenger totals', async () => {
    const f=await fixture(); f.p.passengers.push({name:'Segundo pasajero'}); f.p.waitingMinutes=60; f.p.waitingAmount=50; f.p.extraKm=10; f.p.extraKmAmount=20; f.p.extras=[{description:'Caseta',amount:30}]
    const evidence=await prisma.regularizationEvidence.create({data:{actorId:f.actor.id,name:'prueba.pdf',mime:'application/pdf',size:5,content:Buffer.from('%PDF-'),sha256:'test'}}); f.p.evidenceIds=[evidence.id]
    const {preview}=await confirm(f); expect(preview.total).toBe('232.00')
    const charges=await prisma.passengerCharge.findMany({where:{allocation:{service:{reservationId:f.reservation.id}}}})
    expect(charges).toHaveLength(2); expect(charges.reduce((n,c)=>n.add(c.total),new Prisma.Decimal(0)).toFixed(2)).toBe('232.00')
    await expect(prisma.regularizationEvidence.delete({where:{id:evidence.id}})).rejects.toThrow('REGULARIZATION_LOCKED')
  })
  it('includes only the remaining regularized balance in Todo al Final without another close',async()=>{
    const f=await fixture('direct'); await prisma.itinerary.update({where:{id:f.itinerary.id},data:{directCollectionMode:'at_end'}})
    await confirm(f)
    await collectRegularizedService(f.reservation.id,{idempotencyKey:randomUUID(),amount:58,method:'cash',receivedAt:'2025-08-02T18:00:00.000Z',reference:'Primer abono real'},f.actor.id)
    const last=await prisma.reservation.create({data:{folio:randomUUID(),itineraryId:f.itinerary.id,itinerarySequence:2,clientId:f.client.id,driverId:f.driver.id,passengerName:'Pasajero final',pickup:'Hotel',dropoff:'Aeropuerto',scheduledAt:new Date('2025-08-03T18:00:00Z'),status:'in_progress',operationalStatus:'finishing',channel:'phone',paymentType:'direct',budgetAmount:100}})
    await prisma.serviceQuote.create({data:{folio:randomUUID(),version:1,status:'accepted',itineraryId:f.itinerary.id,budgetTotal:100,snapshot:{},schemaVersion:1,templateVersion:'test',validUntil:new Date('2025-09-01'),publishedById:f.actor.id,acceptedAt:new Date(),lines:{create:{reservationId:last.id,reservationFolio:last.folio,sequence:1,scheduledAt:last.scheduledAt,passengerName:last.passengerName,pickup:last.pickup,dropoff:last.dropoff,passengers:1,terminalStatus:'in_progress',budgetAmount:100,paymentMethod:'cash'}}}})
    const lines=await prepareDeferredCollection(f.itinerary.id,last.id)
    expect(deferredCollectionPreview(lines).totalsByTipPercent[0]).toBe('174.00')
    await prisma.$transaction(tx=>closeDeferredCollection(tx,lines,{userId:f.actor.id,ip:null,source:'ops',tipPercent:0,paidAt:new Date('2025-08-03T19:00:00Z')}))
    expect(await prisma.service.count({where:{reservationId:f.reservation.id}})).toBe(1)
    expect((await regularizationContext(f.reservation.id,f.actor.id)).reservation.balance).toBe('0.00')
    expect((await getCommissionReport(new Date('2025-08-01'),new Date('2025-08-31'),f.driver.id)).rows.find(r=>r.reservationId===f.reservation.id)?.commission).toBe('30.00')
  })
})
