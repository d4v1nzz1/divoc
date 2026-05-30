import type { FastifyInstance } from 'fastify'
import * as svc from '../services/service-catalog.service'

export async function serviceCatalogRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/public/services', async (_request, reply) => {
    const services = await svc.listPublicServices()
    return reply.send({ services })
  })
}
