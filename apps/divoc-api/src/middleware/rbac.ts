import type { FastifyRequest, FastifyReply, preHandlerHookHandler } from 'fastify'
import { canManageOperationalAssignments, type JwtPayload } from '@divoc/shared-types'

export function requireRole(...roles: JwtPayload['role'][]): preHandlerHookHandler {
  return async function (request: FastifyRequest, reply: FastifyReply) {
    try {
      await request.jwtVerify()
    } catch {
      return reply.status(401).send({ error: 'Unauthorized' })
    }
    if (!roles.includes(request.user.role)) {
      return reply.status(403).send({ error: 'Forbidden' })
    }
  }
}

export const requireAuth: preHandlerHookHandler = async (request, reply) => {
  try {
    await request.jwtVerify()
  } catch {
    return reply.status(401).send({ error: 'Unauthorized' })
  }
}

export const requireOperationalAssignmentManager: preHandlerHookHandler = async (request, reply) => {
  if (!canManageOperationalAssignments(request.user)) {
    return reply.status(403).send({ error: 'Forbidden' })
  }
}
