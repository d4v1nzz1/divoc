import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { requireRole } from '../middleware/rbac'
import { isStatusError } from '../lib/errors'
import { listBackups, openBackup } from '../services/backups.service'
import { recordExport } from '../services/exports.service'

export async function backupRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/backups', { preHandler: requireRole('admin') }, async () => ({
    data: await listBackups(),
  }))

  app.get('/api/backups/:filename/download', { preHandler: requireRole('admin') }, async (request, reply) => {
    const parsed = z.object({ filename: z.string().max(80) }).safeParse(request.params)
    if (!parsed.success) return reply.status(400).send({ error: 'Invalid backup name' })
    try {
      const backup = await openBackup(parsed.data.filename)
      await recordExport(request.user.sub, request.ip ?? null, 'database_backup', 'sql.gz', { filename: parsed.data.filename }, 1)
      return reply
        .header('Content-Type', 'application/gzip')
        .header('Content-Disposition', `attachment; filename="${backup.metadata.filename}"`)
        .header('Content-Length', String(backup.metadata.size))
        .send(backup.stream)
    } catch (error) {
      if (isStatusError(error)) return reply.status(error.statusCode).send({ error: error.message })
      throw error
    }
  })
}
