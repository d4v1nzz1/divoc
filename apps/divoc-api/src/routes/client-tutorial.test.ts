import Fastify from 'fastify'
import jwt from '@fastify/jwt'
import { beforeEach, describe, expect, it, vi } from 'vitest'
const mocks = vi.hoisted(() => ({ get: vi.fn(), claim: vi.fn(), update: vi.fn() }))
vi.mock('../services/client-portal.service', () => ({}))
vi.mock('../services/client-tutorial.service', () => ({ CLIENT_TUTORIAL_LAST_STEP: 6, getClientTutorial: mocks.get, claimClientTutorial: mocks.claim, updateClientTutorial: mocks.update }))
vi.mock('../services/exports.service', () => ({ buildServiceNote: vi.fn() }))
vi.mock('../services/service-note-document-renderer', () => ({ renderServiceNotePdf: vi.fn() }))
vi.mock('../services/service-quotes.service', () => ({ getServiceQuotePdf: vi.fn() }))
import { clientPortalRoutes } from './client-portal'
async function setup() {
  const app = Fastify()
  await app.register(jwt, { secret: 'tutorial-test-secret-never-used-in-production' })
  await app.register(clientPortalRoutes)
  await app.ready()
  return app
}
describe('client tutorial routes', () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.get.mockResolvedValue({ status: 'pending', step: 0 }); mocks.claim.mockResolvedValue({ claimed: true }); mocks.update.mockResolvedValue({ status: 'in_progress', step: 1 }) })
  it('requires an authenticated client for reads and writes', async () => {
    const app = await setup()
    try {
      for (const [method, url] of [['GET', '/api/client/me/tutorial'], ['POST', '/api/client/me/tutorial/claim'], ['PATCH', '/api/client/me/tutorial']] as const) {
        expect((await app.inject({ method, url, payload: method === 'PATCH' ? { action: 'start', step: 1, revision: 0 } : undefined })).statusCode).toBe(401)
        for (const role of ['driver','admin','ops'] as const) {
          const token = app.jwt.sign({ sub: 'other-user', role, email: 'other@example.test' })
          expect((await app.inject({ method, url, headers: { authorization: `Bearer ${token}` }, payload: method === 'PATCH' ? { action: 'start', step: 1, revision: 0 } : undefined })).statusCode).toBe(403)
        }
      }
      expect(mocks.get).not.toHaveBeenCalled(); expect(mocks.claim).not.toHaveBeenCalled(); expect(mocks.update).not.toHaveBeenCalled()
    } finally { await app.close() }
  })
  it('always uses the JWT user and rejects attempts to set another identity or invalid steps', async () => {
    const app = await setup()
    try {
      const token = app.jwt.sign({ sub: 'client-one', role: 'client', email: 'client@example.test' })
      const headers = { authorization: `Bearer ${token}` }
      expect((await app.inject({ method: 'POST', url: '/api/client/me/tutorial/claim', headers })).statusCode).toBe(200)
      expect(mocks.claim).toHaveBeenCalledWith('client-one')
      expect((await app.inject({ method: 'PATCH', url: '/api/client/me/tutorial', headers, payload: { action: 'start', step: 1, revision: 0 } })).statusCode).toBe(200)
      expect(mocks.update).toHaveBeenCalledWith('client-one', { action: 'start', step: 1, revision: 0 })
      for (const payload of [{ action: 'start', step: 1, revision: 0, userId: 'foreign' }, { action: 'advance', step: 7, revision: 0 }, { action: 'advance', step: 2, revision: -1 }]) {
        expect((await app.inject({ method: 'PATCH', url: '/api/client/me/tutorial', headers, payload })).statusCode).toBe(400)
      }
      expect(mocks.update).toHaveBeenCalledTimes(1)
    } finally { await app.close() }
  })
  it('parses the exact browser claim request with JSON content type and an empty object', async () => {
    const app = await setup()
    try {
      const token = app.jwt.sign({ sub: 'client-one', role: 'client', email: 'client@example.test' })
      const headers = { authorization: `Bearer ${token}`, 'content-type': 'application/json' }
      const emptyBody = await app.inject({ method: 'POST', url: '/api/client/me/tutorial/claim', headers })
      expect(emptyBody.statusCode).toBe(400)
      expect(mocks.claim).not.toHaveBeenCalled()
      const validBody = await app.inject({ method: 'POST', url: '/api/client/me/tutorial/claim', headers, payload: '{}' })
      expect(validBody.statusCode).toBe(200)
      expect(mocks.claim).toHaveBeenCalledWith('client-one')
    } finally { await app.close() }
  })
})
