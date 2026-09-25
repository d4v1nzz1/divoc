import type { FastifyInstance, preHandlerHookHandler } from 'fastify'
import { prisma } from '@divoc/db'

/** Protect the authorization snapshot from legacy editing endpoints. Installed
 * after route authentication, before any handler with a reservation/itinerary id. */
export function installConsolidationGuard(app: FastifyInstance) {
  app.addHook('onRoute', route => {
    const method = Array.isArray(route.method) ? route.method : [route.method]
    if (method.every(m => m === 'GET' || m === 'HEAD' || m === 'OPTIONS')) return
    const url = route.url
    const reservationRoute = /\/reservations\/:id(?:\/|$)/.test(url)
    const itineraryRoute = /\/itineraries\/:id(?:\/|$)/.test(url)
    if (!reservationRoute && !itineraryRoute) return
    if (url.endsWith('/mark-collected') || url.endsWith('/notes') || url.endsWith('/preview') || url.includes('/email-delivery/')) return
    const guard: preHandlerHookHandler = async (req, reply) => {
      if (!req.user) return
      const { id } = req.params as { id: string }
      if (!/^[0-9a-f-]{36}$/i.test(id)) return
      const row = await prisma.reservation.findFirst({
        where: { ...(reservationRoute ? { id } : { itineraryId: id }), OR: [{ operationOnly: true }, { consolidationId: { not: null } }] },
        select: { operationOnly: true, consolidationId: true },
      })
      if (!row) return
      if (row.operationOnly && (url.endsWith('/operational-status') || url.endsWith('/start'))) return
      return reply.status(409).send({ error: 'Este tramo pertenece a una consolidación. Gestione el viaje, cierre o reversión desde Reservaciones → Consolidar traslados.' })
    }
    route.preHandler = [...(Array.isArray(route.preHandler) ? route.preHandler : route.preHandler ? [route.preHandler] : []), guard]
  })
}
