import Fastify from 'fastify'
import jwt from '@fastify/jwt'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { reservationRoutes } from './reservations'
import { saveForaneoPricing } from '../services/foraneo-pricing.service'
import { getItinerary } from '../services/itineraries.service'

vi.mock('../services/foraneo-pricing.service', () => ({ saveForaneoPricing: vi.fn(), getForaneoClosePricing: vi.fn(), calculateForaneoFinancials: vi.fn() }))
vi.mock('../services/itineraries.service', () => ({ getItinerary: vi.fn(), getItineraryForReservation: vi.fn(), confirmItineraryDesign: vi.fn(), updateItineraryManifest: vi.fn() }))
const app = Fastify()
const payload = { phase: 'quote', pricing: { distanceKm: 700, ratePerKm: 12, concepts: [] } }
describe('Foráneo pricing permissions and validation', () => {
  beforeAll(async () => { await app.register(jwt, { secret: 'foraneo-test-only-secret' }); await app.register(reservationRoutes); await app.ready() })
  afterAll(() => app.close())
  beforeEach(() => vi.clearAllMocks())
  it.each(['driver', 'client'] as const)('denies %s price changes', async role => {
    const response = await app.inject({ method: 'PUT', url: '/api/reservations/test/foraneo-pricing', payload,
      headers: { authorization: `Bearer ${app.jwt.sign({ sub: 'test', email: 'test@example.test', role })}` } })
    expect(response.statusCode).toBe(403)
  })
  it('rejects unauthenticated and malformed requests before saving', async () => {
    expect((await app.inject({ method: 'PUT', url: '/api/reservations/test/foraneo-pricing', payload })).statusCode).toBe(401)
    const result = await app.inject({ method: 'PUT', url: '/api/reservations/test/foraneo-pricing', payload: { ...payload, phase: 'final' },
      headers: { authorization: `Bearer ${app.jwt.sign({ sub: 'test', email: 'test@example.test', role: 'ops' })}` } })
    expect(result.statusCode).toBe(400)
    expect(saveForaneoPricing).not.toHaveBeenCalled()
  })
  it.each(['ops', 'admin', 'coordinador'] as const)('allows %s and returns the refreshed itinerary', async role => {
    vi.mocked(saveForaneoPricing).mockResolvedValue('itinerary')
    vi.mocked(getItinerary).mockResolvedValue({ id: 'itinerary' } as never)
    const result = await app.inject({ method: 'PUT', url: '/api/reservations/test/foraneo-pricing', payload,
      headers: { authorization: `Bearer ${app.jwt.sign({ sub: 'test', email: 'test@example.test', role })}` } })
    expect(result.statusCode).toBe(200)
    expect(result.json()).toEqual({ itinerary: { id: 'itinerary' } })
  })
})
