import Fastify from 'fastify'
import rateLimit from '@fastify/rate-limit'
import { describe, expect, it } from 'vitest'
import { publicAnalyticsRoutes } from './public-analytics'

describe('public analytics privacy boundary', () => {
  it('accepts only fixed event/locale pairs and rejects personal data or arbitrary names', async () => {
    const logs: string[] = []
    const app = Fastify({ logger: { stream: { write: (line: string) => { logs.push(line) } } } })
    await app.register(publicAnalyticsRoutes)
    for (const event of ['contact_phone', 'contact_email', 'request_start', 'request_success']) {
      expect((await app.inject({ method: 'POST', url: '/api/public/analytics', payload: { event, locale: 'es-MX' } })).statusCode).toBe(204)
    }
    for (const payload of [
      { event: 'request_success', locale: 'es-MX', email: 'private@example.invalid' },
      { event: 'private@example.invalid', locale: 'es-MX' },
      { event: 'request_success', locale: 'private@example.invalid' },
      { event: 'contact_phone', locale: 'es-MX', route: 'Private hotel' },
    ]) expect((await app.inject({ method: 'POST', url: '/api/public/analytics', payload })).statusCode).toBe(400)
    const events = logs.map(line => JSON.parse(line)).filter(line => line.metric === 'public_web_event')
    expect(events).toHaveLength(4)
    for (const entry of events) {
      expect(Object.keys(entry).sort()).toEqual(['event', 'hostname', 'level', 'locale', 'metric', 'msg', 'pid', 'time'].sort())
    }
    expect(logs.join('')).not.toContain('private@example.invalid')
    await app.close()
  })
  it('limits event volume and rejects oversized bodies', async () => {
    const app = Fastify()
    await app.register(rateLimit)
    await app.register(publicAnalyticsRoutes)
    expect((await app.inject({ method: 'POST', url: '/api/public/analytics', payload: { event: 'x'.repeat(300) } })).statusCode).toBe(413)
    for (let n = 0; n < 29; n++) await app.inject({ method: 'POST', url: '/api/public/analytics', payload: { event: 'request_start', locale: 'en-US' } })
    expect((await app.inject({ method: 'POST', url: '/api/public/analytics', payload: { event: 'request_start', locale: 'en-US' } })).statusCode).toBe(429)
    await app.close()
  })
})
