import Fastify from 'fastify'
import jwt from '@fastify/jwt'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../services/internal-users.service', () => ({
  listInternalUsers: vi.fn(),
  createInternalUser: vi.fn(),
  updateInternalUser: vi.fn(),
  deleteInternalUser: vi.fn(),
}))

import * as service from '../services/internal-users.service'
import { internalUserRoutes } from './internal-users'

async function app() {
  const instance = Fastify()
  await instance.register(jwt, { secret: 'test-secret-at-least-32-characters' })
  await instance.register(internalUserRoutes)
  return instance
}

function token(instance: Awaited<ReturnType<typeof app>>, role: 'admin' | 'ops') {
  return instance.jwt.sign({ sub: `${role}-1`, email: `${role}@divoc.mx`, role })
}

describe('internal user routes', () => {
  beforeEach(() => vi.clearAllMocks())

  it.each(['admin', 'ops', 'coordinador', 'driver', 'client', null] as const)('restricts deletion to admin (%s)', async role => {
    const instance = await app()
    const id = '11111111-1111-4111-8111-111111111111'
    vi.mocked(service.deleteInternalUser).mockResolvedValue({ id, driverId: null })
    const response = await instance.inject({
      method: 'DELETE', url: `/api/internal-users/${id}`,
      headers: role ? { authorization: `Bearer ${instance.jwt.sign({ sub: 'actor', role, email: 'actor@example.test' })}` } : {},
      payload: { confirmationEmail: 'account@example.test' },
    })
    expect(response.statusCode).toBe(role === 'admin' ? 200 : role ? 403 : 401)
    if (role === 'admin') {
      expect(service.deleteInternalUser).toHaveBeenCalledWith(id, 'account@example.test', 'actor', expect.any(String))
      expect(response.json()).toEqual({ deleted: true })
    } else expect(service.deleteInternalUser).not.toHaveBeenCalled()
    await instance.close()
  })

  it.each([
    ['not-a-uuid', { confirmationEmail: 'account@example.test' }],
    ['11111111-1111-4111-8111-111111111111', {}],
  ])('rejects invalid deletion confirmation', async (id, payload) => {
    const instance = await app()
    const response = await instance.inject({ method: 'DELETE', url: `/api/internal-users/${id}`,
      headers: { authorization: `Bearer ${token(instance, 'admin')}` }, payload })
    expect(response.statusCode).toBe(400)
    expect(service.deleteInternalUser).not.toHaveBeenCalled()
    await instance.close()
  })

  it('allows only administrators to list accounts', async () => {
    const instance = await app()
    const response = await instance.inject({
      method: 'GET',
      url: '/api/internal-users',
      headers: { authorization: `Bearer ${token(instance, 'ops')}` },
    })

    expect(response.statusCode).toBe(403)
    expect(service.listInternalUsers).not.toHaveBeenCalled()
    await instance.close()
  })

  it.each(['ops', 'coordinador'])('creates a %s account from a validated request', async role => {
    vi.mocked(service.createInternalUser).mockResolvedValue({ id: 'new-user', role } as never)
    const instance = await app()
    const response = await instance.inject({
      method: 'POST',
      url: '/api/internal-users',
      headers: { authorization: `Bearer ${token(instance, 'admin')}` },
      payload: {
        name: 'Coordinación Nocturna',
        email: 'nocturna@divoc.mx',
        password: 'temporal-2026',
        role,
        driverId: null,
      },
    })

    expect(response.statusCode).toBe(201)
    expect(service.createInternalUser).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'nocturna@divoc.mx', role }),
      'admin-1',
      expect.any(String),
    )
    await instance.close()
  })

  it('creates a driver account without a linked driver record', async () => {
    vi.mocked(service.createInternalUser).mockResolvedValue({ id: 'new-driver', role: 'driver', driverId: null } as never)
    const instance = await app()
    const response = await instance.inject({
      method: 'POST',
      url: '/api/internal-users',
      headers: { authorization: `Bearer ${token(instance, 'admin')}` },
      payload: {
        name: 'Conductor Temporal',
        email: 'conductor@divoc.mx',
        password: 'temporal-2026',
        role: 'driver',
      },
    })

    expect(response.statusCode).toBe(201)
    expect(service.createInternalUser).toHaveBeenCalledWith(expect.objectContaining({ role: 'driver' }), 'admin-1', expect.any(String))
    await instance.close()
  })

  it.each(['admin', 'ops'] as const)('allows photo changes only from an administrator (%s)', async role => {
    const id = '11111111-1111-4111-8111-111111111111'
    const profilePhoto = 'data:image/jpeg;base64,/9j/2Q=='
    vi.mocked(service.updateInternalUser).mockResolvedValue({ id, profilePhoto } as never)
    const instance = await app()
    const response = await instance.inject({
      method: 'PATCH', url: `/api/internal-users/${id}`,
      headers: { authorization: `Bearer ${token(instance, role)}` }, payload: { profilePhoto },
    })
    expect(response.statusCode).toBe(role === 'admin' ? 200 : 403)
    if (role === 'admin') expect(response.json().user.profilePhoto).toBe(profilePhoto)
    else expect(service.updateInternalUser).not.toHaveBeenCalled()
    await instance.close()
  })
})
