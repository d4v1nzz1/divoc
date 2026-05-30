import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { requireRole } from '../middleware/rbac'
import * as svc from '../services/client-portal.service'

const requireClient = requireRole('client')

const bookingSchema = z.object({
  passengerName:  z.string().min(2).max(100),
  passengerPhone: z.string().max(30).optional(),
  passengerEmail: z.string().email().optional(),
  pickup:         z.string().min(3).max(300),
  dropoff:        z.string().min(3).max(300),
  scheduledAt:    z.string().datetime(),
  passengers:     z.number().int().min(1).max(20),
  luggage:        z.number().int().min(0).max(20).optional(),
  notes:          z.string().max(1000).optional(),
})

export async function clientPortalRoutes(app: FastifyInstance): Promise<void> {
  // ---- My reservations (paginated) ----
  app.get(
    '/api/client/me/reservations',
    { preHandler: requireClient },
    async (request, reply) => {
      const { page = '1', limit = '20' } = request.query as Record<string, string>
      const result = await svc.getMyReservations(
        request.user.sub,
        Math.max(1, Number(page)),
        Math.min(50, Math.max(1, Number(limit))),
      )
      return reply.send(result)
    },
  )

  // ---- Reservation detail ----
  app.get(
    '/api/client/me/reservations/:id',
    { preHandler: requireClient },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      const reservation = await svc.getMyReservation(request.user.sub, id)
      if (!reservation) return reply.status(404).send({ error: 'Not found' })
      return reply.send({ reservation })
    },
  )

  // ---- Account statement + invoices ----
  app.get(
    '/api/client/me/statement',
    { preHandler: requireClient },
    async (request, reply) => {
      const statement = await svc.getMyStatement(request.user.sub)
      if (!statement) return reply.status(404).send({ error: 'Client profile not found' })
      return reply.send(statement)
    },
  )

  // ---- My company profile ----
  app.get(
    '/api/client/me/profile',
    { preHandler: requireClient },
    async (request, reply) => {
      const profile = await svc.getMyProfile(request.user.sub)
      if (!profile) return reply.status(404).send({ error: 'Client profile not found' })
      return reply.send({ profile })
    },
  )

  // ---- Request a new service ----
  app.post(
    '/api/client/me/booking',
    { preHandler: requireClient },
    async (request, reply) => {
      const parsed = bookingSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
      }
      const reservation = await svc.createMyBooking(
        request.user.sub,
        parsed.data,
        request.ip ?? null,
      )
      if (!reservation) return reply.status(403).send({ error: 'No client account linked' })
      return reply.status(201).send({ reservation })
    },
  )
}
