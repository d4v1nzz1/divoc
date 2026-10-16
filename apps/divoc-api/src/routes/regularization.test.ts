import Fastify from 'fastify'
import jwt from '@fastify/jwt'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { randomUUID } from 'node:crypto'
import { regularizationRoutes, evidenceMatches } from './regularization'
import { confirmRegularization, regularizationContext } from '../services/regularization.service'

vi.mock('../services/regularization.service', () => ({ collectRegularizedService:vi.fn(),confirmRegularization:vi.fn(),previewRegularization:vi.fn(),regularizationContext:vi.fn(),requireRegularizationAccess:vi.fn() }))
const app=Fastify()
describe('regularization authorization and evidence',()=>{
  beforeAll(async()=>{ await app.register(jwt,{secret:'regularization-test-secret'}); await app.register(regularizationRoutes); await app.ready() })
  afterAll(()=>app.close())
  it.each(['driver','client'] as const)('denies %s all regularization operations',async role=>{
    const headers={authorization:`Bearer ${app.jwt.sign({sub:randomUUID(),role,email:'test@example.test'})}`}
    for(const suffix of ['', '/preview','/collect']) expect((await app.inject({method:'POST',url:`/api/reservations/${randomUUID()}/regularization${suffix}`,payload:{},headers})).statusCode).toBe(403)
    expect((await app.inject({url:`/api/reservations/${randomUUID()}/regularization`,headers})).statusCode).toBe(403)
    expect((await app.inject({method:'POST',url:'/api/regularization-evidence',payload:{},headers})).statusCode).toBe(403)
    expect((await app.inject({url:`/api/regularization-evidence/${randomUUID()}`,headers})).statusCode).toBe(403)
  })
  it.each(['admin','ops','coordinador'] as const)('allows %s to load context and reach validation on every write and evidence route',async role=>{
    const id=randomUUID(), sub=randomUUID()
    const headers={authorization:`Bearer ${app.jwt.sign({sub,role,email:'test@example.test'})}`}
    vi.mocked(regularizationContext).mockResolvedValueOnce({reservation:{id}} as any)
    expect((await app.inject({url:`/api/reservations/${id}/regularization`,headers})).statusCode).toBe(200)
    expect(regularizationContext).toHaveBeenLastCalledWith(id,sub)
    for(const suffix of ['', '/preview','/collect']) expect((await app.inject({method:'POST',url:`/api/reservations/${id}/regularization${suffix}`,payload:{},headers})).statusCode).toBe(400)
    expect((await app.inject({method:'POST',url:'/api/regularization-evidence',payload:{},headers})).statusCode).toBe(400)
    expect((await app.inject({url:'/api/regularization-evidence/invalid-id',headers})).statusCode).toBe(400)
    expect(confirmRegularization).not.toHaveBeenCalled()
  })
  it('rejects anonymous and incomplete ADMIN requests without writing',async()=>{
    expect((await app.inject({method:'POST',url:`/api/reservations/${randomUUID()}/regularization`,payload:{}})).statusCode).toBe(401)
    const headers={authorization:`Bearer ${app.jwt.sign({sub:randomUUID(),role:'admin',email:'test@example.test'})}`}
    expect((await app.inject({method:'POST',url:`/api/reservations/${randomUUID()}/regularization`,headers,payload:{}})).statusCode).toBe(400)
    expect(confirmRegularization).not.toHaveBeenCalled()
  })
  it('rejects executable and mismatched attachment content',()=>{
    expect(evidenceMatches('application/pdf',Buffer.from('<script>alert(1)</script>'))).toBe(false)
    expect(evidenceMatches('image/jpeg',Buffer.from('%PDF-test'))).toBe(false)
    expect(evidenceMatches('application/pdf',Buffer.from('%PDF-1.7\n'))).toBe(true)
    expect(evidenceMatches('image/png',Buffer.from([137,80,78,71,13,10,26,10]))).toBe(true)
  })
})
