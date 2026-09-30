import Fastify from 'fastify'
import jwt from '@fastify/jwt'
import type { JwtPayload } from '@divoc/shared-types'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { patrimonialRecordRoutes } from './patrimonial-records'
import { createPatrimonialRecord } from '../services/patrimonial-records.service'

vi.mock('../services/patrimonial-records.service', () => ({ createPatrimonialRecord: vi.fn() }))
const app = Fastify()
const payload = {
  vehicleId: '4f416e5e-2669-4a17-b369-2244286efc95', type: 'mechanical_review', status: 'released',
  availabilityMode: 'scheduled_window', startedAt: '2025-06-18T12:00:00.000Z',
  completedAt: '2025-06-18T16:00:00.000Z', destination: 'Taller Central',
}
const headers = (role: JwtPayload['role']) => ({ authorization: `Bearer ${app.jwt.sign({ sub: 'test-user', email: 'test@example.test', role })}` })

describe('patrimonial historical creation HTTP contract', () => {
  beforeAll(async () => {
    await app.register(jwt, { secret: 'patrimonial-local-test-secret' })
    await app.register(patrimonialRecordRoutes)
    await app.ready()
  })
  beforeEach(() => vi.clearAllMocks())
  afterAll(() => app.close())

  it.each(['admin', 'ops', 'coordinador'] as const)('preserves creation access for %s', async role => {
    vi.mocked(createPatrimonialRecord).mockResolvedValue({ id: 'historical-record', status: 'released' } as never)
    const response = await app.inject({ method: 'POST', url: '/api/patrimonial-records', payload, headers: headers(role) })
    expect(response.statusCode).toBe(201)
    expect(createPatrimonialRecord).toHaveBeenCalledWith(expect.objectContaining(payload), 'test-user', expect.any(String))
  })

  it.each(['driver', 'client'] as const)('denies historical creation for %s', async role => {
    expect((await app.inject({ method: 'POST', url: '/api/patrimonial-records', payload, headers: headers(role) })).statusCode).toBe(403)
    expect(createPatrimonialRecord).not.toHaveBeenCalled()
  })

  it('denies anonymous creation and validates dates before invoking the service', async () => {
    expect((await app.inject({ method: 'POST', url: '/api/patrimonial-records', payload })).statusCode).toBe(401)
    const response = await app.inject({ method: 'POST', url: '/api/patrimonial-records', payload: { ...payload, completedAt: '2999-01-01T00:00:00.000Z' }, headers: headers('ops') })
    expect(response.statusCode).toBe(400)
    expect(createPatrimonialRecord).not.toHaveBeenCalled()
  })
})
