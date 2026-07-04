import type { FastifyInstance } from 'fastify'
import {
  createVehicleExpenseSchema,
  updateVehicleExpenseSchema,
  vehicleExpenseFiltersSchema,
} from '@divoc/shared-types'
import { requireRole } from '../middleware/rbac'
import * as svc from '../services/vehicle-expenses.service'

const opsAdmin = requireRole('admin', 'ops')

export async function vehicleExpenseRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/api/vehicle-expenses',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const parsed = vehicleExpenseFiltersSchema.safeParse(request.query)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid filters', details: parsed.error.flatten() })
      }

      const result = await svc.listVehicleExpenses(parsed.data)
      return reply.send(result)
    },
  )

  app.post(
    '/api/vehicle-expenses',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const parsed = createVehicleExpenseSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
      }

      try {
        const expense = await svc.createVehicleExpense(parsed.data, request.user.sub, request.ip ?? null)
        return reply.status(201).send({ expense })
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
    },
  )

  app.patch(
    '/api/vehicle-expenses/:id',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      const parsed = updateVehicleExpenseSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
      }

      try {
        const expense = await svc.updateVehicleExpense(id, parsed.data, request.user.sub, request.ip ?? null)
        return reply.send({ expense })
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
    },
  )

  app.delete(
    '/api/vehicle-expenses/:id',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      try {
        await svc.deleteVehicleExpense(id, request.user.sub, request.ip ?? null)
        return reply.status(204).send()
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
