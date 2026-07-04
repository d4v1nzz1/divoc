import type { FastifyInstance } from 'fastify'
import {
  publicBookingSchema,
  createReservationSchema,
  updateReservationSchema,
  assignSchema,
  completeReservationSchema,
  cancelSchema,
  reservationFiltersSchema,
  operationalTransitionSchema,
} from '@divoc/shared-types'
import { requireRole } from '../middleware/rbac'
import * as svc from '../services/reservations.service'
import { transitionOperationalStatus } from '../services/operational-flow.service'
import { listReservationEvents } from '../services/reservation-events.service'

const opsAdmin = requireRole('admin', 'ops')

export async function reservationRoutes(app: FastifyInstance): Promise<void> {
  // ---- Public booking (cdivoc.com form) ----
  app.post(
    '/api/public/reservations',
    { config: { rateLimit: { max: 5, timeWindow: 60_000 } } },
    async (request, reply) => {
      // Honeypot: bots fill hidden fields, humans don't. Silently accept to avoid fingerprinting.
      if ((request.body as Record<string, unknown>).website) {
        return reply.status(201).send({})
      }

      const parsed = publicBookingSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
      }

      const reservation = await svc.createReservation(
        { ...parsed.data, channel: 'web' },
        null,
        request.ip ?? null,
      )
      return reply.status(201).send({ reservation })
    },
  )

  // ---- Ops: create with full control ----
  app.post(
    '/api/reservations',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const parsed = createReservationSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
      }

      const reservation = await svc.createReservation(
        parsed.data,
        request.user.sub,
        request.ip ?? null,
      )
      return reply.status(201).send({ reservation })
    },
  )

  // ---- List ----
  app.get(
    '/api/reservations',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const parsed = reservationFiltersSchema.safeParse(request.query)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid filters', details: parsed.error.flatten() })
      }

      const result = await svc.listReservations(parsed.data)
      return reply.send(result)
    },
  )

  // ---- Get single ----
  app.get(
    '/api/reservations/:id',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      try {
        const reservation = await svc.getReservation(id)
        return reply.send({ reservation })
      } catch (err) {
        if (isStatusError(err) && err.statusCode === 404) {
          return reply.status(404).send({ error: 'Not found' })
        }
        throw err
      }
    },
  )

  app.get(
    '/api/reservations/:id/events',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      try {
        return reply.send({ events: await listReservationEvents(id) })
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
    },
  )

  // ---- Update data fields ----
  app.patch(
    '/api/reservations/:id',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      const parsed = updateReservationSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
      }

      try {
        const reservation = await svc.updateReservation(id, parsed.data, request.user.sub, request.ip ?? null)
        return reply.send({ reservation })
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
    },
  )

  // ---- Status transitions ----

  app.post('/api/reservations/:id/confirm', { preHandler: opsAdmin }, async (request, reply) => {
    const { id } = request.params as { id: string }
    try {
      const reservation = await svc.confirmReservation(id, request.user.sub, request.ip ?? null)
      return reply.send({ reservation })
    } catch (err) {
      if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
      throw err
    }
  })

  app.post('/api/reservations/:id/assign', { preHandler: opsAdmin }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const parsed = assignSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
    }

    try {
      const { warnings, ...reservation } = await svc.assignReservation(
        id, parsed.data, request.user.sub, request.ip ?? null,
      )
      return reply.send({ reservation, warnings })
    } catch (err) {
      if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
      throw err
    }
  })

  app.post('/api/reservations/:id/start', { preHandler: opsAdmin }, async (request, reply) => {
    const { id } = request.params as { id: string }
    try {
      const reservation = await svc.startReservation(id, request.user.sub, request.ip ?? null)
      return reply.send({ reservation })
    } catch (err) {
      if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
      throw err
    }
  })

  app.patch(
    '/api/reservations/:id/operational-status',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      const parsed = operationalTransitionSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
      }
      try {
        const reservation = await transitionOperationalStatus({
          reservationId: id,
          nextStatus: parsed.data.status,
          reason: parsed.data.reason,
          userId: request.user.sub,
          source: 'ops',
          allowBackward: true,
          driverOwnedOnly: false,
        })
        return reply.send({ reservation })
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
    },
  )

  app.post('/api/reservations/:id/complete', { preHandler: opsAdmin }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const parsed = completeReservationSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
    }

    try {
      const reservation = await svc.completeReservation(id, parsed.data, request.user.sub, request.ip ?? null)
      return reply.send({ reservation })
    } catch (err) {
      if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
      throw err
    }
  })

  app.post('/api/reservations/:id/cancel', { preHandler: opsAdmin }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const parsed = cancelSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
    }

    try {
      const reservation = await svc.cancelReservation(id, parsed.data.reason, request.user.sub, request.ip ?? null)
      return reply.send({ reservation })
    } catch (err) {
      if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
      throw err
    }
  })

  app.post('/api/reservations/:id/no_show', { preHandler: opsAdmin }, async (request, reply) => {
    const { id } = request.params as { id: string }
    try {
      const reservation = await svc.noShowReservation(id, request.user.sub, request.ip ?? null)
      return reply.send({ reservation })
    } catch (err) {
      if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
      throw err
    }
  })
}

function isStatusError(err: unknown): err is Error & { statusCode: number } {
  return err instanceof Error && 'statusCode' in err
}
