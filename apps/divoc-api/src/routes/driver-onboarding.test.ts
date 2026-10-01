import Fastify from 'fastify'
import jwt from '@fastify/jwt'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../services/drivers.service', () => ({
  listPendingDrivers: vi.fn(), getPendingDriver: vi.fn(), completeDriver: vi.fn(),
}))
vi.mock('../services/internal-users.service', () => ({ createInternalUser: vi.fn(), listInternalUsers: vi.fn() }))
vi.mock('../realtime/socket', () => ({ disconnectInternalUser: vi.fn() }))
import * as drivers from '../services/drivers.service'
import * as accounts from '../services/internal-users.service'
import { driverRoutes } from './drivers'
import { internalUserRoutes } from './internal-users'

const accountId = '11111111-1111-4111-8111-111111111111'
async function app() {
  const instance = Fastify()
  await instance.register(jwt, { secret: 'test-secret-at-least-32-characters' })
  await instance.register(driverRoutes)
  await instance.register(internalUserRoutes)
  return instance
}

describe('driver onboarding permissions and validation', () => {
  beforeEach(() => vi.resetAllMocks())
  it.each(['admin', 'ops', 'coordinador', 'driver', 'client', null] as const)('restricts pending directory and completion (%s)', async role => {
    const instance = await app()
    const authorized = ['admin', 'ops', 'coordinador'].includes(role ?? '')
    const headers = role ? { authorization: `Bearer ${instance.jwt.sign({ sub: 'actor', role, email: 'actor@example.test' })}` } : {}
    vi.mocked(drivers.listPendingDrivers).mockResolvedValue({ data: [], meta: { page: 1, limit: 20, total: 0, totalPages: 0 } })
    vi.mocked(drivers.getPendingDriver).mockResolvedValue({ id: accountId, name: 'Conductor', email: 'driver@example.test', active: true, profilePhoto: null })
    vi.mocked(drivers.completeDriver).mockResolvedValue({ id: 'file' } as never)
    const list = await instance.inject({ method: 'GET', url: '/api/drivers/pending', headers })
    const detail = await instance.inject({ method: 'GET', url: `/api/drivers/pending/${accountId}`, headers })
    const complete = await instance.inject({ method: 'POST', url: `/api/drivers/pending/${accountId}/complete`, headers,
      payload: { license: 'LIC-12345', modality: 'salary' } })
    expect(list.statusCode).toBe(authorized ? 200 : role ? 403 : 401)
    expect(detail.statusCode).toBe(authorized ? 200 : role ? 403 : 401)
    expect(complete.statusCode).toBe(authorized ? 201 : role ? 403 : 401)
    if (!authorized) expect(drivers.completeDriver).not.toHaveBeenCalled()
    await instance.close()
  })

  it.each(['ops', 'coordinador'] as const)('does not grant %s account administration', async role => {
    const instance = await app()
    const headers = { authorization: `Bearer ${instance.jwt.sign({ sub: 'actor', role, email: 'actor@example.test' })}` }
    expect((await instance.inject({ method: 'GET', url: '/api/internal-users', headers })).statusCode).toBe(403)
    expect((await instance.inject({ method: 'POST', url: '/api/internal-users', headers,
      payload: { name: 'Conductor', email: 'driver@example.test', password: 'temporary-2026', role: 'driver' } })).statusCode).toBe(403)
    expect(accounts.createInternalUser).not.toHaveBeenCalled()
    await instance.close()
  })

  it.each([{ license: 'short' }, { license: 'LIC-12345', modality: 'salary', active: true },
    { license: 'LIC-12345', modality: 'salary', email: 'other@example.test' }])('rejects invalid or privileged completion data (%j)', async payload => {
    const instance = await app()
    const response = await instance.inject({ method: 'POST', url: `/api/drivers/pending/${accountId}/complete`,
      headers: { authorization: `Bearer ${instance.jwt.sign({ sub: 'actor', role: 'ops', email: 'actor@example.test' })}` }, payload })
    expect(response.statusCode).toBe(400)
    expect(drivers.completeDriver).not.toHaveBeenCalled()
    await instance.close()
  })
})
