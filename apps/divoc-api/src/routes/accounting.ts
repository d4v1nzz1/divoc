import type { FastifyInstance } from 'fastify'
import {
  createAccountingEntrySchema,
  updateAccountingEntrySchema,
  accountingEntryFiltersSchema,
  accountingStatementFiltersSchema,
  accountingBalanceSheetFiltersSchema,
  settleTipSchema,
} from '@divoc/shared-types'
import { requireRole } from '../middleware/rbac'
import * as svc from '../services/accounting.service'
import { isStatusError } from '../lib/errors'

const opsAdmin = requireRole('admin', 'ops')

export async function accountingRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/accounting/tips/pending', { preHandler: opsAdmin }, async (_request, reply) => {
    return reply.send({ tips: await svc.listPendingTips() })
  })

  app.post('/api/accounting/tips/settlements', { preHandler: opsAdmin }, async (request, reply) => {
    const parsed = settleTipSchema.safeParse(request.body)
    if (!parsed.success) return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
    try {
      return reply.status(201).send({
        settlement: await svc.settleTip(parsed.data, request.user.sub, request.ip ?? null),
      })
    } catch (err) {
      if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
      throw err
    }
  })

  app.get(
    '/api/accounting/entries',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const parsed = accountingEntryFiltersSchema.safeParse(request.query)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid filters', details: parsed.error.flatten() })
      }

      const result = await svc.listAccountingEntries(parsed.data)
      return reply.send(result)
    },
  )

  app.post(
    '/api/accounting/entries',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const parsed = createAccountingEntrySchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
      }

      try {
        const entry = await svc.createAccountingEntry(parsed.data, request.user.sub, request.ip ?? null)
        return reply.status(201).send({ entry })
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
    },
  )

  app.patch(
    '/api/accounting/entries/:id',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      const parsed = updateAccountingEntrySchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
      }

      try {
        const entry = await svc.updateAccountingEntry(id, parsed.data, request.user.sub, request.ip ?? null)
        return reply.send({ entry })
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
    },
  )

  app.delete(
    '/api/accounting/entries/:id',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      try {
        await svc.deleteAccountingEntry(id, request.user.sub, request.ip ?? null)
        return reply.status(204).send()
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
    },
  )

  app.get(
    '/api/accounting/income-statement',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const parsed = accountingStatementFiltersSchema.safeParse(request.query)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid filters', details: parsed.error.flatten() })
      }

      const statement = await svc.getIncomeStatement(new Date(parsed.data.from), new Date(parsed.data.to))
      return reply.send(statement)
    },
  )

  app.get(
    '/api/accounting/balance-sheet',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const parsed = accountingBalanceSheetFiltersSchema.safeParse(request.query)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid filters', details: parsed.error.flatten() })
      }

      const asOf = parsed.data.asOf ? new Date(parsed.data.asOf) : new Date()
      const balanceSheet = await svc.getBalanceSheet(asOf)
      return reply.send(balanceSheet)
    },
  )

  app.get(
    '/api/accounting/cash-flow',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const parsed = accountingStatementFiltersSchema.safeParse(request.query)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid filters', details: parsed.error.flatten() })
      }

      const cashFlow = await svc.getCashFlowStatement(new Date(parsed.data.from), new Date(parsed.data.to))
      return reply.send(cashFlow)
    },
  )
}
