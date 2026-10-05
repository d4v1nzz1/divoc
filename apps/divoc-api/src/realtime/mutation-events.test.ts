import { describe, expect, it, vi } from 'vitest'
import type { FastifyRequest } from 'fastify'
vi.mock('@divoc/db', () => ({ prisma: { user: { findUnique: vi.fn() }, reservation: { findMany: vi.fn() }, invoice: { findUnique: vi.fn() }, paymentRequest: { findUnique: vi.fn() } } }))
vi.mock('./publisher', () => ({ publishRealtimeChange: vi.fn() }))
import { prisma } from '@divoc/db'
import { publishRealtimeChange } from './publisher'
import { describeMutationRoute, shouldPublishMutationRoute, publishSuccessfulMutation } from './mutation-events'

describe('realtime mutation route coverage', () => {
  it.each(['/api/invoices/:id/payments', '/api/payment-requests/:id/payments', '/api/payment-requests/:id/fiscal-documents'])('notifies the owning client for %s', async url => {
    vi.mocked(prisma.invoice.findUnique).mockResolvedValue({ clientId: 'client-1' } as never)
    vi.mocked(prisma.paymentRequest.findUnique).mockResolvedValue({ clientId: 'client-1', reservationId: 'reservation-1' } as never)
    await publishSuccessfulMutation({ method: 'POST', routeOptions: { url }, params: { id: 'document-1' }, body: {}, user: { sub: 'admin-1', role: 'admin' } } as unknown as FastifyRequest)
    expect(publishRealtimeChange).toHaveBeenLastCalledWith(expect.objectContaining({ audience: expect.objectContaining({ clientIds: ['client-1'] }) }))
  })
  it('refreshes the linked driver and their passengers without publishing account fields or photo bytes', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ driverId: 'driver-1' } as never)
    vi.mocked(prisma.reservation.findMany).mockResolvedValue([{ id: 'trip-1' }] as never)
    await publishSuccessfulMutation({
      method: 'PATCH', routeOptions: { url: '/api/internal-users/:id' }, params: { id: 'account-1' },
      body: { profilePhoto: 'private-photo-bytes' }, user: { sub: 'admin-1', role: 'admin' },
    } as unknown as FastifyRequest)
    expect(prisma.reservation.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ driverId: 'driver-1' }) }))
    expect(publishRealtimeChange).toHaveBeenCalledWith(expect.objectContaining({
      entity: 'driver', entityId: 'driver-1', topics: ['drivers', 'reservations', 'audit'],
      audience: { ops: true, reservationIds: ['trip-1'] },
    }))
    expect(JSON.stringify(vi.mocked(publishRealtimeChange).mock.calls)).not.toContain('private-photo-bytes')
    expect(JSON.stringify(vi.mocked(publishRealtimeChange).mock.calls)).not.toContain('account-1')
  })

  it.each([
    ['/api/reservations/:id/assign', 'reservation'],
    ['/api/client/me/booking', 'reservation'],
    ['/api/driver/me/trips/:id/status', 'reservation'],
    ['/api/itineraries/:id/passenger-manifest', 'itinerary'],
    ['/api/clients/:id', 'client'],
    ['/api/client/me/passengers/:id', 'passenger'],
    ['/api/drivers/:id', 'driver'],
    ['/api/internal-users/:id', 'driver'],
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
