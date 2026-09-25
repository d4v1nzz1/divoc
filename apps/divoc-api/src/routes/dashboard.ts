import type { FastifyInstance } from 'fastify'
import { dashboardCalendarRangeSchema, operationsGanttQuerySchema } from '@divoc/shared-types'
import { getOperationsGantt } from '../services/operations-gantt.service'
import { requireRole } from '../middleware/rbac'
import { getKpis } from '../services/dashboard.service'
import { getDashboardCalendar } from '../services/dashboard-calendar.service'

export async function dashboardRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/dashboard/operations-gantt', { preHandler: requireRole('admin', 'ops', 'coordinador') }, async (request, reply) => {
    const parsed = operationsGanttQuerySchema.safeParse(request.query)
    if (!parsed.success) return reply.status(400).send({ error: 'Fecha inválida' })
    return reply.send(await getOperationsGantt(parsed.data.date))
  })
  app.get(
    '/api/dashboard/kpis',
    { preHandler: requireRole('admin', 'ops', 'coordinador') },
    async (_request, reply) => {
      const kpis = await getKpis()
      return reply.send(kpis)
    },
  )

  app.get(
    '/api/dashboard/calendar',
    { preHandler: requireRole('admin', 'ops', 'coordinador') },
    async (request, reply) => {
      const parsed = dashboardCalendarRangeSchema.safeParse(request.query)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid calendar range', details: parsed.error.flatten() })
      }
      return reply.send(await getDashboardCalendar(parsed.data))
    },
  )
}
