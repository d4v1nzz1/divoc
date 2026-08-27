import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'
import { loginSchema } from '@divoc/shared-types'
import * as authService from '../services/auth.service'
import { isStatusError } from '../lib/errors'
import { reservationsTeamEmail } from '../services/microsoft-graph-email.service'

const COOKIE_NAME = 'rt'
const COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: 'lax' as const,
  path: '/',
  secure: process.env.NODE_ENV === 'production',
  maxAge: 7 * 24 * 60 * 60, // seconds
}

async function authenticate(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  try {
    await request.jwtVerify()
  } catch {
    return reply.status(401).send({ error: 'Unauthorized' })
  }
}

function withOpsCapabilities<T extends { email: string; role: string }>(user: T) {
  return {
    ...user,
    capabilities: {
      canAcceptQuotesManually: user.role === 'admin'
        || user.email.toLowerCase() === reservationsTeamEmail(),
    },
  }
}

export async function authRoutes(app: FastifyInstance): Promise<void> {
  app.post(
    '/api/auth/login',
    {
      config: {
        rateLimit: { max: 10, timeWindow: 60_000 },
      },
    },
    async (request, reply) => {
      const parsed = loginSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
      }

      const ip = request.ip ?? null
      const ua = request.headers['user-agent'] ?? null

      try {
        const result = await authService.login(parsed.data.email, parsed.data.password, ip, ua)
        const accessToken = app.jwt.sign(result.jwtPayload)

        reply.setCookie(COOKIE_NAME, result.rawRefreshToken, COOKIE_OPTIONS)
        return reply.send({ accessToken, user: withOpsCapabilities(result.user) })
      } catch (err) {
        if (err instanceof authService.LoginError) {
          return reply.status(401).send({ error: 'Invalid credentials' })
        }
        if (isStatusError(err) && err.statusCode === 403) {
          return reply.status(403).send({ error: 'Account disabled' })
        }
        throw err
      }
    },
  )

  app.post('/api/auth/refresh', async (request, reply) => {
    const rawToken = request.cookies[COOKIE_NAME]
    if (!rawToken) {
      return reply.status(401).send({ error: 'No refresh token' })
    }

    try {
      const result = await authService.refresh(rawToken)
      const accessToken = app.jwt.sign(result.jwtPayload)

      reply.setCookie(COOKIE_NAME, result.rawRefreshToken, COOKIE_OPTIONS)
      return reply.send({ accessToken })
    } catch {
      reply.clearCookie(COOKIE_NAME, { path: '/' })
      return reply.status(401).send({ error: 'Invalid refresh token' })
    }
  })

  app.post(
    '/api/auth/logout',
    { preHandler: authenticate },
    async (request, reply) => {
      const rawToken = request.cookies[COOKIE_NAME]
      const userId = request.user.sub
      const ip = request.ip ?? null

      if (rawToken) {
        await authService.logout(rawToken, userId, ip)
      }

      reply.clearCookie(COOKIE_NAME, { path: '/' })
      return reply.send({ ok: true })
    },
  )

  app.get(
    '/api/auth/me',
    { preHandler: authenticate },
    async (request, reply) => {
      try {
        const user = await authService.getMe(request.user.sub)
        return reply.send({ user: withOpsCapabilities(user) })
      } catch {
        return reply.status(401).send({ error: 'Unauthorized' })
      }
    },
  )
}
