import type { FastifyInstance } from 'fastify'
import { historicalServiceSchema } from '@divoc/shared-types'
import { requireRole } from '../middleware/rbac'
import { createHistoricalService, previewHistoricalService } from '../services/historical-services.service'

export async function historicalServiceRoutes(app: FastifyInstance) {
  for (const preview of [true, false]) {
    app.post(`/api/historical-services${preview ? '/preview' : ''}`, { preHandler: requireRole('admin', 'ops') }, async (request, reply) => {
      const parsed = historicalServiceSchema.safeParse(request.body)
      if (!parsed.success) return reply.status(400).send({ error: parsed.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join('; ') })
      try {
        return reply.status(preview ? 200 : 201).send(preview ? previewHistoricalService(parsed.data) : await createHistoricalService(parsed.data, request.user.sub, request.ip ?? null))
      } catch (e) {
        const err = e as Error & { statusCode?: number }
        if (err.statusCode) return reply.status(err.statusCode).send({ error: err.message })
        throw e
      }
    })
  }
}
