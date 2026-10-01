import type { FastifyInstance, preHandlerHookHandler } from 'fastify'
import { prisma } from '@divoc/db'
import {
  operationalTransitionSchema,
  passengerContactSchema,
  driverLocationSchema,
  driverCollectPaymentSchema,
  reservationStopTransitionSchema,
} from '@divoc/shared-types'
import { requireRole } from '../middleware/rbac'
import * as svc from '../services/driver-portal.service'
import { transitionOperationalStatus } from '../services/operational-flow.service'
import { isStatusError } from '../lib/errors'

const requireDriverAccount: preHandlerHookHandler = async (request, reply) => {
  const user = await prisma.user.findUnique({ where: { id: request.user.sub }, select: { role: true, active: true, driverId: true } })
  if (!user || user.role !== 'driver' || !user.active) return reply.status(403).send({ error: 'La cuenta no tiene acceso de conductor' })
  const pendingRead = request.method === 'GET' && ['/api/driver/me/profile', '/api/driver/me/trips'].includes(request.routeOptions.url ?? '')
  if (!user.driverId && !pendingRead) return reply.status(403).send({ error: 'Expediente pendiente de completar', code: 'DRIVER_PROFILE_PENDING' })
}
const requireDriver = [requireRole('driver'), requireDriverAccount]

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
      const parsed = operationalTransitionSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
      }

      try {
        const trip = await transitionOperationalStatus({
          reservationId: id,
          nextStatus: parsed.data.status,
          userId: request.user.sub,
          source: 'driver',
          reason: parsed.data.reason,
          allowBackward: false,
          driverOwnedOnly: true,
          location: parsed.data.location,
        })
        return reply.send({ trip })
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
    },
  )

  app.patch(
    '/api/driver/me/trips/:id/stops/:stopId',
    { preHandler: requireDriver },
    async (request, reply) => {
      const { id, stopId } = request.params as { id: string; stopId: string }
      const parsed = reservationStopTransitionSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
      }
      try {
        const trip = await svc.updateMyTripStop(request.user.sub, id, stopId, parsed.data.status)
        return reply.send({ trip })
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
    },
  )

  // ---- First contact with passenger (start of real operation, section 3.1) ----
  app.post(
    '/api/driver/me/trips/:id/contact',
    { preHandler: requireDriver },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      const parsed = passengerContactSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
      }

      try {
        const event = await svc.recordFirstPassengerContact(request.user.sub, id, parsed.data.location)
        return reply.status(201).send({ event })
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
    },
  )

  // ---- Confirm assignment (drives the "new trips" badge on Próximos) ----
  app.post(
    '/api/driver/me/trips/:id/confirm',
    { preHandler: requireDriver },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      try {
        const trip = await svc.confirmTrip(request.user.sub, id)
        return reply.send({ trip })
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
    },
  )

  // Read-only preview: no cancellations or receipts until collection is confirmed.
  app.get('/api/driver/me/trips/:id/early-collection', { preHandler: requireDriver }, async (request, reply) => {
    const { id } = request.params as { id: string }
    try {
      const trip = await svc.getEarlyCollectionPreview(request.user.sub, id)
      return reply.send({ trip })
    } catch (err) {
      if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
      throw err
    }
  })

  // ---- Register a direct-payment collection (closes the financial record) ----
  app.post(
    '/api/driver/me/trips/:id/collect-payment',
    { preHandler: requireDriver },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      const parsed = driverCollectPaymentSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
      }

      try {
        const trip = await svc.registerDriverPayment(request.user.sub, id, parsed.data)
        return reply.status(201).send({ trip })
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
    },
  )

  // ---- Live location update while en route (throttled client-side) ----
  app.patch(
    '/api/driver/me/location',
    { preHandler: requireDriver },
    async (request, reply) => {
      const parsed = driverLocationSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
      }

      try {
        await svc.updateMyLocation(request.user.sub, parsed.data)
        return reply.status(204).send()
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
    },
  )

  // ---- My profile (read-only) ----
  app.get(
    '/api/driver/me/profile',
    { preHandler: requireDriver },
    async (request, reply) => {
      const profile = await svc.getMyProfile(request.user.sub)
      return reply.send({ profile, onboardingStatus: profile ? 'complete' : 'pending' })
    },
  )
}
