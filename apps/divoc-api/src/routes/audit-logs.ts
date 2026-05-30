import type { FastifyInstance } from 'fastify'
import { auditLogFiltersSchema } from '@divoc/shared-types'
import { requireRole } from '../middleware/rbac'
import * as svc from '../services/audit-logs.service'

export async function auditLogRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/api/audit-logs',
    { preHandler: requireRole('admin') },
    async (request, reply) => {
      const parsed = auditLogFiltersSchema.safeParse(request.query)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid filters', details: parsed.error.flatten() })
      }

      const result = await svc.listAuditLogs(parsed.data)
      return reply.send(result)
    },
  )
}
