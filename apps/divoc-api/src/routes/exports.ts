import type { FastifyInstance, FastifyReply } from 'fastify'
import { z } from 'zod'
import { EXPORT_REPORT_KEYS, exportQuerySchema } from '@divoc/shared-types'
import { requireRole } from '../middleware/rbac'
import { isStatusError } from '../lib/errors'
import { renderPdf, renderXlsx, type ExportDataset } from '../services/export-renderer'
import { renderServiceNotePdf } from '../services/service-note-document-renderer'
import {
  buildExport,
  buildItineraryLog,
  buildReservationLog,
  buildServiceNote,
  catalogForRole,
  exportedRows,
  recordExport,
} from '../services/exports.service'

const opsAdmin = requireRole('admin', 'ops')
const operationalDocuments = requireRole('admin', 'ops', 'coordinador')
const logQuerySchema = z.object({ format: z.enum(['pdf', 'xlsx']) }).strict()

function safeFilename(filename: string, extension: string): string {
  const base = filename.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9_-]/g, '-')
  return `${base}.${extension}`
}

async function sendExport(
  reply: FastifyReply,
  dataset: ExportDataset,
  format: 'pdf' | 'xlsx',
  pdfRenderer: (source: ExportDataset) => Promise<Buffer> = renderPdf,
) {
  const body = format === 'pdf' ? await pdfRenderer(dataset) : await renderXlsx(dataset)
  const contentType = format === 'pdf'
    ? 'application/pdf'
    : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  return reply
    .header('Content-Type', contentType)
    .header('Content-Disposition', `attachment; filename="${safeFilename(dataset.filename, format)}"`)
    .header('Content-Length', String(body.length))
    .send(body)
}

export async function exportRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/exports/catalog', { preHandler: opsAdmin }, async (request) => ({
    data: catalogForRole(request.user.role),
  }))

  app.get('/api/exports/reservation-log/:reservationId', { preHandler: operationalDocuments }, async (request, reply) => {
    const query = logQuerySchema.safeParse(request.query)
    const params = z.object({ reservationId: z.string().uuid() }).safeParse(request.params)
    if (!query.success || !params.success) return reply.status(400).send({ error: 'Invalid request' })
    try {
      const report = await buildReservationLog(params.data.reservationId)
      await recordExport(request.user.sub, request.ip ?? null, 'reservation_log', query.data.format, params.data, exportedRows(report))
      return sendExport(reply, report, query.data.format)
    } catch (error) {
      if (isStatusError(error)) return reply.status(error.statusCode).send({ error: error.message })
      throw error
    }
  })

  app.get('/api/exports/itinerary-log/:itineraryId', { preHandler: operationalDocuments }, async (request, reply) => {
    const query = logQuerySchema.safeParse(request.query)
    const params = z.object({ itineraryId: z.string().uuid() }).safeParse(request.params)
    if (!query.success || !params.success) return reply.status(400).send({ error: 'Invalid request' })
    try {
      const report = await buildItineraryLog(params.data.itineraryId)
      await recordExport(request.user.sub, request.ip ?? null, 'itinerary_log', query.data.format, params.data, exportedRows(report))
      return sendExport(reply, report, query.data.format)
    } catch (error) {
      if (isStatusError(error)) return reply.status(error.statusCode).send({ error: error.message })
      throw error
    }
  })

  app.get('/api/exports/service-note/:noteId', { preHandler: operationalDocuments }, async (request, reply) => {
    const query = logQuerySchema.safeParse(request.query)
    const params = z.object({ noteId: z.string().uuid() }).safeParse(request.params)
    if (!query.success || !params.success) return reply.status(400).send({ error: 'Invalid request' })
    try {
      const report = await buildServiceNote(params.data.noteId)
      await recordExport(request.user.sub, request.ip ?? null, 'service_note', query.data.format, params.data, exportedRows(report))
      return sendExport(reply, report, query.data.format, renderServiceNotePdf)
    } catch (error) {
      if (isStatusError(error)) return reply.status(error.statusCode).send({ error: error.message })
      throw error
    }
  })

  app.get('/api/exports/:reportKey', { preHandler: opsAdmin }, async (request, reply) => {
    const params = z.object({ reportKey: z.enum(EXPORT_REPORT_KEYS) }).safeParse(request.params)
    const query = exportQuerySchema.safeParse(request.query)
    if (!params.success || !query.success) {
      return reply.status(400).send({ error: 'Invalid export request', details: query.success ? undefined : query.error.flatten() })
    }
    const catalog = catalogForRole(request.user.role)
    if (!catalog.some(item => item.key === params.data.reportKey)) return reply.status(403).send({ error: 'Forbidden' })
    try {
      const { format, ...filters } = query.data
      const report = await buildExport(params.data.reportKey, filters)
      await recordExport(request.user.sub, request.ip ?? null, params.data.reportKey, format, filters, exportedRows(report))
      return sendExport(reply, report, format)
    } catch (error) {
      if (isStatusError(error)) return reply.status(error.statusCode).send({ error: error.message })
      throw error
    }
  })
}
