import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { prisma } from '@divoc/db'
import type { ConsolidationPayload } from '@divoc/shared-types'
import { confirmConsolidation, previewConsolidation, closeConsolidation, reverseConsolidation } from './consolidations.service'
import { updateServiceSchedule } from './service-schedules.service'
import { getOperationsGantt } from './operations-gantt.service'
import { getTripsReport, getRevenueReport } from './reports.service'
import { getMyTrips, registerDriverPayment } from './driver-portal.service'
import { getTripByToken } from './passenger-portal.service'
import { transitionOperationalStatus } from './operational-flow.service'
import { createInvoice } from './invoices.service'
import { calculateCreditExposure } from './credit-alerts.service'
import { updateServiceCreditTerms } from './service-credit-terms.service'

const db = process.env.RUN_CONSOLIDATION_DB === '1' ? describe : describe.skip

async function fixture(pax = [1, 3], paymentType: 'cxc' | 'direct' = 'cxc') {
  const marker = randomUUID()
  const user = await prisma.user.create({ data: { name: marker, email: `${marker}@example.test`, role: 'ops', passwordHash: 'unusable' } })
  const client = await prisma.client.create({ data: { name: marker, rfc: marker } })
  const driver = await prisma.driver.create({ data: { name: marker, license: marker, modality: 'salary', status: 'available' } })
  const driverUser = await prisma.user.create({ data: { name: marker, email: `${marker}-driver@example.test`, role: 'driver', passwordHash: 'unusable', driverId: driver.id } })
  const vehicle = await prisma.vehicle.create({ data: { plate: marker, brand: 'Test', model: 'Test', year: 2026, capacity: 20, status: 'available' } })
  const rows = []
  const stops = []
  for (const [i, passengers] of pax.entries()) {
    const itinerary = await prisma.itinerary.create({ data: { folio: `${marker}-${i}`, clientId: client.id, designStatus: 'confirmed' } })
    const r = await prisma.reservation.create({ data: { folio: `${marker}-${i}`, itineraryId: itinerary.id, itinerarySequence: 1, clientId: client.id,
      passengerName: `Group ${i}`, passengers, pickup: `Hotel ${i}`, dropoff: 'Airport', scheduledAt: new Date('2026-09-25T18:00:00Z'), scheduledEndAt: new Date('2026-09-25T19:00:00Z'),
      status: 'confirmed', paymentType, channel: 'phone', budgetAmount: '2585.51', passengerToken: randomUUID().replaceAll('-', '').repeat(2),
    } })
    const pickup = await prisma.reservationStop.create({ data: { reservationId: r.id, sequence: 1, address: r.pickup, plannedAt: r.scheduledAt } })
    const dropoff = await prisma.reservationStop.create({ data: { reservationId: r.id, sequence: 2, address: r.dropoff, plannedAt: r.scheduledEndAt! } })
    for (let p = 0; p < passengers; p++) {
      const passenger = await prisma.itineraryPassenger.create({ data: { itineraryId: itinerary.id, sequence: p + 1, name: `${marker}-${i}-${p}` } })
      await prisma.reservationPassenger.create({ data: { reservationId: r.id, itineraryPassengerId: passenger.id, pickupStopId: pickup.id, dropoffStopId: dropoff.id } })
    }
    rows.push(r)
    stops.push({ reservationStopId: pickup.id, plannedAt: pickup.plannedAt.toISOString() }, { reservationStopId: dropoff.id, plannedAt: dropoff.plannedAt.toISOString() })
  }
  const payload: ConsolidationPayload = { reservationIds: rows.map(r => r.id), driverId: driver.id, vehicleId: vehicle.id, total: '2585.51', collectionMethod: 'cash',
    stops: stops.sort((a, b) => a.plannedAt.localeCompare(b.plannedAt)), costCenters: rows.map((r, i) => ({ reservationId: r.id, name: `CC ${i}` })),
    authorization: { contact: 'Contacto autorizado', authorizedAt: new Date().toISOString(), medium: 'email', evidence: 'Correo TEST, consolidación y reparto autorizados', accepted: true } }
  return { user, driverUser, driver, vehicle, client, rows, payload }
}
async function confirm(f: Awaited<ReturnType<typeof fixture>>) {
  const preview = await previewConsolidation(f.payload)
  const input = { proposal: f.payload, previewHash: preview.previewHash, idempotencyKey: randomUUID() }
  return { result: await confirmConsolidation(input, f.user.id), input, preview }
}

db('consolidation integration with isolated PostgreSQL', () => {
  beforeAll(() => {
    const url = new URL(process.env.DATABASE_URL ?? '')
    if (!['localhost', '127.0.0.1'].includes(url.hostname) || url.pathname !== '/consolidation_test') throw new Error('Dedicated local consolidation_test required')
  })
  it('preserves identity, operates once, closes separately and invoices the exact 1 + 3 example', async () => {
    const f = await fixture()
    await updateServiceCreditTerms(f.rows[0]!.id, { kind: 'agreement', agreedDueAt: '2026-10-20T17:30:00.000Z',
      expectedUpdatedAt: f.rows[0]!.updatedAt.toISOString(), reason: 'Fecha pactada antes de consolidar', reference: 'Correo de autorización' }, f.user.id, null)
    const { result, input } = await confirm(f)
    expect((await confirmConsolidation(input, f.user.id)).id).toBe(result.id)
    const original = await prisma.reservation.findMany({ where: { id: { in: f.rows.map(r => r.id) } }, orderBy: { passengers: 'asc' } })
    expect(original.map(r => r.passengers)).toEqual([1, 3])
    expect(original.every(r => !r.mergedIntoId && r.consolidationId === result.id)).toBe(true)
    expect(result.participations.find(p => p.passengers === 1)!.amount.toFixed(2)).toBe('646.38')
    expect(result.participations.find(p => p.passengers === 3)!.amount.toFixed(2)).toBe('1939.13')
    expect((await calculateCreditExposure(f.client.id)).total.toFixed(2)).toBe('2585.51')
    const gantt = await getOperationsGantt('2026-09-25')
    expect(gantt.trips.filter(r => r.vehicleId === f.vehicle.id)).toHaveLength(1)
    const passenger = await getTripByToken(f.rows[0]!.passengerToken!)
    expect(passenger!.folio).toBe(f.rows[0]!.folio)
    expect(passenger!.vehicle!.plate).toBe(f.vehicle.plate)
    expect(passenger!.stops).toHaveLength(2)
    // Driver day filtering must use the fixture's day, not the machine's date.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-09-25T18:00:00Z'))
    let trips: Awaited<ReturnType<typeof getMyTrips>>
    try { trips = await getMyTrips(f.driverUser.id) } finally { vi.useRealTimers() }
    expect(trips).toHaveLength(1)
    expect(trips[0]!.passengers).toBe(4)
    for (const nextStatus of ['en_route_pickup', 'at_point', 'passenger_on_board', 'in_transit', 'finishing', 'completed'] as const) {
      await transitionOperationalStatus({ reservationId: result.operation.id, nextStatus, userId: f.driverUser.id, source: 'driver', allowBackward: false, driverOwnedOnly: true })
    }
    await prisma.reservation.update({ where: { id: result.operation.id }, data: { completedAt: new Date('2026-09-25T19:00:00Z') } })
    await closeConsolidation(result.id, f.user.id, 'transfer')
    await closeConsolidation(result.id, f.user.id, 'transfer')
    const services = await prisma.service.findMany({ where: { reservationId: { in: f.rows.map(r => r.id) } }, include: { passengerAllocations: { include: { charges: true } } } })
    expect(services).toHaveLength(2)
    expect(services.find(service => service.reservationId === f.rows[0]!.id)?.scheduledCollectionAt?.toISOString()).toBe('2026-10-20T17:30:00.000Z')
    expect(services.find(service => service.reservationId === f.rows[1]!.id)?.scheduledCollectionAt?.toISOString()).toBe('2026-09-26T05:59:59.999Z')
    const exposure = await calculateCreditExposure(f.client.id)
    expect(exposure.openBudgetBalance.toFixed(2)).toBe('0.00')
    expect(exposure.total.toFixed(2)).toBe('2585.51')
    expect(services.reduce((n, s) => n + Number(s.total), 0).toFixed(2)).toBe('2585.51')
    expect(await prisma.service.count({ where: { reservationId: result.operation.id } })).toBe(0)
    const report = await getTripsReport({ from: new Date('2026-09-25'), to: new Date('2026-09-26'), clientId: f.client.id })
    expect(report.summary.total).toBe(1)
    expect(report.summary.revenue.toFixed(2)).toBe('2585.51')
    expect(Number(report.reservations[0]!.service!.total).toFixed(2)).toBe('2585.51')
    const revenue = await getRevenueReport({ from: new Date('2026-09-25'), to: new Date('2026-09-26'), clientId: f.client.id })
    expect(revenue.summary.totalRevenue.toFixed(2)).toBe('2585.51')
    for (const s of services) {
      const invoice = await createInvoice({ billingScope: 'segment', serviceIds: [s.id], clientId: f.client.id, documentType: 'invoice', recipient: { type: 'client', id: f.client.id }, responsible: { type: 'client', id: f.client.id }, issuedAt: '2026-09-25T20:00:00Z', dueAt: '2026-10-25T20:00:00Z', dueDateReason: 'Fecha documental pactada por el cliente' } as Parameters<typeof createInvoice>[0], f.user.id, null)
      const lines = await prisma.invoiceLine.findMany({ where: { invoiceId: invoice.id } })
      expect(lines.every(l => l.reservationId === s.reservationId && l.consolidationCostCenter === s.consolidationCostCenter)).toBe(true)
      expect(lines.reduce((sum, l) => sum + Number(l.total), 0).toFixed(2)).toBe(s.total.toFixed(2))
    }
    const beforeCorrections = await prisma.service.findMany({ where: { reservationId: { in: f.rows.map(r => r.id) } }, orderBy: { id: 'asc' } })
    for (const id of [result.operation.id, ...f.rows.map(row => row.id)]) {
      const r = await prisma.reservation.findUniqueOrThrow({ where: { id } })
      await updateServiceSchedule(id, { kind: 'actual', actualServiceAt: '2026-09-24T11:00:00.000Z', expectedUpdatedAt: r.updatedAt.toISOString(), reason: 'Corrección documentada del cliente' }, f.user.id, null)
      expect((await prisma.reservation.findUniqueOrThrow({ where: { id } })).scheduledAt).toEqual(r.scheduledAt)
    }
    expect(await prisma.service.findMany({ where: { reservationId: { in: f.rows.map(r => r.id) } }, orderBy: { id: 'asc' } })).toEqual(beforeCorrections)
    await expect(reverseConsolidation(result.id, f.user.id)).rejects.toThrow()
  })
  it('rejects stale authorization and incompatible capacity without partial writes', async () => {
    const f = await fixture(); const preview = await previewConsolidation(f.payload)
    await prisma.reservation.update({ where: { id: f.rows[0]!.id }, data: { budgetAmount: 10 } })
    await expect(confirmConsolidation({ proposal: f.payload, previewHash: preview.previewHash, idempotencyKey: randomUUID() }, f.user.id)).rejects.toThrow('cambiaron')
    await prisma.vehicle.update({ where: { id: f.vehicle.id }, data: { capacity: 3 } })
    await expect(previewConsolidation(f.payload)).rejects.toThrow('capacidad')
    expect(await prisma.consolidation.count({ where: { createdById: f.user.id } })).toBe(0)
  })
  it('supports 3 reservations and reverses before departure preserving schedules and history', async () => {
    const f = await fixture([1, 2, 3]); const { result } = await confirm(f)
    expect(result.participations).toHaveLength(3)
    await reverseConsolidation(result.id, f.user.id)
    const rows = await prisma.reservation.findMany({ where: { id: { in: f.rows.map(r => r.id) } } })
    expect(rows.every(r => !r.consolidationId && r.status === 'confirmed' && !r.driverId && !r.vehicleId)).toBe(true)
    expect(await prisma.service.count({ where: { reservationId: { in: f.rows.map(r => r.id) } } })).toBe(0)
  })
  it('protects approved source data and manifests even through legacy database writes', async () => {
    const f = await fixture(); const { result } = await confirm(f)
    await expect(prisma.reservation.update({ where: { id: f.rows[0]!.id }, data: { passengers: 2 } })).rejects.toThrow('CONSOLIDATION_LOCKED')
    await expect(prisma.reservationPassenger.deleteMany({ where: { reservationId: f.rows[0]!.id } })).rejects.toThrow('CONSOLIDATION_LOCKED')
    await expect(prisma.reservation.update({ where: { id: result.operation.id }, data: { budgetAmount: 1 } })).rejects.toThrow('CONSOLIDATION_LOCKED')
    expect((await prisma.reservation.findUniqueOrThrow({ where: { id: f.rows[0]!.id } })).passengers).toBe(1)
  })
  it('serializes competing confirmations and prevents duplicate participation', async () => {
    const f = await fixture(); const preview = await previewConsolidation(f.payload)
    const results = await Promise.allSettled([1, 2].map(() => confirmConsolidation({ proposal: f.payload, previewHash: preview.previewHash, idempotencyKey: randomUUID() }, f.user.id)))
    expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1)
    expect(await prisma.consolidation.count({ where: { createdById: f.user.id } })).toBe(1)
  })
  it('collects a direct trip once from the driver and creates only allocated receipts', async () => {
    const f = await fixture([1, 3], 'direct'); const { result } = await confirm(f)
    await prisma.reservation.update({ where: { id: result.operation.id }, data: { status: 'in_progress', operationalStatus: 'finishing', startedAt: new Date() } })
    await registerDriverPayment(f.driverUser.id, result.operation.id, { tip: 0, tipPercent: 0, paymentMethod: 'cash' })
    await registerDriverPayment(f.driverUser.id, result.operation.id, { tip: 0, tipPercent: 0, paymentMethod: 'cash' })
    const receipts = await prisma.payment.findMany({ where: { service: { reservationId: { in: f.rows.map(r => r.id) } } } })
    expect(receipts).toHaveLength(2)
    expect(receipts.reduce((sum, p) => sum + Number(p.amount), 0).toFixed(2)).toBe('2585.51')
  })
})
