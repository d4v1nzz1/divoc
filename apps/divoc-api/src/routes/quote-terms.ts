import type { FastifyInstance } from 'fastify'
import { quoteTermsTemplateSchema } from '@divoc/shared-types'
import { requireRole } from '../middleware/rbac'
import { createQuoteTermsVersion, getActiveQuoteTerms } from '../services/quote-terms.service'

export async function quoteTermsRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/quote-terms-template', { preHandler: requireRole('admin', 'ops', 'coordinador') }, async (_request, reply) => {
    return reply.send({ template: await getActiveQuoteTerms() })
  })

  app.post('/api/quote-terms-template', { preHandler: requireRole('admin') }, async (request, reply) => {
    const parsed = quoteTermsTemplateSchema.safeParse(request.body)
    if (!parsed.success) return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
    const template = await createQuoteTermsVersion(parsed.data, request.user.sub, request.ip ?? null)
    return reply.status(201).send({ template })
  })
}
