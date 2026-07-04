import type { FastifyInstance } from 'fastify'
import {
  createPassengerSchema,
  updatePassengerSchema,
  passengerFiltersSchema,
} from '@divoc/shared-types'
import { requireRole } from '../middleware/rbac'
import * as svc from '../services/passengers.service'

const opsAdmin = requireRole('admin', 'ops')

export async function passengerRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/api/passengers',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const parsed = passengerFiltersSchema.safeParse(request.query)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid filters', details: parsed.error.flatten() })
      }

      const result = await svc.listPassengers(parsed.data)
      return reply.send(result)
    },
  )

  app.post(
    '/api/passengers',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const parsed = createPassengerSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
      }

      const passenger = await svc.createPassenger(parsed.data, request.user.sub, request.ip ?? null)
      return reply.status(201).send({ passenger })
    },
  )

  app.get(
    '/api/passengers/:id',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      try {
        const passenger = await svc.getPassenger(id)
        return reply.send({ passenger })
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
    },
  )

  app.get(
    '/api/passengers/:id/trips',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      try {
        const trips = await svc.getPassengerTrips(id)
        return reply.send({ trips })
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
    },
  )

  app.patch(
    '/api/passengers/:id',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      const parsed = updatePassengerSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
      }

      try {
        const passenger = await svc.updatePassenger(id, parsed.data, request.user.sub, request.ip ?? null)
        return reply.send({ passenger })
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
