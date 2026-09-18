import type { FastifyInstance } from 'fastify'
import { previewRouteSchema, saveRoutePlanSchema, updateRouteEndpointsSchema } from '@divoc/shared-types'
import { updateReservationRouteEndpoints } from '../services/route-endpoints.service'
import { z } from 'zod'
import { requireRole } from '../middleware/rbac'
import {
  getMapsRuntimeConfig,
  getOpsReservationRoute,
  getPassengerReservationRoute,
  getReservationRouteOptions,
  previewReservationRoute,
  resetReservationRoutePlan,
  saveReservationRoutePlan,
} from '../services/route-monitoring.service'

const idParamsSchema = z.object({ id: z.string().uuid() }).strict()
const tokenParamsSchema = z.object({ token: z.string().regex(/^[a-f0-9]{64}$/) }).strict()
const routeRateLimit = { max: 30, timeWindow: '1 minute' }

export async function routeMonitoringRoutes(app: FastifyInstance): Promise<void> {
  app.patch('/api/routes/reservations/:id/endpoints', {
    preHandler: requireRole('admin', 'ops', 'coordinador'),
    config: { rateLimit: { max: 20, timeWindow: '1 minute' } },
  }, async (request, reply) => {
    const params = idParamsSchema.safeParse(request.params)
    const body = updateRouteEndpointsSchema.safeParse(request.body)
    if (!params.success || !body.success) return reply.status(400).send({ error: 'Selecciona coordenadas válidas de origen o destino' })
    try {
      await updateReservationRouteEndpoints(params.data.id, body.data, request.user.sub, request.ip ?? null)
      return reply.status(204).send()
    } catch (error) {
      const failure = error as { statusCode?: number; message?: string }
      return reply.status(failure.statusCode ?? 500).send({ error: failure.message ?? 'No se pudieron guardar los puntos' })
    }
  })

  app.get('/api/public/maps/config', {
    config: { rateLimit: { max: 60, timeWindow: '1 minute' } },
  }, async (_request, reply) => reply.send(getMapsRuntimeConfig()))

  app.get('/api/routes/reservations/:id', {
    preHandler: requireRole('admin', 'ops', 'coordinador'),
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

  app.get('/api/routes/reservations/:id/options', {
    preHandler: requireRole('admin', 'ops', 'coordinador'),
    config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
  }, async (request, reply) => {
    const parsed = idParamsSchema.safeParse(request.params)
    if (!parsed.success) return reply.status(400).send({ error: 'Identificador invalido' })
    try {
      return reply.send(await getReservationRouteOptions(parsed.data.id))
    } catch (error) {
      const failure = error as { statusCode?: number; message?: string; upstreamStatus?: number }
      app.log.warn({ err: error, upstreamStatus: failure.upstreamStatus }, 'Route alternatives failed')
      return reply.status(failure.statusCode ?? 500).send({ error: failure.message ?? 'No se pudieron calcular alternativas' })
    }
  })

  app.post('/api/routes/reservations/:id/preview', {
    preHandler: requireRole('admin', 'ops', 'coordinador'),
    config: { rateLimit: { max: 20, timeWindow: '1 minute' } },
  }, async (request, reply) => {
    const params = idParamsSchema.safeParse(request.params)
    const body = previewRouteSchema.safeParse(request.body)
    if (!params.success || !body.success) return reply.status(400).send({ error: 'Vista previa invalida' })
    try {
      return reply.send(await previewReservationRoute(params.data.id, body.data.waypoints))
    } catch (error) {
      const failure = error as { statusCode?: number; message?: string; upstreamStatus?: number }
      app.log.warn({ err: error, upstreamStatus: failure.upstreamStatus }, 'Custom route preview failed')
      return reply.status(failure.statusCode ?? 500).send({ error: failure.message ?? 'No se pudo calcular la vista previa' })
    }
  })

  app.put('/api/routes/reservations/:id/plan', {
    preHandler: requireRole('admin', 'ops', 'coordinador'),
    config: { rateLimit: { max: 20, timeWindow: '1 minute' } },
  }, async (request, reply) => {
    const params = idParamsSchema.safeParse(request.params)
    const body = saveRoutePlanSchema.safeParse(request.body)
    if (!params.success || !body.success) return reply.status(400).send({ error: 'Plan de ruta invalido' })
    try {
      const routePlan = await saveReservationRoutePlan(
        params.data.id,
        body.data,
        request.user.sub,
        request.ip ?? null,
      )
      return reply.send({ routePlan })
    } catch (error) {
      const failure = error as { statusCode?: number; message?: string }
      return reply.status(failure.statusCode ?? 500).send({ error: failure.message ?? 'No se pudo guardar la ruta' })
    }
  })

  app.delete('/api/routes/reservations/:id/plan', {
    preHandler: requireRole('admin', 'ops', 'coordinador'),
    config: { rateLimit: { max: 20, timeWindow: '1 minute' } },
  }, async (request, reply) => {
    const parsed = idParamsSchema.safeParse(request.params)
    if (!parsed.success) return reply.status(400).send({ error: 'Identificador invalido' })
    try {
      await resetReservationRoutePlan(parsed.data.id, request.user.sub, request.ip ?? null)
      return reply.status(204).send()
    } catch (error) {
      const failure = error as { statusCode?: number; message?: string }
      return reply.status(failure.statusCode ?? 500).send({ error: failure.message ?? 'No se pudo restablecer la ruta' })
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
