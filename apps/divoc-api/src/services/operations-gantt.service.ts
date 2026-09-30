import { prisma } from '@divoc/db'
import { ACTIVE_PATRIMONIAL_STATUSES, AVERAGE_SERVICE_DURATION_MIN, businessDayRange, type OperationsGanttView, type GanttBlock } from '@divoc/shared-types'

export async function getOperationsGantt(date: string): Promise<OperationsGanttView> {
  const { from, toExclusive } = businessDayRange(date)
  const fallbackFrom = new Date(from.getTime() - AVERAGE_SERVICE_DURATION_MIN * 60_000)
  const [trips, drivers, vehicles, records] = await Promise.all([
    prisma.reservation.findMany({
      where: {
        requestDraft: false, archivedAt: null, consolidationId: null,
        status: { notIn: ['cancelled', 'merged'] },
        scheduledAt: { lt: toExclusive },
        OR: [
          { scheduledEndAt: { gt: from } },
          { scheduledEndAt: null, scheduledAt: { gt: fallbackFrom } },
          { status: 'in_progress' },
        ],
      },
      select: {
        id: true, folio: true, passengerName: true, passengers: true, pickup: true, dropoff: true,
        driverId: true, vehicleId: true, status: true, manuallyRegularizedAt: true, operationalStatus: true,
        scheduledAt: true, scheduledEndAt: true, startedAt: true, completedAt: true,
        client: { select: { name: true } },
      },
      orderBy: [{ scheduledAt: 'asc' }, { id: 'asc' }],
    }),
    prisma.driver.findMany({ select: { id: true, name: true, status: true, licenseExpiry: true }, orderBy: { name: 'asc' } }),
    prisma.vehicle.findMany({ select: {
      id: true, plate: true, brand: true, model: true, status: true,
      photos: { select: { id: true }, orderBy: { sortOrder: 'asc' }, take: 1 },
    } }),
    prisma.patrimonialRecord.findMany({
      where: {
        status: { in: [...ACTIVE_PATRIMONIAL_STATUSES] }, startedAt: { lt: toExclusive },
        OR: [
          { availabilityMode: 'immediate_hold' }, { estimatedEndAt: null },
          { estimatedEndAt: { gt: new Date(from.getTime() - 86400_000) } },
          { startedAt: { gt: new Date(from.getTime() - 86400_000) } },
        ],
      },
      select: {
        id: true, destination: true, startedAt: true, estimatedEndAt: true, availabilityMode: true,
        vehicleId: true, dropoffDriverId: true, pickupDriverId: true,
        dropoffDurationMinutes: true, pickupDurationMinutes: true,
      },
    }),
  ])
  const blocks: GanttBlock[] = records.flatMap(r => {
    const label = r.destination ? `Patrimonial · ${r.destination}` : 'Bloqueo patrimonial'
    const items: GanttBlock[] = [{
      id: `${r.id}:vehicle`, label, driverId: null, vehicleId: r.vehicleId,
      startAt: r.startedAt.toISOString(), endAt: r.availabilityMode === 'immediate_hold' ? null : r.estimatedEndAt?.toISOString() ?? null,
    }]
    if (r.dropoffDriverId) items.push({
      id: `${r.id}:dropoff`, label: `Entrega · ${label}`, driverId: r.dropoffDriverId, vehicleId: null,
      startAt: r.startedAt.toISOString(), endAt: new Date(r.startedAt.getTime() + r.dropoffDurationMinutes * 60_000).toISOString(),
    })
    if (r.pickupDriverId && r.estimatedEndAt) items.push({
      id: `${r.id}:pickup`, label: `Recogida · ${label}`, driverId: r.pickupDriverId, vehicleId: null,
      startAt: r.estimatedEndAt.toISOString(), endAt: new Date(r.estimatedEndAt.getTime() + r.pickupDurationMinutes * 60_000).toISOString(),
    })
    return items.filter(b => Date.parse(b.startAt) < toExclusive.getTime() && (!b.endAt || Date.parse(b.endAt) > from.getTime()))
  })
  return {
    date, from: from.toISOString(), toExclusive: toExclusive.toISOString(), generatedAt: new Date().toISOString(),
    drivers: drivers.map(d => ({ ...d, licenseExpiry: d.licenseExpiry?.toISOString() ?? null })),
    vehicles: vehicles.map(({ photos, ...v }) => ({ ...v, photoId: photos[0]?.id ?? null })),
    trips: trips.map(({ scheduledAt, scheduledEndAt, startedAt, completedAt, client, ...t }) => ({
      ...t, manuallyRegularizedAt: t.manuallyRegularizedAt?.toISOString() ?? null, clientName: client?.name ?? null,
      startAt: scheduledAt.toISOString(),
      endAt: scheduledEndAt && scheduledEndAt > scheduledAt ? scheduledEndAt.toISOString()
        : new Date(scheduledAt.getTime() + AVERAGE_SERVICE_DURATION_MIN * 60_000).toISOString(),
      estimated: !scheduledEndAt || scheduledEndAt <= scheduledAt,
      startedAt: startedAt?.toISOString() ?? null, completedAt: completedAt?.toISOString() ?? null,
    })), blocks,
  }
}
