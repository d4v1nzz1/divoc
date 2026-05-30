import type { FastifyInstance } from 'fastify'
import {
  createDriverSchema,
  updateDriverSchema,
  driverFiltersSchema,
} from '@divoc/shared-types'
import { requireRole } from '../middleware/rbac'
import * as svc from '../services/drivers.service'

const opsAdmin = requireRole('admin', 'ops')
const anyAuth = requireRole('admin', 'ops', 'driver')

export async function driverRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/api/drivers',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const parsed = driverFiltersSchema.safeParse(request.query)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid filters', details: parsed.error.flatten() })
      }

      const result = await svc.listDrivers(parsed.data)
      return reply.send(result)
    },
  )

  app.post(
    '/api/drivers',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const parsed = createDriverSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
      }

      try {
        const driver = await svc.createDriver(parsed.data, request.user.sub, request.ip ?? null)
        return reply.status(201).send({ driver })
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
    },
  )

  app.get(
    '/api/drivers/:id',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      try {
        const driver = await svc.getDriver(id)
        return reply.send({ driver })
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
    },
  )

  app.patch(
    '/api/drivers/:id',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      const parsed = updateDriverSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
      }

      try {
        const driver = await svc.updateDriver(id, parsed.data, request.user.sub, request.ip ?? null)
        return reply.send({ driver })
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
    },
  )
  app.get(
    '/api/drivers/:id/availability',
    { preHandler: anyAuth },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      try {
        const availability = await svc.getDriverAvailability(id)
        return reply.send(availability)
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
