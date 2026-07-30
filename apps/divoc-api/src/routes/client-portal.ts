import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { createPassengerSchema, passengerFiltersSchema, updatePassengerSchema } from '@divoc/shared-types'
import { requireRole } from '../middleware/rbac'
import * as svc from '../services/client-portal.service'
import { isStatusError } from '../lib/errors'
import { buildServiceNote } from '../services/exports.service'
import { renderPdf } from '../services/export-renderer'

const requireClient = requireRole('client')

const createMyPassengerSchema = createPassengerSchema.omit({ clientId: true })
const updateMyPassengerSchema = updatePassengerSchema.omit({ clientId: true })

const bookingSchema = z.object({
  passengerId:    z.string().uuid().optional(),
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
  app.get('/api/client/me/itineraries', { preHandler: requireClient }, async (request, reply) => {
    const { page = '1', limit = '20' } = request.query as Record<string, string>
    return reply.send(await svc.getMyItineraries(
      request.user.sub,
      Math.max(1, Number(page)),
      Math.min(50, Math.max(1, Number(limit))),
    ))
  })

  app.get('/api/client/me/itineraries/:id', { preHandler: requireClient }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const itinerary = await svc.getMyItinerary(request.user.sub, id)
    if (!itinerary) return reply.status(404).send({ error: 'Not found' })
    return reply.send({ itinerary })
  })

  app.get('/api/client/me/service-notes/:id/pdf', { preHandler: requireClient }, async (request, reply) => {
    const { id } = request.params as { id: string }
    if (!await svc.canAccessMyServiceNote(request.user.sub, id)) {
      return reply.status(404).send({ error: 'Not found' })
    }
    const report = await buildServiceNote(id)
    const pdf = await renderPdf(report)
    return reply
      .header('Content-Type', 'application/pdf')
      .header('Content-Disposition', `attachment; filename="${report.filename}.pdf"`)
      .send(pdf)
  })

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
      try {
        const reservation = await svc.createMyBooking(
          request.user.sub,
          parsed.data,
          request.ip ?? null,
        )
        if (!reservation) return reply.status(403).send({ error: 'No client account linked' })
        return reply.status(201).send({ reservation })
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
    },
  )

  // ---- My passengers directory ----
  app.get(
    '/api/client/me/passengers',
    { preHandler: requireClient },
    async (request, reply) => {
      const parsed = passengerFiltersSchema.safeParse(request.query)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid filters', details: parsed.error.flatten() })
      }
      const result = await svc.listMyPassengers(request.user.sub, parsed.data)
      return reply.send(result)
    },
  )

  app.get(
    '/api/client/me/passengers/:id',
    { preHandler: requireClient },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      const passenger = await svc.getMyPassenger(request.user.sub, id)
      if (!passenger) return reply.status(404).send({ error: 'Not found' })
      return reply.send({ passenger })
    },
  )

  app.post(
    '/api/client/me/passengers',
    { preHandler: requireClient },
    async (request, reply) => {
      const parsed = createMyPassengerSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
      }
      const passenger = await svc.createMyPassenger(request.user.sub, parsed.data, request.ip ?? null)
      if (!passenger) return reply.status(403).send({ error: 'No client account linked' })
      return reply.status(201).send({ passenger })
    },
  )

  app.patch(
    '/api/client/me/passengers/:id',
    { preHandler: requireClient },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      const parsed = updateMyPassengerSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
      }
      const passenger = await svc.updateMyPassenger(request.user.sub, id, parsed.data, request.ip ?? null)
      if (!passenger) return reply.status(404).send({ error: 'Not found' })
      return reply.send({ passenger })
    },
  )
}
