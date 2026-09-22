import Fastify from 'fastify'
import jwt from '@fastify/jwt'
import { describe, expect, it, vi } from 'vitest'
vi.mock('@divoc/db', () => ({ prisma: { user: { findUnique: vi.fn() } } }))
import { prisma } from '@divoc/db'
import { hasCurrentAccountAccess } from './account-access'

describe('current account access', () => {
  it.each([
    ['deleted', null, 401],
    ['disabled', { active: false, role: 'admin' }, 401],
    ['changed role', { active: true, role: 'ops' }, 401],
    ['current', { active: true, role: 'admin' }, 200],
  ])('validates a signed token against the %s account', async (_label, user, status) => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(user as never)
    const app = Fastify()
    await app.register(jwt, { secret: 'test-secret-at-least-32-characters', trusted: async (_req, decoded) => hasCurrentAccountAccess(decoded) })
    app.get('/private', { preHandler: async request => { await request.jwtVerify() } }, async () => ({ ok: true }))
    const token = app.jwt.sign({ sub: '11111111-1111-4111-8111-111111111111', role: 'admin', email: 'admin@example.test' })
    const result = await app.inject({ url: '/private', headers: { authorization: `Bearer ${token}` } })
    expect(result.statusCode).toBe(status)
    await app.close()
  })
})
