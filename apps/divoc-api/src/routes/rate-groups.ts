import type { FastifyInstance } from 'fastify'
import { createCorporateRateGroupSchema, setTariffRateSchema, updateTariffRateSchema } from '@divoc/shared-types'
import { requireRole } from '../middleware/rbac'
import * as svc from '../services/rate-groups.service'
import { isStatusError } from '../lib/errors'

const opsAdmin = requireRole('admin', 'ops', 'coordinador')
const adminOnly = requireRole('admin')

export async function rateGroupRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/api/rate-groups/standard/recalculation-preview',
    { preHandler: adminOnly },
    async (_request, reply) => {
      try {
        return reply.send({ cells: await svc.previewStandardTariff() })
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
    },
  )

  app.post(
    '/api/rate-groups/standard/recalculate',
    { preHandler: adminOnly },
    async (request, reply) => {
      try {
        return reply.send(await svc.recalculateStandardTariff(request.user.sub, request.ip ?? null))
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
    },
  )

  app.get(
    '/api/rate-groups',
    { preHandler: opsAdmin },
    async (_request, reply) => {
      const groups = await svc.listRateGroups()
      return reply.send({ data: groups })
    },
  )

  app.post(
    '/api/rate-groups',
    { preHandler: adminOnly },
    async (request, reply) => {
      const parsed = createCorporateRateGroupSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Revisa los datos del tarifario', details: parsed.error.flatten() })
      }

      try {
        const group = await svc.createCorporateRateGroup(parsed.data, request.user.sub, request.ip ?? null)
        return reply.status(201).send({ group })
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
    },
  )

  app.get(
    '/api/rate-groups/:id',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      try {
        const group = await svc.getRateGroup(id)
        return reply.send({ group })
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
    },
  )

  app.put(
    '/api/rate-groups/:id/rates',
    { preHandler: adminOnly },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      const parsed = setTariffRateSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Revisa los datos de la tarifa', details: parsed.error.flatten() })
      }

      try {
        const rate = await svc.setTariffRate(id, parsed.data, request.user.sub, request.ip ?? null)
        return reply.send({ rate })
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
    },
  )

  app.patch(
    '/api/tariff-rates/:id',
    { preHandler: adminOnly },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      const parsed = updateTariffRateSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
      }

      try {
        const rate = await svc.updateTariffRate(id, parsed.data, request.user.sub, request.ip ?? null)
        return reply.send({ rate })
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
    },
  )
}
