import Fastify from 'fastify'
import jwt from '@fastify/jwt'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { historicalServiceRoutes } from './historical-services'
import { historicalPayload } from '../services/historical-services.test-data'
import { createHistoricalService, previewHistoricalService } from '../services/historical-services.service'

vi.mock('../services/historical-services.service', () => ({ createHistoricalService: vi.fn(), previewHistoricalService: vi.fn() }))
const app = Fastify()
describe('historical intake permissions and validation', () => {
  beforeAll(async () => { await app.register(jwt, { secret: 'historical-route-test-secret' }); await app.register(historicalServiceRoutes); await app.ready() })
  afterAll(() => app.close())
  it.each(['driver', 'client', 'coordinador'] as const)('denies %s publication and preview', async role => {
    for (const suffix of ['', '/preview']) {
      const response = await app.inject({ method: 'POST', url: `/api/historical-services${suffix}`, payload: historicalPayload(), headers: { authorization: `Bearer ${app.jwt.sign({ sub: 'test-user', email: 'test@example.test', role })}` } })
      expect(response.statusCode).toBe(403)
    }
  })
  it('denies unauthenticated requests and validates the full payload before writes', async () => {
    expect((await app.inject({ method: 'POST', url: '/api/historical-services', payload: {} })).statusCode).toBe(401)
    const response = await app.inject({ method: 'POST', url: '/api/historical-services', payload: {}, headers: { authorization: `Bearer ${app.jwt.sign({ sub: 'test-user', email: 'test@example.test', role: 'ops' })}` } })
    expect(response.statusCode).toBe(400)
    expect(createHistoricalService).not.toHaveBeenCalled()
  })
  it.each(['ops', 'admin'] as const)('allows %s preview without publishing', async role => {
    vi.mocked(previewHistoricalService).mockReturnValue({ total: '116.00', paid: '0.00', balance: '116.00', segments: [] })
    const response = await app.inject({ method: 'POST', url: '/api/historical-services/preview', payload: historicalPayload(), headers: { authorization: `Bearer ${app.jwt.sign({ sub: 'test-user', email: 'test@example.test', role })}` } })
    expect(response.statusCode).toBe(200)
    expect(createHistoricalService).not.toHaveBeenCalled()
  })
})
