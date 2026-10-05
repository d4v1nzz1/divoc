import type { FastifyInstance } from 'fastify'
import { publicAnalyticsSchema } from '@divoc/shared-types'

export async function publicAnalyticsRoutes(app: FastifyInstance): Promise<void> {
  app.post('/api/public/analytics', {
    bodyLimit: 256,
    config: { rateLimit: { max: 30, timeWindow: 60_000 } },
  }, async (request, reply) => {
    const parsed = publicAnalyticsSchema.safeParse(request.body)
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid event' })
    // Use the application logger, not the request logger: no request/user IDs in the event.
    app.log.info({ metric: 'public_web_event', event: parsed.data.event, locale: parsed.data.locale }, 'Public website event')
    return reply.code(204).send()
  })
}
