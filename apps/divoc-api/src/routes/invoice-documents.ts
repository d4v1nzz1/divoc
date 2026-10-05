import type { FastifyInstance, FastifyReply } from 'fastify'
import { requireRole } from '../middleware/rbac'
import { prisma } from '@divoc/db'
import { documentMetadataSelect } from '../services/invoice-documents.service'
import { documentParamsSchema, getInvoiceDocument, invoiceDocumentSchema, saveInvoiceDocument } from '../services/invoice-documents.service'

function sendDocument(reply: FastifyReply, document: Awaited<ReturnType<typeof getInvoiceDocument>>) {
  if (!document) return reply.code(404).send({ error: 'Documento no encontrado' })
  return reply.header('Cache-Control', 'private, no-store')
    .header('X-Content-Type-Options', 'nosniff')
    .header('Content-Disposition', `attachment; filename="factura.${document.kind}"; filename*=UTF-8''${encodeURIComponent(document.filename)}`)
    .type(document.kind === 'pdf' ? 'application/pdf' : 'application/xml')
    .send(Buffer.from(document.data))
}

export async function invoiceDocumentRoutes(app: FastifyInstance) {
  app.get('/api/invoices/:id/documents', { preHandler: requireRole('admin', 'ops') }, async (request, reply) => {
    const params = documentParamsSchema.omit({ kind: true }).safeParse(request.params)
    if (!params.success) return reply.code(400).send({ error: 'Factura inválida' })
    return { documents: await prisma.invoiceDocument.findMany({ where: { invoiceId: params.data.id }, select: documentMetadataSelect }) }
  })
  app.put('/api/invoices/:id/documents/:kind', { preHandler: requireRole('admin', 'ops'), bodyLimit: 7_100_000 }, async (request, reply) => {
    const params = documentParamsSchema.safeParse(request.params)
    const body = invoiceDocumentSchema.safeParse(request.body)
    if (!params.success || !body.success) return reply.code(400).send({ error: 'Documento inválido; adjunte PDF o XML de hasta 5 MB' })
    return { document: await saveInvoiceDocument(params.data.id, params.data.kind, body.data, request.user.sub, request.ip ?? null) }
  })
  app.get('/api/invoices/:id/documents/:kind', { preHandler: requireRole('admin', 'ops') }, async (request, reply) => {
    const params = documentParamsSchema.safeParse(request.params)
    if (!params.success) return reply.code(400).send({ error: 'Documento inválido' })
    return sendDocument(reply, await getInvoiceDocument(params.data.id, params.data.kind))
  })
  app.get('/api/client/me/invoices/:id/documents/:kind', { preHandler: requireRole('client') }, async (request, reply) => {
    const params = documentParamsSchema.safeParse(request.params)
    if (!params.success) return reply.code(400).send({ error: 'Documento inválido' })
    return sendDocument(reply, await getInvoiceDocument(params.data.id, params.data.kind, request.user.sub))
  })
}
