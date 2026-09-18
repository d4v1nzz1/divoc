import Fastify from 'fastify'
import jwt from '@fastify/jwt'
import { beforeEach, describe, expect, it, vi } from 'vitest'
vi.mock('../services/route-endpoints.service', () => ({ updateReservationRouteEndpoints: vi.fn() }))
import { updateReservationRouteEndpoints } from '../services/route-endpoints.service'

vi.mock('../services/route-monitoring.service', () => ({
  getMapsRuntimeConfig: vi.fn(() => ({ available: true, browserKey: 'browser-key', mapId: 'map-id' })),
  getOpsReservationRoute: vi.fn(),
  getPassengerReservationRoute: vi.fn(),
  getReservationRouteOptions: vi.fn(),
  previewReservationRoute: vi.fn(),
  resetReservationRoutePlan: vi.fn(),
  saveReservationRoutePlan: vi.fn(),
}))

import {
  getReservationRouteOptions,
  previewReservationRoute,
  resetReservationRoutePlan,
  saveReservationRoutePlan,
} from '../services/route-monitoring.service'
import { routeMonitoringRoutes } from './route-monitoring'

const reservationId = '8b52a7f2-39ce-4b36-9eb6-26f4fc783fc1'
const point = { lat: 31.75, lng: -106.44 }
const option = {
  id: 'default',
  kind: 'default' as const,
  label: 'Recomendada por Google',
  path: [point, { lat: 31.72, lng: -106.39 }],
  distanceMeters: 8_000,
  durationSeconds: 900,
  suggestedWaypoints: [],
}

async function app() {
  const instance = Fastify()
  await instance.register(jwt, { secret: 'test-secret-at-least-32-characters' })
  await instance.register(routeMonitoringRoutes)
  return instance
}

function token(instance: Awaited<ReturnType<typeof app>>, role: 'admin' | 'ops') {
  return instance.jwt.sign({ sub: `${role}-1`, email: `${role}@test.mx`, role })
}

describe('route monitoring routes', () => {
  it.each(['admin', 'ops', 'coordinador'] as const)('allows %s to assign manual endpoints', async role => {
    const instance = await app()
    const response = await instance.inject({
      method: 'PATCH', url: `/api/routes/reservations/${reservationId}/endpoints`,
      headers: { authorization: `Bearer ${instance.jwt.sign({ sub: 'user-1', email: 'test@example.invalid', role })}` },
      payload: { pickup: point },
    })
    expect(response.statusCode).toBe(204)
    expect(updateReservationRouteEndpoints).toHaveBeenCalledWith(reservationId, { pickup: point }, 'user-1', expect.any(String))
    await instance.close()
  })

  it.each([{}, { pickup: { lat: 91, lng: 0 } }, { dropoff: { lat: 0, lng: -181 } },
    { pickup: { lat: '', lng: 0 } }, { pickup: { lat: 0 } }, { pickup: point, description: 'replace name' },
  ])('rejects invalid manual endpoint payload %j', async payload => {
    const instance = await app()
    const response = await instance.inject({
      method: 'PATCH', url: `/api/routes/reservations/${reservationId}/endpoints`,
      headers: { authorization: `Bearer ${token(instance, 'ops')}` }, payload,
    })
    expect(response.statusCode).toBe(400)
    expect(updateReservationRouteEndpoints).not.toHaveBeenCalled()
    await instance.close()
  })

  it.each([null, 'client', 'driver'] as const)('denies endpoint edits by %s', async role => {
    const instance = await app()
    const response = await instance.inject({
      method: 'PATCH', url: `/api/routes/reservations/${reservationId}/endpoints`, payload: { pickup: point },
      headers: role ? { authorization: `Bearer ${instance.jwt.sign({ sub: 'user-1', email: 'test@example.invalid', role })}` } : {},
    })
    expect(response.statusCode).toBe(role ? 403 : 401)
    expect(updateReservationRouteEndpoints).not.toHaveBeenCalled()
    await instance.close()
  })

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getReservationRouteOptions).mockResolvedValue({ reservationId, options: [option] })
    vi.mocked(previewReservationRoute).mockResolvedValue({ ...option, id: 'custom', kind: 'custom' })
    vi.mocked(saveReservationRoutePlan).mockResolvedValue({
      source: 'custom',
      label: 'Ruta personalizada',
      waypoints: [point],
      updatedAt: '2026-09-07T18:00:00.000Z',
    })
    vi.mocked(resetReservationRoutePlan).mockResolvedValue()
  })

  it('requires an authenticated operations user for route alternatives', async () => {
    const instance = await app()
    const response = await instance.inject({
      method: 'GET',
      url: `/api/routes/reservations/${reservationId}/options`,
    })
    expect(response.statusCode).toBe(401)
    await instance.close()
  })

  it('returns suggested route alternatives', async () => {
    const instance = await app()
    const response = await instance.inject({
      method: 'GET',
      url: `/api/routes/reservations/${reservationId}/options`,
      headers: { authorization: `Bearer ${token(instance, 'ops')}` },
    })
    expect(response.statusCode).toBe(200)
    expect(response.json()).toMatchObject({ reservationId, options: [{ id: 'default' }] })
    await instance.close()
  })

  it('rejects a route preview with more than ten waypoints', async () => {
    const instance = await app()
    const response = await instance.inject({
      method: 'POST',
      url: `/api/routes/reservations/${reservationId}/preview`,
      headers: { authorization: `Bearer ${token(instance, 'ops')}` },
      payload: { waypoints: Array.from({ length: 11 }, () => point) },
    })
    expect(response.statusCode).toBe(400)
    expect(previewReservationRoute).not.toHaveBeenCalled()
    await instance.close()
  })

  it('saves an audited route plan for the authenticated user', async () => {
    const instance = await app()
    const response = await instance.inject({
      method: 'PUT',
      url: `/api/routes/reservations/${reservationId}/plan`,
      headers: { authorization: `Bearer ${token(instance, 'admin')}` },
      payload: { source: 'custom', label: 'Ruta personalizada', waypoints: [point] },
    })
    expect(response.statusCode).toBe(200)
    expect(saveReservationRoutePlan).toHaveBeenCalledWith(
      reservationId,
      expect.objectContaining({ source: 'custom', waypoints: [point] }),
      'admin-1',
      expect.any(String),
    )
    await instance.close()
  })

  it('restores automatic routing', async () => {
    const instance = await app()
    const response = await instance.inject({
      method: 'DELETE',
      url: `/api/routes/reservations/${reservationId}/plan`,
      headers: { authorization: `Bearer ${token(instance, 'ops')}` },
    })
    expect(response.statusCode).toBe(204)
    expect(resetReservationRoutePlan).toHaveBeenCalledWith(reservationId, 'ops-1', expect.any(String))
    await instance.close()
  })
})
