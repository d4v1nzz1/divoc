import Fastify from 'fastify'
import jwt from '@fastify/jwt'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { reservationRoutes } from './reservations'
import { updateServiceSchedule } from '../services/service-schedules.service'

vi.mock('../services/service-schedules.service', () => ({ updateServiceSchedule: vi.fn().mockResolvedValue({ warnings: [] }) }))
const app = Fastify()
const url = '/api/reservations/11111111-1111-4111-8111-111111111111/schedule'
const payload = { kind: 'actual', actualServiceAt: '2026-09-24T11:00:00Z', expectedUpdatedAt: '2026-09-24T22:00:00Z', reason: 'Cliente solicitó cambio' }
describe('schedule authorization and API contract', () => {
  beforeAll(async () => { await app.register(jwt, { secret: 'schedule-test-secret' }); await app.register(reservationRoutes); await app.ready() })
  afterAll(() => app.close())
  it('rejects anonymous callers', async () => {
    expect((await app.inject({ method: 'PATCH', url, payload })).statusCode).toBe(401)
  })
  it.each(['driver', 'client'] as const)('rejects %s', async role => {
    const response = await app.inject({ method: 'PATCH', url, payload, headers: { authorization: `Bearer ${app.jwt.sign({ sub: 'test', email: 'test@example.test', role })}` } })
    expect(response.statusCode).toBe(403)
  })
  it.each(['admin', 'ops', 'coordinador'] as const)('allows %s with a complete payload', async role => {
    const response = await app.inject({ method: 'PATCH', url, payload, headers: { authorization: `Bearer ${app.jwt.sign({ sub: 'test', email: 'test@example.test', role })}` } })
    expect(response.statusCode).toBe(200)
    expect(updateServiceSchedule).toHaveBeenCalled()
  })
  it('rejects extra fields and incomplete requests before writing', async () => {
    vi.mocked(updateServiceSchedule).mockClear()
    const headers = { authorization: `Bearer ${app.jwt.sign({ sub: 'test', email: 'test@example.test', role: 'ops' })}` }
    for (const body of [{ ...payload, reason: ' ' }, { ...payload, originalScheduledAt: payload.actualServiceAt }, { ...payload, expectedUpdatedAt: undefined }]) {
      expect((await app.inject({ method: 'PATCH', url, payload: body, headers })).statusCode).toBe(400)
    }
    expect(updateServiceSchedule).not.toHaveBeenCalled()
  })
})
