import { createHash } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { prisma } from '@divoc/db'
import { REGULARIZATION_ROLES, regularizationProposalSchema, regularizationCommandSchema, regularizationCollectionSchema } from '@divoc/shared-types'
import { requireRole } from '../middleware/rbac'
import { collectRegularizedService, confirmRegularization, previewRegularization, regularizationContext, requireRegularizationAccess } from '../services/regularization.service'
import { getCommissionReport } from '../services/commissions.service'

const uploadSchema = z.object({ name: z.string().trim().min(1).max(200), mime: z.enum(['application/pdf','image/jpeg','image/png','image/webp']), content: z.string().min(4).max(14_000_000).regex(/^[A-Za-z0-9+/]+={0,2}$/) }).strict()
export function evidenceMatches(mime: string, b: Buffer) {
  return (mime === 'application/pdf' && b.subarray(0, 5).toString() === '%PDF-') ||
    (mime === 'image/jpeg' && b[0] === 255 && b[1] === 216 && b[2] === 255) ||
    (mime === 'image/png' && b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) ||
    (mime === 'image/webp' && b.subarray(0,4).toString() === 'RIFF' && b.subarray(8,12).toString() === 'WEBP')
}
export async function regularizationRoutes(app: FastifyInstance) {
  const access = { preHandler: requireRole(...REGULARIZATION_ROLES) }
  app.get('/api/reservations/:id/regularization', access, async (req, reply) => {
    const parsed = z.object({ id: z.string().uuid() }).safeParse(req.params)
    if (!parsed.success) return reply.status(400).send({ error: 'ID inválido' })
    return regularizationContext(parsed.data.id, req.user.sub)
  })
  for (const action of ['preview','confirm','collect'] as const) {
    app.post(`/api/reservations/:id/regularization${action === 'confirm' ? '' : `/${action}`}`, access, async (req, reply) => {
      if (action !== 'collect' && process.env.MANUAL_REGULARIZATION_ENABLED === 'false') return reply.status(503).send({ error: 'La regularización está temporalmente deshabilitada' })
      const params = z.object({ id: z.string().uuid() }).safeParse(req.params)
      if (!params.success) return reply.status(400).send({ error: 'ID inválido' })
      if (action === 'preview') {
        const parsed = regularizationProposalSchema.safeParse(req.body)
        if (!parsed.success) return reply.status(400).send({ error: parsed.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join('; ') })
        return previewRegularization(params.data.id, parsed.data, req.user.sub)
      }
      if (action === 'collect') {
        const parsed = regularizationCollectionSchema.safeParse(req.body)
        if (!parsed.success) return reply.status(400).send({ error: parsed.error.issues.map(i => i.message).join('; ') })
        return collectRegularizedService(params.data.id, parsed.data, req.user.sub)
      }
      const parsed = regularizationCommandSchema.safeParse(req.body)
      if (!parsed.success) return reply.status(400).send({ error: parsed.error.issues.map(i => i.message).join('; ') })
      return confirmRegularization(params.data.id, parsed.data, req.user.sub, req.ip)
    })
  }
  app.post('/api/regularization-evidence', { ...access, bodyLimit: 14_100_000 }, async (req, reply) => {
    await requireRegularizationAccess(req.user.sub)
    const parsed = uploadSchema.safeParse(req.body)
    if (!parsed.success) return reply.status(400).send({ error: 'Adjunte un PDF, JPG, PNG o WebP válido (máximo 10 MB)' })
    const data = parsed.data, content = Buffer.from(data.content, 'base64')
    if (content.length > 10 * 1024 * 1024 || !evidenceMatches(data.mime, content)) return reply.status(400).send({ error: 'El contenido no corresponde al tipo de archivo permitido' })
    // Bounded private staging; confirmed evidence is never removed by this cleanup.
    await prisma.regularizationEvidence.deleteMany({ where: { actorId: req.user.sub, regularizationId: null, createdAt: { lt: new Date(Date.now() - 7 * 86400000) } } })
    if (await prisma.regularizationEvidence.count({ where: { actorId: req.user.sub, regularizationId: null } }) >= 25) return reply.status(422).send({ error: 'Complete las capturas pendientes antes de cargar más evidencias' })
    return prisma.regularizationEvidence.create({ data: { name: data.name, mime: data.mime, actorId: req.user.sub, content,
      size: content.length, sha256: createHash('sha256').update(content).digest('hex') }, select: { id: true, name: true, size: true, mime: true } })
  })
  app.get('/api/regularization-evidence/:id', access, async (req, reply) => {
    await requireRegularizationAccess(req.user.sub)
    const parsed = z.object({ id: z.string().uuid() }).safeParse(req.params)
    if (!parsed.success) return reply.status(400).send({ error: 'ID inválido' })
    const file = await prisma.regularizationEvidence.findUnique({ where: parsed.data })
    if (!file || (!file.regularizationId && file.actorId !== req.user.sub)) return reply.status(404).send({ error: 'Evidencia no encontrada' })
    return reply.header('Cache-Control','no-store').header('X-Content-Type-Options','nosniff')
      .header('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`).type(file.mime).send(file.content)
  })
  app.get('/api/reports/commissions', { preHandler: requireRole('admin','ops') }, async (req, reply) => {
    const parsed = z.object({ from: z.string().datetime(), to: z.string().datetime(), driverId: z.string().uuid().optional() }).safeParse(req.query)
    if (!parsed.success || (parsed.success && parsed.data.from > parsed.data.to)) return reply.status(400).send({ error: 'Seleccione un período válido' })
    return getCommissionReport(new Date(parsed.data.from), new Date(parsed.data.to), parsed.data.driverId)
  })
}
