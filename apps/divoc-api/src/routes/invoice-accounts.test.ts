import Fastify from 'fastify'
import jwt from '@fastify/jwt'
import { describe, expect, it, vi } from 'vitest'
vi.mock('../services/invoice-accounts.service', () => ({ listInvoiceAccounts: vi.fn(), getInvoiceAccount: vi.fn(), listInvoiceAccountClients: vi.fn(), getInvoiceAccountAccess: vi.fn() }))
vi.mock('../services/invoice-account-costs.service', () => ({ getInvoiceAccountCosts: vi.fn() }))
import { getInvoiceAccountCosts } from '../services/invoice-account-costs.service'
import { getInvoiceAccountAccess, getInvoiceAccount, listInvoiceAccounts, listInvoiceAccountClients } from '../services/invoice-accounts.service'
import { invoiceAccountRoutes } from './invoice-accounts'

const id = '11111111-1111-4111-8111-111111111111'
describe('Account access and filters', () => {
  it.each(['admin', 'ops', 'coordinador', 'driver', 'client', null] as const)('enforces %s account and fiscal visibility', async role => {
    vi.clearAllMocks()
    const app = Fastify()
    await app.register(jwt, { secret: 'account-test-only-secret' })
    await app.register(invoiceAccountRoutes)
    vi.mocked(listInvoiceAccounts).mockResolvedValue({ data: [], total: 0, page: 1, limit: 20, summary: [], viewCounts: { all: 0, operation: 0, closing: 0, collection: 0, unbilled: 0, reconciliation: 0 } })
    vi.mocked(listInvoiceAccountClients).mockResolvedValue([])
    vi.mocked(getInvoiceAccountAccess).mockResolvedValue({ accountId: id })
    vi.mocked(getInvoiceAccount).mockResolvedValue({} as never)
    vi.mocked(getInvoiceAccountCosts).mockResolvedValue({} as never)
    const headers = role ? { authorization: 'Bearer ' + app.jwt.sign({ sub: id, email: 'test@example.test', role }) } : {}
    const allowed = role && ['admin', 'ops', 'coordinador'].includes(role)
    for (const url of ['/api/invoice-accounts', '/api/invoice-accounts/clients', '/api/invoice-accounts/' + id, '/api/invoice-accounts/' + id + '/costs', '/api/invoice-accounts/' + id + '/access']) {
      expect((await app.inject({ url, headers })).statusCode).toBe(allowed ? 200 : role ? 403 : 401)
    }
    if (allowed) { expect(getInvoiceAccount).toHaveBeenCalledWith(id, role !== 'coordinador'); expect(getInvoiceAccountAccess).toHaveBeenCalledWith(id) }
    else { expect(getInvoiceAccountAccess).not.toHaveBeenCalled(); expect(getInvoiceAccount).not.toHaveBeenCalled(); expect(listInvoiceAccounts).not.toHaveBeenCalled(); expect(listInvoiceAccountClients).not.toHaveBeenCalled(); expect(getInvoiceAccountCosts).not.toHaveBeenCalled() }
    await app.close()
  })
  it('rejects unbounded/invalid filters and malformed IDs before database access', async () => {
    vi.clearAllMocks()
    const app = Fastify()
    await app.register(jwt, { secret: 'account-test-only-secret' })
    await app.register(invoiceAccountRoutes)
    const headers = { authorization: 'Bearer ' + app.jwt.sign({ sub: id, email: 'test@example.test', role: 'ops' }) }
    for (const suffix of ['?limit=500', '?page=-1', '?state=paid', '?search=' + 'x'.repeat(121), '/invalid', '?clientId=bad', '?from=2026-02-30', '?from=2026-11-01&to=2026-10-01', '?view=paid', '?sort=asc']) {
      expect((await app.inject({ url: '/api/invoice-accounts' + suffix, headers })).statusCode).toBe(400)
    }
    expect(listInvoiceAccounts).not.toHaveBeenCalled(); expect(getInvoiceAccount).not.toHaveBeenCalled()
    for (const suffix of ['/invalid/access', '/invalid/costs', '/' + id + '/costs?limit=51', '/' + id + '/costs?page=0', '/' + id + '/costs?vehicleId=' + id]) {
      expect((await app.inject({ url: '/api/invoice-accounts' + suffix, headers })).statusCode).toBe(400)
    }
    expect(getInvoiceAccountCosts).not.toHaveBeenCalled(); expect(getInvoiceAccountAccess).not.toHaveBeenCalled()
    await app.close()
  })
})
