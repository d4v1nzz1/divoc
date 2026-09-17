import type { FastifyInstance } from 'fastify'
import { collectionsRangeSchema, dashboardDayQuerySchema } from '@divoc/shared-types'
import { requireRole } from '../middleware/rbac'
import { getTodaySummary, getScheduledCollections } from '../services/dashboard-today.service'

const opsAdmin = requireRole('admin', 'ops', 'coordinador')

export async function dashboardTodayRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/api/dashboard/today',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const parsed = dashboardDayQuerySchema.safeParse(request.query)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid operational date', details: parsed.error.flatten() })
      }
      const summary = await getTodaySummary(parsed.data.date)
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
