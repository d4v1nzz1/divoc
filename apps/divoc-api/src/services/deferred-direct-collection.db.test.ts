import { beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@divoc/db'
import { createReservationsBulk, completeReservation } from './reservations.service'
import { getMyTrip, registerDriverPayment } from './driver-portal.service'
import { transitionOperationalStatus } from './operational-flow.service'

const describeDatabase = process.env.RUN_DB_INTEGRATION === '1' ? describe : describe.skip

describeDatabase('deferred direct collection against migrated PostgreSQL', () => {
  beforeAll(() => {
    const url = new URL(process.env.DATABASE_URL ?? '')
    if (!['localhost', '127.0.0.1'].includes(url.hostname) || !url.pathname.includes('test')) {
      throw new Error('This test requires a dedicated local test database')
    }
  })

  it('completes two segments without receipts, then atomically collects three segments despite concurrent confirmations', async () => {
    const marker = `deferred-${Date.now()}`
    const driver = await prisma.driver.create({ data: { name: marker, license: marker, modality: 'salary' } })
    const user = await prisma.user.create({
      data: {
        name: marker,
        email: `${marker}@example.test`,
        role: 'driver',
        passwordHash: 'unusable-test-hash',
        driverId: driver.id,
      },
    })
    const segments = await createReservationsBulk(
      {
        directCollectionMode: 'at_end',
        passengers: [{ key: 'p1', name: 'Pasajero de prueba' }],
        reservations: [1, 2, 3].map((sequence) => ({
          passengerName: 'Pasajero de prueba',
          pickup: 'Origen de prueba',
          dropoff: 'Destino de prueba',
          scheduledAt: `2030-01-1${sequence}T18:00:00.000Z`,
          passengers: 1,
          luggage: 0,
          channel: 'phone' as const,
          paymentType: 'direct' as const,
          isMultiDay: false,
          budgetAmount: 100,
          passengerKeys: ['p1'],
        })),
      },
      user.id,
      null,
    )
    const first = segments[0]!,
      middle = segments[1]!,
      last = segments[2]!
    expect(first.itinerary.directCollectionMode).toBe('at_end')
    await prisma.reservation.updateMany({
      where: { itineraryId: first.itinerary.id },
      data: { driverId: driver.id, status: 'in_progress', operationalStatus: 'finishing' },
    })
    await prisma.serviceQuote.create({
      data: {
        folio: marker,
        version: 1,
        status: 'accepted',
        itineraryId: first.itinerary.id,
        budgetTotal: 300,
        snapshot: {},
        schemaVersion: 1,
        templateVersion: 'test',
        validUntil: new Date('2030-02-01'),
        publishedById: user.id,
        acceptedAt: new Date(),
        lines: {
          create: segments.map((row, index) => ({
            reservationId: row.id,
            reservationFolio: row.folio,
            sequence: index + 1,
            scheduledAt: row.scheduledAt,
            passengerName: row.passengerName,
            pickup: row.pickup,
            dropoff: row.dropoff,
            passengers: 1,
            terminalStatus: 'in_progress',
            budgetAmount: 100,
            paymentMethod: 'cash',
          })),
        },
      },
    })
    await expect(registerDriverPayment(user.id, first.id, { tip: 0 })).rejects.toThrow('último tramo')
    await expect(registerDriverPayment(user.id, last.id, { tip: 0 })).rejects.toThrow('tramos anteriores')
    for (const row of [first, middle]) {
      expect(await getMyTrip(user.id, row.id)).toMatchObject({ directCollectionDeferred: true, directCollection: null })
      const completed = await transitionOperationalStatus({
        reservationId: row.id,
        nextStatus: 'completed',
        userId: user.id,
        source: 'driver',
        allowBackward: false,
        driverOwnedOnly: true,
      })
      expect(completed.status).toBe('completed')
      expect(completed.service).toBeNull()
      await expect(
        completeReservation(row.id, { fare: 100, tip: 0, paymentMethod: 'cash' }, user.id, null),
      ).rejects.toThrow('Todo al Final')
    }
    expect(await prisma.payment.count({ where: { recordedById: user.id } })).toBe(0)
    expect(await getMyTrip(user.id, last.id)).toMatchObject({
      directCollectionDeferred: false,
      directCollection: { segmentCount: 3, subtotal: '300.00', totalsByTipPercent: { 0: '348.00', 10: '382.80' } },
    })
    const responses = await Promise.all([
      registerDriverPayment(user.id, last.id, { tip: 0, tipPercent: 10, experience: 'excellent', paymentMethod: 'transfer' }),
      registerDriverPayment(user.id, last.id, { tip: 0, tipPercent: 10, experience: 'excellent', paymentMethod: 'transfer' }),
    ])
    expect(responses.every((row) => row.operationalStatus === 'completed')).toBe(true)
    const services = await prisma.service.findMany({
      where: { reservation: { itineraryId: first.itinerary.id } },
      include: { payment: true },
    })
    expect(services).toHaveLength(3)
    expect(services.every((service) => service.paidAt && service.payment != null)).toBe(true)
    expect(services.every(service => service.paymentMethod === 'transfer' && service.payment?.method === 'transfer')).toBe(true)
    expect(await prisma.reservationEvent.count({ where: { reservation: { itineraryId: first.itinerary.id },
      type: 'direct_payment_method_set', previousValue: 'cash', newValue: 'transfer', source: 'driver' } })).toBe(3)
    expect(await prisma.serviceQuoteLine.count({ where: { quote: { itineraryId: first.itinerary.id }, paymentMethod: 'cash' } })).toBe(3)
    expect(services.reduce((total, service) => total + Number(service.total), 0)).toBeCloseTo(382.8, 2)
    expect(await prisma.payment.count({ where: { recordedById: user.id } })).toBe(3)
    await registerDriverPayment(user.id, last.id, { tip: 0 })
    expect(await prisma.payment.count({ where: { recordedById: user.id } })).toBe(3)
  }, 30000)
})
