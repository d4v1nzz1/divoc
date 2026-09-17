import type { FastifyInstance } from 'fastify'
import {
  overrideAdvanceRequirementSchema,
  recordAdvancePaymentSchema,
  registerPaymentRequestFiscalDocumentSchema,
  updatePaymentRequestSchema,
} from '@divoc/shared-types'
import { requireRole } from '../middleware/rbac'
import { isStatusError } from '../lib/errors'
import * as svc from '../services/advance-payments.service'

const opsAdmin = requireRole('admin', 'ops', 'coordinador')

export async function paymentRequestRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/reservations/:id/payment-request', { preHandler: opsAdmin }, async (request, reply) => {
    const { id } = request.params as { id: string }
    return reply.send({ paymentRequest: await svc.getPaymentRequestForReservation(id) })
  })

  app.post('/api/reservations/:id/payment-request', { preHandler: opsAdmin }, async (request, reply) => {
    const { id } = request.params as { id: string }
    try {
      const paymentRequest = await svc.syncPaymentRequestForReservation(id, request.user.sub, request.ip ?? null)
      return reply.status(paymentRequest ? 201 : 200).send({ paymentRequest })
    } catch (error) {
      if (isStatusError(error)) return reply.status(error.statusCode).send({ error: error.message })
      throw error
    }
  })

  app.patch('/api/payment-requests/:id', { preHandler: opsAdmin }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const parsed = updatePaymentRequestSchema.safeParse(request.body)
    if (!parsed.success) return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
    try {
      return reply.send({ paymentRequest: await svc.updatePaymentRequest(id, parsed.data, request.user.sub, request.ip ?? null) })
    } catch (error) {
      if (isStatusError(error)) return reply.status(error.statusCode).send({ error: error.message })
      throw error
    }
  })

  app.post('/api/payment-requests/:id/payments', { preHandler: opsAdmin }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const parsed = recordAdvancePaymentSchema.safeParse(request.body)
    if (!parsed.success) return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
    try {
      return reply.status(201).send({ paymentRequest: await svc.recordAdvancePayment(id, parsed.data, request.user.sub, request.ip ?? null) })
    } catch (error) {
      if (isStatusError(error)) return reply.status(error.statusCode).send({ error: error.message })
      throw error
    }
  })

  app.post('/api/payment-requests/:id/fiscal-documents', { preHandler: opsAdmin }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const parsed = registerPaymentRequestFiscalDocumentSchema.safeParse(request.body)
    if (!parsed.success) return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
    try {
      return reply.status(201).send({ paymentRequest: await svc.registerPaymentRequestFiscalDocument(id, parsed.data, request.user.sub, request.ip ?? null) })
    } catch (error) {
      if (isStatusError(error)) return reply.status(error.statusCode).send({ error: error.message })
      throw error
    }
  })

  app.post('/api/reservations/:id/payment-request/override', { preHandler: opsAdmin }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const parsed = overrideAdvanceRequirementSchema.safeParse(request.body)
    if (!parsed.success) return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
    try {
      return reply.send({ override: await svc.overrideAdvanceRequirement(id, parsed.data.reason, request.user.sub, request.ip ?? null) })
    } catch (error) {
      if (isStatusError(error)) return reply.status(error.statusCode).send({ error: error.message })
      throw error
    }
  })
}
