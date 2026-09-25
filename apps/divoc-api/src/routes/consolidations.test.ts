import Fastify from 'fastify'
import jwt from '@fastify/jwt'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { consolidationRoutes } from './consolidations'
import * as svc from '../services/consolidations.service'
vi.mock('../services/consolidations.service', () => ({ consolidationCandidates: vi.fn(), listConsolidations: vi.fn(), previewConsolidation: vi.fn(), confirmConsolidation: vi.fn(), reverseConsolidation: vi.fn(), closeConsolidation: vi.fn() }))
const app = Fastify()
describe('consolidation permissions and consent', () => {
  beforeAll(async () => { await app.register(jwt, { secret: 'consolidation-route-secret-for-tests' }); await app.register(consolidationRoutes); await app.ready() })
  afterAll(() => app.close())
  it.each(['driver', 'client', 'coordinador'] as const)('denies %s access without reading authorization evidence', async role => {
    const headers = { authorization: `Bearer ${app.jwt.sign({ sub: 'test', role, email: 'test@example.test' })}` }
    for (const route of ['/api/consolidations', '/api/consolidations/candidates']) expect((await app.inject({ method: 'GET', url: route, headers })).statusCode).toBe(403)
    expect((await app.inject({ method: 'POST', url: '/api/consolidations', headers, payload: {} })).statusCode).toBe(403)
    expect(svc.confirmConsolidation).not.toHaveBeenCalled()
  })
  it('requires authentication and a complete validated proposal before creating anything', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/consolidations' })).statusCode).toBe(401)
    const headers = { authorization: `Bearer ${app.jwt.sign({ sub: 'test', role: 'ops', email: 'test@example.test' })}` }
    expect((await app.inject({ method: 'POST', url: '/api/consolidations', headers, payload: {} })).statusCode).toBe(400)
    expect(svc.confirmConsolidation).not.toHaveBeenCalled()
  })
})
