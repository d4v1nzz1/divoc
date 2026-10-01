import Fastify from 'fastify'
import jwt from '@fastify/jwt'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@divoc/db', () => ({ prisma: { user: { findUnique: vi.fn() } } }))
vi.mock('../services/driver-portal.service', () => ({
  getMyProfile: vi.fn(), getMyTrips: vi.fn(), getMyTrip: vi.fn(), updateMyLocation: vi.fn(),
  confirmTrip: vi.fn(), registerDriverPayment: vi.fn(), updateMyTripStop: vi.fn(), recordFirstPassengerContact: vi.fn(),
}))
vi.mock('../services/operational-flow.service', () => ({ transitionOperationalStatus: vi.fn() }))
import { prisma } from '@divoc/db'
import * as service from '../services/driver-portal.service'
import { transitionOperationalStatus } from '../services/operational-flow.service'
import { driverPortalRoutes } from './driver-portal'

async function app() {
  const instance = Fastify()
  await instance.register(jwt, { secret: 'test-secret-at-least-32-characters' })
  await instance.register(driverPortalRoutes)
  return instance
}

describe('pending driver portal', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ role: 'driver', active: true, driverId: null } as never)
  })

  it('returns an explicit pending profile and an empty trip list', async () => {
    const instance = await app()
    const headers = { authorization: `Bearer ${instance.jwt.sign({ sub: 'pending', role: 'driver', email: 'pending@example.test' })}` }
    vi.mocked(service.getMyProfile).mockResolvedValue(null)
    vi.mocked(service.getMyTrips).mockResolvedValue([])
    const profile = await instance.inject({ method: 'GET', url: '/api/driver/me/profile', headers })
    expect(profile.statusCode).toBe(200)
    expect(profile.json()).toEqual({ profile: null, onboardingStatus: 'pending' })
    expect((await instance.inject({ method: 'GET', url: '/api/driver/me/trips', headers })).json()).toEqual({ trips: [] })
    await instance.close()
  })

  it.each([
    ['PATCH', '/location'], ['PATCH', '/trips/trip/status'], ['POST', '/trips/trip/confirm'],
    ['POST', '/trips/trip/contact'], ['POST', '/trips/trip/collect-payment'], ['PATCH', '/trips/trip/stops/stop'],
    ['GET', '/trips/trip'], ['GET', '/trips/trip/early-collection'],
  ] as const)('blocks direct operational requests %s %s', async (method, path) => {
    const instance = await app()
    const response = await instance.inject({ method, url: `/api/driver/me${path}`,
      headers: { authorization: `Bearer ${instance.jwt.sign({ sub: 'pending', role: 'driver', email: 'pending@example.test' })}` },
      ...(method !== 'GET' && { payload: {} }) })
    expect(response.statusCode).toBe(403)
    expect(response.json().code).toBe('DRIVER_PROFILE_PENDING')
    expect(transitionOperationalStatus).not.toHaveBeenCalled()
    for (const mock of Object.values(service)) expect(mock).not.toHaveBeenCalled()
    await instance.close()
  })

  it('uses the current database link after completion with the same session', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ role: 'driver', active: true, driverId: 'complete' } as never)
    vi.mocked(service.getMyProfile).mockResolvedValue({ id: 'complete', name: 'Conductor' } as never)
    const instance = await app()
    const response = await instance.inject({ method: 'GET', url: '/api/driver/me/profile',
      headers: { authorization: `Bearer ${instance.jwt.sign({ sub: 'pending', role: 'driver', email: 'pending@example.test' })}` } })
    expect(response.statusCode).toBe(200)
    expect(response.json().onboardingStatus).toBe('complete')
    await instance.close()
  })

  it.each([null, { role: 'ops', active: true }, { role: 'driver', active: false }])('rejects deleted, reassigned or deactivated accounts (%j)', async account => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(account as never)
    const instance = await app()
    const response = await instance.inject({ method: 'GET', url: '/api/driver/me/profile',
      headers: { authorization: `Bearer ${instance.jwt.sign({ sub: 'pending', role: 'driver', email: 'pending@example.test' })}` } })
    expect(response.statusCode).toBe(403)
    expect(service.getMyProfile).not.toHaveBeenCalled()
    await instance.close()
  })
})
