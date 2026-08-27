import Fastify from 'fastify'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../middleware/rbac', () => ({ requireRole: () => async () => undefined }))
vi.mock('../services/reservation-requests.service', () => ({ createReservationRequest: vi.fn() }))
vi.mock('../services/reservation-request-email-deliveries.service', () => ({
  retryReservationRequestEmailDelivery: vi.fn(),
  triggerReservationRequestEmailProcessing: vi.fn(),
}))

import { createReservationRequest } from '../services/reservation-requests.service'
import { triggerReservationRequestEmailProcessing } from '../services/reservation-request-email-deliveries.service'
import { reservationRequestRoutes } from './reservation-requests'

const validPayload = {
  submissionId: '11111111-1111-4111-8111-111111111111',
  passengerName: 'Ana Pérez',
  passengerPhone: '6561234567',
  passengerEmail: 'ana@example.com',
  pickup: 'Hotel Centro',
  dropoff: 'Aeropuerto CJS',
  scheduledAt: '2099-08-24T16:30:00.000Z',
  passengers: 2,
  luggage: 1,
  locale: 'es-MX',
}

async function appForTest() {
  const app = Fastify()
  await app.register(reservationRequestRoutes)
  await app.ready()
  return app
}

describe('public reservation request routes', () => {
  beforeEach(() => vi.clearAllMocks())

  it('silently accepts honeypot submissions without creating or queueing anything', async () => {
    const app = await appForTest()
    const response = await app.inject({ method: 'POST', url: '/api/public/reservation-requests', payload: { website: 'bot-filled' } })
    expect(response.statusCode).toBe(201)
    expect(createReservationRequest).not.toHaveBeenCalled()
    expect(triggerReservationRequestEmailProcessing).not.toHaveBeenCalled()
    await app.close()
  })

  it.each(['/api/public/reservation-requests', '/api/public/reservations'])(
    'creates a request through %s and wakes the email worker',
    async url => {
      const app = await appForTest()
      vi.mocked(createReservationRequest).mockResolvedValue({
        request: { id: 'request-1', folio: 'SOL-20990824-0001', status: 'received', receivedAt: new Date() },
        created: true,
      } as never)
      const response = await app.inject({ method: 'POST', url, payload: validPayload })
      expect(response.statusCode).toBe(201)
      expect(response.json().request.folio).toBe('SOL-20990824-0001')
      expect(createReservationRequest).toHaveBeenCalledWith(expect.objectContaining({
        submissionId: validPayload.submissionId,
        passengerPhone: validPayload.passengerPhone,
        passengerEmail: validPayload.passengerEmail,
      }), expect.any(String))
      expect(triggerReservationRequestEmailProcessing).toHaveBeenCalledOnce()
      await app.close()
    },
  )

  it('rejects a request without both contact channels', async () => {
    const app = await appForTest()
    const response = await app.inject({
      method: 'POST',
      url: '/api/public/reservation-requests',
      payload: { ...validPayload, passengerPhone: undefined },
    })
    expect(response.statusCode).toBe(400)
    expect(createReservationRequest).not.toHaveBeenCalled()
    await app.close()
  })

  it('accepts the canonical public multi-segment contract as a single request', async () => {
    const app = await appForTest()
    vi.mocked(createReservationRequest).mockResolvedValue({
      request: { id: 'request-2', folio: 'SOL-209908-000002', status: 'received', receivedAt: new Date() },
      created: true,
    } as never)

    const response = await app.inject({
      method: 'POST',
      url: '/api/public/reservation-requests',
      payload: {
        submissionId: '22222222-2222-4222-8222-222222222222',
        passengerName: 'Ana PÃ©rez',
        passengerPhone: '6561234567',
        passengerEmail: 'ana@example.com',
        locale: 'es-MX',
        segments: [
          { pickup: 'Hotel Centro', dropoff: 'Aeropuerto CJS', scheduledAt: '2099-08-24T16:30:00.000Z', passengers: 2, luggage: 1 },
          { pickup: 'Aeropuerto CJS', dropoff: 'Hotel Centro', scheduledAt: '2099-08-27T21:00:00.000Z', passengers: 2, luggage: 2 },
        ],
      },
    })

    expect(response.statusCode).toBe(201)
    expect(createReservationRequest).toHaveBeenCalledWith(expect.objectContaining({
      segments: expect.arrayContaining([expect.objectContaining({ pickup: 'Hotel Centro' })]),
    }), expect.any(String))
    await app.close()
  })
})
