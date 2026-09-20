import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { listPublicFleet, getPublicFleetPhoto } from '../services/public-fleet.service'

export async function publicFleetRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/public/fleet', async (_request, reply) => {
    const vehicles = await listPublicFleet()
    return reply.header('Cache-Control', 'public, max-age=60').send({ vehicles })
  })

  app.get('/api/public/fleet/:id/photo', async (request, reply) => {
    const params = z.object({ id: z.string().uuid() }).safeParse(request.params)
    if (!params.success) return reply.code(400).send({ error: 'Invalid vehicle' })
    const photo = await getPublicFleetPhoto(params.data.id)
    if (!photo || !['image/jpeg', 'image/png', 'image/webp'].includes(photo.mimeType)) {
      return reply.header('Cache-Control', 'no-store').code(404).send({ error: 'Photo not found' })
    }
    return reply
      .header('Content-Type', photo.mimeType)
      .header('X-Content-Type-Options', 'nosniff')
      .header('Cache-Control', 'public, max-age=60')
      .send(Buffer.from(photo.data))
  })
}
