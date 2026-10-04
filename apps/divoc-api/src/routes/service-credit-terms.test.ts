import Fastify from 'fastify'
import jwt from '@fastify/jwt'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { reservationRoutes } from './reservations'
import { updateServiceCreditTerms } from '../services/service-credit-terms.service'
vi.mock('../services/service-credit-terms.service', () => ({ updateServiceCreditTerms: vi.fn().mockResolvedValue({ changed: true }) }))
const app = Fastify()
const url = '/api/reservations/11111111-1111-4111-8111-111111111111/credit-terms'
const payload = { kind: 'agreement', agreedDueAt: '2026-11-03T06:59:59.999Z', expectedUpdatedAt: '2026-10-03T18:00:00Z', reason: 'Fecha confirmada por el cliente', reference: 'Correo del cliente 03/10' }
describe('credit agreements authorization and contract', () => {
  beforeAll(async () => { await app.register(jwt, { secret: 'credit-terms-test-secret' }); await app.register(reservationRoutes); await app.ready() })
  afterAll(() => app.close())
  it('rejects anonymous callers', async () => { expect((await app.inject({ method: 'PATCH', url, payload })).statusCode).toBe(401) })
  it.each(['driver', 'client'] as const)('rejects %s', async role => {
    expect((await app.inject({ method: 'PATCH', url, payload, headers: { authorization: `Bearer ${app.jwt.sign({ sub: 'test', email: 'test@example.test', role })}` } })).statusCode).toBe(403)
  })
  it.each(['admin', 'ops', 'coordinador'] as const)('preserves %s financial close capability', async role => {
    expect((await app.inject({ method: 'PATCH', url, payload, headers: { authorization: `Bearer ${app.jwt.sign({ sub: 'test', email: 'test@example.test', role })}` } })).statusCode).toBe(200)
  })
  it('rejects invalid reservation identifiers before writing', async () => {
    vi.mocked(updateServiceCreditTerms).mockClear()
    expect((await app.inject({ method: 'PATCH', url: '/api/reservations/not-a-uuid/credit-terms', payload,
      headers: { authorization: `Bearer ${app.jwt.sign({ sub: 'test', email: 'test@example.test', role: 'ops' })}` } })).statusCode).toBe(400)
    expect(updateServiceCreditTerms).not.toHaveBeenCalled()
  })
  it('rejects missing evidence, unconfirmed completion and injected financial fields before writing', async () => {
    vi.mocked(updateServiceCreditTerms).mockClear()
    const headers = { authorization: `Bearer ${app.jwt.sign({ sub: 'test', email: 'test@example.test', role: 'ops' })}` }
    for (const body of [{ ...payload, reference: '' }, { ...payload, fare: 1 }, { ...payload, expectedUpdatedAt: undefined },
      { kind: 'completion_evidence', completedAt: '2026-10-03T18:00:00Z', expectedUpdatedAt: payload.expectedUpdatedAt, reason: payload.reason, reference: payload.reference, confirmed: false }]) {
      expect((await app.inject({ method: 'PATCH', url, payload: body, headers })).statusCode).toBe(400)
    }
    expect(updateServiceCreditTerms).not.toHaveBeenCalled()
  })
})
