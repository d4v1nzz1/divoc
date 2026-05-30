import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { prisma } from '@divoc/db'

const contactSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email(),
  message: z.string().min(10).max(2000),
}).strict()

export async function contactRoutes(app: FastifyInstance): Promise<void> {
  app.post(
    '/api/public/contact',
    {
      config: {
        rateLimit: { max: 5, timeWindow: 15 * 60 * 1000 },
      },
    },
    async (request, reply) => {
      const parsed = contactSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
      }

      const { name, email, message } = parsed.data

      await prisma.auditLog.create({
        data: {
          action: 'ACCESS',
          resource: 'contact_form',
          payload: { name, email, preview: message.slice(0, 100) },
          ip: request.ip ?? undefined,
          userAgent: request.headers['user-agent'] ?? undefined,
        },
      })

      return reply.status(200).send({ message: 'ok' })
    },
  )
}
