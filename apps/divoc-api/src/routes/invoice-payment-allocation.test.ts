import Fastify from 'fastify'
import jwt from '@fastify/jwt'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { invoiceRoutes } from './invoices'
import { previewInvoicePaymentAllocation } from '../services/invoice-payment-allocation.service'
vi.mock('../services/invoice-payment-allocation.service', () => ({ previewInvoicePaymentAllocation: vi.fn().mockResolvedValue({ lines: [] }) }))
const app = Fastify(), url = '/api/invoices/11111111-1111-4111-8111-111111111111/payments/preview'
describe('invoice payment allocation access', () => {
  beforeAll(async () => { await app.register(jwt, { secret: 'allocation-test-secret' }); await app.register(invoiceRoutes); await app.ready() })
  afterAll(() => app.close())
  it('requires authentication', async () => { expect((await app.inject({ method: 'POST', url, payload: { amount: 100 } })).statusCode).toBe(401) })
  it.each(['driver', 'client', 'coordinador'] as const)('does not expand invoice permissions to %s', async role => {
    expect((await app.inject({ method: 'POST', url, payload: { amount: 100 }, headers: { authorization: `Bearer ${app.jwt.sign({ sub: 'test', email: 'test@example.test', role })}` } })).statusCode).toBe(403)
  })
  it.each(['admin', 'ops'] as const)('allows existing %s invoice permissions', async role => {
    expect((await app.inject({ method: 'POST', url, payload: { amount: 100 }, headers: { authorization: `Bearer ${app.jwt.sign({ sub: 'test', email: 'test@example.test', role })}` } })).statusCode).toBe(200)
  })
  it('rejects sub-cent amounts and injected write fields before preview', async () => {
    vi.mocked(previewInvoicePaymentAllocation).mockClear()
    const headers = { authorization: `Bearer ${app.jwt.sign({ sub: 'test', email: 'test@example.test', role: 'ops' })}` }
    for (const payload of [{ amount: 0.001 }, { amount: 100, paidAt: '2026-01-01' }]) expect((await app.inject({ method: 'POST', url, payload, headers })).statusCode).toBe(400)
    expect(previewInvoicePaymentAllocation).not.toHaveBeenCalled()
  })
})
