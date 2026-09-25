import { describe, expect, it, vi } from 'vitest'
import Fastify from 'fastify'
import jwt from '@fastify/jwt'
vi.mock('../services/operations-gantt.service', () => ({ getOperationsGantt: vi.fn(async date => ({ date, trips: [] })) }))
vi.mock('../services/dashboard.service', () => ({ getKpis: vi.fn() }))
vi.mock('../services/dashboard-calendar.service', () => ({ getDashboardCalendar: vi.fn() }))
import { dashboardRoutes } from './dashboard'

describe('operations Gantt access', () => {
  it('requires authentication and the operational roles', async () => {
    const app = Fastify()
    await app.register(jwt, { secret: 'isolated-test-secret' })
    await app.register(dashboardRoutes)
    try {
      const url = '/api/dashboard/operations-gantt?date=2026-09-25'
      expect((await app.inject({ url })).statusCode).toBe(401)
      for (const role of ['admin', 'ops', 'coordinador', 'driver', 'client'] as const) {
        const response = await app.inject({ url, headers: { authorization: `Bearer ${app.jwt.sign({ sub: 'test', email: 'test@example.invalid', role })}` } })
        expect(response.statusCode).toBe(['admin', 'ops', 'coordinador'].includes(role) ? 200 : 403)
      }
      const bad = await app.inject({ url: '/api/dashboard/operations-gantt?date=2026-02-30', headers: { authorization: `Bearer ${app.jwt.sign({ sub: 'test', email: 'test@example.invalid', role: 'ops' })}` } })
      expect(bad.statusCode).toBe(400)
    } finally { await app.close() }
  })
})
