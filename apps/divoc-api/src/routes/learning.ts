import type { FastifyInstance } from 'fastify'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { requireRole } from '../middleware/rbac'

const manuals = new Set([
  'administracion-talento-y-permisos.v1.html',
  'reportes-y-control-administrativo.v1.html',
])

// Kept outside every public/static directory. JWT verification also checks
// current account activity and role through the application's trusted hook.
export async function learningRoutes(app: FastifyInstance): Promise<void> {
  app.get<{ Params: { filename: string } }>('/api/learning/manuals/:filename', {
    preHandler: requireRole('admin'),
    onRequest: async (_request, reply) => {
      reply.header('Cache-Control', 'private, no-store')
      reply.header('Vary', 'Authorization')
    },
  }, async (request, reply) => {
    if (!manuals.has(request.params.filename)) return reply.code(404).send({ error: 'Manual no disponible' })
    const html = await readFile(resolve(__dirname, '../../private/manuals', request.params.filename), 'utf8')
    return reply.type('text/html; charset=utf-8').send(html)
  })
}
