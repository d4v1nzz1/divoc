import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { requireRole } from '../middleware/rbac'
import {
  getMapsRuntimeConfig,
  getOpsReservationRoute,
  getPassengerReservationRoute,
} from '../services/route-monitoring.service'

const idParamsSchema = z.object({ id: z.string().uuid() }).strict()
const tokenParamsSchema = z.object({ token: z.string().regex(/^[a-f0-9]{64}$/) }).strict()
const routeRateLimit = { max: 30, timeWindow: '1 minute' }

export async function routeMonitoringRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/public/maps/config', {
    config: { rateLimit: { max: 60, timeWindow: '1 minute' } },
  }, async (_request, reply) => reply.send(getMapsRuntimeConfig()))

  app.get('/api/routes/reservations/:id', {
    preHandler: requireRole('admin', 'ops'),
    config: { rateLimit: routeRateLimit },
  }, async (request, reply) => {
    const parsed = idParamsSchema.safeParse(request.params)
    if (!parsed.success) return reply.status(400).send({ error: 'Identificador invalido' })
    try {
      return reply.send(await getOpsReservationRoute(parsed.data.id))
    } catch (error) {
      const failure = error as { statusCode?: number; message?: string; upstreamStatus?: number }
      app.log.warn({ err: error, upstreamStatus: failure.upstreamStatus }, 'Route computation failed')
      return reply.status(failure.statusCode ?? 500).send({ error: failure.message ?? 'No se pudo calcular la ruta' })
    }
  })

  app.get('/api/public/passenger/:token/route', {
    config: { rateLimit: { max: 20, timeWindow: '1 minute' } },
  }, async (request, reply) => {
    const parsed = tokenParamsSchema.safeParse(request.params)
    if (!parsed.success) return reply.status(400).send({ error: 'Token invalido' })
    try {
      return reply.send(await getPassengerReservationRoute(parsed.data.token))
    } catch (error) {
      const failure = error as { statusCode?: number; message?: string; upstreamStatus?: number }
      app.log.warn({ err: error, upstreamStatus: failure.upstreamStatus }, 'Passenger route computation failed')
      return reply.status(failure.statusCode ?? 500).send({ error: failure.message ?? 'No se pudo calcular la ruta' })
    }
  })
}
