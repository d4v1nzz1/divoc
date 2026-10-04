import Fastify from 'fastify'
import jwt from '@fastify/jwt'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { invoiceRoutes } from './invoices'
import { confirmInvoiceReconciliation, previewInvoiceReconciliation } from '../services/invoice-payment-reconciliation.service'
vi.mock('../services/invoice-payment-reconciliation.service', () => ({
  previewInvoiceReconciliation: vi.fn().mockResolvedValue({ receipts: [] }),
  confirmInvoiceReconciliation: vi.fn().mockResolvedValue({ id: 'result' }),
}))
const app = Fastify(), base = '/api/invoices/11111111-1111-4111-8111-111111111111/payment-reconciliation'
const command = { idempotencyKey: '11111111-1111-4111-8111-111111111111', previewHash: 'a'.repeat(64), reason: 'Conciliado con comprobante',
  receipts: [{ applicationId: '22222222-2222-4222-8222-222222222222', allocations: [{ passengerChargeId: '33333333-3333-4333-8333-333333333333', amount: 100 }] }] }
describe('historical invoice reconciliation access and contract', () => {
  beforeAll(async () => { await app.register(jwt, { secret: 'reconciliation-test-secret' }); await app.register(invoiceRoutes); await app.ready() })
  afterAll(() => app.close())
  it.each(['preview', 'confirm'])('requires authentication for %s', async action => {
    expect((await app.inject({ method: 'POST', url: action === 'preview' ? `${base}/preview` : base, payload: action === 'preview' ? {} : command })).statusCode).toBe(401)
  })
  it.each(['driver', 'client', 'coordinador', 'admin', 'ops'] as const)('preserves %s invoice capabilities on both commands', async role => {
    const headers = { authorization: `Bearer ${app.jwt.sign({ sub: 'test-user', email: 'test@example.test', role })}` }
    for (const [url, payload] of [[`${base}/preview`, {}], [base, command]] as const) {
      expect((await app.inject({ method: 'POST', url, payload, headers })).statusCode).toBe(['admin', 'ops'].includes(role) ? 200 : 403)
    }
  })
  it('rejects omitted reason, precision loss and injected receipt metadata', async () => {
    vi.mocked(confirmInvoiceReconciliation).mockClear(); vi.mocked(previewInvoiceReconciliation).mockClear()
    const headers = { authorization: `Bearer ${app.jwt.sign({ sub: 'test-user', email: 'test@example.test', role: 'ops' })}` }
    for (const payload of [{ ...command, reason: 'short' }, { ...command, amount: 100 }, { ...command, receipts: [{ ...command.receipts[0], allocations: [{ ...command.receipts[0]!.allocations[0], amount: 0.001 }] }] }]) {
      expect((await app.inject({ method: 'POST', url: base, payload, headers })).statusCode).toBe(400)
    }
    expect((await app.inject({ method: 'POST', url: `${base}/preview`, payload: { receivedAt: '2026-01-01' }, headers })).statusCode).toBe(400)
    expect(confirmInvoiceReconciliation).not.toHaveBeenCalled(); expect(previewInvoiceReconciliation).not.toHaveBeenCalled()
  })
})
