import type { FastifyInstance } from 'fastify'
import { requireRole } from '../middleware/rbac'
import { getKpis } from '../services/dashboard.service'

export async function dashboardRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/api/dashboard/kpis',
    { preHandler: requireRole('admin', 'ops') },
    async (_request, reply) => {
      const kpis = await getKpis()
      return reply.send(kpis)
    },
  )
}
