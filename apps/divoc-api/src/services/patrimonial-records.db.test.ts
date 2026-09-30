import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@divoc/db'
import { createPatrimonialRecordSchema } from '@divoc/shared-types'
import { createPatrimonialRecord, listPatrimonialRecords, releasePatrimonialRecord } from './patrimonial-records.service'
import { findVehiclePatrimonialConflict } from '../lib/resource-availability'

const database = process.env.RUN_DB_INTEGRATION === '1' ? describe : describe.skip

database('historical patrimonial intake against PostgreSQL', () => {
  beforeAll(() => {
    const url = new URL(process.env.DATABASE_URL ?? '')
    if (!['localhost', '127.0.0.1'].includes(url.hostname) || !url.pathname.includes('patrimonial_test')) {
      throw new Error('Dedicated local patrimonial_test database required')
    }
  })

  async function fixture() {
    const marker = randomUUID()
    const user = await prisma.user.create({ data: { name: marker, email: `${marker}@example.test`, role: 'ops', passwordHash: 'unusable' } })
    const vehicle = await prisma.vehicle.create({ data: { plate: marker, brand: 'Test', model: 'Test', year: 2026, capacity: 4, status: 'maintenance' } })
    const active = await prisma.patrimonialRecord.create({ data: {
      vehicleId: vehicle.id, type: 'mechanical_review', status: 'in_maintenance',
      availabilityMode: 'immediate_hold', startedAt: new Date('2025-01-01T00:00:00Z'),
    } })
    const input = createPatrimonialRecordSchema.parse({
      vehicleId: vehicle.id, type: 'mechanical_review', status: 'released',
      availabilityMode: 'immediate_hold', startedAt: '2025-06-18T12:00:00.000Z',
      completedAt: '2025-06-18T16:00:00.000Z', destination: 'Taller histórico', finalCost: 1250,
    })
    return { user, vehicle, active, input }
  }

  it('persists closed history and audit atomically while preserving a concurrent active record', async () => {
    const { user, vehicle, active, input } = await fixture()
    const saved = await createPatrimonialRecord(input, user.id, '127.0.0.1')
    expect(saved).toMatchObject({ status: 'released', completedAt: new Date(input.completedAt!), startedAt: new Date(input.startedAt), availabilityMode: 'scheduled_window' })
    expect(saved!.createdAt.getTime()).toBeGreaterThan(saved!.completedAt!.getTime())
    expect(Number(saved!.finalCost)).toBe(1250)
    expect(await prisma.vehicle.findUnique({ where: { id: vehicle.id } })).toEqual(vehicle)
    expect(await prisma.patrimonialRecord.findUnique({ where: { id: active.id } })).toEqual(active)
    const history = await listPatrimonialRecords({ vehicleId: vehicle.id, active: false, page: 1, limit: 20 })
    expect(history.data.map(row => row.id)).toEqual([saved!.id])
    const current = await listPatrimonialRecords({ vehicleId: vehicle.id, active: true, page: 1, limit: 20 })
    expect(current.data.map(row => row.id)).toEqual([active.id])
    const audit = await prisma.auditLog.findFirstOrThrow({ where: { resource: 'patrimonial_record', resourceId: saved!.id, action: 'CREATE' } })
    expect(audit.userId).toBe(user.id)
    expect(audit.timestamp.getTime()).toBeGreaterThan(saved!.completedAt!.getTime())
    expect(audit.payload).toMatchObject({ registrationMode: 'historical', startedAt: input.startedAt, completedAt: input.completedAt })
    await expect(releasePatrimonialRecord(saved!.id, {}, user.id, null)).rejects.toMatchObject({ statusCode: 422 })
    expect(await prisma.vehicle.findUnique({ where: { id: vehicle.id } })).toEqual(vehicle)
  })

  it('does not reserve a time window even when queried over the historical dates', async () => {
    const { user, vehicle, active, input } = await fixture()
    await createPatrimonialRecord(input, user.id, null)
    const conflict = await findVehiclePatrimonialConflict(vehicle.id, {
      start: new Date(input.startedAt), end: new Date(input.completedAt!),
    }, active.id)
    expect(conflict).toBeNull()
  })

  it('rolls back the historical record when writing its audit fails', async () => {
    const { vehicle, active, input } = await fixture()
    await expect(createPatrimonialRecord(input, randomUUID(), null)).rejects.toThrow()
    expect(await prisma.patrimonialRecord.findMany({ where: { vehicleId: vehicle.id } })).toEqual([active])
    expect(await prisma.vehicle.findUnique({ where: { id: vehicle.id } })).toEqual(vehicle)
  })
})
