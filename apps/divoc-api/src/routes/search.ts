import type { FastifyInstance } from 'fastify'
import { globalSearchSchema } from '@divoc/shared-types'
import { requireRole } from '../middleware/rbac'
import * as svc from '../services/search.service'

const opsAdmin = requireRole('admin', 'ops', 'coordinador')

// Search-as-you-type is debounced client-side but still bursty — a tighter,
// dedicated window keeps it from eating into the app-wide rate limit budget.
const SEARCH_RATE_LIMIT = { max: 20, timeWindow: 1_000 }

export async function searchRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/api/search',
    { preHandler: opsAdmin, config: { rateLimit: SEARCH_RATE_LIMIT } },
    async (request, reply) => {
      const parsed = globalSearchSchema.safeParse(request.query)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid query', details: parsed.error.flatten() })
      }

      const results = await svc.globalSearch(parsed.data.q)
      return reply.send({ results })
    },
  )
}
