import { saveForaneoPricingSchema } from '@divoc/shared-types'
import { saveForaneoPricing } from '../services/foraneo-pricing.service'
import { updateServiceSchedule } from '../services/service-schedules.service'
import { updateServiceCreditTerms } from '../services/service-credit-terms.service'
import { updateServiceCreditTermsSchema } from '@divoc/shared-types'
import { updateServiceScheduleSchema } from '@divoc/shared-types'
import { z } from 'zod'
import { serviceInvoicePreviewSchema, closeServiceInvoiceSchema } from '@divoc/shared-types'
import { previewServiceInvoice, closeServiceInvoice } from '../services/service-invoice.service'
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import {
  createReservationSchema,
  createReservationsBulkSchema,
  updateReservationSchema,
  updateItineraryManifestSchema,
  assignSchema,
  completeReservationSchema,
  authorizeAmountSchema,
  directPaymentMethodSchema,
  cancelSchema,
  reservationFiltersSchema,
  operationalTransitionSchema,
  cancelServiceNoteSchema,
  sendServiceQuoteEmailSchema,
  mergePreviewSchema,
  executeMergeSchema,
  reservationEmailDeliveryParamsSchema,
  manualQuoteAcceptanceSchema,
  publicQuoteAcceptanceSchema,
  updateQuotePricingSchema,
  updatePassengerAllocationSchema,
  issueServiceNoteSchema,
} from '@divoc/shared-types'
import { requireOperationalAssignmentManager, requireRole } from '../middleware/rbac'
import * as svc from '../services/reservations.service'
import { transitionOperationalStatus } from '../services/operational-flow.service'
import { listReservationEvents } from '../services/reservation-events.service'
import { confirmItineraryDesign, getItinerary, getItineraryForReservation, updateItineraryManifest } from '../services/itineraries.service'
import { updateItineraryQuotePricing } from '../services/quote-pricing.service'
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
  acceptServiceQuoteManually,
  acceptServiceQuoteFromEmail,
  getPublicQuoteAcceptance,
  getPublicQuoteAcceptancePdf,
} from '../services/service-quotes.service'
import { isStatusError } from '../lib/errors'
import {
  executeMerge,
  listMergeCandidates,
  previewMerge,
  reverseMerge,
} from '../services/merges.service'
import {
  getReservationEmailDelivery,
  retryReservationEmailDelivery,
} from '../services/reservation-email-deliveries.service'
import { listItineraryBillingAllocations, updateServicePassengerAllocations } from '../services/passenger-billing.service'

const opsAdmin = requireRole('admin', 'ops', 'coordinador')

export async function reservationRoutes(app: FastifyInstance): Promise<void> {
  app.post('/api/itineraries/:id/invoice/preview', { preHandler: opsAdmin }, async (request, reply) => {
    const params = z.object({ id: z.string().uuid() }).safeParse(request.params)
    const parsed = serviceInvoicePreviewSchema.safeParse(request.body)
    if (!params.success || !parsed.success) return reply.status(400).send({ error: 'Revise los datos del corte.' })
    try { return reply.send({ invoice: await previewServiceInvoice(params.data.id, parsed.data) }) }
    catch (error) {
      if (isStatusError(error)) return reply.status(error.statusCode).send({ error: error.message })
      throw error
    }
  })
  app.post('/api/itineraries/:id/invoice/close', { preHandler: opsAdmin }, async (request, reply) => {
    const params = z.object({ id: z.string().uuid() }).safeParse(request.params)
    const parsed = closeServiceInvoiceSchema.safeParse(request.body)
    if (!params.success || !parsed.success) return reply.status(400).send({ error: 'Capture el motivo y actualice la vista previa.' })
    try { return reply.send(await closeServiceInvoice(params.data.id, parsed.data, request.user.sub, request.ip ?? null)) }
    catch (error) {
      if (isStatusError(error)) return reply.status(error.statusCode).send({ error: error.message })
      throw error
    }
  })
  const publicAcceptanceOptions = { config: { rateLimit: { max: 20, timeWindow: 60_000 } } }
  const acceptanceSecret = (request: { headers: Record<string, unknown> }) => {
    const value = request.headers['x-quote-acceptance-secret']
    return typeof value === 'string' ? value : ''
  }

  app.get('/api/public/service-quotes/acceptance/:token', publicAcceptanceOptions, async (request, reply) => {
    const { token } = request.params as { token: string }
    try {
      return reply.send({ quote: await getPublicQuoteAcceptance(token, acceptanceSecret(request)) })
    } catch (error) {
      if (isStatusError(error)) return reply.status(error.statusCode).send({ error: error.message })
      throw error
    }
  })

  app.get('/api/public/service-quotes/acceptance/:token/pdf', publicAcceptanceOptions, async (request, reply) => {
    const { token } = request.params as { token: string }
    try {
      const artifact = await getPublicQuoteAcceptancePdf(token, acceptanceSecret(request))
      return reply
        .header('Content-Type', 'application/pdf')
        .header('Content-Disposition', `attachment; filename="${artifact.filename}.pdf"`)
        .header('ETag', `"sha256-${artifact.sha256}"`)
        .send(artifact.pdf)
    } catch (error) {
      if (isStatusError(error)) return reply.status(error.statusCode).send({ error: error.message })
      throw error
    }
  })

  app.post('/api/public/service-quotes/acceptance/:token/accept', publicAcceptanceOptions, async (request, reply) => {
    const { token } = request.params as { token: string }
    const parsed = publicQuoteAcceptanceSchema.safeParse(request.body)
    if (!parsed.success) return reply.status(400).send({ error: 'Se requiere confirmación explícita' })
    try {
      return reply.send({ quote: await acceptServiceQuoteFromEmail(token, acceptanceSecret(request), request.ip ?? null) })
    } catch (error) {
      if (isStatusError(error)) return reply.status(error.statusCode).send({ error: error.message })
      throw error
    }
  })

  // ---- Ops: create with full control ----
  app.post(
    '/api/reservations',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const parsed = createReservationSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
      }
      if (parsed.data.channel === 'web') {
        return reply.status(400).send({ error: 'La captura manual solo admite WhatsApp, teléfono, correo o presencial' })
      }

      const reservation = await svc.createReservation(
        parsed.data,
        request.user.sub,
        request.ip ?? null,
      )
      return reply.status(201).send({ reservation })
    },
  )

  app.get('/api/reservations/:id/email-delivery', { preHandler: opsAdmin }, async (request, reply) => {
    const parsed = reservationEmailDeliveryParamsSchema.safeParse(request.params)
    if (!parsed.success) return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
    try {
      return reply.send({ delivery: await getReservationEmailDelivery(parsed.data.id) })
    } catch (err) {
      if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
      throw err
    }
  })

  app.post('/api/reservations/:id/email-delivery/retry', { preHandler: opsAdmin }, async (request, reply) => {
    const parsed = reservationEmailDeliveryParamsSchema.safeParse(request.params)
    if (!parsed.success) return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
    try {
      return reply.send({
        delivery: await retryReservationEmailDelivery(
          parsed.data.id,
          request.user.sub,
          request.ip ?? null,
        ),
      })
    } catch (err) {
      if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
      throw err
    }
  })

  // ---- Ops: bulk-create an itinerary's tramos as N reservations, atomically ----
  app.post(
    '/api/reservations/bulk',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const parsed = createReservationsBulkSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
      }
      if (parsed.data.reservations.some(item => item.channel === 'web')) {
        return reply.status(400).send({ error: 'La captura manual solo admite WhatsApp, teléfono, correo o presencial' })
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

  app.get('/api/itineraries/:id/billing-allocations', { preHandler: opsAdmin }, async (request, reply) => {
    const { id } = request.params as { id: string }
    return reply.send({ allocations: await listItineraryBillingAllocations(id) })
  })

  app.put('/api/reservations/:id/foraneo-pricing', { preHandler: opsAdmin }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const parsed = saveForaneoPricingSchema.safeParse(request.body)
    if (!parsed.success) return reply.status(400).send({ error: 'Revise el desglose foráneo', details: parsed.error.flatten() })
    try {
      const itineraryId = await saveForaneoPricing(id, parsed.data, request.user.sub, request.ip ?? null)
      return reply.send({ itinerary: await getItinerary(itineraryId) })
    } catch (err) {
      if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
      throw err
    }
  })

  app.put('/api/itineraries/:id/quote-pricing', { preHandler: opsAdmin }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const parsed = updateQuotePricingSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
    }
    try {
      await updateItineraryQuotePricing(id, parsed.data, request.user.sub, request.ip ?? null)
      return reply.send({ itinerary: await getItinerary(id) })
    } catch (err) {
      if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
      throw err
    }
  })

  app.patch('/api/services/:id/passenger-allocations', { preHandler: opsAdmin }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const parsed = updatePassengerAllocationSchema.safeParse(request.body)
    if (!parsed.success) return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
    try {
      return reply.send({ allocations: await updateServicePassengerAllocations(id, parsed.data, request.user.sub, request.ip ?? null) })
    } catch (error) {
      if (isStatusError(error)) return reply.status(error.statusCode).send({ error: error.message })
      throw error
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
    const body = request.body ?? {}
    const hasGranularPayload = typeof body === 'object' && body !== null && Object.keys(body).length > 0
    const parsed = hasGranularPayload ? issueServiceNoteSchema.safeParse(body) : null
    if (parsed && !parsed.success) {
      return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
    }
    try {
      const note = parsed?.success
        ? await issueServiceNote(id, request.user.sub, request.ip ?? null, parsed.data)
        : await issueServiceNote(id, request.user.sub, request.ip ?? null)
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

  app.post('/api/service-quotes/:id/accept-manually', { preHandler: opsAdmin }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const parsed = manualQuoteAcceptanceSchema.safeParse(request.body)
    if (!parsed.success) return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
    try {
      return reply.send({ quote: await acceptServiceQuoteManually(id, parsed.data, request.user.sub, request.ip ?? null) })
    } catch (err) {
      if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
      throw err
    }
  })

  app.post('/api/itineraries/:id/confirm', { preHandler: opsAdmin }, async (request, reply) => {
    const { id } = request.params as { id: string }
    try {
      return reply.send({ itinerary: await confirmItineraryDesign(id, request.user.sub, request.ip ?? null) })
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

  app.patch('/api/reservations/:id/schedule', { preHandler: opsAdmin }, async (request, reply) => {
    const params = z.object({ id: z.string().uuid() }).safeParse(request.params)
    const parsed = updateServiceScheduleSchema.safeParse(request.body)
    if (!params.success || !parsed.success) return reply.status(400).send({ error: 'Horario, motivo o identificador inválido' })
    try {
      return reply.send(await updateServiceSchedule(params.data.id, parsed.data, request.user.sub, request.ip ?? null))
    } catch (error) {
      if (isStatusError(error)) return reply.status(error.statusCode).send({ error: error.message })
      throw error
    }
  })

  // ---- Update data fields ----
  app.patch('/api/reservations/:id/credit-terms', { preHandler: opsAdmin }, async (request, reply) => {
    const params = z.object({ id: z.string().uuid() }).safeParse(request.params)
    const parsed = updateServiceCreditTermsSchema.safeParse(request.body)
    if (!params.success || !parsed.success) return reply.status(400).send({ error: 'Complete fecha, motivo, referencia y versión de la reservación.' })
    try {
      return reply.send(await updateServiceCreditTerms(params.data.id, parsed.data, request.user.sub, request.ip ?? null))
    } catch (error) {
      if (isStatusError(error)) return reply.status(error.statusCode).send({ error: error.message })
      throw error
    }
  })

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

  app.post('/api/reservations/:id/assign', { preHandler: [opsAdmin, requireOperationalAssignmentManager] }, async (request, reply) => {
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

  const financialCloseHandler = async (request: FastifyRequest, reply: FastifyReply) => {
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
  }

  app.post('/api/reservations/:id/financial-close', { preHandler: opsAdmin }, financialCloseHandler)
  // Backward-compatible alias for deployed clients. New clients use /financial-close.
  app.post('/api/reservations/:id/complete', { preHandler: opsAdmin }, financialCloseHandler)

  app.patch('/api/reservations/:id/authorized-amount', { preHandler: opsAdmin }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const parsed = authorizeAmountSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
    }

    try {
      const reservation = await svc.setDirectPaymentMethod(
        id,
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

  app.patch('/api/reservations/:id/direct-payment-method', { preHandler: opsAdmin }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const parsed = directPaymentMethodSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
    }

    try {
      const reservation = await svc.setDirectPaymentMethod(
        id,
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
