import type { FastifyInstance } from 'fastify'
import { notificationFiltersSchema, resolveNotificationSchema } from '@divoc/shared-types'
import { requireRole } from '../middleware/rbac'
import * as svc from '../services/notifications.service'

const opsAdmin = requireRole('admin', 'ops', 'coordinador')

export async function notificationRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/notifications', { preHandler: opsAdmin }, async (request, reply) => {
    const parsed = notificationFiltersSchema.safeParse(request.query)
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Invalid filters', details: parsed.error.flatten() })
    }
    return reply.send(await svc.listNotifications(parsed.data, request.user))
  })

  app.patch('/api/notifications/:id/claim', { preHandler: opsAdmin }, async (request, reply) => {
    const { id } = request.params as { id: string }
    return reply.send({
      notification: await svc.claimNotification(id, request.user.sub, request.ip ?? null, request.user),
    })
  })

  app.patch('/api/notifications/:id/release', { preHandler: opsAdmin }, async (request, reply) => {
    const { id } = request.params as { id: string }
    return reply.send({
      notification: await svc.releaseNotification(
        id,
        request.user.sub,
        request.user.role,
        request.ip ?? null,
        request.user,
      ),
    })
  })

  app.patch('/api/notifications/:id/resolve', { preHandler: opsAdmin }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const parsed = resolveNotificationSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
    }
    return reply.send({
      notification: await svc.resolveNotification(
        id,
        parsed.data,
        request.user.sub,
        request.user.role,
        request.ip ?? null,
        request.user,
      ),
    })
  })
}
