import Fastify from 'fastify'
import jwt from '@fastify/jwt'
import { describe, expect, it, vi } from 'vitest'
vi.mock('../services/invoices.service', () => ({ listInvoices: vi.fn() }))
import { listInvoices } from '../services/invoices.service'
import { invoiceRoutes } from './invoices'
describe('follow-up queue permissions and filters', () => {
  it.each(['admin', 'ops', 'coordinador', 'driver', 'client', null] as const)('preserves access for %s', async role => {
    vi.clearAllMocks()
    const app = Fastify(); await app.register(jwt, { secret: 'queue-test-only-secret' }); await app.register(invoiceRoutes)
    vi.mocked(listInvoices).mockResolvedValue({ data: [], meta: { total: 0, totalPages: 0, page: 1, limit: 20 } })
    const headers = role ? { authorization: 'Bearer ' + app.jwt.sign({ sub: 'user', role, email: 'queue@example.test' }) } : {}
    const allowed = role === 'admin' || role === 'ops'
    expect((await app.inject({ url: '/api/invoices?followUp=overdue', headers })).statusCode).toBe(allowed ? 200 : role ? 403 : 401)
    if (allowed) {
      expect(listInvoices).toHaveBeenCalledWith(expect.objectContaining({ followUp: 'overdue', page: 1, limit: 20 }))
      expect((await app.inject({ url: '/api/invoices?followUp=unknown', headers })).statusCode).toBe(400)
    } else expect(listInvoices).not.toHaveBeenCalled()
    await app.close()
  })
})
