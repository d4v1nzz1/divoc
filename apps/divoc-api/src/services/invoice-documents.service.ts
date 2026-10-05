import { createHash } from 'node:crypto'
import { prisma } from '@divoc/db'
import { z } from 'zod'

export const documentMetadataSelect = { kind: true, filename: true, size: true, sha256: true, updatedAt: true } as const
export const invoiceDocumentSchema = z.object({
  filename: z.string().min(1).max(180).regex(/^[^\x00-\x1f\\/]+$/),
  base64: z.string().min(4).max(7_000_000).regex(/^[A-Za-z0-9+/]+={0,2}$/),
}).strict()
export const documentParamsSchema = z.object({ id: z.string().uuid(), kind: z.enum(['pdf', 'xml']) })

export function validateInvoiceDocument(kind: 'pdf' | 'xml', input: z.infer<typeof invoiceDocumentSchema>) {
  const data = Buffer.from(input.base64, 'base64')
  const invalid = (message: string) => Object.assign(new Error(message), { statusCode: 400 })
  if (data.length === 0 || data.length > 5 * 1024 * 1024) throw invalid('El documento debe pesar entre 1 byte y 5 MB')
  if (!input.filename.toLowerCase().endsWith(`.${kind}`)) throw invalid('La extensión no corresponde al documento')
  if (kind === 'pdf' && data.subarray(0, 5).toString() !== '%PDF-') throw invalid('El archivo no es un PDF')
  if (kind === 'xml') {
    const xml = data.toString('utf8').trim().replace(/^\uFEFF/, '')
    if (!xml.startsWith('<') || !/<(?:[\w-]+:)?Comprobante\b/.test(xml) || /<!DOCTYPE|<!ENTITY/i.test(xml)) {
      throw invalid('Adjunte un XML CFDI sin entidades externas')
    }
  }
  return { data, size: data.length, sha256: createHash('sha256').update(data).digest('hex') }
}

export async function saveInvoiceDocument(id: string, kind: 'pdf' | 'xml', input: z.infer<typeof invoiceDocumentSchema>, userId: string, ip: string | null) {
  const contents = validateInvoiceDocument(kind, input)
  return prisma.$transaction(async tx => {
    // Serialize against invoice cancellation and replacement of the same attachment.
    await tx.$queryRaw`SELECT id FROM invoices WHERE id = ${id}::uuid FOR UPDATE`
    const invoice = await tx.invoice.findUnique({ where: { id }, select: { status: true } })
    if (!invoice) throw Object.assign(new Error('Factura no encontrada'), { statusCode: 404 })
    if (invoice.status === 'cancelled') throw Object.assign(new Error('La factura está cancelada'), { statusCode: 409 })
    const values = { ...contents, filename: input.filename }
    const document = await tx.invoiceDocument.upsert({
      where: { invoiceId_kind: { invoiceId: id, kind } },
      create: { invoiceId: id, kind, ...values }, update: values, select: documentMetadataSelect,
    })
    await tx.auditLog.create({ data: {
      action: 'UPDATE', resource: 'invoice', resourceId: id, userId, ip: ip ?? undefined,
      payload: { document: kind, filename: input.filename, sha256: contents.sha256, size: contents.size },
    } })
    return document
  })
}

export async function getInvoiceDocument(id: string, kind: 'pdf' | 'xml', clientUserId?: string) {
  if (clientUserId) {
    const user = await prisma.user.findUnique({ where: { id: clientUserId }, select: { clientId: true } })
    if (!user?.clientId) return null
    const owned = await prisma.invoice.findFirst({ where: {
      id, clientId: user.clientId, status: { in: ['emitted', 'paid', 'overdue'] },
    }, select: { id: true } })
    if (!owned) return null
  }
  return prisma.invoiceDocument.findUnique({ where: { invoiceId_kind: { invoiceId: id, kind } } })
}
