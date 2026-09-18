import Fastify from 'fastify'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../services/passenger-portal.service', () => ({
  getTripByToken: vi.fn(),
  getVehiclePhotoByToken: vi.fn(),
  submitChangeRequest: vi.fn(),
}))

import { passengerPortalRoutes } from './passenger-portal'
import { getVehiclePhotoByToken, submitChangeRequest } from '../services/passenger-portal.service'

describe('passenger portal routes', () => {
  let app: ReturnType<typeof Fastify>

  beforeEach(async () => {
    app = Fastify()
    await app.register(passengerPortalRoutes)
    await app.ready()
  })

  it('serves photo bytes without caching access granted by a passenger token', async () => {
    const data = Buffer.from([0xff, 0xd8, 0xff, 0xd9])
    vi.mocked(getVehiclePhotoByToken).mockResolvedValue({ mimeType: 'image/jpeg', data })
    const response = await app.inject({ method: 'GET', url: '/api/public/passenger/valid-token/vehicle-photo?v=cover' })
    expect(getVehiclePhotoByToken).toHaveBeenCalledWith('valid-token')
    expect(response.statusCode).toBe(200)
    expect(response.headers['content-type']).toBe('image/jpeg')
    expect(response.headers['cache-control']).toBe('private, no-store')
    expect(response.rawPayload).toEqual(data)
  })

  it('returns 404 when a link or assigned photo is unavailable', async () => {
    vi.mocked(getVehiclePhotoByToken).mockResolvedValue(null)
    const response = await app.inject({ method: 'GET', url: '/api/public/passenger/expired-token/vehicle-photo' })
    expect(response.statusCode).toBe(404)
    expect(response.headers['cache-control']).toBe('private, no-store')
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
