import Fastify from 'fastify'
import jwt from '@fastify/jwt'
import { beforeEach, describe, expect, it, vi } from 'vitest'
vi.mock('../services/service-invoice.service', () => ({ previewServiceInvoice: vi.fn(), closeServiceInvoice: vi.fn() }))
import { previewServiceInvoice, closeServiceInvoice } from '../services/service-invoice.service'
import { reservationRoutes } from './reservations'

const id = '11111111-1111-4111-8111-111111111111'
async function appForTest() {
  const app = Fastify()
  await app.register(jwt, { secret: 'invoice-test-only-secret-never-used-outside-tests' })
  await app.register(reservationRoutes)
  await app.ready()
  return app
}
describe('INVOICE permissions and validation', () => {
  beforeEach(() => vi.clearAllMocks())
  it.each(['admin', 'ops', 'coordinador'] as const)('allows %s to preview without closing', async role => {
    const app = await appForTest()
    vi.mocked(previewServiceInvoice).mockResolvedValue({ folio: 'COT-TEST' } as never)
    const token = app.jwt.sign({ sub: id, role, email: 'test@example.test' })
    const result = await app.inject({ method: 'POST', url: '/api/itineraries/' + id + '/invoice/preview', headers: { authorization: 'Bearer ' + token }, payload: {} })
    expect(result.statusCode).toBe(200)
    expect(closeServiceInvoice).not.toHaveBeenCalled()
    await app.close()
  })
  it.each(['driver', 'client'] as const)('rejects %s for previews and mutations', async role => {
    const app = await appForTest()
    const token = app.jwt.sign({ sub: id, role, email: 'test@example.test' })
    for (const endpoint of ['preview', 'close']) {
      const result = await app.inject({ method: 'POST', url: '/api/itineraries/' + id + '/invoice/' + endpoint, headers: { authorization: 'Bearer ' + token }, payload: {} })
      expect(result.statusCode).toBe(403)
    }
    expect(previewServiceInvoice).not.toHaveBeenCalled()
    expect(closeServiceInvoice).not.toHaveBeenCalled()
    await app.close()
  })
  it('requires authentication and rejects malformed commands before service execution', async () => {
    const app = await appForTest()
    expect((await app.inject({ method: 'POST', url: '/api/itineraries/' + id + '/invoice/preview', payload: {} })).statusCode).toBe(401)
    const headers = { authorization: 'Bearer ' + app.jwt.sign({ sub: id, role: 'ops', email: 'test@example.test' }) }
    for (const payload of [{}, { mode: 'early', reason: 'x' }, { mode: 'early', amount: 0, expectedVersion: 'a'.repeat(64), requestId: id, reason: 'Prueba' }]) {
      expect((await app.inject({ method: 'POST', url: '/api/itineraries/' + id + '/invoice/close', headers, payload })).statusCode).toBe(400)
    }
    expect(closeServiceInvoice).not.toHaveBeenCalled()
    await app.close()
  })
  it('forwards the validated actor and returns stale-account conflicts', async () => {
    const app = await appForTest()
    vi.mocked(closeServiceInvoice).mockRejectedValue(Object.assign(new Error('La cuenta cambió'), { statusCode: 409 }))
    const headers = { authorization: 'Bearer ' + app.jwt.sign({ sub: id, role: 'ops', email: 'test@example.test' }) }
    const payload = { mode: 'early', expectedVersion: 'a'.repeat(64), requestId: id, reason: 'Cambio de planes' }
    const result = await app.inject({ method: 'POST', url: '/api/itineraries/' + id + '/invoice/close', headers, payload })
    expect(result.statusCode).toBe(409)
    expect(closeServiceInvoice).toHaveBeenCalledWith(id, expect.objectContaining({ confirmDirectPayment: false, tipPercent: 0 }), id, expect.any(String))
    await app.close()
  })
})
