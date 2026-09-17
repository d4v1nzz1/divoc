import type { FastifyInstance } from 'fastify'
import { createOperationalNoteSchema } from '@divoc/shared-types'
import { requireRole } from '../middleware/rbac'
import * as svc from '../services/operational-notes.service'
import { isStatusError } from '../lib/errors'

const opsAdmin = requireRole('admin', 'ops', 'coordinador')

export async function operationalNoteRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/api/operational-notes',
    { preHandler: opsAdmin },
    async (_request, reply) => {
      const notes = await svc.listOpenOperationalNotes()
      return reply.send({ data: notes })
    },
  )

  app.post(
    '/api/operational-notes',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const parsed = createOperationalNoteSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
      }
      const note = await svc.createOperationalNote(parsed.data, request.user.sub)
      return reply.status(201).send({ note })
    },
  )

  app.patch(
    '/api/operational-notes/:id/resolve',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      try {
        const note = await svc.resolveOperationalNote(id, request.user.sub)
        return reply.send({ note })
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
    },
  )
}
