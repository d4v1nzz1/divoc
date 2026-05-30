import type { FastifyInstance } from 'fastify'
import {
  createClientSchema,
  updateClientSchema,
  clientFiltersSchema,
} from '@divoc/shared-types'
import { requireRole } from '../middleware/rbac'
import * as svc from '../services/clients.service'

const opsAdmin = requireRole('admin', 'ops')

export async function clientRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/api/clients',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const parsed = clientFiltersSchema.safeParse(request.query)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid filters', details: parsed.error.flatten() })
      }

      const result = await svc.listClients(parsed.data)
      return reply.send(result)
    },
  )

  app.post(
    '/api/clients',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const parsed = createClientSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
      }

      try {
        const client = await svc.createClient(parsed.data, request.user.sub, request.ip ?? null)
        return reply.status(201).send({ client })
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
    },
  )

  app.get(
    '/api/clients/:id',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      try {
        const client = await svc.getClient(id)
        return reply.send({ client })
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
    },
  )

  app.patch(
    '/api/clients/:id',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      const parsed = updateClientSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
      }

      try {
        const client = await svc.updateClient(id, parsed.data, request.user.sub, request.ip ?? null)
        return reply.send({ client })
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
    },
  )

  app.get(
    '/api/clients/:id/statement',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      try {
        const statement = await svc.getClientStatement(id)
        return reply.send(statement)
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
    },
  )
}

function isStatusError(err: unknown): err is Error & { statusCode: number } {
  return err instanceof Error && 'statusCode' in err
}
