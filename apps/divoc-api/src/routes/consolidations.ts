import type { FastifyInstance } from 'fastify'
import { consolidationSchema, confirmConsolidationSchema, closeConsolidationSchema } from '@divoc/shared-types'
import { requireRole } from '../middleware/rbac'
import * as svc from '../services/consolidations.service'

export async function consolidationRoutes(app: FastifyInstance) {
  const options = { preHandler: requireRole('admin', 'ops') }
  const id = (params: unknown) => {
    const value = (params as { id: string }).id
    if (!/^[0-9a-f-]{36}$/i.test(value)) throw Object.assign(new Error('Identificador inválido'), { statusCode: 400 })
    return value
  }
  app.get('/api/consolidations/candidates', options, async () => ({ data: await svc.consolidationCandidates() }))
  app.get('/api/consolidations', options, async () => ({ data: await svc.listConsolidations() }))
  app.post('/api/consolidations/preview', options, async (req, reply) => {
    const parsed = consolidationSchema.safeParse(req.body)
    if (!parsed.success) return reply.status(400).send({ error: parsed.error.issues[0]?.message ?? 'Propuesta incompleta' })
    return { preview: await svc.previewConsolidation(parsed.data) }
  })
  app.post('/api/consolidations', options, async (req, reply) => {
    const parsed = confirmConsolidationSchema.safeParse(req.body)
    if (!parsed.success) return reply.status(400).send({ error: parsed.error.issues[0]?.message ?? 'Propuesta incompleta' })
    return { consolidation: await svc.confirmConsolidation(parsed.data, req.user.sub) }
  })
  app.post('/api/consolidations/:id/reverse', options, async req => ({ consolidation: await svc.reverseConsolidation(id(req.params), req.user.sub) }))
  app.post('/api/consolidations/:id/close', options, async (req, reply) => {
    const parsed = closeConsolidationSchema.safeParse(req.body)
    if (!parsed.success) return reply.status(400).send({ error: 'Seleccione la forma de pago' })
    return { consolidation: await svc.closeConsolidation(id(req.params), req.user.sub, parsed.data.paymentMethod, parsed.data.notes) }
  })
}
