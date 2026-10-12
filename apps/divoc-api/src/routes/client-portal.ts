import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import {
  RATE_VEHICLE_CLASSES,
  TRIP_CATEGORIES,
  createPassengerSchema,
  createCostCenterSchema,
  passengerFiltersSchema,
  updateCostCenterSchema,
  updatePassengerSchema,
} from '@divoc/shared-types'
import { requireRole } from '../middleware/rbac'
import * as svc from '../services/client-portal.service'
import * as tutorial from '../services/client-tutorial.service'
import { isStatusError } from '../lib/errors'
import { buildServiceNote } from '../services/exports.service'
import { renderServiceNotePdf } from '../services/service-note-document-renderer'
import { getServiceQuotePdf } from '../services/service-quotes.service'

const requireClient = requireRole('client')

const createMyPassengerSchema = createPassengerSchema.omit({ clientId: true })
const updateMyPassengerSchema = updatePassengerSchema.omit({ clientId: true })

const bookingSchema = z.object({
  passengerId:    z.string().uuid().optional(),
  passengerName:  z.string().min(2).max(100),
  passengerPhone: z.string().max(30).optional(),
  passengerEmail: z.string().email().optional(),
  pickup:         z.string().min(3).max(300),
  pickupLat:      z.number().min(-90).max(90).nullable().optional(),
  pickupLng:      z.number().min(-180).max(180).nullable().optional(),
  dropoff:        z.string().min(3).max(300),
  dropoffLat:     z.number().min(-90).max(90).nullable().optional(),
  dropoffLng:     z.number().min(-180).max(180).nullable().optional(),
  scheduledAt:    z.string().datetime(),
  passengers:     z.number().int().min(1).max(20),
  luggage:        z.number().int().min(0).max(20).optional(),
  notes:          z.string().max(1000).optional(),
})

const itineraryBookingSchema = z.object({
  submissionId: z.string().uuid().optional(),
  passengers: z.array(z.object({
    key: z.string().min(1).max(100),
    passengerId: z.string().uuid().optional(),
    name: z.string().min(2).max(100),
    phone: z.string().min(7).max(20).optional(),
    email: z.string().email().optional(),
  }).strict()).min(1).max(20),
  reservations: z.array(z.object({
    passengerKeys: z.array(z.string().min(1).max(100)).min(1).max(20),
    pickup: z.string().min(3).max(300),
    pickupLat: z.number().min(-90).max(90).nullable().optional(),
    pickupLng: z.number().min(-180).max(180).nullable().optional(),
    dropoff: z.string().min(3).max(300),
    dropoffLat: z.number().min(-90).max(90).nullable().optional(),
    dropoffLng: z.number().min(-180).max(180).nullable().optional(),
    scheduledAt: z.string().datetime(),
    passengers: z.number().int().min(1).max(20),
    luggage: z.number().int().min(0).max(20).optional(),
    notes: z.string().max(1000).optional(),
    category: z.enum(TRIP_CATEGORIES).optional(),
    dispositionHours: z.union([z.literal(8), z.literal(12)]).nullable().optional(),
    waitingHours: z.number().min(0).max(48).nullable().optional(),
    requestedVehicleClass: z.enum(RATE_VEHICLE_CLASSES).optional(),
    pickupCountryCode: z.enum(['MX', 'US']).nullable().optional(),
    pickupPlaceId: z.string().min(1).max(255).nullable().optional(),
    pickupVerificationToken: z.string().min(1).max(4096).nullable().optional(),
    dropoffCountryCode: z.enum(['MX', 'US']).nullable().optional(),
    dropoffPlaceId: z.string().min(1).max(255).nullable().optional(),
    dropoffVerificationToken: z.string().min(1).max(4096).nullable().optional(),
  }).strict()).min(1).max(20),
}).strict().superRefine((data, ctx) => {
  const keys = new Set(data.passengers.map(passenger => passenger.key))
  if (keys.size !== data.passengers.length) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['passengers'], message: 'Las claves de pasajeros deben ser únicas' })
  }
  data.reservations.forEach((reservation, index) => {
    if (new Set(reservation.passengerKeys).size !== reservation.passengerKeys.length
      || reservation.passengerKeys.some(key => !keys.has(key))) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['reservations', index, 'passengerKeys'], message: 'La asignación contiene pasajeros inválidos o duplicados' })
    }
  })
}).refine(
  data => data.reservations.every(reservation => reservation.category !== 'disposicion' || !!reservation.dispositionHours),
  { message: 'dispositionHours (8 o 12) es requerido cuando category es disposicion', path: ['reservations'] },
)

const bookingBulkSchema = z.object({
  reservations: z.array(bookingSchema).min(1).max(20),
})

export async function clientPortalRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/client/me/tutorial', { preHandler: requireClient }, async request => ({ progress: await tutorial.getClientTutorial(request.user.sub) }))
  app.post('/api/client/me/tutorial/claim', { preHandler: requireClient }, async request => tutorial.claimClientTutorial(request.user.sub))
  app.patch('/api/client/me/tutorial', { preHandler: requireClient }, async (request, reply) => {
    const parsed = z.object({ action: z.enum(['start', 'resume', 'advance', 'complete', 'skip']), step: z.number().int().min(0).max(tutorial.CLIENT_TUTORIAL_LAST_STEP), revision: z.number().int().min(0) }).strict().safeParse(request.body)
    if (!parsed.success) return reply.status(400).send({ error: 'Avance del tutorial inválido' })
    try { return { progress: await tutorial.updateClientTutorial(request.user.sub, parsed.data) } }
    catch (error) { if (isStatusError(error)) return reply.status(error.statusCode).send({ error: error.message }); throw error }
  })
  app.get('/api/client/me/itineraries/:id/repeat-template', { preHandler: requireClient }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const parsed = z.string().uuid().safeParse(id)
    if (!parsed.success) return reply.status(400).send({ error: 'Identificador inválido' })
    const template = await svc.getMyRepeatTemplate(request.user.sub, id)
    return template ? reply.send({ template }) : reply.status(404).send({ error: 'Servicio no encontrado' })
  })
  app.get('/api/client/me/service-requests/submissions/:id', { preHandler: requireClient }, async (request, reply) => {
    const { id } = request.params as { id: string }
    if (!z.string().uuid().safeParse(id).success) return reply.status(400).send({ error: 'Identificador inválido' })
    const item = await svc.getMyServiceRequest(request.user.sub, id, true)
    return item ? reply.send({ request: item }) : reply.status(404).send({ error: 'Solicitud no encontrada' })
  })
  app.get('/api/client/me/service-requests/:id', { preHandler: requireClient }, async (request, reply) => {
    const { id } = request.params as { id: string }
    if (!z.string().uuid().safeParse(id).success) return reply.status(400).send({ error: 'Identificador inválido' })
    const item = await svc.getMyServiceRequest(request.user.sub, id)
    return item ? reply.send({ request: item }) : reply.status(404).send({ error: 'Solicitud no encontrada' })
  })
  app.get('/api/client/me/itineraries', { preHandler: requireClient }, async (request, reply) => {
    const parsed = z.object({ page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(50).default(20), search: z.string().trim().max(100).optional(), view: z.enum(['all', 'active', 'history']).default('all') }).safeParse(request.query)
    if (!parsed.success) return reply.status(400).send({ error: 'Filtros inválidos' })
    return reply.send(await svc.getMyItineraries(
      request.user.sub,
      parsed.data.page,
      parsed.data.limit,
      { search: parsed.data.search, view: parsed.data.view },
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
    const pdf = await renderServiceNotePdf(report)
    return reply
      .header('Content-Type', 'application/pdf')
      .header('Content-Disposition', `attachment; filename="${report.filename}.pdf"`)
      .send(pdf)
  })

  app.post('/api/client/me/service-quotes/:id/accept', { preHandler: requireClient }, async (request, reply) => {
    const { id } = request.params as { id: string }
    try {
      const quote = await svc.acceptMyServiceQuote(request.user.sub, id, request.ip ?? null)
      if (!quote) return reply.status(404).send({ error: 'Not found' })
      return reply.send({ quote })
    } catch (err) {
      if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
      throw err
    }
  })

  app.get('/api/client/me/service-quotes/:id/pdf', { preHandler: requireClient }, async (request, reply) => {
    const { id } = request.params as { id: string }
    if (!await svc.canAccessMyServiceQuote(request.user.sub, id)) {
      return reply.status(404).send({ error: 'Not found' })
    }
    const artifact = await getServiceQuotePdf(id)
    return reply
      .header('Content-Type', 'application/pdf')
      .header('Content-Disposition', `attachment; filename="${artifact.filename}.pdf"`)
      .header('ETag', `"sha256-${artifact.sha256}"`)
      .send(artifact.pdf)
  })

  // ---- My reservations (paginated) ----
  app.get(
    '/api/client/me/reservations',
    { preHandler: requireClient },
    async (request, reply) => {
      const { page = '1', limit = '20', active } = request.query as Record<string, string>
      const result = await svc.getMyReservations(
        request.user.sub,
        Math.max(1, Number(page)),
        Math.min(50, Math.max(1, Number(limit))),
        active === 'true',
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

  app.get(
    '/api/client/me/invoices/:id',
    { preHandler: requireClient },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      const invoice = await svc.getMyInvoice(request.user.sub, id)
      if (!invoice) return reply.status(404).send({ error: 'Invoice not found' })
      return reply.send({ invoice })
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
  app.get(
    '/api/client/me/service-requests',
    { preHandler: requireClient },
    async (request, reply) => reply.send({ requests: await svc.getMyServiceRequests(request.user.sub) }),
  )

  app.post(
    '/api/client/me/service-requests',
    { preHandler: requireClient },
    async (request, reply) => {
      const parsed = itineraryBookingSchema.safeParse(request.body)
      if (!parsed.success) return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
      try {
        const created = await svc.createMyItineraryBooking(request.user.sub, parsed.data, request.ip ?? null)
        if (!created) return reply.status(403).send({ error: 'No client account linked' })
        return reply.status(201).send({ request: created })
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
    },
  )

  // Compatibility adapter kept while older client deployments move to
  // /api/client/me/service-requests.
  app.post(
    '/api/client/me/booking',
    { preHandler: requireClient },
    async (request, reply) => {
      const body = request.body
      const isBulkRequest = typeof body === 'object'
        && body !== null
        && 'reservations' in body
      const isItineraryRequest = isBulkRequest && 'passengers' in body

      if (isBulkRequest) {
        const itineraryParsed = itineraryBookingSchema.safeParse(body)
        if (itineraryParsed.success) {
          try {
            const created = await svc.createMyItineraryBooking(
              request.user.sub,
              itineraryParsed.data,
              request.ip ?? null,
            )
            if (!created) return reply.status(403).send({ error: 'No client account linked' })
            return reply.status(201).send({ request: created })
          } catch (err) {
            if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
            throw err
          }
        }
        if (isItineraryRequest) {
          return reply.status(400).send({ error: 'Invalid request', details: itineraryParsed.error.flatten() })
        }

        const bulkParsed = bookingBulkSchema.safeParse(body)
        if (!bulkParsed.success) {
          return reply.status(400).send({ error: 'Invalid request', details: bulkParsed.error.flatten() })
        }
        try {
          const result = await svc.createMyBookingsBulk(
            request.user.sub,
            bulkParsed.data.reservations,
            request.ip ?? null,
          )
          if (!result) return reply.status(403).send({ error: 'No client account linked' })
          return reply.status(201).send(result)
        } catch (err) {
          if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
          throw err
        }
      }

      const parsed = bookingSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
      }
      try {
        const created = await svc.createMyBooking(
          request.user.sub,
          parsed.data,
          request.ip ?? null,
        )
        if (!created) return reply.status(403).send({ error: 'No client account linked' })
        return reply.status(201).send({ request: created })
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
    },
  )

  // ---- My passengers directory ----
  app.get('/api/client/me/cost-centers', { preHandler: requireClient }, async (request, reply) =>
    reply.send({ costCenters: await svc.listMyCostCenters(request.user.sub) }))

  app.post('/api/client/me/cost-centers', { preHandler: requireClient }, async (request, reply) => {
    const parsed = createCostCenterSchema.safeParse(request.body)
    if (!parsed.success) return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
    try {
      const costCenter = await svc.createMyCostCenter(request.user.sub, parsed.data, request.ip ?? null)
      if (!costCenter) return reply.status(403).send({ error: 'No client account linked' })
      return reply.status(201).send({ costCenter })
    } catch (err) {
      if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
      throw err
    }
  })

  app.patch('/api/client/me/cost-centers/:id', { preHandler: requireClient }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const parsed = updateCostCenterSchema.safeParse(request.body)
    if (!parsed.success) return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
    try {
      const costCenter = await svc.updateMyCostCenter(request.user.sub, id, parsed.data, request.ip ?? null)
      if (!costCenter) return reply.status(404).send({ error: 'Not found' })
      return reply.send({ costCenter })
    } catch (err) {
      if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
      throw err
    }
  })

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
      try {
        const passenger = await svc.createMyPassenger(request.user.sub, parsed.data, request.ip ?? null)
        if (!passenger) return reply.status(403).send({ error: 'No client account linked' })
        return reply.status(201).send({ passenger })
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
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
      try {
        const passenger = await svc.updateMyPassenger(request.user.sub, id, parsed.data, request.ip ?? null)
        if (!passenger) return reply.status(404).send({ error: 'Not found' })
        return reply.send({ passenger })
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
    },
  )
}
