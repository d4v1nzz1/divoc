import Fastify from 'fastify'
import jwt from '@fastify/jwt'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../services/fleet-performance.service', () => ({
  getPerformanceContext: vi.fn(),
  getPerformanceSummary: vi.fn(),
  listPerformanceEntries: vi.fn(),
  getPerformanceAnalytics: vi.fn(),
  createPerformanceEntry: vi.fn(),
}))

import * as service from '../services/fleet-performance.service'
import { fleetPerformanceRoutes } from './fleet-performance'

const vehicleId = '00000000-0000-4000-8000-000000000010'
const driverId = '00000000-0000-4000-8000-000000000020'

async function app() {
  const instance = Fastify()
  await instance.register(jwt, { secret: 'test-secret-at-least-32-characters' })
  await instance.register(fleetPerformanceRoutes)
  return instance
}

function token(instance: Awaited<ReturnType<typeof app>>, role: 'admin' | 'ops' | 'driver') {
  return instance.jwt.sign({ sub: `${role}-1`, email: `${role}@divoc.mx`, role })
}

describe('fleet performance routes', () => {
  beforeEach(() => vi.clearAllMocks())

  it('rejects driver access without querying performance data', async () => {
    const instance = await app()
    const response = await instance.inject({
      method: 'GET',
      url: `/api/vehicles/${vehicleId}/performance/summary?from=2026-09-01T00:00:00.000Z&to=2026-09-30T23:59:59.999Z`,
      headers: { authorization: `Bearer ${token(instance, 'driver')}` },
    })
    expect(response.statusCode).toBe(403)
    expect(service.getPerformanceSummary).not.toHaveBeenCalled()
    await instance.close()
  })

  it('allows ops to read a validated unit summary', async () => {
    vi.mocked(service.getPerformanceSummary).mockResolvedValue({ currentOdometerKm: 10_000 } as never)
    const instance = await app()
    const response = await instance.inject({
      method: 'GET',
      url: `/api/vehicles/${vehicleId}/performance/summary?from=2026-09-01T00:00:00.000Z&to=2026-09-30T23:59:59.999Z`,
      headers: { authorization: `Bearer ${token(instance, 'ops')}` },
    })
    expect(response.statusCode).toBe(200)
    expect(service.getPerformanceSummary).toHaveBeenCalledWith(vehicleId, expect.objectContaining({ page: 1, limit: 25 }))
    await instance.close()
  })

  it('rejects invalid movement input before calling the service', async () => {
    const instance = await app()
    const response = await instance.inject({
      method: 'POST',
      url: `/api/vehicles/${vehicleId}/performance/entries`,
      headers: { authorization: `Bearer ${token(instance, 'admin')}` },
      payload: { litersLoaded: 0 },
    })
    expect(response.statusCode).toBe(400)
    expect(service.createPerformanceEntry).not.toHaveBeenCalled()
    await instance.close()
  })

  it('creates a validated movement for an admin', async () => {
    vi.mocked(service.createPerformanceEntry).mockResolvedValue({ id: 'entry-1' } as never)
    const instance = await app()
    const payload = {
      driverId,
      occurredAt: '2026-09-11T18:00:00.000Z',
      fuelLevelEighths: 2,
      requestedAmount: 1_000,
      loadedAmount: 950,
      litersLoaded: 40,
      previousOdometerKm: 10_000,
      currentOdometerKm: 10_240,
      serviceIds: [],
      idempotencyKey: '00000000-0000-4000-8000-000000000030',
    }
    const response = await instance.inject({
      method: 'POST',
      url: `/api/vehicles/${vehicleId}/performance/entries`,
      headers: { authorization: `Bearer ${token(instance, 'admin')}` },
      payload,
    })
    expect(response.statusCode).toBe(201)
    expect(service.createPerformanceEntry).toHaveBeenCalledWith(vehicleId, payload, 'admin-1', expect.any(String))
    await instance.close()
  })
})
