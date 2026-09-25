import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@divoc/db'
import { updateServiceSchedule } from './service-schedules.service'
import { getTripsReport } from './reports.service'
import { buildReservationLog } from './exports.service'

const db = process.env.RUN_SCHEDULE_DB === '1' ? describe : describe.skip
const original = new Date('2026-09-24T19:45:00Z') // 13:45 Ciudad Juárez
const real = '2026-09-24T11:00:00.000Z' // 05:00 Ciudad Juárez
async function fixture(status: 'completed' | 'assigned' | 'in_progress' | 'cancelled' = 'completed') {
  const marker = randomUUID()
  const user = await prisma.user.create({ data: { name: 'Schedule Tester', email: `${marker}@example.test`, role: 'ops', passwordHash: 'unusable' } })
  const itinerary = await prisma.itinerary.create({ data: { folio: marker } })
  const reservation = await prisma.reservation.create({ data: {
    folio: marker, itineraryId: itinerary.id, passengerName: 'Test', pickup: 'A', dropoff: 'B',
    channel: 'phone', status, operationalStatus: status === 'completed' ? 'completed' : 'assigned',
    scheduledAt: original, scheduledEndAt: new Date('2026-09-24T21:00:00Z'),
    startedAt: new Date('2026-09-24T10:00:00Z'), completedAt: status === 'completed' ? new Date('2026-09-24T12:00:00Z') : null,
    budgetAmount: 100,
  } })
  return { user, reservation }
}
const payload = (r: { updatedAt: Date }) => ({ kind: 'actual' as const, actualServiceAt: real, expectedUpdatedAt: r.updatedAt.toISOString(), reason: 'Cambio solicitado por cliente', reference: 'Correo cliente' })

db('service schedules with isolated PostgreSQL', () => {
  beforeAll(() => {
    const url = new URL(process.env.DATABASE_URL ?? '')
    if (url.hostname !== '127.0.0.1' || url.pathname !== '/schedules_test') throw new Error('Dedicated local schedules_test required')
  })
  it('keeps 13:45, records 05:00, preserves financial closure and exports both with traceability', async () => {
    const { user, reservation: r } = await fixture()
    const service = await prisma.service.create({ data: { reservationId: r.id, fare: 100, total: 116, paymentMethod: 'cash', paidAt: new Date('2026-09-24T12:00:00Z') } })
    expect(r.originalScheduledAt).toEqual(original)
    expect(r.originalScheduleSource).toBe('captured')
    await updateServiceSchedule(r.id, payload(r), user.id, '127.0.0.1')
    const updated = await prisma.reservation.findUniqueOrThrow({ where: { id: r.id } })
    expect(updated.scheduledAt).toEqual(original)
    expect(updated.originalScheduledAt).toEqual(original)
    expect(updated.actualServiceAt?.toISOString()).toBe(real)
    expect(updated.completedAt).toEqual(r.completedAt)
    expect(updated.startedAt).toEqual(r.startedAt)
    expect(await prisma.service.findUnique({ where: { id: service.id } })).toEqual(service)
    const events = await prisma.reservationEvent.findMany({ where: { reservationId: r.id } })
    expect(events).toHaveLength(1)
    expect(events[0]).toMatchObject({ previousValue: null, newValue: real, actorUserId: user.id, actorName: user.name, reason: payload(r).reason, metadata: { status: 'completed', operationalStatus: 'completed', reference: 'Correo cliente' } })
    expect(await prisma.auditLog.count({ where: { resourceId: r.id } })).toBe(1)
    const report = await getTripsReport({ from: new Date('2026-09-24'), to: new Date('2026-09-25') })
    expect(report.reservations.find(item => item.id === r.id)?.actualServiceAt?.toISOString()).toBe(real)
    const log = await buildReservationLog(r.id)
    expect(JSON.stringify(log)).toContain(real)
    expect(JSON.stringify(log)).toContain('completed')
  })
  it('retains every correction and treats an identical retry as a no-op', async () => {
    const { user, reservation: r } = await fixture()
    await updateServiceSchedule(r.id, payload(r), user.id, null)
    const first = await prisma.reservation.findUniqueOrThrow({ where: { id: r.id } })
    await updateServiceSchedule(r.id, payload(first), user.id, null)
    await updateServiceSchedule(r.id, { ...payload(first), actualServiceAt: '2026-09-24T11:15:00.000Z' }, user.id, null)
    const events = await prisma.reservationEvent.findMany({ where: { reservationId: r.id }, orderBy: { createdAt: 'asc' } })
    expect(events).toHaveLength(2)
    expect(events[1]?.previousValue).toBe(real)
    expect(events[1]?.newValue).toBe('2026-09-24T11:15:00.000Z')
  })
  it.each(['assigned', 'in_progress'] as const)('reschedules %s, preserving originals and moving only pending stops', async status => {
    const { user, reservation: r } = await fixture(status)
    await prisma.reservationStop.createMany({ data: [
      { reservationId: r.id, sequence: 1, address: 'A', plannedAt: r.scheduledAt, status: 'arrived' },
      { reservationId: r.id, sequence: 2, address: 'B', plannedAt: r.scheduledEndAt!, status: 'planned' },
    ] })
    await updateServiceSchedule(r.id, { kind: 'scheduled', scheduledAt: '2026-09-25T01:45:00.000Z', expectedUpdatedAt: r.updatedAt.toISOString(), reason: 'Nuevo horario cliente' }, user.id, null)
    const next = await prisma.reservation.findUniqueOrThrow({ where: { id: r.id }, include: { stops: { orderBy: { sequence: 'asc' } } } })
    expect(next.originalScheduledAt).toEqual(original)
    expect(next.scheduledEndAt?.toISOString()).toBe('2026-09-25T03:00:00.000Z')
    expect(next.stops[0]?.plannedAt).toEqual(original)
    expect(next.stops[1]?.plannedAt).toEqual(next.scheduledEndAt)
    expect(next.actualServiceAt).toBeNull()
  })
  it('rejects future real times, missing reason, non-completed correction and terminal reprogramming', async () => {
    const { user, reservation: r } = await fixture()
    await expect(updateServiceSchedule(r.id, { ...payload(r), reason: ' ' }, user.id, null)).rejects.toMatchObject({ statusCode: 400 })
    await expect(updateServiceSchedule(r.id, { ...payload(r), actualServiceAt: '2099-01-01T00:00:00Z' }, user.id, null)).rejects.toMatchObject({ statusCode: 422 })
    await expect(updateServiceSchedule(r.id, { kind: 'scheduled', scheduledAt: real, expectedUpdatedAt: r.updatedAt.toISOString(), reason: 'Change' }, user.id, null)).rejects.toMatchObject({ statusCode: 409 })
    const other = await fixture('assigned')
    await expect(updateServiceSchedule(other.reservation.id, payload(other.reservation), user.id, null)).rejects.toMatchObject({ statusCode: 409 })
    expect(await prisma.reservationEvent.count({ where: { reservationId: r.id } })).toBe(0)
  })
  it('allows only one concurrent correction and rejects stale versions', async () => {
    const { user, reservation: r } = await fixture()
    const results = await Promise.allSettled([
      updateServiceSchedule(r.id, payload(r), user.id, null),
      updateServiceSchedule(r.id, { ...payload(r), actualServiceAt: '2026-09-24T11:05:00.000Z' }, user.id, null),
    ])
    expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1)
    expect(results.filter(result => result.status === 'rejected')).toHaveLength(1)
    expect(await prisma.reservationEvent.count({ where: { reservationId: r.id } })).toBe(1)
    await expect(updateServiceSchedule(r.id, payload(r), user.id, null)).rejects.toMatchObject({ statusCode: 409 })
  })
  it('protects the original and completed schedule at database level', async () => {
    const { reservation: r } = await fixture()
    await expect(prisma.reservation.update({ where: { id: r.id }, data: { originalScheduledAt: new Date(real) } })).rejects.toThrow('ORIGINAL_SCHEDULE_IMMUTABLE')
    await expect(prisma.reservation.update({ where: { id: r.id }, data: { scheduledAt: new Date(real) } })).rejects.toThrow('COMPLETED_SCHEDULE_LOCKED')
  })
  it('rolls back the correction if its audit insert fails', async () => {
    const { user, reservation: r } = await fixture()
    await prisma.$executeRawUnsafe("ALTER TABLE audit_logs ADD CONSTRAINT schedules_test_failure CHECK (ip IS DISTINCT FROM 'schedule-audit-failure') NOT VALID")
    try {
      await expect(updateServiceSchedule(r.id, payload(r), user.id, 'schedule-audit-failure')).rejects.toThrow()
    } finally {
      await prisma.$executeRawUnsafe('ALTER TABLE audit_logs DROP CONSTRAINT schedules_test_failure')
    }
    expect((await prisma.reservation.findUniqueOrThrow({ where: { id: r.id } })).actualServiceAt).toBeNull()
    expect(await prisma.reservationEvent.count({ where: { reservationId: r.id } })).toBe(0)
  })
  it('rejects driver writes even when called outside a route', async () => {
    const { user, reservation: r } = await fixture()
    await prisma.user.update({ where: { id: user.id }, data: { role: 'driver' } })
    await expect(updateServiceSchedule(r.id, payload(r), user.id, null)).rejects.toMatchObject({ statusCode: 403 })
  })
  it('validates multi-day intervals and audits an end-only correction', async () => {
    const { user, reservation } = await fixture('assigned')
    const r = await prisma.reservation.update({ where: { id: reservation.id }, data: { isMultiDay: true } })
    const input = { kind: 'scheduled' as const, scheduledAt: r.scheduledAt.toISOString(), expectedUpdatedAt: r.updatedAt.toISOString(), reason: 'Ampliación solicitada por cliente' }
    await expect(updateServiceSchedule(r.id, { ...input, scheduledEndAt: null }, user.id, null)).rejects.toMatchObject({ statusCode: 422 })
    await expect(updateServiceSchedule(r.id, { ...input, scheduledEndAt: real }, user.id, null)).rejects.toMatchObject({ statusCode: 422 })
    await updateServiceSchedule(r.id, { ...input, scheduledEndAt: '2026-09-26T21:00:00.000Z' }, user.id, null)
    const event = await prisma.reservationEvent.findFirstOrThrow({ where: { reservationId: r.id } })
    expect(event.metadata).toMatchObject({ previousScheduledEndAt: '2026-09-24T21:00:00.000Z', newScheduledEndAt: '2026-09-26T21:00:00.000Z' })
    expect((await prisma.reservation.findUniqueOrThrow({ where: { id: r.id } })).originalScheduledAt).toEqual(original)
  })
  it('returns an overlap warning without preventing allowed multiple assignments', async () => {
    const { user, reservation } = await fixture('assigned')
    const driver = await prisma.driver.create({ data: { name: 'Schedule driver', license: randomUUID(), modality: 'salary' } })
    const r = await prisma.reservation.update({ where: { id: reservation.id }, data: { driverId: driver.id } })
    const other = await fixture('assigned')
    await prisma.reservation.update({ where: { id: other.reservation.id }, data: { driverId: driver.id } })
    const result = await updateServiceSchedule(r.id, { kind: 'scheduled', scheduledAt: '2026-09-24T20:00:00.000Z', expectedUpdatedAt: r.updatedAt.toISOString(), reason: 'Horario acordado' }, user.id, null)
    expect(result.warnings).toHaveLength(1)
    expect(result.warnings[0]).toContain(other.reservation.folio)
  })
})
