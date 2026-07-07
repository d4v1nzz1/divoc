import { prisma, Prisma } from '@divoc/db'
import type { RateVehicleClass, RateServiceType } from '@divoc/shared-types'

function startOfDay(d: Date): Date {
  const r = new Date(d)
  r.setUTCHours(0, 0, 0, 0)
  return r
}

function endOfDay(d: Date): Date {
  const r = new Date(d)
  r.setUTCHours(23, 59, 59, 999)
  return r
}

function resolveVehicleClass(capacity: number | null | undefined): RateVehicleClass | null {
  if (!capacity) return null
  if (capacity <= 3) return 'sedan'
  if (capacity <= 6) return 'suv'
  if (capacity <= 11) return 'van_11'
  if (capacity <= 14) return 'van_14'
  return 'van_20'
}

function resolveServiceType(category: string | null): RateServiceType | null {
  switch (category) {
    case 'local': return 'local_cd_juarez'
    case 'local_el_paso': return 'local_el_paso'
    case 'cruce': return 'cruce_regular'
    case 'cruce_express': return 'cruce_express'
    default: return null // disposicion/patrimonial/especial_multidia — no lookup en la grilla estándar
  }
}

interface TripRow {
  id: string
  folio: string
  scheduledAt: Date
  category: string | null
  passengerName: string
  passengers: number
  pickup: string
  dropoff: string
  status: string
  operationalStatus: string | null
  directPayment: boolean
  notes: string | null
  internalNotes: string | null
  client: { id: string; rateGroupId: string | null; name: string; commercialName: string | null } | null
  driver: { id: string; name: string } | null
  vehicle: { id: string; plate: string; brand: string; model: string; capacity: number } | null
  service: { total: Prisma.Decimal; paidAt: Date | null } | null
}

function computeFare(row: TripRow, tariffIndex: Map<string, Prisma.Decimal>): Prisma.Decimal | null {
  if (row.service) return row.service.total
  if (!row.client?.rateGroupId || !row.vehicle) return null
  const vehicleClass = resolveVehicleClass(row.vehicle.capacity)
  const serviceType = resolveServiceType(row.category)
  if (!vehicleClass || !serviceType) return null
  const key = `${row.client.rateGroupId}:${vehicleClass}:${serviceType}:MXN`
  return tariffIndex.get(key) ?? null
}

function paymentLabel(row: TripRow): string {
  if (!row.directPayment) return 'CXC'
  return row.service?.paidAt ? 'PAGO DIRECTO' : 'COBRAR'
}

const TRIP_SELECT = {
  id: true, folio: true, scheduledAt: true, category: true,
  passengerName: true, passengers: true, pickup: true, dropoff: true,
  status: true, operationalStatus: true, directPayment: true,
  notes: true, internalNotes: true,
  client: { select: { id: true, rateGroupId: true, name: true, commercialName: true } },
  driver: { select: { id: true, name: true } },
  vehicle: { select: { id: true, plate: true, brand: true, model: true, capacity: true } },
  service: { select: { total: true, paidAt: true } },
} as const

export async function getTodaySummary() {
  const now = new Date()
  const todayStart = startOfDay(now)
  const todayEnd = endOfDay(now)

  const [trips, tariffRates, unassignedCount, incidentVehicles, inServiceCount, overdueInvoices, openNotes] = await Promise.all([
    prisma.reservation.findMany({
      where: { scheduledAt: { gte: todayStart, lte: todayEnd } },
      select: TRIP_SELECT,
      orderBy: { scheduledAt: 'asc' },
    }),
    prisma.tariffRate.findMany({
      where: { currency: 'MXN' },
      select: { rateGroupId: true, vehicleClass: true, serviceType: true, amount: true },
    }),
    prisma.reservation.count({
      where: {
        scheduledAt: { gte: todayStart, lte: todayEnd },
        vehicleId: null,
        status: { notIn: ['cancelled', 'no_show', 'completed'] },
      },
    }),
    prisma.vehicle.count({ where: { status: 'incident' } }),
    prisma.vehicle.count({ where: { status: 'in_service' } }),
    prisma.invoice.findMany({
      where: { status: { in: ['emitted', 'overdue'] } },
      select: { id: true, amount: true, amountPaid: true, dueAt: true, status: true, client: { select: { id: true, name: true, commercialName: true } } },
      orderBy: { dueAt: 'asc' },
      take: 20,
    }),
    prisma.operationalNote.findMany({
      where: { resolvedAt: null },
      select: {
        id: true, message: true, severity: true, createdAt: true,
        reservation: { select: { id: true, folio: true } },
      },
      orderBy: { createdAt: 'desc' },
    }),
  ])

  const tariffIndex = new Map<string, Prisma.Decimal>()
  for (const r of tariffRates) {
    tariffIndex.set(`${r.rateGroupId}:${r.vehicleClass}:${r.serviceType}:${'MXN'}`, r.amount)
  }

  const zero = new Prisma.Decimal(0)
  const rowsWithFare = trips.map(t => ({ trip: t, fare: computeFare(t, tariffIndex) }))

  const am = rowsWithFare.filter(r => r.trip.scheduledAt.getUTCHours() < 12)
  const pm = rowsWithFare.filter(r => r.trip.scheduledAt.getUTCHours() >= 12)

  const toRow = ({ trip, fare }: typeof rowsWithFare[number]) => ({
    id: trip.id,
    folio: trip.folio,
    scheduledAt: trip.scheduledAt,
    category: trip.category,
    passengerName: trip.passengerName,
    passengers: trip.passengers,
    pickup: trip.pickup,
    dropoff: trip.dropoff,
    status: trip.status,
    operationalStatus: trip.operationalStatus,
    client: trip.client ? { id: trip.client.id, name: trip.client.commercialName ?? trip.client.name } : null,
    driver: trip.driver,
    vehicle: trip.vehicle ? { id: trip.vehicle.id, plate: trip.vehicle.plate, brand: trip.vehicle.brand, model: trip.vehicle.model } : null,
    fare,
    payment: paymentLabel(trip),
    comments: trip.notes ?? trip.internalNotes ?? null,
  })

  const countByCategory = (cat: string) => trips.filter(t => t.category === cat).length
  const totalRevenue = rowsWithFare.reduce((sum, r) => sum.add(r.fare ?? zero), zero)
  const directPaymentTrips = trips.filter(t => t.directPayment)
  const cxcTrips = trips.filter(t => !t.directPayment)
  const directPaymentRevenue = rowsWithFare
    .filter(r => r.trip.directPayment)
    .reduce((sum, r) => sum.add(r.fare ?? zero), zero)
  const cxcRevenue = rowsWithFare
    .filter(r => !r.trip.directPayment)
    .reduce((sum, r) => sum.add(r.fare ?? zero), zero)
  const pendingCollection = directPaymentTrips.filter(t => !t.service?.paidAt).length
  const completed = trips.filter(t => t.status === 'completed')
  const active = trips.filter(t =>
    t.operationalStatus && !['completed', 'cancelled'].includes(t.operationalStatus),
  )
  const incidents = trips.filter(t => t.status === 'cancelled' || t.status === 'no_show')
  const totalPassengers = trips.reduce((sum, t) => sum + t.passengers, 0)

  const revenueByCategory = (['local', 'local_el_paso', 'cruce', 'cruce_express'] as const).map(cat => ({
    category: cat,
    revenue: rowsWithFare.filter(r => r.trip.category === cat).reduce((s, r) => s.add(r.fare ?? zero), zero).toFixed(2),
  }))

  const vehicleRevenueMap = new Map<string, { vehicleId: string; plate: string; label: string; revenue: Prisma.Decimal }>()
  for (const { trip, fare } of rowsWithFare) {
    if (!trip.vehicle || !fare) continue
    const key = trip.vehicle.id
    const existing = vehicleRevenueMap.get(key)
    if (existing) {
      existing.revenue = existing.revenue.add(fare)
    } else {
      vehicleRevenueMap.set(key, {
        vehicleId: key, plate: trip.vehicle.plate,
        label: `${trip.vehicle.brand} ${trip.vehicle.model}`,
        revenue: fare,
      })
    }
  }
  const revenueByVehicle = Array.from(vehicleRevenueMap.values())
    .sort((a, b) => b.revenue.comparedTo(a.revenue))
    .map(v => ({ vehicleId: v.vehicleId, plate: v.plate, label: v.label, revenue: v.revenue.toFixed(2) }))

  const clientRevenueMap = new Map<string, { clientId: string; name: string; revenue: Prisma.Decimal; count: number }>()
  for (const { trip, fare } of rowsWithFare) {
    if (!trip.client) continue
    const key = trip.client.id
    const existing = clientRevenueMap.get(key)
    const amount = fare ?? zero
    if (existing) {
      existing.revenue = existing.revenue.add(amount)
      existing.count += 1
    } else {
      clientRevenueMap.set(key, {
        clientId: key, name: trip.client.commercialName ?? trip.client.name,
        revenue: amount, count: 1,
      })
    }
  }
  const topClients = Array.from(clientRevenueMap.values())
    .sort((a, b) => b.revenue.comparedTo(a.revenue))
    .slice(0, 5)
    .map(c => ({ clientId: c.clientId, name: c.name, revenue: c.revenue.toFixed(2), count: c.count }))

  const pendingInvoices = overdueInvoices.map(inv => ({
    id: inv.id,
    client: inv.client.commercialName ?? inv.client.name,
    balance: inv.amount.sub(inv.amountPaid).toFixed(2),
    dueAt: inv.dueAt,
    status: inv.status,
  }))

  const autoAlerts: { id: string; message: string; severity: 'info' | 'warning' | 'urgent' }[] = []
  if (unassignedCount > 0) {
    autoAlerts.push({ id: 'auto-unassigned', message: `${unassignedCount} reservación(es) de hoy sin unidad asignada`, severity: 'warning' })
  }
  if (incidentVehicles > 0) {
    autoAlerts.push({ id: 'auto-incident', message: `${incidentVehicles} unidad(es) con incidencia mecánica reportada`, severity: 'urgent' })
  } else {
    autoAlerts.push({ id: 'auto-no-incident', message: 'Sin incidencias mecánicas reportadas', severity: 'info' })
  }
  if (unassignedCount === 0) {
    autoAlerts.push({ id: 'auto-all-assigned', message: 'Todas las unidades del día están asignadas', severity: 'info' })
  }
  if (pendingInvoices.length > 0) {
    autoAlerts.push({ id: 'auto-overdue', message: `${pendingInvoices.length} factura(s) con cobro pendiente`, severity: 'warning' })
  }

  return {
    generatedAt: now.toISOString(),
    kpis: {
      totalServices: trips.length,
      morning: am.length,
      afternoon: pm.length,
      cruce: countByCategory('cruce'),
      cruceExpress: countByCategory('cruce_express'),
      local: countByCategory('local'),
      localElPaso: countByCategory('local_el_paso'),
      passengers: totalPassengers,
      directPaymentCount: directPaymentTrips.length,
      cxcCount: cxcTrips.length,
      completed: completed.length,
      active: active.length,
      unitsInService: inServiceCount,
      incidents: incidents.length,
      pendingCollectionCount: pendingCollection,
    },
    financial: {
      totalRevenue: totalRevenue.toFixed(2),
      directPaymentRevenue: directPaymentRevenue.toFixed(2),
      cxcRevenue: cxcRevenue.toFixed(2),
      pendingCollectionCount: pendingCollection,
      avgPerTrip: trips.length > 0 ? totalRevenue.div(trips.length).toFixed(2) : '0.00',
      avgPerPassenger: totalPassengers > 0 ? totalRevenue.div(totalPassengers).toFixed(2) : '0.00',
    },
    morningTrips: am.map(toRow),
    afternoonTrips: pm.map(toRow),
    revenueByCategory,
    revenueByVehicle,
    topClients,
    pendingInvoices,
    alerts: {
      auto: autoAlerts,
      manual: openNotes.map(n => ({
        id: n.id, message: n.message, severity: n.severity, createdAt: n.createdAt,
        reservation: n.reservation,
      })),
    },
  }
}
