import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@divoc/db'
import { registerDriverPayment } from './driver-portal.service'

const describeDatabase = process.env.RUN_DB_INTEGRATION === '1' ? describe : describe.skip

async function fixture() {
  const marker = `method-${randomUUID()}`
  const user = await prisma.user.create({ data: {
    name: marker, email: `${marker}@example.test`, role: 'driver', passwordHash: 'unusable-test-hash',
    driver: { create: { name: marker, license: marker, modality: 'salary' } },
  } })
  const itinerary = await prisma.itinerary.create({ data: { folio: marker } })
  const reservation = await prisma.reservation.create({ data: {
    folio: marker, itineraryId: itinerary.id, passengerName: 'Pasajero de prueba',
    pickup: 'Origen', dropoff: 'Destino', channel: 'phone', scheduledAt: new Date('2030-01-12T18:00:00Z'),
    paymentType: 'direct', status: 'in_progress', operationalStatus: 'finishing',
    driverId: user.driverId, budgetAmount: 100, authorizedPaymentMethod: 'cash',
  } })
  await prisma.serviceQuote.create({ data: {
    folio: marker, itineraryId: itinerary.id, version: 1, status: 'accepted', budgetTotal: 100,
    snapshot: {}, schemaVersion: 2, templateVersion: 'test', validUntil: new Date('2030-02-01'),
    publishedById: user.id, acceptedAt: new Date(),
    lines: { create: {
      reservationId: reservation.id, reservationFolio: reservation.folio, sequence: 1,
      scheduledAt: reservation.scheduledAt, passengerName: reservation.passengerName,
      pickup: reservation.pickup, dropoff: reservation.dropoff, passengers: 1,
      terminalStatus: 'in_progress', budgetAmount: 100, paymentMethod: 'cash',
    } },
  } })
  return { user, reservation }
}

describeDatabase('actual driver collection method against PostgreSQL', () => {
  beforeAll(() => {
    const url = new URL(process.env.DATABASE_URL ?? '')
    if (!['localhost', '127.0.0.1'].includes(url.hostname) || !url.pathname.includes('test')) {
      throw new Error('Dedicated local test database required')
    }
  })

  it('commits one method and one audit under competing submissions, preserving the accepted quote', async () => {
    const { user, reservation } = await fixture()
    const results = await Promise.all([
      registerDriverPayment(user.id, reservation.id, { tip: 0, paymentMethod: 'transfer' }),
      registerDriverPayment(user.id, reservation.id, { tip: 0, paymentMethod: 'card_zettle' }),
    ])
    expect(results[0].service?.paymentMethod).toBe(results[1].service?.paymentMethod)
    const saved = await prisma.service.findUniqueOrThrow({ where: { reservationId: reservation.id }, include: { payment: true } })
    expect(['transfer', 'card_zettle']).toContain(saved.paymentMethod)
    expect(saved.payment?.method).toBe(saved.paymentMethod)
    expect(Number(saved.total)).toBe(116)
    const events = await prisma.reservationEvent.findMany({ where: { reservationId: reservation.id, type: 'direct_payment_method_set' } })
    expect(events).toHaveLength(1)
    expect(events[0]).toMatchObject({ previousValue: 'cash', newValue: saved.paymentMethod,
      source: 'driver', actorUserId: user.id, reason: 'Solicitud del pasajero' })
    const audits = await prisma.auditLog.findMany({ where: { resourceId: reservation.id } })
    expect(audits.filter(row => (row.payload as { scope?: string })?.scope === 'collection')).toHaveLength(1)
    expect(await prisma.serviceQuoteLine.findFirst({ where: { reservationId: reservation.id } })).toMatchObject({ paymentMethod: 'cash' })
    expect(await prisma.reservation.findUnique({ where: { id: reservation.id } })).toMatchObject({ authorizedPaymentMethod: 'cash' })
    const retried = await registerDriverPayment(user.id, reservation.id, { tip: 0, paymentMethod: 'check' })
    expect(retried.service?.paymentMethod).toBe(saved.paymentMethod)
    expect(await prisma.payment.count({ where: { serviceId: saved.id } })).toBe(1)
  }, 30000)

  it('keeps the original method when omitted and does not record a false change', async () => {
    const { user, reservation } = await fixture()
    const result = await registerDriverPayment(user.id, reservation.id, { tip: 0 })
    expect(result.service?.paymentMethod).toBe('cash')
    expect(await prisma.reservationEvent.count({ where: { reservationId: reservation.id, type: 'direct_payment_method_set' } })).toBe(0)
  }, 30000)
})
