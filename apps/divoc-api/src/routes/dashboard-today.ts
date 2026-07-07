import type { FastifyInstance } from 'fastify'
import { requireRole } from '../middleware/rbac'
import { getTodaySummary } from '../services/dashboard-today.service'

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
}
