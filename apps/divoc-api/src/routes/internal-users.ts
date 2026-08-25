import type { FastifyInstance } from 'fastify'
import {
  createInternalUserSchema,
  internalUserFiltersSchema,
  internalUserParamsSchema,
  updateInternalUserSchema,
} from '@divoc/shared-types'
import { requireRole } from '../middleware/rbac'
import * as service from '../services/internal-users.service'

const adminOnly = requireRole('admin')

export async function internalUserRoutes(app: FastifyInstance): Promise<void> {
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
    return reply.send({ user })
  })
}
