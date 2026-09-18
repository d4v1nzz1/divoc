import type { FastifyInstance } from 'fastify'
import { changeRequestSchema } from '@divoc/shared-types'
import { getTripByToken, getVehiclePhotoByToken, submitChangeRequest } from '../services/passenger-portal.service'

export async function passengerPortalRoutes(app: FastifyInstance) {
  app.get<{ Params: { token: string } }>(
    '/api/public/passenger/:token/vehicle-photo',
    { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } },
    async (request, reply) => {
      reply.header('Cache-Control', 'private, no-store')
      const photo = await getVehiclePhotoByToken(request.params.token)
      if (!photo) return reply.status(404).send({ error: 'Foto no disponible' })
      return reply.header('Content-Type', photo.mimeType).send(Buffer.from(photo.data))
    },
  )

  app.get<{ Params: { token: string } }>(
    '/api/public/passenger/:token',
    {
      config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
    },
    async (request, reply) => {
      const trip = await getTripByToken(request.params.token)
      if (!trip) return reply.status(404).send({ error: 'Enlace no válido o expirado' })
      return reply.send(trip)
    },
  )

  app.post<{ Params: { token: string }; Body: unknown }>(
    '/api/public/passenger/:token/change-request',
    {
      config: { rateLimit: { max: 3, timeWindow: '5 minutes' } },
    },
    async (request, reply) => {
      const parsed = changeRequestSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Datos inválidos', details: parsed.error.flatten() })
      }

      const ip = request.ip ?? null
      try {
        const result = await submitChangeRequest(request.params.token, parsed.data, ip)
        return reply.send(result)
      } catch (err: unknown) {
        const e = err as { statusCode?: number; message?: string }
        const code = e.statusCode ?? 500
        return reply.status(code).send({ error: e.message ?? 'Error interno' })
      }
    },
  )
}
