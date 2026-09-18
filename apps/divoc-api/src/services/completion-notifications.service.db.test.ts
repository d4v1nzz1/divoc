import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { prisma, type Reservation } from '@divoc/db'
import { createCompletionNotification, lockCompletionItinerary } from './completion-notifications.service'
import { registerDriverPayment } from './driver-portal.service'
import { transitionOperationalStatus } from './operational-flow.service'
import { emitToOps } from '../realtime/socket'

vi.mock('../realtime/socket', () => ({ emitToOps: vi.fn(), emitToDriver: vi.fn(), emitToPassenger: vi.fn(), emitDashboardUpdate: vi.fn() }))

const describeDatabase = process.env.RUN_DB_INTEGRATION === '1' ? describe : describe.skip

async function fixture(mode: 'per_segment' | 'at_end' = 'per_segment', count = 2, paymentType: 'direct' | 'cxc' = 'direct') {
  const marker = randomUUID()
  const driver = await prisma.driver.create({ data: { name: marker, license: marker, modality: 'salary' } })
  const user = await prisma.user.create({ data: { name: marker, email: `${marker}@example.test`, role: 'driver', passwordHash: 'test-only', driverId: driver.id } })
  const itinerary = await prisma.itinerary.create({ data: { folio: `ITN-TEST-${marker}`, directCollectionMode: mode } })
  const rows: Reservation[] = []
  for (let i = 0; i < count; i++) {
    rows.push(await prisma.reservation.create({ data: {
      itineraryId: itinerary.id, itinerarySequence: i + 1, folio: `RSV-TEST-${marker}-${i + 1}`,
      passengerName: 'Test', pickup: `Origen ${i + 1}`, dropoff: `Destino ${i + 1}`, scheduledAt: new Date('2030-01-15T18:00:00Z'),
      channel: 'phone', paymentType, driverId: driver.id, category: 'local', budgetAmount: (i + 1) * 100,
      status: 'in_progress', operationalStatus: 'finishing',
    } }))
  }
  await prisma.serviceQuote.create({ data: {
    itineraryId: itinerary.id, folio: `COT-TEST-${marker}`, status: 'accepted', version: 1,
    budgetTotal: 9999, snapshot: {}, schemaVersion: 1, templateVersion: 'test', validUntil: new Date('2031-01-01'),
    publishedById: user.id, acceptedAt: new Date(),
    lines: { create: rows.map(row => ({ reservationId: row.id, reservationFolio: row.folio, sequence: row.itinerarySequence,
      scheduledAt: row.scheduledAt, passengerName: row.passengerName, pickup: row.pickup, dropoff: row.dropoff,
      passengers: 1, terminalStatus: 'in_progress', budgetAmount: row.budgetAmount!, paymentMethod: 'cash' })) },
  } })
  const complete = (id: string) => transitionOperationalStatus({ reservationId: id, nextStatus: 'completed', userId: user.id, source: 'driver', allowBackward: false, driverOwnedOnly: true })
  const notifications = () => prisma.notification.findMany({ where: { reservationId: { in: rows.map(row => row.id) } }, orderBy: { createdAt: 'asc' } })
  return { user, itinerary, rows, complete, notifications }
}

describeDatabase('completion notifications against PostgreSQL', () => {
  beforeAll(() => {
    const url = new URL(process.env.DATABASE_URL ?? '')
    if (!url.pathname.toLowerCase().includes('test')) throw new Error('Test database required')
  })

  it('announces the next leg, then the actual sum collected including taxes and tips, once', async () => {
    const f = await fixture()
    await registerDriverPayment(f.user.id, f.rows[0]!.id, { tip: 10 })
    let notifications = await f.notifications()
    expect(notifications).toHaveLength(1)
    expect(notifications[0]).toMatchObject({ type: 'segment_completed', audience: 'shared', data: {
      nextReservationId: f.rows[1]!.id, nextReservationFolio: f.rows[1]!.folio, nextPickup: 'Origen 2', nextDropoff: 'Destino 2',
    } })
    expect(emitToOps).toHaveBeenCalledWith('notification:created', expect.objectContaining({ id: notifications[0]!.id }))
    await registerDriverPayment(f.user.id, f.rows[1]!.id, { tip: 20 })
    await registerDriverPayment(f.user.id, f.rows[1]!.id, { tip: 20 })
    notifications = await f.notifications()
    expect(notifications).toHaveLength(2)
    expect(notifications[1]).toMatchObject({ type: 'service_completed', data: { collectedAmount: '382.80', currency: 'MXN' } })
  }, 30000)

  it('waits for final collection in Todo al Final', async () => {
    const f = await fixture('at_end')
    await f.complete(f.rows[0]!.id)
    expect((await f.notifications()).map(row => row.type)).toEqual(['segment_completed'])
    await registerDriverPayment(f.user.id, f.rows[1]!.id, { tip: 0, tipPercent: 10 })
    expect((await f.notifications())[1]).toMatchObject({ type: 'service_completed', data: { collectedAmount: '382.80' } })
  }, 30000)

  it('excludes cancelled future legs from early closure and collected amount', async () => {
    const f = await fixture('at_end', 3)
    await prisma.reservation.update({ where: { id: f.rows[2]!.id }, data: { status: 'assigned', operationalStatus: 'assigned' } })
    await f.complete(f.rows[0]!.id)
    await registerDriverPayment(f.user.id, f.rows[1]!.id, { tip: 0, earlyClosureReason: 'Fin anticipado solicitado' })
    expect((await f.notifications())[1]).toMatchObject({ type: 'service_completed', data: { collectedAmount: '348.00', segmentCount: 2 } })
  }, 30000)

  it('serializes concurrent completions and never presents an unpaid quote as collected', async () => {
    const f = await fixture('per_segment', 2, 'cxc')
    await Promise.all(f.rows.map(row => f.complete(row.id)))
    const notifications = await f.notifications()
    expect(notifications.filter(row => row.type === 'segment_completed')).toHaveLength(1)
    expect(notifications.filter(row => row.type === 'service_completed')).toHaveLength(1)
    expect(notifications.find(row => row.type === 'service_completed')).toMatchObject({ data: { collectedAmount: '0.00' } })
    const last = notifications.find(row => row.type === 'service_completed')!
    const duplicate = await prisma.$transaction(async tx => {
      await lockCompletionItinerary(tx, f.itinerary.id)
      return createCompletionNotification(tx, f.itinerary.id, last.reservationId!)
    })
    expect(duplicate).toBeNull()
  }, 30000)

  it('rolls back the notification together with completion', async () => {
    const f = await fixture('per_segment', 1, 'cxc')
    await expect(prisma.$transaction(async tx => {
      await lockCompletionItinerary(tx, f.itinerary.id)
      await tx.reservation.update({ where: { id: f.rows[0]!.id }, data: { status: 'completed', operationalStatus: 'completed' } })
      expect(await createCompletionNotification(tx, f.itinerary.id, f.rows[0]!.id)).not.toBeNull()
      throw new Error('rollback verification')
    })).rejects.toThrow('rollback verification')
    expect(await f.notifications()).toHaveLength(0)
    expect(await prisma.reservation.findUnique({ where: { id: f.rows[0]!.id } })).toMatchObject({ status: 'in_progress' })
  }, 30000)

  it('counts advances once and only the invoice amount applied to this service', async () => {
    const f = await fixture('per_segment', 1, 'cxc')
    const service = await prisma.service.create({ data: { reservationId: f.rows[0]!.id, fare: 100, total: 116 } })
    const allocation = await prisma.passengerServiceAllocation.create({ data: { serviceId: service.id, subjectKey: 'test', passengerName: 'Test' } })
    const charge = await prisma.passengerCharge.create({ data: { allocationId: allocation.id, total: 116 } })
    const request = await prisma.paymentRequest.create({ data: {
      reservationId: f.rows[0]!.id, folio: `ADV-${randomUUID()}`, version: 1, percentage: 50, baseAmount: 100, requiredAmount: 50, dueAt: new Date(),
    } })
    const advance = await prisma.payment.create({ data: { paymentRequestId: request.id, kind: 'advance', amount: 50, method: 'cash', receivedAt: new Date() } })
    await prisma.paymentApplication.create({ data: { paymentId: advance.id, passengerChargeId: charge.id, amount: 50 } })
    const client = await prisma.client.create({ data: { name: 'Test', rfc: randomUUID() } })
    const invoice = await prisma.invoice.create({ data: { clientId: client.id, recipientClientId: client.id, recipientName: 'Test', amount: 1000, issuedAt: new Date(), dueAt: new Date() } })
    const invoicePayment = await prisma.payment.create({ data: { invoiceId: invoice.id, kind: 'invoice', amount: 1000, method: 'transfer', receivedAt: new Date() } })
    await prisma.paymentApplication.create({ data: { paymentId: invoicePayment.id, passengerChargeId: charge.id, amount: 25 } })
    await f.complete(f.rows[0]!.id)
    expect((await f.notifications())[0]).toMatchObject({ type: 'service_completed', data: { collectedAmount: '75.00' } })
  }, 30000)
})
