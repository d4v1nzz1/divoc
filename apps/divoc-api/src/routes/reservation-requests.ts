import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import {
  designReservationRequestSchema,
  publicReservationRequestSchema,
  rejectReservationRequestSchema,
  reservationRequestEmailDeliveryParamsSchema,
  RESERVATION_REQUEST_ORIGINS,
  RESERVATION_REQUEST_STATUSES,
} from '@divoc/shared-types'
import { requireRole } from '../middleware/rbac'
import {
  createReservationRequest,
  cancelReservationRequest,
  designReservationRequest,
  getReservationRequestForDesign,
  listReservationRequests,
  rejectReservationRequest,
} from '../services/reservation-requests.service'
import { isStatusError } from '../lib/errors'
import {
  retryReservationRequestEmailDelivery,
  triggerReservationRequestEmailProcessing,
} from '../services/reservation-request-email-deliveries.service'
import { reservationsTeamEmail } from '../services/microsoft-graph-email.service'

const opsAdmin = requireRole('admin', 'ops')

async function receivePublicRequest(request: FastifyRequest, reply: FastifyReply) {
  const raw = request.body && typeof request.body === 'object'
    ? request.body as Record<string, unknown>
    : {}
  if (raw.website) return reply.status(201).send({})

  const parsed = publicReservationRequestSchema.safeParse(raw)
  if (!parsed.success) {
    return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
  }
  const result = await createReservationRequest(parsed.data, request.ip ?? null)
  triggerReservationRequestEmailProcessing()
  return reply.status(201).send({ request: result.request })
}

export async function reservationRequestRoutes(app: FastifyInstance): Promise<void> {
  const publicOptions = { config: { rateLimit: { max: 5, timeWindow: 60_000 } } }

  app.post('/api/public/reservation-requests', publicOptions, receivePublicRequest)
  // Compatibility alias for an older cdivoc-web deployment during rollout.
  app.post('/api/public/reservations', publicOptions, receivePublicRequest)

  app.get('/api/reservation-requests', { preHandler: opsAdmin }, async (request, reply) => {
    const query = request.query as Record<string, string | undefined>
    const status = query.status && RESERVATION_REQUEST_STATUSES.includes(query.status as never)
      ? query.status as (typeof RESERVATION_REQUEST_STATUSES)[number]
      : undefined
    const origin = query.origin && RESERVATION_REQUEST_ORIGINS.includes(query.origin as never)
      ? query.origin as (typeof RESERVATION_REQUEST_ORIGINS)[number]
      : undefined
    const page = Math.max(1, Number(query.page) || 1)
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 25))
    return reply.send(await listReservationRequests({
      status,
      origin,
      clientId: query.clientId,
      search: query.search?.trim() || undefined,
      from: query.from,
      to: query.to,
      page,
      limit,
    }))
  })

  app.get('/api/reservation-requests/:id', { preHandler: opsAdmin }, async (request, reply) => {
    const { id } = request.params as { id: string }
    try {
      return reply.send({ request: await getReservationRequestForDesign(id, request.user.role, request.user.email) })
    } catch (error) {
      if (isStatusError(error)) return reply.status(error.statusCode).send({ error: error.message })
      throw error
    }
  })

  app.post('/api/reservation-requests/:id/design', { preHandler: opsAdmin }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const parsed = designReservationRequestSchema.safeParse(request.body)
    if (!parsed.success) return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
    try {
      const itinerary = await designReservationRequest(id, parsed.data, {
        id: request.user.sub,
        role: request.user.role,
        email: request.user.email,
      }, request.ip ?? null)
      return reply.status(201).send({ itinerary })
    } catch (error) {
      if (isStatusError(error)) return reply.status(error.statusCode).send({ error: error.message })
      throw error
    }
  })

  app.post('/api/reservation-requests/:id/reject', { preHandler: opsAdmin }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const parsed = rejectReservationRequestSchema.safeParse(request.body)
    if (!parsed.success) return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
    try {
      return reply.send({ request: await rejectReservationRequest(id, parsed.data, {
        id: request.user.sub,
        role: request.user.role,
        email: request.user.email,
      }, request.ip ?? null) })
    } catch (error) {
      if (isStatusError(error)) return reply.status(error.statusCode).send({ error: error.message })
      throw error
    }
  })

  app.post('/api/reservation-requests/:id/cancel', { preHandler: opsAdmin }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const reason = typeof (request.body as { reason?: unknown } | null)?.reason === 'string'
      ? (request.body as { reason: string }).reason.trim()
      : ''
    if (reason.length < 3 || reason.length > 1000) return reply.status(400).send({ error: 'Capture un motivo válido' })
    try {
      return reply.send({ request: await cancelReservationRequest(id, reason, {
        id: request.user.sub,
        role: request.user.role,
        email: request.user.email,
      }, request.ip ?? null) })
    } catch (error) {
      if (isStatusError(error)) return reply.status(error.statusCode).send({ error: error.message })
      throw error
    }
  })

  app.post(
    '/api/reservation-requests/:id/email-deliveries/:purpose/retry',
    { preHandler: opsAdmin },
    async (request, reply) => {
      if (request.user.role !== 'admin' && request.user.email.toLowerCase() !== reservationsTeamEmail()) {
        return reply.status(403).send({ error: 'Forbidden' })
      }
      const parsed = reservationRequestEmailDeliveryParamsSchema.safeParse(request.params)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
      }
      const delivery = await retryReservationRequestEmailDelivery(
        parsed.data.id,
        parsed.data.purpose,
        request.user.sub,
        request.ip ?? null,
      )
      return reply.send({ delivery })
    },
  )
}
