import Fastify from 'fastify'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../services/passenger-portal.service', () => ({
  getTripByToken: vi.fn(),
  submitChangeRequest: vi.fn(),
}))

import { passengerPortalRoutes } from './passenger-portal'
import { submitChangeRequest } from '../services/passenger-portal.service'

describe('passenger portal routes', () => {
  const app = Fastify()

  beforeEach(async () => {
    await app.register(passengerPortalRoutes)
    await app.ready()
  })

  afterEach(async () => {
    vi.clearAllMocks()
    await app.close()
  })

  it('returns 410 when posting a change request with an expired token', async () => {
    vi.mocked(submitChangeRequest).mockRejectedValue(
      Object.assign(new Error('Link expired'), { statusCode: 410 }),
    )

    const response = await app.inject({
      method: 'POST',
      url: '/api/public/passenger/expired-token/change-request',
      payload: { message: 'Cambiar hora de recogida' },
    })

    expect(response.statusCode).toBe(410)
    expect(response.json()).toEqual({ error: 'Link expired' })
  })
})
