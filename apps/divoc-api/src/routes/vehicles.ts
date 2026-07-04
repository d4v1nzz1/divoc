import type { FastifyInstance } from 'fastify'
import {
  createVehicleSchema,
  updateVehicleSchema,
  vehicleFiltersSchema,
  vehicleBalanceFiltersSchema,
} from '@divoc/shared-types'
import { requireRole } from '../middleware/rbac'
import * as svc from '../services/vehicles.service'

const opsAdmin = requireRole('admin', 'ops')

export async function vehicleRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/api/vehicles',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const parsed = vehicleFiltersSchema.safeParse(request.query)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid filters', details: parsed.error.flatten() })
      }

      const result = await svc.listVehicles(parsed.data)
      return reply.send(result)
    },
  )

  app.post(
    '/api/vehicles',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const parsed = createVehicleSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
      }

      try {
        const vehicle = await svc.createVehicle(parsed.data, request.user.sub, request.ip ?? null)
        return reply.status(201).send({ vehicle })
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
    },
  )

  app.get(
    '/api/vehicles/summary',
    { preHandler: opsAdmin },
    async (_request, reply) => {
      const summary = await svc.getFleetSummary()
      return reply.send(summary)
    },
  )

  app.get(
    '/api/vehicles/:id',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      try {
        const vehicle = await svc.getVehicle(id)
        return reply.send({ vehicle })
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
    },
  )

  app.get(
    '/api/vehicles/:id/balance',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      const parsed = vehicleBalanceFiltersSchema.safeParse(request.query)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid filters', details: parsed.error.flatten() })
      }

      try {
        const balance = await svc.getVehicleBalance(id, parsed.data)
        return reply.send(balance)
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
    },
  )

  app.patch(
    '/api/vehicles/:id',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      const parsed = updateVehicleSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
      }

      try {
        const vehicle = await svc.updateVehicle(id, parsed.data, request.user.sub, request.ip ?? null)
        return reply.send({ vehicle })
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
