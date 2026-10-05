import Fastify from 'fastify'
import jwt from '@fastify/jwt'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { hasCurrentAccountAccess } from '../lib/account-access'
import { prisma } from '@divoc/db'
import { learningRoutes } from './learning'

vi.mock('@divoc/db', () => ({ prisma: { user: { findUnique: vi.fn() } } }))
const filename = 'administracion-talento-y-permisos.v1.html'
const instances: ReturnType<typeof Fastify>[] = []
async function build(role = 'admin', active = true) {
  vi.mocked(prisma.user.findUnique).mockResolvedValue({ role, active } as never)
  const app = Fastify()
  instances.push(app)
  await app.register(jwt, {
    secret: 'learning-test-secret-at-least-32-characters',
    trusted: async (_request, decoded) => hasCurrentAccountAccess(decoded as { sub: string; role: string }),
  })
  await app.register(learningRoutes)
  return app
}
afterEach(async () => { await Promise.all(instances.splice(0).map(app => app.close())); vi.clearAllMocks() })

describe('private learning manuals', () => {
  it('rejects anonymous and invalid bearer requests, including HEAD', async () => {
    const app = await build()
    for (const method of ['GET', 'HEAD'] as const) {
      const result = await app.inject({ method, url: `/api/learning/manuals/${filename}` })
      expect(result.statusCode).toBe(401)
      expect(result.headers['cache-control']).toBe('private, no-store')
    }
    expect((await app.inject({ url: `/api/learning/manuals/${filename}`, headers: { authorization: 'Bearer invalid' } })).statusCode).toBe(401)
  })
  it.each(['ops', 'coordinador', 'driver', 'client'] as const)('rejects an active %s account', async role => {
    const app = await build(role)
    for (const file of [filename, 'reportes-y-control-administrativo.v1.html']) {
      const result = await app.inject({ url: `/api/learning/manuals/${file}`, headers: { authorization: `Bearer ${app.jwt.sign({ sub: 'user', email: 'admin@example.invalid', role })}` } })
      expect(result.statusCode).toBe(403)
      expect(result.body).not.toContain('<html')
    }
  })
  it.each([['admin', false], ['ops', true]])('rejects a stale ADMIN token when current role=%s active=%s', async (role, active) => {
    const app = await build(role as string, active as boolean)
    const result = await app.inject({ url: `/api/learning/manuals/${filename}`, headers: { authorization: `Bearer ${app.jwt.sign({ sub: 'user', email: 'admin@example.invalid', role: 'admin' })}` } })
    expect(result.statusCode).toBe(401)
  })
  it('serves the exact private HTML to a current admin with no shared cache', async () => {
    const app = await build()
    for (const file of [filename, 'reportes-y-control-administrativo.v1.html']) {
      const result = await app.inject({ url: `/api/learning/manuals/${file}`, headers: { authorization: `Bearer ${app.jwt.sign({ sub: 'user', email: 'admin@example.invalid', role: 'admin' })}` } })
      expect(result.statusCode).toBe(200)
      expect(result.headers['content-type']).toContain('text/html')
      expect(result.headers['cache-control']).toBe('private, no-store')
      expect(result.headers.vary).toBe('Authorization')
      expect(result.body).toBe(await readFile(resolve(__dirname, '../../private/manuals', file), 'utf8'))
    }
  })
  it('only serves allowlisted filenames', async () => {
    const app = await build()
    const headers = { authorization: `Bearer ${app.jwt.sign({ sub: 'user', email: 'admin@example.invalid', role: 'admin' })}` }
    for (const file of ['unknown.html', '..%2F..%2Fpackage.json', 'constructor', '__proto__']) {
      expect((await app.inject({ url: `/api/learning/manuals/${file}`, headers })).statusCode).toBe(404)
    }
  })
})
