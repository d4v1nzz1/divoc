import type { FastifyInstance } from 'fastify'
import { requireRole } from '../middleware/rbac'
import * as svc from '../services/driver-portal.service'

const requireDriver = requireRole('driver')

export async function driverPortalRoutes(app: FastifyInstance): Promise<void> {
  // ---- My trips (today + upcoming) ----
  app.get(
    '/api/driver/me/trips',
    { preHandler: requireDriver },
    async (request, reply) => {
      const trips = await svc.getMyTrips(request.user.sub)
      return reply.send({ trips })
    },
  )

  // ---- Trip detail ----
  app.get(
    '/api/driver/me/trips/:id',
    { preHandler: requireDriver },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      const trip = await svc.getMyTrip(request.user.sub, id)
      if (!trip) return reply.status(404).send({ error: 'Trip not found' })
      return reply.send({ trip })
    },
  )

  // ---- Update trip status (assigned → in_progress → completed) ----
  app.patch(
    '/api/driver/me/trips/:id/status',
    { preHandler: requireDriver },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      const { status } = request.body as { status: string }

      const allowed = ['in_progress', 'completed']
      if (!allowed.includes(status)) {
        return reply.status(400).send({ error: `Status must be one of: ${allowed.join(', ')}` })
      }

      const trip = await svc.updateMyTripStatus(
        request.user.sub,
        id,
        status as 'in_progress' | 'completed',
        request.ip ?? null,
      )
      if (!trip) return reply.status(404).send({ error: 'Trip not found or not yours' })
      return reply.send({ trip })
    },
  )

  // ---- My profile (read-only) ----
  app.get(
    '/api/driver/me/profile',
    { preHandler: requireDriver },
    async (request, reply) => {
      const profile = await svc.getMyProfile(request.user.sub)
      if (!profile) return reply.status(404).send({ error: 'Driver profile not found' })
      return reply.send({ profile })
    },
  )
}
