import { invoiceDocumentRoutes } from './invoice-documents'
import type { FastifyInstance } from 'fastify'
import {
  createInvoiceSchema,
  updateInvoiceSchema,
  invoiceFiltersSchema,
  createInvoiceReminderSchema,
  recordInvoicePaymentSchema,
  previewInvoicePaymentSchema,
  previewInvoiceReconciliationSchema,
  confirmInvoiceReconciliationSchema,
} from '@divoc/shared-types'
import { requireRole } from '../middleware/rbac'
import * as svc from '../services/invoices.service'
import { isStatusError } from '../lib/errors'
import { previewInvoicePaymentAllocation } from '../services/invoice-payment-allocation.service'
import { previewInvoiceReconciliation, confirmInvoiceReconciliation } from '../services/invoice-payment-reconciliation.service'
import { listInvoiceableAllocations, listSegmentBillingAvailability } from '../services/passenger-billing.service'

const opsAdmin = requireRole('admin', 'ops')

export async function invoiceRoutes(app: FastifyInstance): Promise<void> {
  await app.register(invoiceDocumentRoutes)
  app.post('/api/invoices/:id/payment-reconciliation/preview', { preHandler: opsAdmin }, async (request, reply) => {
    const parsed = previewInvoiceReconciliationSchema.safeParse(request.body)
    if (!parsed.success) return reply.status(400).send({ error: 'Revise los recibos y sus destinos.', details: parsed.error.flatten() })
    try { return await previewInvoiceReconciliation((request.params as { id: string }).id, parsed.data) }
    catch (error) { if (isStatusError(error)) return reply.status(error.statusCode).send({ error: error.message }); throw error }
  })
  app.post('/api/invoices/:id/payment-reconciliation', { preHandler: opsAdmin }, async (request, reply) => {
    const parsed = confirmInvoiceReconciliationSchema.safeParse(request.body)
    if (!parsed.success) return reply.status(400).send({ error: 'Revise la conciliación y escriba su motivo.', details: parsed.error.flatten() })
    try { return await confirmInvoiceReconciliation((request.params as { id: string }).id, parsed.data, request.user.sub, request.ip ?? null) }
    catch (error) { if (isStatusError(error)) return reply.status(error.statusCode).send({ error: error.message }); throw error }
  })
  app.post('/api/invoices/:id/payments/preview', { preHandler: opsAdmin }, async (request, reply) => {
    const parsed = previewInvoicePaymentSchema.safeParse(request.body)
    if (!parsed.success) return reply.status(400).send({ error: 'Revise el importe y reparto.', details: parsed.error.flatten() })
    try { return await previewInvoicePaymentAllocation((request.params as { id: string }).id, parsed.data) }
    catch (error) { if (isStatusError(error)) return reply.status(error.statusCode).send({ error: error.message }); throw error }
  })
  app.get(
    '/api/invoices',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const parsed = invoiceFiltersSchema.safeParse(request.query)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid filters', details: parsed.error.flatten() })
      }

      const result = await svc.listInvoices(parsed.data)
      return reply.send(result)
    },
  )

  app.get(
    '/api/invoices/uninvoiced-allocations',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const { clientId } = request.query as { clientId?: string }
      return reply.send({ allocations: await listInvoiceableAllocations(clientId) })
    },
  )

  app.get(
    '/api/invoices/segment-availability',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const { clientId } = request.query as { clientId?: string }
      return reply.send({ segments: await listSegmentBillingAvailability(clientId) })
    },
  )

  app.get(
    '/api/invoices/uninvoiced-services',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const { clientId } = request.query as { clientId?: string }
      if (!clientId) {
        return reply.status(400).send({ error: 'clientId is required' })
      }

      const services = await svc.listUninvoicedServices(clientId)
      return reply.send({ services })
    },
  )

  app.get(
    '/api/invoices/uninvoiced-notes',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const { clientId } = request.query as { clientId?: string }
      if (!clientId) return reply.status(400).send({ error: 'clientId is required' })
      return reply.send({ notes: await svc.listUninvoicedNotes(clientId) })
    },
  )

  app.post(
    '/api/invoices',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const parsed = createInvoiceSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
      }

      try {
        const invoice = await svc.createInvoice(parsed.data, request.user.sub, request.ip ?? null)
        return reply.status(201).send({ invoice })
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
    },
  )

  app.get(
    '/api/invoices/:id',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      try {
        const invoice = await svc.getInvoice(id)
        return reply.send({ invoice })
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
    },
  )

  app.patch(
    '/api/invoices/:id',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      const parsed = updateInvoiceSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
      }

      try {
        const invoice = await svc.updateInvoice(id, parsed.data, request.user.sub, request.ip ?? null)
        return reply.send({ invoice })
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
    },
  )

  app.post(
    '/api/invoices/:id/payments',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      const parsed = recordInvoicePaymentSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
      }
      try {
        const invoice = await svc.recordInvoicePayment(id, parsed.data, request.user.sub, request.ip ?? null)
        return reply.status(201).send({ invoice })
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
    },
  )

  app.post(
    '/api/invoices/:id/reminders',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      const parsed = createInvoiceReminderSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
      }

      try {
        const reminder = await svc.addInvoiceReminder(id, parsed.data, request.user.sub, request.ip ?? null)
        return reply.status(201).send({ reminder })
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
    },
  )
}
