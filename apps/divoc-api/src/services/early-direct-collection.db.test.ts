import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@divoc/db'
import { createReservationsBulk } from './reservations.service'
import { getEarlyCollectionPreview, registerDriverPayment } from './driver-portal.service'
import { transitionOperationalStatus } from './operational-flow.service'

const describeDatabase = process.env.RUN_DB_INTEGRATION === '1' ? describe : describe.skip

async function fixture() {
  const marker = `early-${randomUUID()}`
  const driver = await prisma.driver.create({ data: { name: marker, license: marker, modality: 'salary' } })
  const user = await prisma.user.create({ data: { name: marker, email: `${marker}@example.test`, role: 'driver', passwordHash: 'unusable-test-hash', driverId: driver.id } })
  const vehicle = await prisma.vehicle.create({ data: { plate: marker, brand: 'Test', model: 'Test', year: 2026, capacity: 3 } })
  const rateGroup = await prisma.rateGroup.create({ data: { name: marker, rates: { create: { vehicleClass: 'sedan', serviceType: 'waiting_hour', amount: 25 } } } })
  const rows = await createReservationsBulk({
    directCollectionMode: 'at_end', rateGroupId: rateGroup.id, passengers: [{ key: 'p1', name: 'Pasajero de prueba' }],
    reservations: [1, 2, 3, 4, 5, 6].map(sequence => ({
      passengerName: 'Pasajero de prueba', pickup: 'Origen de prueba', dropoff: 'Destino de prueba',
      scheduledAt: `2030-01-1${sequence}T18:00:00.000Z`, passengers: 1, luggage: 0,
      channel: 'phone' as const, paymentType: 'direct' as const, isMultiDay: false, budgetAmount: 100,
      passengerKeys: ['p1'], category: 'local' as const,
    })),
  }, user.id, null)
  const itineraryId = rows[0]!.itinerary.id
  for (const [index, row] of rows.entries()) {
    await prisma.reservation.update({ where: { id: row.id }, data: {
      driverId: driver.id, vehicleId: vehicle.id, status: index < 2 ? 'completed' : index === 2 ? 'in_progress' : 'assigned',
      operationalStatus: index < 2 ? 'completed' : index === 2 ? 'finishing' : 'assigned',
    } })
    // Include WT on unused segments too: their marks must never enter this collection.
    await prisma.reservationEvent.createMany({ data: Array.from({ length: index + 1 }, () => ({
      reservationId: row.id, type: 'waiting_time_registered' as const, source: 'system' as const,
    })) })
  }
  await prisma.serviceQuote.create({ data: {
    folio: marker, version: 1, status: 'accepted', itineraryId, budgetTotal: 600, snapshot: {}, schemaVersion: 1,
    templateVersion: 'test', validUntil: new Date('2030-02-01'), publishedById: user.id, acceptedAt: new Date(),
    lines: { create: rows.map((row, index) => ({ reservationId: row.id, reservationFolio: row.folio, sequence: index + 1,
      scheduledAt: row.scheduledAt, passengerName: row.passengerName, pickup: row.pickup, dropoff: row.dropoff,
      passengers: 1, terminalStatus: 'in_progress', budgetAmount: 100, paymentMethod: 'cash' })) },
  } })
  return { user, driver, vehicle, rows, itineraryId, currentId: rows[2]!.id }
}

describeDatabase('early closure of Todo al Final against PostgreSQL', () => {
  beforeAll(() => {
    const url = new URL(process.env.DATABASE_URL ?? '')
    if (!['localhost', '127.0.0.1'].includes(url.hostname) || !url.pathname.includes('test')) throw new Error('Dedicated local test database required')
  })

  it('previews without writes, collects legs 1–3 plus their WT, cancels 4–6 and remains idempotent under concurrent taps', async () => {
    const { user, rows, itineraryId, currentId } = await fixture()
    const preview = await getEarlyCollectionPreview(user.id, currentId)
    expect(preview.directCollectionBlockReason).toBeNull()
    expect(preview).toMatchObject({ directCollection: { quotedAmount: '300.00', waitingAmount: '150.00', subtotal: '450.00',
      segmentCount: 3, totalsByTipPercent: { 0: '522.00' }, segments: [{ sequence: 1, waitingAmount: '25.00' }, { sequence: 2, waitingAmount: '50.00' }, { sequence: 3, waitingAmount: '75.00' }] },
      earlyClosure: { remainingSegments: [{ sequence: 4 }, { sequence: 5 }, { sequence: 6 }] } })
    expect(await prisma.service.count({ where: { reservation: { itineraryId } } })).toBe(0)
    expect(await prisma.reservation.count({ where: { itineraryId, status: 'cancelled' } })).toBe(0)
    const data = { tip: 0, tipPercent: 0 as const, earlyClosureReason: 'El cliente ya no requiere los siguientes tramos', paymentMethod: 'card_zettle' as const }
    await Promise.all([registerDriverPayment(user.id, currentId, data), registerDriverPayment(user.id, currentId, data)])
    const saved = await prisma.reservation.findMany({ where: { itineraryId }, orderBy: { itinerarySequence: 'asc' }, include: { service: { include: { payment: true } } } })
    expect(saved.map(row => row.status)).toEqual(['completed', 'completed', 'completed', 'cancelled', 'cancelled', 'cancelled'])
    expect(saved.slice(0, 3).map(row => Number(row.service?.fare))).toEqual([125, 150, 175])
    expect(saved.slice(0, 3).every(row => row.service?.paidAt && row.service.payment)).toBe(true)
    expect(saved.slice(0, 3).every(row => row.service?.paymentMethod === 'card_zettle' && row.service.payment?.method === 'card_zettle')).toBe(true)
    expect(await prisma.reservationEvent.count({ where: { reservation: { itineraryId }, type: 'direct_payment_method_set',
      previousValue: 'cash', newValue: 'card_zettle', reason: 'Solicitud del pasajero' } })).toBe(3)
    expect(await prisma.serviceQuoteLine.count({ where: { quote: { itineraryId }, paymentMethod: 'cash' } })).toBe(6)
    expect(saved.slice(3).every(row => row.service === null && row.cancellationReason === data.earlyClosureReason)).toBe(true)
    expect(saved.reduce((total, row) => total + Number(row.service?.total ?? 0), 0)).toBe(522)
    expect(await prisma.reservationEvent.count({ where: { reservationId: { in: rows.slice(3).map(row => row.id) }, type: 'service_cancelled', source: 'driver', reason: data.earlyClosureReason } })).toBe(3)
    await registerDriverPayment(user.id, currentId, data)
    expect(await prisma.payment.count({ where: { recordedById: user.id } })).toBe(3)
    await expect(transitionOperationalStatus({ reservationId: rows[3]!.id, nextStatus: 'en_route_pickup', userId: user.id, source: 'driver', allowBackward: false, driverOwnedOnly: true })).rejects.toMatchObject({ statusCode: 422 })
  }, 30000)

  it('rejects closing when a later segment has started without cancelling or collecting anything', async () => {
    const { user, rows, itineraryId, currentId } = await fixture()
    await prisma.reservation.update({ where: { id: rows[3]!.id }, data: { status: 'in_progress', operationalStatus: 'in_transit', startedAt: new Date() } })
    expect(await getEarlyCollectionPreview(user.id, currentId)).toMatchObject({ directCollection: null, directCollectionBlockReason: expect.stringContaining('posterior ya inició') })
    await expect(registerDriverPayment(user.id, currentId, { tip: 0, earlyClosureReason: 'Cambio de planes' })).rejects.toMatchObject({ statusCode: 422 })
    expect(await prisma.service.count({ where: { reservation: { itineraryId } } })).toBe(0)
    expect(await prisma.reservation.count({ where: { itineraryId, status: 'cancelled' } })).toBe(0)
  }, 30000)

  it('rejects an unassigned caller and a pending earlier segment', async () => {
    const { user, rows, itineraryId, currentId } = await fixture()
    await expect(getEarlyCollectionPreview(randomUUID(), currentId)).rejects.toMatchObject({ statusCode: 404 })
    await expect(registerDriverPayment(randomUUID(), currentId, { tip: 0, earlyClosureReason: 'Cambio de planes' })).rejects.toMatchObject({ statusCode: 404 })
    await prisma.reservation.update({ where: { id: rows[0]!.id }, data: { status: 'in_progress', operationalStatus: 'finishing' } })
    await expect(registerDriverPayment(user.id, currentId, { tip: 0, earlyClosureReason: 'Cambio de planes' })).rejects.toThrow('tramos anteriores')
    expect(await prisma.payment.count({ where: { recordedById: user.id } })).toBe(0)
    expect(await prisma.reservation.count({ where: { itineraryId, status: 'cancelled' } })).toBe(0)
  }, 30000)

  it('rolls back cancellations if the financial write fails', async () => {
    const { user, rows, itineraryId, currentId } = await fixture()
    // Exceed Service.fare precision with a large accepted quote. This forces an actual DB write failure after cancellation.
    await prisma.serviceQuoteLine.updateMany({ where: { reservationId: rows[0]!.id }, data: { budgetAmount: 100000000 } })
    await expect(registerDriverPayment(user.id, currentId, { tip: 0, earlyClosureReason: 'Cambio de planes', paymentMethod: 'transfer' })).rejects.toThrow(/overflow|out of range|precision/i)
    expect(await prisma.service.count({ where: { reservation: { itineraryId } } })).toBe(0)
    expect(await prisma.reservation.count({ where: { itineraryId, status: 'cancelled' } })).toBe(0)
    expect(await prisma.reservationEvent.count({ where: { reservation: { itineraryId }, type: 'service_cancelled' } })).toBe(0)
    expect(await prisma.reservationEvent.count({ where: { reservation: { itineraryId }, type: 'direct_payment_method_set' } })).toBe(0)
  }, 30000)
})
