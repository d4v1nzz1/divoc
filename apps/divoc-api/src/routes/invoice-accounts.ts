import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { invoiceAccountFiltersSchema, invoiceAccountCostFiltersSchema } from '@divoc/shared-types'
import { getInvoiceAccountCosts } from '../services/invoice-account-costs.service'
import { requireRole } from '../middleware/rbac'
import { getInvoiceAccount, getInvoiceAccountAccess, listInvoiceAccounts, listInvoiceAccountClients } from '../services/invoice-accounts.service'

export async function invoiceAccountRoutes(app: FastifyInstance): Promise<void> {
  const access = requireRole('admin', 'ops', 'coordinador')
  app.get('/api/invoice-accounts/:id/access', { preHandler: access }, async (request, reply) => {
    const params = z.object({ id: z.string().uuid() }).safeParse(request.params)
    if (!params.success) return reply.status(400).send({ error: 'Cuenta inválida' })
    return reply.send(await getInvoiceAccountAccess(params.data.id))
  })
  app.get('/api/invoice-accounts/:id/costs', { preHandler: access }, async (request, reply) => {
    const params = z.object({ id: z.string().uuid() }).safeParse(request.params)
    const filters = invoiceAccountCostFiltersSchema.safeParse(request.query)
    if (!params.success || !filters.success) return reply.status(400).send({ error: 'Consulta de costos inválida' })
    return reply.send(await getInvoiceAccountCosts(params.data.id, filters.data))
  })
  app.get('/api/invoice-accounts/clients', { preHandler: access }, async (_request, reply) => {
    return reply.send({ clients: await listInvoiceAccountClients() })
  })
  app.get('/api/invoice-accounts', { preHandler: access }, async (request, reply) => {
    const parsed = invoiceAccountFiltersSchema.safeParse(request.query)
    if (!parsed.success) return reply.status(400).send({ error: 'Filtros inválidos' })
    return reply.send(await listInvoiceAccounts(parsed.data))
  })
  app.get('/api/invoice-accounts/:id', { preHandler: access }, async (request, reply) => {
    const parsed = z.object({ id: z.string().uuid() }).safeParse(request.params)
    if (!parsed.success) return reply.status(400).send({ error: 'Cuenta inválida' })
    return reply.send(await getInvoiceAccount(parsed.data.id, request.user.role !== 'coordinador'))
  })
}
