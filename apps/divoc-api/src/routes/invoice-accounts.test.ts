import Fastify from 'fastify'
import jwt from '@fastify/jwt'
import { describe, expect, it, vi } from 'vitest'
vi.mock('../services/invoice-accounts.service', () => ({ listInvoiceAccounts: vi.fn(), getInvoiceAccount: vi.fn() }))
import { getInvoiceAccount, listInvoiceAccounts } from '../services/invoice-accounts.service'
import { invoiceAccountRoutes } from './invoice-accounts'

const id = '11111111-1111-4111-8111-111111111111'
describe('Account access and filters', () => {
  it.each(['admin', 'ops', 'coordinador', 'driver', 'client', null] as const)('enforces %s account and fiscal visibility', async role => {
    vi.clearAllMocks()
    const app = Fastify()
    await app.register(jwt, { secret: 'account-test-only-secret' })
    await app.register(invoiceAccountRoutes)
    vi.mocked(listInvoiceAccounts).mockResolvedValue({ data: [], total: 0, page: 1, limit: 20 })
    vi.mocked(getInvoiceAccount).mockResolvedValue({} as never)
    const headers = role ? { authorization: 'Bearer ' + app.jwt.sign({ sub: id, email: 'test@example.test', role }) } : {}
    const allowed = role && ['admin', 'ops', 'coordinador'].includes(role)
    for (const url of ['/api/invoice-accounts', '/api/invoice-accounts/' + id]) {
      expect((await app.inject({ url, headers })).statusCode).toBe(allowed ? 200 : role ? 403 : 401)
    }
    if (allowed) expect(getInvoiceAccount).toHaveBeenCalledWith(id, role !== 'coordinador')
    else { expect(getInvoiceAccount).not.toHaveBeenCalled(); expect(listInvoiceAccounts).not.toHaveBeenCalled() }
    await app.close()
  })
  it('rejects unbounded/invalid filters and malformed IDs before database access', async () => {
    vi.clearAllMocks()
    const app = Fastify()
    await app.register(jwt, { secret: 'account-test-only-secret' })
    await app.register(invoiceAccountRoutes)
    const headers = { authorization: 'Bearer ' + app.jwt.sign({ sub: id, email: 'test@example.test', role: 'ops' }) }
    for (const suffix of ['?limit=500', '?page=-1', '?state=paid', '?search=' + 'x'.repeat(121), '/invalid']) {
      expect((await app.inject({ url: '/api/invoice-accounts' + suffix, headers })).statusCode).toBe(400)
    }
    expect(listInvoiceAccounts).not.toHaveBeenCalled(); expect(getInvoiceAccount).not.toHaveBeenCalled()
    await app.close()
  })
})
