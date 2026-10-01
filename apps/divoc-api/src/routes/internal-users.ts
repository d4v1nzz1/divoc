import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import {
  createInternalUserSchema,
  internalUserFiltersSchema,
  internalUserParamsSchema,
  updateInternalUserSchema,
} from '@divoc/shared-types'
import { requireRole } from '../middleware/rbac'
import * as service from '../services/internal-users.service'
import { disconnectInternalUser } from '../realtime/socket'
import { publishRealtimeChange } from '../realtime/publisher'

const adminOnly = requireRole('admin')

export async function internalUserRoutes(app: FastifyInstance): Promise<void> {
  app.delete('/api/internal-users/:id', { preHandler: adminOnly }, async (request, reply) => {
    const params = internalUserParamsSchema.safeParse(request.params)
    const body = z.object({ confirmationEmail: z.string().trim().email() }).strict().safeParse(request.body)
    if (!params.success || !body.success) {
      return reply.status(400).send({ error: 'Indique una cuenta válida y su correo de confirmación' })
    }
    const deleted = await service.deleteInternalUser(params.data.id, body.data.confirmationEmail, request.user.sub, request.ip ?? null)
    disconnectInternalUser(deleted.id)
    // Deleting access updates (and never deletes) the operational driver.
    publishRealtimeChange({
      entity: 'driver', entityId: deleted.driverId ?? 'collection', operation: 'updated',
      topics: ['drivers', 'audit'], audience: { ops: true },
    })
    return reply.send({ deleted: true })
  })

  app.get('/api/internal-users', { preHandler: adminOnly }, async (request, reply) => {
    const parsed = internalUserFiltersSchema.safeParse(request.query)
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Filtros inválidos', details: parsed.error.flatten() })
    }
    const result = await service.listInternalUsers(parsed.data, request.user.sub, request.ip ?? null)
    return reply.send(result)
  })

  app.post('/api/internal-users', { preHandler: adminOnly }, async (request, reply) => {
    const parsed = createInternalUserSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Datos de cuenta inválidos', details: parsed.error.flatten() })
    }
    const user = await service.createInternalUser(parsed.data, request.user.sub, request.ip ?? null)
    publishRealtimeChange({ entity: 'driver', entityId: user.driverId ?? 'collection', operation: 'updated',
      topics: ['drivers', 'audit'], audience: { ops: true, driverUserIds: [user.id] } })
    return reply.status(201).send({ user })
  })

  app.patch('/api/internal-users/:id', { preHandler: adminOnly }, async (request, reply) => {
    const params = internalUserParamsSchema.safeParse(request.params)
    if (!params.success) {
      return reply.status(400).send({ error: 'Cuenta inválida', details: params.error.flatten() })
    }
    const body = updateInternalUserSchema.safeParse(request.body)
    if (!body.success) {
      return reply.status(400).send({ error: 'Datos de cuenta inválidos', details: body.error.flatten() })
    }
    const user = await service.updateInternalUser(
      params.data.id,
      body.data,
      request.user.sub,
      request.ip ?? null,
    )
    publishRealtimeChange({ entity: 'driver', entityId: user.driverId ?? 'collection', operation: 'updated',
      topics: ['drivers', 'audit'], audience: { ops: true, driverUserIds: [user.id] } })
    return reply.send({ user })
  })
}
