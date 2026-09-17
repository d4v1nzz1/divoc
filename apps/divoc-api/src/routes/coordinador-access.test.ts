import Fastify from 'fastify'
import jwt from '@fastify/jwt'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { reservationRoutes } from './reservations'
import { reservationRequestRoutes } from './reservation-requests'
import { vehicleRoutes } from './vehicles'
import { driverRoutes } from './drivers'
import { clientRoutes } from './clients'
import { dashboardRoutes } from './dashboard'
import { dashboardTodayRoutes } from './dashboard-today'
import { passengerRoutes } from './passengers'
import { patrimonialRecordRoutes } from './patrimonial-records'
import { operationalNoteRoutes } from './operational-notes'
import { invoiceRoutes } from './invoices'
import { accountingRoutes } from './accounting'
import { reportRoutes } from './reports'
import { auditLogRoutes } from './audit-logs'
import { internalUserRoutes } from './internal-users'
import { exportRoutes } from './exports'

// Exercise the real route authorization with signed JWTs. Substitute only the
// business handlers so this permission matrix cannot read or mutate a database.
const app = Fastify()
let token: string
beforeAll(async () => {
  await app.register(jwt, { secret: 'coordinador-access-test-secret-32-characters' })
  app.addHook('onRoute', route => { route.handler = async () => ({ authorized: true }) })
  for (const routes of [reservationRoutes, reservationRequestRoutes, vehicleRoutes,
    driverRoutes, clientRoutes, dashboardRoutes, dashboardTodayRoutes, passengerRoutes,
    patrimonialRecordRoutes, operationalNoteRoutes, invoiceRoutes, accountingRoutes,
    reportRoutes, auditLogRoutes, internalUserRoutes, exportRoutes]) {
    await app.register(routes)
  }
  await app.ready()
  token = app.jwt.sign({ sub: 'coordinator-test', email: 'shift@example.com', role: 'coordinador' })
})
afterAll(() => app.close())

describe('coordinador API access', () => {
  it.each([
    '/api/internal-users', '/api/audit-logs', '/api/reports/trips',
    '/api/reports/revenue', '/api/accounting/entries', '/api/invoices',
    '/api/exports/catalog', '/api/exports/invoices?format=pdf',
    '/api/exports/trips?format=xlsx',
  ])('denies restricted module %s', async url => {
    const response = await app.inject({ url, headers: { authorization: `Bearer ${token}` } })
    expect(response.statusCode).toBe(403)
  })

  it.each([
    '/api/reservations', '/api/reservation-requests', '/api/vehicles', '/api/drivers',
    '/api/clients', '/api/passengers', '/api/dashboard/kpis', '/api/dashboard/today',
    '/api/patrimonial-records', '/api/operational-notes',
    '/api/exports/reservation-log/reservation-1?format=pdf',
    '/api/exports/itinerary-log/itinerary-1?format=pdf',
    '/api/exports/service-note/note-1?format=pdf',
  ])('allows operational module %s', async url => {
    const response = await app.inject({ url, headers: { authorization: `Bearer ${token}` } })
    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ authorized: true })
  })

  it.each([
    ['POST', '/api/reservations/reservation-1/assign'],
    ['PATCH', '/api/reservations/reservation-1/operational-status'],
  ] as const)('allows %s %s', async (method, url) => {
    const response = await app.inject({ method, url, headers: { authorization: `Bearer ${token}` } })
    expect(response.statusCode).toBe(200)
  })

  it('still requires authentication', async () => {
    expect((await app.inject('/api/reservations')).statusCode).toBe(401)
  })
})
