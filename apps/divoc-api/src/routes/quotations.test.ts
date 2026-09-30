import Fastify from 'fastify'
import jwt from '@fastify/jwt'
import type { JwtPayload } from '@divoc/shared-types'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { quotationRoutes } from './quotations'
import { listQuotations, saveQuotation } from '../services/quotations.service'

vi.mock('../services/quotations.service', () => ({ listQuotations: vi.fn().mockResolvedValue({ data: [], meta: { total: 0 } }), getQuotation: vi.fn(), saveQuotation: vi.fn(), rejectQuotation: vi.fn(), quotationPricing: vi.fn() }))
vi.mock('../services/service-quotes.service', () => ({ previewCommercialQuotationPdf: vi.fn() }))
const app = Fastify()
describe('quotation HTTP permissions and boundaries', () => {
  beforeAll(async () => { await app.register(jwt, { secret: 'quotations-local-tests' }); await app.register(quotationRoutes); await app.ready() })
  afterAll(() => app.close())
  const headers = (role: JwtPayload['role']) => ({ authorization: `Bearer ${app.jwt.sign({ sub: 'user', role, email: 'user@example.test' })}` })
  it.each(['admin', 'ops', 'coordinador'] as const)('allows commercial intake for %s', async role => {
    expect((await app.inject({ url: '/api/quotations', headers: headers(role) })).statusCode).toBe(200)
    expect(listQuotations).toHaveBeenCalled()
  })
  it.each(['driver', 'client'] as const)('denies all commercial routes to %s', async role => {
    for (const [method, url] of [['GET', '/api/quotations'], ['POST', '/api/quotations'], ['POST', '/api/quotations/calculate'], ['GET', '/api/quotations/a/preview.pdf'], ['POST', '/api/quotations/a/reject']] as const) {
      expect((await app.inject({ method, url, headers: headers(role) })).statusCode).toBe(403)
    }
  })
  it('rejects anonymous reads, malformed filters and invalid payloads before persistence', async () => {
    expect((await app.inject({ url: '/api/quotations' })).statusCode).toBe(401)
    expect((await app.inject({ url: '/api/quotations?page=-1', headers: headers('ops') })).statusCode).toBe(400)
    expect((await app.inject({ method: 'POST', url: '/api/quotations', payload: { draft: {}, revision: -1 }, headers: headers('ops') })).statusCode).toBe(400)
    expect(saveQuotation).not.toHaveBeenCalled()
  })
})
