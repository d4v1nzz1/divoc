import type { FastifyInstance } from 'fastify'
import {
  publicBookingSchema,
  createReservationSchema,
  createReservationsBulkSchema,
  updateReservationSchema,
  updateItineraryManifestSchema,
  assignSchema,
  completeReservationSchema,
  authorizeAmountSchema,
  cancelSchema,
  reservationFiltersSchema,
  operationalTransitionSchema,
  cancelServiceNoteSchema,
  sendServiceQuoteEmailSchema,
  mergePreviewSchema,
  executeMergeSchema,
} from '@divoc/shared-types'
import { requireRole } from '../middleware/rbac'
import * as svc from '../services/reservations.service'
import { transitionOperationalStatus } from '../services/operational-flow.service'
import { listReservationEvents } from '../services/reservation-events.service'
import { getItineraryForReservation, updateItineraryManifest } from '../services/itineraries.service'
import {
  cancelServiceNote,
  getServiceNote,
  issueServiceNote,
  previewServiceNote,
} from '../services/service-notes.service'
import {
  getServiceQuote,
  getServiceQuotePdf,
  previewServiceQuote,
  publishServiceQuote,
  sendServiceQuoteEmail,
} from '../services/service-quotes.service'
import { isStatusError } from '../lib/errors'
import {
  executeMerge,
  listMergeCandidates,
  previewMerge,
  reverseMerge,
} from '../services/merges.service'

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

  // ---- Ops: bulk-create an itinerary's tramos as N reservations, atomically ----
  app.post(
    '/api/reservations/bulk',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const parsed = createReservationsBulkSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
      }

      try {
        const reservations = await svc.createReservationsBulk(
          parsed.data,
          request.user.sub,
          request.ip ?? null,
        )
        return reply.status(201).send({ reservations })
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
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

  app.get('/api/itineraries/:id/note-preview', { preHandler: opsAdmin }, async (request, reply) => {
    const { id } = request.params as { id: string }
    try {
      return reply.send({ preview: await previewServiceNote(id) })
    } catch (err) {
      if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
      throw err
    }
  })

  app.post('/api/itineraries/:id/quotes/preview', { preHandler: opsAdmin }, async (request, reply) => {
    const { id } = request.params as { id: string }
    try {
      return reply.send({ preview: await previewServiceQuote(id) })
    } catch (err) {
      if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
      throw err
    }
  })

  app.post('/api/itineraries/:id/quotes', { preHandler: opsAdmin }, async (request, reply) => {
    const { id } = request.params as { id: string }
    try {
      const quote = await publishServiceQuote(id, request.user.sub, request.ip ?? null)
      return reply.status(201).send({ quote })
    } catch (err) {
      if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
      throw err
    }
  })

  app.patch('/api/itineraries/:id/passenger-manifest', { preHandler: opsAdmin }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const parsed = updateItineraryManifestSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
    }
    try {
      return reply.send({
        itinerary: await updateItineraryManifest(id, parsed.data, request.user.sub, request.ip ?? null),
      })
    } catch (err) {
      if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
      throw err
    }
  })

  app.get('/api/itineraries/:id/merge-candidates', { preHandler: opsAdmin }, async (request, reply) => {
    const { id } = request.params as { id: string }
    try {
      return reply.send({ candidates: await listMergeCandidates(id) })
    } catch (err) {
      if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
      throw err
    }
  })

  app.post('/api/merges/preview', { preHandler: opsAdmin }, async (request, reply) => {
    const parsed = mergePreviewSchema.safeParse(request.body)
    if (!parsed.success) return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
    try {
      return reply.send({ preview: await previewMerge(parsed.data) })
    } catch (err) {
      if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
      throw err
    }
  })

  app.post('/api/merges', { preHandler: opsAdmin }, async (request, reply) => {
    const parsed = executeMergeSchema.safeParse(request.body)
    if (!parsed.success) return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
    try {
      return reply.status(201).send(await executeMerge(parsed.data, request.user.sub, request.ip ?? null))
    } catch (err) {
      if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
      throw err
    }
  })

  app.post('/api/merges/:id/reverse', { preHandler: opsAdmin }, async (request, reply) => {
    const { id } = request.params as { id: string }
    try {
      return reply.send(await reverseMerge(id, request.user.sub, request.ip ?? null))
    } catch (err) {
      if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
      throw err
    }
  })

  app.post('/api/itineraries/:id/notes', { preHandler: opsAdmin }, async (request, reply) => {
    const { id } = request.params as { id: string }
    try {
      const note = await issueServiceNote(id, request.user.sub, request.ip ?? null)
      return reply.status(201).send({ note })
    } catch (err) {
      if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
      throw err
    }
  })

  app.get('/api/service-notes/:id', { preHandler: opsAdmin }, async (request, reply) => {
    const { id } = request.params as { id: string }
    try {
      return reply.send({ note: await getServiceNote(id) })
    } catch (err) {
      if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
      throw err
    }
  })

  app.get('/api/service-quotes/:id', { preHandler: opsAdmin }, async (request, reply) => {
    const { id } = request.params as { id: string }
    try {
      return reply.send({ quote: await getServiceQuote(id) })
    } catch (err) {
      if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
      throw err
    }
  })

  app.post('/api/service-quotes/:id/send-email', { preHandler: opsAdmin }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const parsed = sendServiceQuoteEmailSchema.safeParse(request.body ?? {})
    if (!parsed.success) return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
    try {
      return reply.send({ quote: await sendServiceQuoteEmail(id, request.user.sub, request.ip ?? null, parsed.data.recipient) })
    } catch (err) {
      if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
      throw err
    }
  })

  app.get('/api/service-quotes/:id/pdf', { preHandler: opsAdmin }, async (request, reply) => {
    const { id } = request.params as { id: string }
    try {
      const artifact = await getServiceQuotePdf(id)
      return reply
        .header('Content-Type', 'application/pdf')
        .header('Content-Disposition', `attachment; filename="${artifact.filename}.pdf"`)
        .header('ETag', `"sha256-${artifact.sha256}"`)
        .send(artifact.pdf)
    } catch (err) {
      if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
      throw err
    }
  })

  app.post('/api/service-notes/:id/cancel', { preHandler: opsAdmin }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const parsed = cancelServiceNoteSchema.safeParse(request.body)
    if (!parsed.success) return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
    try {
      const note = await cancelServiceNote(id, parsed.data.reason, request.user.sub, request.ip ?? null)
      return reply.send({ note })
    } catch (err) {
      if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
      throw err
    }
  })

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

  // ---- Servicio: sibling tramos of this reservation's Itinerary, with budget/WT totals ----
  app.get(
    '/api/reservations/:id/itinerary',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      try {
        return reply.send({ itinerary: await getItineraryForReservation(id) })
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

  app.patch('/api/reservations/:id/authorized-amount', { preHandler: opsAdmin }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const parsed = authorizeAmountSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
    }

    try {
      const reservation = await svc.authorizeAmount(
        id,
        parsed.data.amount,
        parsed.data.paymentMethod,
        request.user.sub,
        request.ip ?? null,
      )
      return reply.send({ reservation })
    } catch (err) {
      if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
      throw err
    }
  })

  app.post('/api/reservations/:id/mark-collected', { preHandler: opsAdmin }, async (request, reply) => {
    const { id } = request.params as { id: string }
    try {
      const reservation = await svc.markServiceCollected(id, request.user.sub, request.ip ?? null)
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
