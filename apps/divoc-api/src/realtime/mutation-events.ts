import type { FastifyRequest } from 'fastify'
import { prisma } from '@divoc/db'
import type {
  RealtimeEntity,
  RealtimeOperation,
  RealtimeTopic,
} from '@divoc/shared-types'
import { publishRealtimeChange, type RealtimeAudience } from './publisher'

type MutationDescriptor = {
  entity: RealtimeEntity
  topics: RealtimeTopic[]
}

const ROUTE_DOMAINS: Array<[RegExp, MutationDescriptor]> = [
  [/\/regularization(?:\/|$)/, { entity: 'reservation', topics: ['reservations','itineraries','drivers','vehicles','dashboard','invoices','payments','accounting','clients'] }],
  [/\/consolidations?\b/, { entity: 'reservation', topics: ['reservations', 'itineraries', 'drivers', 'vehicles', 'dashboard', 'invoices', 'payments'] }],
  [/\/change-request\b/, { entity: 'notification', topics: ['notifications'] }],
  [/\/notifications?\b/, { entity: 'notification', topics: ['notifications'] }],
  [/\/operational-notes?\b/, { entity: 'operational-note', topics: ['operational-notes', 'reservations'] }],
  [/\/service-quotes?\b|\/quotes?\b|\/quotations?\b/, { entity: 'service-quote', topics: ['quotes', 'itineraries', 'reservations', 'dashboard'] }],
  [/\/service-notes?\b|\/notes?\b/, { entity: 'service-note', topics: ['service-notes', 'itineraries', 'invoices', 'dashboard'] }],
  [/\/payments?\b|mark-collected|collect-payment/, { entity: 'payment', topics: ['payments', 'invoices', 'clients', 'accounting', 'dashboard'] }],
  [/\/itineraries?\b|\/merges?\b/, { entity: 'itinerary', topics: ['itineraries', 'reservations', 'quotes', 'service-notes', 'dashboard'] }],
  [/\/reservations?\b|\/trips?\b|\/booking\b/, { entity: 'reservation', topics: ['reservations', 'itineraries', 'quotes', 'drivers', 'vehicles', 'dashboard'] }],
  [/\/passengers?\b/, { entity: 'passenger', topics: ['passengers', 'reservations'] }],
  [/\/clients?\b/, { entity: 'client', topics: ['clients', 'invoices', 'dashboard'] }],
  [/\/drivers?\b/, { entity: 'driver', topics: ['drivers', 'reservations', 'dashboard'] }],
  [/\/internal-users\b/, { entity: 'driver', topics: ['drivers', 'reservations'] }],
  [/\/patrimonial-records?\b/, { entity: 'patrimonial-record', topics: ['patrimonial', 'vehicles', 'drivers', 'reservations', 'dashboard'] }],
  [/\/vehicle-expenses?\b/, { entity: 'vehicle-expense', topics: ['vehicle-expenses', 'vehicles', 'accounting', 'dashboard'] }],
  [/\/performance\b/, { entity: 'fuel-log', topics: ['fuel-logs', 'vehicles', 'accounting', 'dashboard'] }],
  [/\/vehicles?\b/, { entity: 'vehicle', topics: ['vehicles', 'reservations', 'dashboard'] }],
  [/\/rate-groups?\b|\/tariffs?\b/, { entity: 'rate-group', topics: ['rates', 'quotes'] }],
  [/\/invoices?\b/, { entity: 'invoice', topics: ['invoices', 'payments', 'clients', 'accounting', 'dashboard'] }],
  [/\/accounting\b|\/tips?\b/, { entity: 'accounting-entry', topics: ['accounting', 'payments', 'dashboard'] }],
  [/\/fuel-logs?\b/, { entity: 'fuel-log', topics: ['fuel-logs', 'vehicles', 'accounting', 'dashboard'] }],
]

export function describeMutationRoute(url: string): MutationDescriptor | null {
  return ROUTE_DOMAINS.find(([pattern]) => pattern.test(url))?.[1] ?? null
}

export function shouldPublishMutationRoute(url: string): boolean {
  if (url.endsWith('/calculate')) return false
  if (url.startsWith('/api/auth/') || url.startsWith('/api/backups')) return false
  if (url.startsWith('/api/public/reservation')) return false
  if (url.includes('/preview') || url.includes('/send-email') || url === '/api/driver/me/location') return false
  return describeMutationRoute(url) !== null
}

function operationFor(method: string, hasEntityId: boolean): RealtimeOperation {
  if (method === 'DELETE') return 'deleted'
  if (method === 'POST' && !hasEntityId) return 'created'
  return 'updated'
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? value as Record<string, unknown> : {}
}

async function addScopedAudiences(
  request: FastifyRequest,
  entity: RealtimeEntity,
  entityId: string,
  audience: RealtimeAudience,
  body: Record<string, unknown>,
  url: string,
): Promise<void> {
  let user: { sub: string; role: string } | undefined
  try { user = request.user as { sub: string; role: string } } catch { /* public request */ }

  if (user?.role === 'client') {
    const owner = await prisma.user.findUnique({ where: { id: user.sub }, select: { clientId: true } })
    if (owner?.clientId) audience.clientIds = [owner.clientId]
  }
  if (user?.role === 'driver') audience.driverUserIds = [user.sub]
  if (typeof body.clientId === 'string') {
    audience.clientIds = [...(audience.clientIds ?? []), body.clientId]
  }

  if (entity === 'reservation' && entityId !== 'collection') {
    const reservation = await prisma.reservation.findUnique({
      where: { id: entityId },
      select: { id: true, clientId: true, driver: { select: { userAccount: { select: { id: true } } } } },
    })
    if (reservation?.clientId) audience.clientIds = [...(audience.clientIds ?? []), reservation.clientId]
    if (reservation?.driver?.userAccount?.id) {
      audience.driverUserIds = [...(audience.driverUserIds ?? []), reservation.driver.userAccount.id]
    }
    if (reservation) audience.reservationIds = [reservation.id]
  }
  if (entity === 'driver' && url.includes('/internal-users') && entityId !== 'collection') {
    const reservations = await prisma.reservation.findMany({
      where: {
        driverId: entityId,
        passengerToken: { not: null },
        OR: [{ passengerTokenExpiresAt: null }, { passengerTokenExpiresAt: { gt: new Date() } }],
      },
      select: { id: true },
    })
    audience.reservationIds = reservations.map(reservation => reservation.id)
  }
  if (entity === 'invoice' && entityId !== 'collection') {
    const invoice = await prisma.invoice.findUnique({ where: { id: entityId }, select: { clientId: true } })
    if (invoice?.clientId) audience.clientIds = [...(audience.clientIds ?? []), invoice.clientId]
  }
  if (entity === 'client' && entityId !== 'collection') {
    audience.clientIds = [...(audience.clientIds ?? []), entityId]
  }
  if (entity === 'passenger' && entityId !== 'collection') {
    const passenger = await prisma.passenger.findUnique({ where: { id: entityId }, select: { clientId: true } })
    if (passenger?.clientId) audience.clientIds = [...(audience.clientIds ?? []), passenger.clientId]
  }
  if (entity === 'itinerary' && entityId !== 'collection') {
    const itinerary = await prisma.itinerary.findUnique({
      where: { id: entityId },
      select: {
        reservations: {
          select: { id: true, clientId: true, driver: { select: { userAccount: { select: { id: true } } } } },
        },
      },
    })
    for (const reservation of itinerary?.reservations ?? []) {
      if (reservation.clientId) audience.clientIds = [...(audience.clientIds ?? []), reservation.clientId]
      if (reservation.driver?.userAccount?.id) {
        audience.driverUserIds = [...(audience.driverUserIds ?? []), reservation.driver.userAccount.id]
      }
      audience.reservationIds = [...(audience.reservationIds ?? []), reservation.id]
    }
  }
  if ((entity === 'service-quote' || entity === 'service-note') && entityId !== 'collection') {
    if (url.includes('/itineraries/')) {
      const itinerary = await prisma.itinerary.findUnique({
        where: { id: entityId },
        select: { reservations: { select: { clientId: true } } },
      })
      for (const reservation of itinerary?.reservations ?? []) {
        if (reservation.clientId) audience.clientIds = [...(audience.clientIds ?? []), reservation.clientId]
      }
    } else {
      const document = entity === 'service-quote'
        ? await prisma.serviceQuote.findUnique({ where: { id: entityId }, select: { clientId: true } })
        : await prisma.serviceNote.findUnique({ where: { id: entityId }, select: { clientId: true } })
      if (document?.clientId) audience.clientIds = [...(audience.clientIds ?? []), document.clientId]
    }
  }
  if (entity === 'payment' && entityId !== 'collection') {
    if (url.includes('/reservations/') || url.includes('/trips/')) {
      const reservation = await prisma.reservation.findUnique({
        where: { id: entityId },
        select: { id: true, clientId: true },
      })
      if (reservation?.clientId) audience.clientIds = [...(audience.clientIds ?? []), reservation.clientId]
      if (reservation) audience.reservationIds = [reservation.id]
    } else if (url.includes('/invoices/')) {
      const invoice = await prisma.invoice.findUnique({ where: { id: entityId }, select: { clientId: true } })
      if (invoice?.clientId) audience.clientIds = [...(audience.clientIds ?? []), invoice.clientId]
    } else if (url.includes('/payment-requests/')) {
      const paymentRequest = await prisma.paymentRequest.findUnique({ where: { id: entityId }, select: { clientId: true, reservationId: true } })
      if (paymentRequest?.clientId) audience.clientIds = [...(audience.clientIds ?? []), paymentRequest.clientId]
      if (paymentRequest?.reservationId) audience.reservationIds = [paymentRequest.reservationId]
    } else {
      const payment = await prisma.payment.findUnique({
        where: { id: entityId },
        select: {
          invoice: { select: { clientId: true } },
          service: { select: { reservation: { select: { id: true, clientId: true } } } },
        },
      })
      const clientId = payment?.invoice?.clientId ?? payment?.service?.reservation.clientId
      if (clientId) audience.clientIds = [...(audience.clientIds ?? []), clientId]
      if (payment?.service?.reservation.id) audience.reservationIds = [payment.service.reservation.id]
    }
  }
}

/** Publishes only after Fastify has produced a successful mutation response. */
export async function publishSuccessfulMutation(request: FastifyRequest): Promise<void> {
  if (!['POST', 'PATCH', 'PUT', 'DELETE'].includes(request.method)) return
  const url = request.routeOptions.url ?? request.url
  if (!shouldPublishMutationRoute(url)) return
  const descriptor = describeMutationRoute(url)
  if (!descriptor) return

  const params = record(request.params)
  const body = record(request.body)
  let routeEntityId = params.id ?? params.reservationId ?? params.tripId ?? params.vehicleId
  if (url.includes('/internal-users')) {
    const account = typeof params.id === 'string'
      ? await prisma.user.findUnique({ where: { id: params.id }, select: { driverId: true } })
      : null
    routeEntityId = account?.driverId ?? body.driverId
    if (typeof routeEntityId !== 'string') return
  }
  const entityId = String(routeEntityId ?? body.id ?? body.reservationId ?? 'collection')
  const audience: RealtimeAudience = { ops: true }
  await addScopedAudiences(request, descriptor.entity, entityId, audience, body, url)

  publishRealtimeChange({
    ...descriptor,
    topics: [...descriptor.topics, 'audit'],
    entityId,
    operation: operationFor(request.method, routeEntityId !== undefined),
    audience,
  })
}
