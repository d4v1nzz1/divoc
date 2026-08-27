import { prisma } from '@divoc/db'
import type { GlobalSearchResult } from '@divoc/shared-types'

const RESULTS_PER_CATEGORY = 5

export async function globalSearch(q: string): Promise<GlobalSearchResult[]> {
  const term = q.trim()
  if (!term) return []

  const [requests, reservations, clients, passengers, drivers, vehicles] = await Promise.all([
    prisma.reservationRequest.findMany({
      where: {
        OR: [
          { folio: { contains: term, mode: 'insensitive' } },
          { aliases: { some: { folio: { contains: term, mode: 'insensitive' } } } },
          { passengerName: { contains: term, mode: 'insensitive' } },
          { passengerEmail: { contains: term, mode: 'insensitive' } },
        ],
      },
      select: { id: true, folio: true, passengerName: true, status: true },
      orderBy: { receivedAt: 'desc' },
      take: RESULTS_PER_CATEGORY,
    }),
    prisma.reservation.findMany({
      where: {
        requestDraft: false,
        archivedAt: null,
        OR: [
          { folio: { contains: term, mode: 'insensitive' } },
          { passengerName: { contains: term, mode: 'insensitive' } },
          { passengerPhone: { contains: term, mode: 'insensitive' } },
        ],
      },
      select: { id: true, folio: true, passengerName: true, scheduledAt: true },
      orderBy: { scheduledAt: 'desc' },
      take: RESULTS_PER_CATEGORY,
    }),
    prisma.client.findMany({
      where: {
        OR: [
          { name: { contains: term, mode: 'insensitive' } },
          { commercialName: { contains: term, mode: 'insensitive' } },
          { rfc: { contains: term.toUpperCase() } },
        ],
      },
      select: { id: true, name: true, rfc: true },
      orderBy: { name: 'asc' },
      take: RESULTS_PER_CATEGORY,
    }),
    prisma.passenger.findMany({
      where: {
        OR: [
          { name: { contains: term, mode: 'insensitive' } },
          { phone: { contains: term, mode: 'insensitive' } },
          { email: { contains: term, mode: 'insensitive' } },
        ],
      },
      select: { id: true, name: true, phone: true },
      orderBy: { name: 'asc' },
      take: RESULTS_PER_CATEGORY,
    }),
    prisma.driver.findMany({
      where: {
        OR: [
          { name: { contains: term, mode: 'insensitive' } },
          { license: { contains: term, mode: 'insensitive' } },
          { phone: { contains: term, mode: 'insensitive' } },
        ],
      },
      select: { id: true, name: true, license: true },
      orderBy: { name: 'asc' },
      take: RESULTS_PER_CATEGORY,
    }),
    prisma.vehicle.findMany({
      where: {
        OR: [
          { plate: { contains: term, mode: 'insensitive' } },
          { econNumber: { contains: term, mode: 'insensitive' } },
          { brand: { contains: term, mode: 'insensitive' } },
          { model: { contains: term, mode: 'insensitive' } },
        ],
      },
      select: { id: true, plate: true, econNumber: true, brand: true, model: true },
      orderBy: { plate: 'asc' },
      take: RESULTS_PER_CATEGORY,
    }),
  ])

  return [
    ...requests.map((request): GlobalSearchResult => ({
      type: 'request',
      id: request.id,
      title: request.folio,
      subtitle: `${request.passengerName} · ${request.status}`,
      route: `/solicitudes?open=${request.id}`,
    })),
    ...reservations.map((r): GlobalSearchResult => ({
      type: 'reservation',
      id: r.id,
      title: r.folio,
      subtitle: r.passengerName,
      route: `/reservaciones?open=${r.id}`,
    })),
    ...clients.map((c): GlobalSearchResult => ({
      type: 'client',
      id: c.id,
      title: c.name,
      subtitle: c.rfc,
      route: `/clientes?open=${c.id}`,
    })),
    ...passengers.map((p): GlobalSearchResult => ({
      type: 'passenger',
      id: p.id,
      title: p.name,
      subtitle: p.phone,
      route: `/pasajeros?open=${p.id}`,
    })),
    ...drivers.map((d): GlobalSearchResult => ({
      type: 'driver',
      id: d.id,
      title: d.name,
      subtitle: d.license,
      route: `/choferes?open=${d.id}`,
    })),
    ...vehicles.map((v): GlobalSearchResult => ({
      type: 'vehicle',
      id: v.id,
      title: v.plate,
      subtitle: [v.econNumber, v.brand, v.model].filter(Boolean).join(' · ') || null,
      route: `/flotilla?open=${v.id}`,
    })),
  ]
}
