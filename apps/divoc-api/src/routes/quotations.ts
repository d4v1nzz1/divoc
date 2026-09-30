import type { FastifyInstance } from 'fastify'
import { quotationDraftSchema, quotationFiltersSchema, quotationIdSchema, rejectQuotationSchema, saveQuotationSchema } from '@divoc/shared-types'
import { requireRole } from '../middleware/rbac'
import { getQuotation, listQuotations, quotationPricing, rejectQuotation, saveQuotation } from '../services/quotations.service'
import { previewCommercialQuotationPdf } from '../services/service-quotes.service'
import { getItinerary } from '../services/itineraries.service'

export async function quotationRoutes(app: FastifyInstance) {
  const options = { preHandler: requireRole('admin', 'ops', 'coordinador') }
  app.get('/api/quotations', options, async (request, reply) => {
    const parsed = quotationFiltersSchema.safeParse(request.query)
    if (!parsed.success) return reply.status(400).send({ error: 'Filtros inválidos' })
    return listQuotations(parsed.data)
  })
  app.post('/api/quotations/calculate', options, async (request, reply) => {
    const parsed = quotationDraftSchema.safeParse(request.body)
    if (!parsed.success) return reply.status(400).send({ error: parsed.error.issues[0]?.message })
    return { pricing: quotationPricing(parsed.data) }
  })
  app.post('/api/quotations', options, async (request, reply) => {
    const parsed = saveQuotationSchema.safeParse(request.body)
    if (!parsed.success) return reply.status(400).send({ error: parsed.error.issues[0]?.message })
    return { quotation: await saveQuotation(parsed.data, request.user.sub, request.ip ?? null) }
  })
  app.get('/api/quotations/:id', options, async (request, reply) => {
    const parsed = quotationIdSchema.safeParse(request.params)
    if (!parsed.success) return reply.status(400).send({ error: 'Identificador inválido' })
    return { quotation: await getQuotation(parsed.data.id) }
  })
  app.get('/api/quotations/:id/itinerary', options, async (request, reply) => {
    const parsed = quotationIdSchema.safeParse(request.params)
    if (!parsed.success) return reply.status(400).send({ error: 'Identificador inválido' })
    return { itinerary: await getItinerary(parsed.data.id) }
  })
  app.post('/api/quotations/:id/reject', options, async (request, reply) => {
    const params = quotationIdSchema.safeParse(request.params)
    const body = rejectQuotationSchema.safeParse(request.body)
    if (!params.success || !body.success) return reply.status(400).send({ error: 'Capture el motivo del rechazo' })
    return { quotation: await rejectQuotation(params.data.id, body.data.revision, body.data.reason, request.user.sub, request.ip ?? null) }
  })
  app.get('/api/quotations/:id/preview.pdf', options, async (request, reply) => {
    const parsed = quotationIdSchema.safeParse(request.params)
    if (!parsed.success) return reply.status(400).send({ error: 'Identificador inválido' })
    return reply.type('application/pdf').header('Content-Disposition', 'inline; filename="vista-previa.pdf"').send(await previewCommercialQuotationPdf(parsed.data.id))
  })
}
