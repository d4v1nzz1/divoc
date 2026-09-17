import type { FastifyInstance } from 'fastify'
import {
  createFleetPerformanceEntrySchema,
  fleetPerformanceContextSchema,
  fleetPerformanceFiltersSchema,
} from '@divoc/shared-types'
import { requireRole } from '../middleware/rbac'
import { isStatusError } from '../lib/errors'
import * as svc from '../services/fleet-performance.service'

const opsAdmin = requireRole('admin', 'ops', 'coordinador')

export async function fleetPerformanceRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/vehicles/:vehicleId/performance/context', { preHandler: opsAdmin }, async (request, reply) => {
    const { vehicleId } = request.params as { vehicleId: string }
    const parsed = fleetPerformanceContextSchema.safeParse(request.query)
    if (!parsed.success) return reply.status(400).send({ error: 'Invalid query', details: parsed.error.flatten() })
    try {
      return reply.send(await svc.getPerformanceContext(vehicleId, parsed.data.occurredAt))
    } catch (error) {
      if (isStatusError(error)) return reply.status(error.statusCode).send({ error: error.message })
      throw error
    }
  })

  app.get('/api/vehicles/:vehicleId/performance/summary', { preHandler: opsAdmin }, async (request, reply) => {
    const { vehicleId } = request.params as { vehicleId: string }
    const parsed = fleetPerformanceFiltersSchema.safeParse(request.query)
    if (!parsed.success) return reply.status(400).send({ error: 'Invalid filters', details: parsed.error.flatten() })
    try {
      return reply.send(await svc.getPerformanceSummary(vehicleId, parsed.data))
    } catch (error) {
      if (isStatusError(error)) return reply.status(error.statusCode).send({ error: error.message })
      throw error
    }
  })

  app.get('/api/vehicles/:vehicleId/performance/entries', { preHandler: opsAdmin }, async (request, reply) => {
    const { vehicleId } = request.params as { vehicleId: string }
    const parsed = fleetPerformanceFiltersSchema.safeParse(request.query)
    if (!parsed.success) return reply.status(400).send({ error: 'Invalid filters', details: parsed.error.flatten() })
    return reply.send(await svc.listPerformanceEntries(vehicleId, parsed.data))
  })

  app.get('/api/vehicles/:vehicleId/performance/analytics', { preHandler: opsAdmin }, async (request, reply) => {
    const { vehicleId } = request.params as { vehicleId: string }
    const parsed = fleetPerformanceFiltersSchema.safeParse(request.query)
    if (!parsed.success) return reply.status(400).send({ error: 'Invalid filters', details: parsed.error.flatten() })
    return reply.send(await svc.getPerformanceAnalytics(vehicleId, parsed.data))
  })

  app.post('/api/vehicles/:vehicleId/performance/entries', { preHandler: opsAdmin }, async (request, reply) => {
    const { vehicleId } = request.params as { vehicleId: string }
    const parsed = createFleetPerformanceEntrySchema.safeParse(request.body)
    if (!parsed.success) return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
    try {
      const entry = await svc.createPerformanceEntry(vehicleId, parsed.data, request.user.sub, request.ip ?? null)
      return reply.status(201).send({ entry })
    } catch (error) {
      if (isStatusError(error)) return reply.status(error.statusCode).send({ error: error.message })
      throw error
    }
  })
}
