import Fastify from 'fastify'
import jwt from '@fastify/jwt'
import { beforeEach, describe, expect, it, vi } from 'vitest'
vi.mock('@divoc/db', () => ({ prisma: {
  user: { findUnique: vi.fn() }, invoice: { findFirst: vi.fn(), findUnique: vi.fn() },
  invoiceDocument: { findUnique: vi.fn(), findMany: vi.fn(), upsert: vi.fn() },
  auditLog: { create: vi.fn() }, $transaction: vi.fn(), $queryRaw: vi.fn(),
} }))
import { prisma } from '@divoc/db'
import { getInvoiceDocument, saveInvoiceDocument, validateInvoiceDocument } from './invoice-documents.service'
import { invoiceDocumentRoutes } from '../routes/invoice-documents'

const id = '11111111-1111-4111-8111-111111111111'
const input = { filename: 'factura.pdf', base64: Buffer.from('%PDF-1.7\n%%EOF').toString('base64') }
beforeEach(() => vi.clearAllMocks())
describe('invoice attachments', () => {
  it('keeps exact bytes and a checksum', () => {
    const result = validateInvoiceDocument('pdf', input)
    expect(result.data.toString()).toBe('%PDF-1.7\n%%EOF')
    expect(result.sha256).toHaveLength(64)
  })
  it.each([
    ['pdf', 'file.pdf', '<html>malware</html>'],
    ['pdf', 'file.xml', '%PDF-1.7'],
    ['xml', 'file.xml', '<html>not CFDI</html>'],
    ['xml', 'file.xml', '<!DOCTYPE x><cfdi:Comprobante/>'],
    ['xml', 'file.xml', '<!ENTITY x SYSTEM "file:///etc/passwd"><cfdi:Comprobante/>'],
  ] as const)('rejects invalid %s content (%s)', (kind, filename, data) => {
    expect(() => validateInvoiceDocument(kind, { filename, base64: Buffer.from(data).toString('base64') })).toThrow()
  })
  it('accepts a UTF-8 CFDI and rejects oversized documents', () => {
    expect(validateInvoiceDocument('xml', { filename: 'cfdi.xml', base64: Buffer.from('<?xml version="1.0"?><cfdi:Comprobante/>').toString('base64') }).size).toBeGreaterThan(0)
    expect(() => validateInvoiceDocument('pdf', { filename: 'large.pdf', base64: Buffer.alloc(5 * 1024 * 1024 + 1).toString('base64') })).toThrow('5 MB')
  })
  it('does not retrieve bytes for another client, draft, cancelled or unlinked account', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ clientId: 'my-client' } as never)
    vi.mocked(prisma.invoice.findFirst).mockResolvedValue(null)
    expect(await getInvoiceDocument(id, 'pdf', 'client-user')).toBeNull()
    expect(prisma.invoice.findFirst).toHaveBeenCalledWith({ where: { id, clientId: 'my-client', status: { in: ['emitted', 'paid', 'overdue'] } }, select: { id: true } })
    expect(prisma.invoiceDocument.findUnique).not.toHaveBeenCalled()
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ clientId: null } as never)
    expect(await getInvoiceDocument(id, 'pdf', 'client-user')).toBeNull()
  })
  it('replaces the attachment atomically and audits without changing financial amounts', async () => {
    vi.mocked(prisma.$transaction).mockImplementation(async (fn: any) => fn(prisma))
    vi.mocked(prisma.invoice.findUnique).mockResolvedValue({ status: 'emitted' } as never)
    await saveInvoiceDocument(id, 'pdf', input, 'admin-user', null)
    expect(prisma.invoiceDocument.upsert).toHaveBeenCalledWith(expect.objectContaining({ where: { invoiceId_kind: { invoiceId: id, kind: 'pdf' } } }))
    expect(prisma.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ resourceId: id, payload: expect.objectContaining({ document: 'pdf', filename: 'factura.pdf' }) }) }))
    vi.mocked(prisma.invoice.findUnique).mockResolvedValue({ status: 'cancelled' } as never)
    await expect(saveInvoiceDocument(id, 'pdf', input, 'admin-user', null)).rejects.toMatchObject({ statusCode: 409 })
  })
  it('enforces route roles, authenticated download and private response headers', async () => {
    const app = Fastify()
    await app.register(jwt, { secret: 'invoice-document-tests-long-secret' })
    await app.register(invoiceDocumentRoutes)
    const headers = (role: 'admin' | 'ops' | 'client' | 'driver' | 'coordinador') => ({ authorization: `Bearer ${app.jwt.sign({ sub: 'user', role, email: 'test@example.test' })}` })
    try {
      expect((await app.inject({ url: `/api/invoices/${id}/documents/pdf` })).statusCode).toBe(401)
      for (const role of ['client', 'driver', 'coordinador'] as const) {
        expect((await app.inject({ method: 'PUT', url: `/api/invoices/${id}/documents/pdf`, headers: headers(role), payload: input })).statusCode).toBe(403)
      }
      vi.mocked(prisma.user.findUnique).mockResolvedValue({ clientId: 'my-client' } as never)
      vi.mocked(prisma.invoice.findFirst).mockResolvedValue({ id } as never)
      vi.mocked(prisma.invoiceDocument.findUnique).mockResolvedValue({ filename: 'factura.pdf', kind: 'pdf', data: Buffer.from('%PDF-1.7') } as never)
      const response = await app.inject({ url: `/api/client/me/invoices/${id}/documents/pdf`, headers: headers('client') })
      expect(response.statusCode).toBe(200)
      expect(response.headers['cache-control']).toBe('private, no-store')
      expect(response.headers['content-disposition']).toContain('attachment;')
      expect(response.body).toBe('%PDF-1.7')
      expect((await app.inject({ method: 'PUT', url: `/api/invoices/${id}/documents/pdf`, headers: headers('admin'), payload: { ...input, filename: '../escape.pdf' } })).statusCode).toBe(400)
    } finally { await app.close() }
  })
})
