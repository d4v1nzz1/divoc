import { prisma } from '@divoc/db'
import {
  businessDayRange,
  type DashboardCalendarEvent,
  type DashboardCalendarEventKind,
  type DashboardCalendarRange,
  type DashboardCalendarView,
  type PatrimonialType,
} from '@divoc/shared-types'
import { getScheduledCollections } from './dashboard-today.service'

const PATRIMONIAL_TYPE_LABELS: Record<PatrimonialType, string> = {
  deep_cleaning: 'Limpieza profunda',
  cleaning: 'Limpieza',
  full_wash: 'Lavado completo',
  mechanical_review: 'Revisión mecánica',
  eco_verification: 'Verificación ecológica',
  tires: 'Neumáticos',
  insurance_policy: 'Póliza de seguro',
  sentri_processing: 'Línea express',
}

function asIso(value: Date | null): string | null {
  return value?.toISOString() ?? null
}

function balance(amount: unknown, amountPaid: unknown): string {
  return Math.max(0, Number(amount) - Number(amountPaid)).toFixed(2)
}

export async function getDashboardCalendar(range: DashboardCalendarRange): Promise<DashboardCalendarView> {
  const from = businessDayRange(range.from).from
  const to = businessDayRange(range.to).to

  const [reservations, invoices, collections, interventions] = await Promise.all([
    prisma.reservation.findMany({
      where: {
        requestDraft: false,
        archivedAt: null,
        consolidationId: null,
        status: { notIn: ['cancelled', 'merged'] },
        scheduledAt: { lte: to },
        OR: [
          { scheduledEndAt: { gte: from } },
          { scheduledEndAt: null, scheduledAt: { gte: from } },
        ],
      },
      select: {
        id: true,
        folio: true,
        passengerName: true,
        pickup: true,
        dropoff: true,
        scheduledAt: true,
        scheduledEndAt: true,
        status: true,
        driver: { select: { name: true } },
        vehicle: { select: { plate: true } },
      },
      orderBy: { scheduledAt: 'asc' },
    }),
    prisma.invoice.findMany({
      where: {
        documentType: 'invoice',
        purpose: { in: ['standard', 'final'] },
        status: { in: ['emitted', 'overdue'] },
        dueAt: { gte: from, lte: to },
      },
      select: {
        id: true,
        folio: true,
        dueAt: true,
        amount: true,
        amountPaid: true,
        status: true,
        client: { select: { name: true, commercialName: true } },
      },
      orderBy: { dueAt: 'asc' },
    }),
    getScheduledCollections(from, to),
    prisma.patrimonialRecord.findMany({
      where: {
        status: { not: 'cancelled' },
        startedAt: { lte: to },
        OR: [
          { estimatedEndAt: { gte: from } },
          { estimatedEndAt: null, completedAt: { gte: from } },
          { estimatedEndAt: null, completedAt: null },
        ],
      },
      select: {
        id: true,
        type: true,
        status: true,
        startedAt: true,
        estimatedEndAt: true,
        completedAt: true,
        destination: true,
        provider: true,
        vehicle: { select: { id: true, plate: true } },
      },
      orderBy: { startedAt: 'asc' },
    }),
  ])

  const events: DashboardCalendarEvent[] = [
    ...reservations.map((reservation): DashboardCalendarEvent => ({
      id: `reservation:${reservation.id}`,
      entityId: reservation.id,
      kind: 'reservation',
      title: `${reservation.folio} · ${reservation.passengerName}`,
      detail: [
        `${reservation.pickup} → ${reservation.dropoff}`,
        reservation.driver?.name ?? 'Sin chofer',
        reservation.vehicle?.plate ?? 'Sin unidad',
      ].join(' · '),
      startAt: reservation.scheduledAt.toISOString(),
      endAt: asIso(reservation.scheduledEndAt),
      allDay: false,
      amount: null,
      status: reservation.status,
      href: `/reservaciones?open=${encodeURIComponent(reservation.id)}`,
    })),
    ...invoices.flatMap((invoice): DashboardCalendarEvent[] => invoice.dueAt ? [{
      id: `invoice_due:${invoice.id}`,
      entityId: invoice.id,
      kind: 'invoice_due',
      title: `Factura ${invoice.folio ?? 'sin folio'}`,
      detail: invoice.client ? (invoice.client.commercialName ?? invoice.client.name) : 'Cliente no disponible',
      startAt: invoice.dueAt.toISOString(),
      endAt: null,
      allDay: true,
      amount: balance(invoice.amount, invoice.amountPaid),
      status: invoice.status,
      href: `/facturacion?invoice=${encodeURIComponent(invoice.id)}`,
    }] : []),
    ...collections.flatMap((collection): DashboardCalendarEvent[] => collection.scheduledCollectionAt ? [{
      id: `cxc_collection:${collection.serviceId}`,
      entityId: collection.serviceId,
      kind: 'cxc_collection',
      title: `Cobro ${collection.folio}`,
      detail: collection.client,
      startAt: collection.scheduledCollectionAt.toISOString(),
      endAt: null,
      allDay: true,
      amount: collection.total,
      status: 'scheduled',
      href: collection.itineraryId ? `/invoice?account=${encodeURIComponent(collection.itineraryId)}` : '/centro-control#vencimientos',
    }] : []),
    ...interventions.map((intervention): DashboardCalendarEvent => ({
      id: `patrimonial:${intervention.id}`,
      entityId: intervention.id,
      kind: 'patrimonial',
      title: `${intervention.vehicle.plate} · ${PATRIMONIAL_TYPE_LABELS[intervention.type]}`,
      detail: intervention.destination ?? intervention.provider ?? 'Destino pendiente',
      startAt: intervention.startedAt.toISOString(),
      endAt: asIso(intervention.estimatedEndAt ?? intervention.completedAt),
      allDay: false,
      amount: null,
      status: intervention.status,
      href: `/divoc-patrimonial?vehicleId=${encodeURIComponent(intervention.vehicle.id)}`,
    })),
  ].sort((left, right) => left.startAt.localeCompare(right.startAt) || left.title.localeCompare(right.title))

  const counts: Record<DashboardCalendarEventKind, number> = {
    reservation: 0,
    invoice_due: 0,
    cxc_collection: 0,
    patrimonial: 0,
  }
  for (const event of events) counts[event.kind] += 1

  return { range, generatedAt: new Date().toISOString(), events, counts }
}
