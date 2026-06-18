import type { FastifyInstance } from 'fastify'
import {
  createPatrimonialRecordSchema,
  patrimonialRecordFiltersSchema,
  releasePatrimonialRecordSchema,
  updatePatrimonialRecordSchema,
} from '@divoc/shared-types'
import { requireRole } from '../middleware/rbac'
import * as svc from '../services/patrimonial-records.service'

const opsAdmin = requireRole('admin', 'ops')

export async function patrimonialRecordRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/patrimonial-records', { preHandler: opsAdmin }, async (request, reply) => {
    const parsed = patrimonialRecordFiltersSchema.safeParse(request.query)
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Invalid filters', details: parsed.error.flatten() })
    }
    return reply.send(await svc.listPatrimonialRecords(parsed.data))
  })

  app.post('/api/patrimonial-records', { preHandler: opsAdmin }, async (request, reply) => {
    const parsed = createPatrimonialRecordSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
    }
    try {
      const record = await svc.createPatrimonialRecord(
        parsed.data,
        request.user.sub,
        request.ip ?? null,
      )
      return reply.status(201).send({ record })
    } catch (error) {
      if (isStatusError(error)) return reply.status(error.statusCode).send({ error: error.message })
      throw error
    }
  })

  app.patch('/api/patrimonial-records/:id', { preHandler: opsAdmin }, async (request, reply) => {
    const parsed = updatePatrimonialRecordSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
    }
    try {
      const { id } = request.params as { id: string }
      const record = await svc.updatePatrimonialRecord(
        id,
        parsed.data,
        request.user.sub,
        request.ip ?? null,
      )
      return reply.send({ record })
    } catch (error) {
      if (isStatusError(error)) return reply.status(error.statusCode).send({ error: error.message })
      throw error
    }
  })

  app.post(
    '/api/patrimonial-records/:id/release',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const parsed = releasePatrimonialRecordSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
      }
      try {
        const { id } = request.params as { id: string }
        const record = await svc.releasePatrimonialRecord(
          id,
          parsed.data,
          request.user.sub,
          request.ip ?? null,
        )
        return reply.send({ record })
      } catch (error) {
        if (isStatusError(error)) return reply.status(error.statusCode).send({ error: error.message })
        throw error
      }
    },
  )
}

function isStatusError(error: unknown): error is Error & { statusCode: number } {
  return error instanceof Error && 'statusCode' in error
}
