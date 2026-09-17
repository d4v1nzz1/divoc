import Fastify from 'fastify'
import jwt from '@fastify/jwt'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../services/internal-users.service', () => ({
  listInternalUsers: vi.fn(),
  createInternalUser: vi.fn(),
  updateInternalUser: vi.fn(),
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

  it('rejects a driver account without a linked driver record', async () => {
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

    expect(response.statusCode).toBe(400)
    expect(service.createInternalUser).not.toHaveBeenCalled()
    await instance.close()
  })
})
