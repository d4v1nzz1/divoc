import { quotationRoutes } from './routes/quotations'
import { invoiceAccountRoutes } from './routes/invoice-accounts'
import { regularizationRoutes } from './routes/regularization'
import { installConsolidationGuard } from './middleware/consolidation-guard'
import { consolidationRoutes } from './routes/consolidations'
import './types'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'
import cookie from '@fastify/cookie'
import jwt from '@fastify/jwt'
import cors from '@fastify/cors'
import helmet from '@fastify/helmet'
import rateLimit from '@fastify/rate-limit'
import swagger from '@fastify/swagger'
import swaggerUi from '@fastify/swagger-ui'
import { prisma } from '@divoc/db'
import { hasCurrentAccountAccess } from './lib/account-access'
import { authRoutes } from './routes/auth'
import { reservationRoutes } from './routes/reservations'
import { historicalServiceRoutes } from './routes/historical-services'
import { vehicleRoutes } from './routes/vehicles'
import { publicFleetRoutes } from './routes/public-fleet'
import { publicAnalyticsRoutes } from './routes/public-analytics'
import { driverRoutes } from './routes/drivers'
import { clientRoutes } from './routes/clients'
import { dashboardRoutes } from './routes/dashboard'
import { serviceCatalogRoutes } from './routes/service-catalog'
import { auditLogRoutes } from './routes/audit-logs'
import { contactRoutes } from './routes/contact'
import { driverPortalRoutes } from './routes/driver-portal'
import { clientPortalRoutes } from './routes/client-portal'
import { reportRoutes } from './routes/reports'
import { passengerPortalRoutes } from './routes/passenger-portal'
import { geocodingRoutes } from './routes/geocoding'
import { patrimonialRecordRoutes } from './routes/patrimonial-records'
import { passengerRoutes } from './routes/passengers'
import { vehicleExpenseRoutes } from './routes/vehicle-expenses'
import { rateGroupRoutes } from './routes/rate-groups'
import { operationalNoteRoutes } from './routes/operational-notes'
import { dashboardTodayRoutes } from './routes/dashboard-today'
import { invoiceRoutes } from './routes/invoices'
import { paymentRequestRoutes } from './routes/payment-requests'
import { fuelLogRoutes } from './routes/fuel-logs'
import { fleetPerformanceRoutes } from './routes/fleet-performance'
import { accountingRoutes } from './routes/accounting'
import { searchRoutes } from './routes/search'
import { exportRoutes } from './routes/exports'
import { backupRoutes } from './routes/backups'
import { notificationRoutes } from './routes/notifications'
import { routeMonitoringRoutes } from './routes/route-monitoring'
import { internalUserRoutes } from './routes/internal-users'
import { learningRoutes } from './routes/learning'
import { reservationRequestRoutes } from './routes/reservation-requests'
import { quoteTermsRoutes } from './routes/quote-terms'
import { isStatusError } from './lib/errors'
import { publishSuccessfulMutation } from './realtime/mutation-events'

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    // The API is never published directly; Caddy is the only ingress.
    // Trusting it lets rate limiting and audit logs use the forwarded client IP.
    trustProxy: process.env.TRUST_PROXY === 'true',
    logger: {
      level: process.env.LOG_LEVEL ?? 'info',
      ...(process.env.NODE_ENV === 'development'
        ? {
            transport: {
              target: 'pino-pretty',
              options: { colorize: true, translateTime: 'HH:MM:ss Z', ignore: 'pid,hostname' },
            },
          }
        : {}),
    },
  })

  // OpenAPI / Swagger — dev only
  if (process.env.NODE_ENV !== 'production') {
    await app.register(swagger, {
      openapi: {
        info: {
          title: 'DIVOC API',
          description: 'Ecosistema operativo DIVOC — API interna',
          version: '1.0.0',
        },
        components: {
          securitySchemes: {
            bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
          },
        },
      },
    })
    await app.register(swaggerUi, {
      routePrefix: '/api/docs',
      uiConfig: { docExpansion: 'list', deepLinking: true },
    })
  }

  // Security headers
  await app.register(helmet, { global: true })

  // CORS — origins from env
  const corsOrigins = (process.env.CORS_ORIGINS ?? '').split(',').filter(Boolean)
  await app.register(cors, {
    origin: corsOrigins,
    credentials: true,
  })

  // Global rate limit (per route overrides allowed via config.rateLimit)
  await app.register(rateLimit, {
    max: Number(process.env.RATE_LIMIT_MAX ?? 100),
    timeWindow: Number(process.env.RATE_LIMIT_WINDOW ?? 60_000),
  })

  // Cookies (required before JWT cookie helpers and auth routes)
  await app.register(cookie)

  // JWT
  await app.register(jwt, {
    secret: process.env.JWT_SECRET!,
    sign: { expiresIn: process.env.JWT_ACCESS_EXPIRY ?? '15m' },
    trusted: async (_request, decodedToken) => hasCurrentAccountAccess(decodedToken),
  })

  // Safety net for routes that don't wrap their service calls in try/catch —
  // Fastify's own default handler would otherwise reply with the HTTP status
  // phrase (e.g. "Conflict") instead of the actual error message.
  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof Error && error.message.includes('CONSOLIDATION_LOCKED')) return reply.status(409).send({ error: 'Este registro pertenece a una consolidación autorizada. Gestione los cambios desde Consolidar traslados.' })
    if (error instanceof Error && error.message.includes('REGULARIZATION_LOCKED')) return reply.status(409).send({ error: 'El servicio fue regularizado. Sus datos históricos están protegidos; recargue la reservación.' })
    if ((error as { code?: string }).code === 'P2034') return reply.status(409).send({ error: 'Otra operación modificó el servicio. Recargue y vuelva a intentar.' })
    if (isStatusError(error)) {
      return reply.status(error.statusCode).send({ error: error.message })
    }
    app.log.error(error)
    return reply.status(500).send({ error: 'Internal server error' })
  })

  app.addHook('onResponse', async (request, reply) => {
    if (reply.statusCode < 200 || reply.statusCode >= 400) return
    try {
      await publishSuccessfulMutation(request)
    } catch (error) {
      // Realtime is a cache-invalidation optimization. A publication failure
      // must never turn an already committed business mutation into an error.
      request.log.error({ err: error, route: request.routeOptions.url }, 'realtime publication failed')
    }
  })

  installConsolidationGuard(app)

  // ---- Routes ----

  app.get('/api/public/health', async (_req, reply) => {
    try {
      await prisma.$queryRaw`SELECT 1`
      return reply.send({
        status: 'ok',
        service: 'divoc-api',
        db: 'ok',
        timestamp: new Date().toISOString(),
      })
    } catch {
      return reply.status(503).send({
        status: 'degraded',
        service: 'divoc-api',
        db: 'unavailable',
        timestamp: new Date().toISOString(),
      })
    }
  })

  await app.register(authRoutes)
  await app.register(reservationRoutes)
  await app.register(invoiceAccountRoutes)
  await app.register(consolidationRoutes)
  await app.register(historicalServiceRoutes)
  await app.register(regularizationRoutes)
  await app.register(quotationRoutes)
  await app.register(reservationRequestRoutes)
  await app.register(quoteTermsRoutes)
  await app.register(vehicleRoutes)
  await app.register(publicFleetRoutes)
  await app.register(publicAnalyticsRoutes)
  await app.register(driverRoutes)
  await app.register(clientRoutes)
  await app.register(dashboardRoutes)
  await app.register(serviceCatalogRoutes)
  await app.register(auditLogRoutes)
  await app.register(contactRoutes)
  await app.register(driverPortalRoutes)
  await app.register(clientPortalRoutes)
  await app.register(reportRoutes)
  await app.register(passengerPortalRoutes)
  await app.register(geocodingRoutes)
  await app.register(patrimonialRecordRoutes)
  await app.register(passengerRoutes)
  await app.register(vehicleExpenseRoutes)
  await app.register(rateGroupRoutes)
  await app.register(operationalNoteRoutes)
  await app.register(dashboardTodayRoutes)
  await app.register(invoiceRoutes)
  await app.register(paymentRequestRoutes)
  await app.register(fuelLogRoutes)
  await app.register(fleetPerformanceRoutes)
  await app.register(accountingRoutes)
  await app.register(searchRoutes)
  await app.register(exportRoutes)
  await app.register(backupRoutes)
  await app.register(notificationRoutes)
  await app.register(routeMonitoringRoutes)
  await app.register(internalUserRoutes)
  await app.register(learningRoutes)

  return app
}
