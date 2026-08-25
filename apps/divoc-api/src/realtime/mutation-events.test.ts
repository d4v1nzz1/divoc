import { describe, expect, it } from 'vitest'
import { describeMutationRoute, shouldPublishMutationRoute } from './mutation-events'

describe('realtime mutation route coverage', () => {
  it.each([
    ['/api/reservations/:id/assign', 'reservation'],
    ['/api/client/me/booking', 'reservation'],
    ['/api/driver/me/trips/:id/status', 'reservation'],
    ['/api/itineraries/:id/passenger-manifest', 'itinerary'],
    ['/api/clients/:id', 'client'],
    ['/api/client/me/passengers/:id', 'passenger'],
    ['/api/drivers/:id', 'driver'],
    ['/api/vehicles/:id', 'vehicle'],
    ['/api/patrimonial-records/:id/release', 'patrimonial-record'],
    ['/api/vehicle-expenses/:id', 'vehicle-expense'],
    ['/api/fuel-logs/:id', 'fuel-log'],
    ['/api/rate-groups/:id/rates/:rateId', 'rate-group'],
    ['/api/invoices/:id', 'invoice'],
    ['/api/reservations/:id/mark-collected', 'payment'],
    ['/api/accounting/entries/:id', 'accounting-entry'],
    ['/api/service-quotes/:id/send-email', 'service-quote'],
    ['/api/service-notes/:id/cancel', 'service-note'],
    ['/api/notifications/:id/resolve', 'notification'],
    ['/api/operational-notes/:id', 'operational-note'],
  ] as const)('maps %s to %s', (route, entity) => {
    expect(describeMutationRoute(route)?.entity).toBe(entity)
  })

  it.each(['/api/auth/login', '/api/backups/restore', '/api/public/contact']) (
    'does not classify non-domain mutation %s',
    route => expect(describeMutationRoute(route)).toBeNull(),
  )

  it.each([
    '/api/driver/me/location',
    '/api/itineraries/:id/quotes/preview',
    '/api/merges/preview',
    '/api/service-quotes/:id/send-email',
    '/api/public/reservation-requests',
    '/api/public/reservations',
  ])('does not publish noisy or read-only POST route %s', route => {
    expect(shouldPublishMutationRoute(route)).toBe(false)
  })
})
