import type { FastifyInstance } from 'fastify'
import { createFuelLogSchema, fuelLogFiltersSchema } from '@divoc/shared-types'
import { requireRole } from '../middleware/rbac'
import * as svc from '../services/fuel-logs.service'

const opsAdmin = requireRole('admin', 'ops')

export async function fuelLogRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/api/fuel-logs',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const parsed = fuelLogFiltersSchema.safeParse(request.query)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid filters', details: parsed.error.flatten() })
      }

      const result = await svc.listFuelLogs(parsed.data)
      return reply.send(result)
    },
  )

  app.post(
    '/api/fuel-logs',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const parsed = createFuelLogSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
      }

      try {
        const fuelLog = await svc.createFuelLog(parsed.data, request.user.sub, request.ip ?? null)
        return reply.status(201).send({ fuelLog })
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
    },
  )

  app.delete(
    '/api/fuel-logs/:id',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      try {
        await svc.deleteFuelLog(id, request.user.sub, request.ip ?? null)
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
