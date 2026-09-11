import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@divoc/db'
import { createPerformanceEntry } from './fleet-performance.service'

const runDatabaseTests = process.env.RUN_DB_TESTS === 'true'
const suite = describe.skipIf(!runDatabaseTests)

suite('fleet performance persistence', () => {
  let vehicleId = ''
  let driverId = ''
  let userId = ''
  const createdEntryIds: string[] = []

  beforeAll(async () => {
    const suffix = `${Date.now()}-${Math.random().toString(16).slice(2)}`
    const driver = await prisma.driver.create({
      data: {
        name: 'Fleet performance integration test',
        license: `TEST-${suffix}`,
        modality: 'salary',
        status: 'available',
      },
    })
    const user = await prisma.user.create({
      data: {
        email: `fleet-performance-${suffix}@test.invalid`,
        passwordHash: 'integration-test-not-a-real-password',
        name: 'Fleet performance integration test',
        role: 'ops',
      },
    })
    const vehicle = await prisma.vehicle.create({
      data: {
        plate: `T${suffix.replace(/\D/g, '').slice(-10)}`,
        brand: 'Test',
        model: 'Performance',
        year: 2026,
        capacity: 4,
        currentOdometerKm: 10_000,
      },
    })
    driverId = driver.id
    userId = user.id
    vehicleId = vehicle.id
  })

  afterAll(async () => {
    if (createdEntryIds.length > 0) {
      await prisma.auditLog.deleteMany({
        where: { resource: 'fleet_performance_entry', resourceId: { in: createdEntryIds } },
      })
    }
    if (vehicleId) await prisma.fuelLog.deleteMany({ where: { vehicleId } })
    if (vehicleId) await prisma.vehicle.deleteMany({ where: { id: vehicleId } })
    if (driverId) await prisma.driver.deleteMany({ where: { id: driverId } })
    if (userId) await prisma.user.deleteMany({ where: { id: userId } })
  })

  it('commits one movement and odometer atomically, replays idempotently and rejects stale concurrency', async () => {
    const idempotencyKey = crypto.randomUUID()
    const payload = {
      driverId,
      occurredAt: new Date().toISOString(),
      fuelLevelEighths: 2,
      requestedAmount: 1_000,
      loadedAmount: 950,
      litersLoaded: 40,
      previousOdometerKm: 10_000,
      currentOdometerKm: 10_240,
      serviceIds: [],
      justification: 'Integration test',
      idempotencyKey,
    }
    const created = await createPerformanceEntry(vehicleId, payload, userId, null)
    createdEntryIds.push(created.id)

    expect(created.distanceKm).toBe(240)
    expect(created.pricePerLiter?.toFixed(2)).toBe('23.75')
    expect(created.efficiencyKmL?.toFixed(2)).toBe('6.00')
    expect((await prisma.vehicle.findUniqueOrThrow({ where: { id: vehicleId } })).currentOdometerKm).toBe(10_240)

    const replay = await createPerformanceEntry(vehicleId, payload, userId, null)
    expect(replay.id).toBe(created.id)
    expect(await prisma.fuelLog.count({ where: { vehicleId } })).toBe(1)

    await expect(createPerformanceEntry(vehicleId, {
      ...payload,
      loadedAmount: 951,
    }, userId, null)).rejects.toMatchObject({ statusCode: 409 })

    await expect(createPerformanceEntry(vehicleId, {
      ...payload,
      idempotencyKey: crypto.randomUUID(),
      currentOdometerKm: 10_300,
    }, userId, null)).rejects.toMatchObject({ statusCode: 409 })
    expect(await prisma.fuelLog.count({ where: { vehicleId } })).toBe(1)
    expect((await prisma.vehicle.findUniqueOrThrow({ where: { id: vehicleId } })).currentOdometerKm).toBe(10_240)
  })

  it('rolls back when the responsible driver is invalid', async () => {
    await expect(createPerformanceEntry(vehicleId, {
      driverId: crypto.randomUUID(),
      occurredAt: new Date().toISOString(),
      fuelLevelEighths: 4,
      loadedAmount: 500,
      litersLoaded: 20,
      previousOdometerKm: 10_240,
      currentOdometerKm: 10_300,
      serviceIds: [],
      idempotencyKey: crypto.randomUUID(),
    }, userId, null)).rejects.toMatchObject({ statusCode: 422 })
    expect(await prisma.fuelLog.count({ where: { vehicleId } })).toBe(1)
    expect((await prisma.vehicle.findUniqueOrThrow({ where: { id: vehicleId } })).currentOdometerKm).toBe(10_240)
  })

  it('serializes concurrent movements for the same unit', async () => {
    const base = {
      driverId,
      occurredAt: new Date().toISOString(),
      fuelLevelEighths: 4,
      loadedAmount: 500,
      litersLoaded: 20,
      previousOdometerKm: 10_240,
      serviceIds: [],
    }
    const results = await Promise.allSettled([
      createPerformanceEntry(vehicleId, {
        ...base,
        currentOdometerKm: 10_300,
        idempotencyKey: crypto.randomUUID(),
      }, userId, null),
      createPerformanceEntry(vehicleId, {
        ...base,
        currentOdometerKm: 10_310,
        idempotencyKey: crypto.randomUUID(),
      }, userId, null),
    ])
    const fulfilled = results.filter(result => result.status === 'fulfilled')
    const rejected = results.filter(result => result.status === 'rejected')
    expect(fulfilled).toHaveLength(1)
    expect(rejected).toHaveLength(1)
    const saved = fulfilled[0]
    if (saved?.status === 'fulfilled') createdEntryIds.push(saved.value.id)
    expect(rejected[0]).toMatchObject({ reason: { statusCode: 409 } })
    expect(await prisma.fuelLog.count({ where: { vehicleId } })).toBe(2)
  })
})
