import type { FastifyInstance } from 'fastify'
import { collectionsRangeSchema } from '@divoc/shared-types'
import { requireRole } from '../middleware/rbac'
import { getTodaySummary, getScheduledCollections } from '../services/dashboard-today.service'

const opsAdmin = requireRole('admin', 'ops')

export async function dashboardTodayRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/api/dashboard/today',
    { preHandler: opsAdmin },
    async (_request, reply) => {
      const summary = await getTodaySummary()
      return reply.send(summary)
    },
  )

  app.get(
    '/api/dashboard/collections',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const parsed = collectionsRangeSchema.safeParse(request.query)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid range', details: parsed.error.flatten() })
      }
      const collections = await getScheduledCollections(new Date(parsed.data.from), new Date(parsed.data.to))
      return reply.send({ collections })
    },
  )
}
