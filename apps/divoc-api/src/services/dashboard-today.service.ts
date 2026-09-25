import { prisma, Prisma } from '@divoc/db'
import {
  BUSINESS_TIME_ZONE,
  businessDateKey,
  businessDayRange,
  classifyServicePeriod,
  resolveVehicleClass,
  resolveServiceType,
  resolveWaitingServiceType,
} from '@divoc/shared-types'

interface TripRow {
  id: string
  folio: string
  scheduledAt: Date
  scheduledEndAt: Date | null
  category: string | null
  dispositionHours: number | null
  waitingHours: Prisma.Decimal | null
  passengerName: string
  passengers: number
  pickup: string
  dropoff: string
  status: string
  operationalStatus: string | null
  driverConfirmedAt: Date | null
  paymentType: string
  notes: string | null
  internalNotes: string | null
  itinerary: { rateGroupId: string | null }
  client: { id: string; rateGroupId: string | null; name: string; commercialName: string | null } | null
  driver: { id: string; name: string } | null
  vehicle: { id: string; plate: string; brand: string; model: string; capacity: number } | null
  service: {
    total: Prisma.Decimal
    paidAt: Date | null
    passengerAllocations: Array<{
      charges: Array<{ total: Prisma.Decimal; activeInvoiceId: string | null }>
    }>
  } | null
  paymentRequests: Array<{ status: string }>
}

type InvoiceTreatment = 'unavailable' | 'no_charge' | 'pending' | 'partial' | 'invoiced'

function invoiceTreatment(row: TripRow): InvoiceTreatment {
  if (!row.service) return 'unavailable'

  const charges = row.service.passengerAllocations.flatMap(allocation => allocation.charges)
  const total = charges.reduce((sum, charge) => sum.add(charge.total), new Prisma.Decimal(0))
  if (Math.abs(Number(total)) < 0.005) return 'no_charge'

  const pending = charges
    .filter(charge => charge.activeInvoiceId == null)
    .reduce((sum, charge) => sum.add(charge.total), new Prisma.Decimal(0))
  if (Math.abs(Number(pending)) < 0.005) return 'invoiced'

  const covered = total.sub(pending)
  return Math.abs(Number(covered)) >= 0.005 ? 'partial' : 'pending'
}

function computeFare(row: TripRow, tariffIndex: Map<string, Prisma.Decimal>): Prisma.Decimal | null {
  if (row.service) return row.service.total
  const rateGroupId = row.itinerary?.rateGroupId ?? row.client?.rateGroupId
  if (!rateGroupId || !row.vehicle) return null
  const vehicleClass = resolveVehicleClass(row.vehicle.capacity)
  const serviceType = resolveServiceType(row.category, row.dispositionHours)
  if (!vehicleClass || !serviceType) return null
  const key = `${rateGroupId}:${vehicleClass}:${serviceType}:MXN`
  const base = tariffIndex.get(key)
  if (base === undefined) return null
  const waitingHours = row.waitingHours ? Number(row.waitingHours) : 0
  if (waitingHours <= 0) return base
  const waitingType = resolveWaitingServiceType(row.category)
  const waitingKey = `${rateGroupId}:${vehicleClass}:${waitingType}:MXN`
  const waitingRate = tariffIndex.get(waitingKey)
  return waitingRate ? base.add(waitingRate.mul(waitingHours)) : base
}

function paymentLabel(row: TripRow): string {
  if (row.paymentType === 'direct') return row.service?.paidAt ? 'PAGO DIRECTO' : 'COBRAR'
  if (row.paymentType === 'prepaid_50' || row.paymentType === 'prepaid_100') {
    return row.paymentRequests[0]?.status === 'paid' ? 'ANTICIPO CUBIERTO' : 'ANTICIPO PENDIENTE'
  }
  if (row.paymentType === 'courtesy') return 'CORTESÍA'
  return 'CXC'
}

const SCHEDULED_COLLECTION_SELECT = {
  id: true, total: true, scheduledCollectionAt: true,
  passengerAllocations: {
    select: { charges: { where: { activeInvoiceId: null }, select: { total: true, paymentApplications: { select: { amount: true } } } } },
  },
  reservation: { select: { id: true, folio: true, client: { select: { name: true, commercialName: true } } } },
} as const

function mapScheduledCollection(svc: {
  id: string
  total: Prisma.Decimal
  scheduledCollectionAt: Date | null
  passengerAllocations?: Array<{ charges: Array<{ total: Prisma.Decimal; paymentApplications?: Array<{ amount: Prisma.Decimal }> }> }>
  reservation: { id: string; folio: string; client: { name: string; commercialName: string | null } | null }
}) {
  const granularTotal = svc.passengerAllocations?.flatMap(allocation => allocation.charges)
    .reduce((sum, charge) => sum.add(charge.total).sub((charge.paymentApplications ?? []).reduce((paid, a) => paid.add(a.amount), new Prisma.Decimal(0))), new Prisma.Decimal(0))
  return {
    id: svc.reservation.id,
    serviceId: svc.id,
    folio: svc.reservation.folio,
    client: svc.reservation.client
      ? (svc.reservation.client.commercialName ?? svc.reservation.client.name)
      : '—',
    total: (svc.passengerAllocations?.length ? granularTotal! : svc.total).toFixed(2),
    scheduledCollectionAt: svc.scheduledCollectionAt,
  }
}

// Date-ranged, uncapped — feeds the CxC due-date calendar's month/week navigation.
// Separate from getTodaySummary()'s upcomingCollectionServices (take:20, no range,
// tied to the fixed "Cobros CxC programados" table) by design — same shape, different
// purpose. No invoiceId filter: a service can already be invoiced and still show here,
// matching the existing table's behavior.
export async function getScheduledCollections(from: Date, to: Date) {
  const services = await prisma.service.findMany({
    where: { scheduledCollectionAt: { gte: from, lte: to }, paidAt: null },
    select: SCHEDULED_COLLECTION_SELECT,
    orderBy: { scheduledCollectionAt: 'asc' },
  })
  return services.map(mapScheduledCollection).filter(service => Math.abs(Number(service.total)) >= 0.005)
}

const TRIP_SELECT = {
  id: true, folio: true, scheduledAt: true, scheduledEndAt: true, category: true,
  dispositionHours: true, waitingHours: true,
  passengerName: true, passengers: true, pickup: true, dropoff: true,
  status: true, operationalStatus: true, driverConfirmedAt: true, paymentType: true,
  notes: true, internalNotes: true,
  itinerary: { select: { rateGroupId: true } },
  client: { select: { id: true, rateGroupId: true, name: true, commercialName: true, logo: true } },
  driver: { select: { id: true, name: true } },
  vehicle: { select: { id: true, plate: true, brand: true, model: true, capacity: true } },
  service: {
    select: {
      total: true,
      paidAt: true,
      passengerAllocations: {
        select: { charges: { select: { total: true, activeInvoiceId: true } } },
      },
    },
  },
  paymentRequests: {
    where: { status: { in: ['pending', 'partially_paid', 'paid'] as Array<'pending' | 'partially_paid' | 'paid'> } },
    orderBy: { version: 'desc' },
    take: 1,
    select: { status: true },
  },
} as const

export async function getTodaySummary(dateKey: string = businessDateKey()) {
  const now = new Date()
  const { from: todayStart, to: todayEnd } = businessDayRange(dateKey)

  const [trips, tariffRates, unassignedCount, incidentVehicles, inServiceCount, overdueInvoices, currentInvoices, pastDueInvoices, openNotes, upcomingCollectionServices] = await Promise.all([
    prisma.reservation.findMany({
      where: { requestDraft: false, archivedAt: null, consolidationId: null, scheduledAt: { gte: todayStart, lte: todayEnd } },
      select: TRIP_SELECT,
      orderBy: { scheduledAt: 'asc' },
    }),
    prisma.tariffRate.findMany({
      where: { currency: 'MXN' },
      select: { rateGroupId: true, vehicleClass: true, serviceType: true, amount: true },
    }),
    prisma.reservation.count({
      where: {
        requestDraft: false,
        archivedAt: null,
        scheduledAt: { gte: todayStart, lte: todayEnd },
        vehicleId: null,
        consolidationId: null,
        status: { notIn: ['cancelled', 'no_show', 'completed', 'merged'] },
      },
    }),
    prisma.vehicle.count({ where: { status: 'incident' } }),
    prisma.vehicle.count({ where: { status: 'in_service' } }),
    prisma.invoice.findMany({
      where: { documentType: 'invoice', purpose: { in: ['standard', 'final'] }, status: { in: ['emitted', 'overdue'] } },
      select: { id: true, amount: true, amountPaid: true, dueAt: true, status: true, client: { select: { id: true, name: true, commercialName: true } } },
      orderBy: { dueAt: 'asc' },
      take: 20,
    }),
    // Uncapped, minimal — feeds the Alertas amounts (the table above is capped at 20).
    prisma.invoice.findMany({
      where: { documentType: 'invoice', purpose: { in: ['standard', 'final'] }, status: 'emitted', dueAt: { gte: now } },
      select: { amount: true, amountPaid: true },
    }),
    prisma.invoice.findMany({
      where: { documentType: 'invoice', purpose: { in: ['standard', 'final'] }, OR: [{ status: 'overdue' }, { status: 'emitted', dueAt: { lt: now } }] },
      select: { amount: true, amountPaid: true },
    }),
    prisma.operationalNote.findMany({
      where: { resolvedAt: null },
      select: {
        id: true, message: true, severity: true, createdAt: true,
        reservation: { select: { id: true, folio: true } },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.service.findMany({
      where: { scheduledCollectionAt: { not: null }, paidAt: null },
      select: SCHEDULED_COLLECTION_SELECT,
      orderBy: { scheduledCollectionAt: 'asc' },
      take: 20,
    }),
  ])

  const tariffIndex = new Map<string, Prisma.Decimal>()
  for (const r of tariffRates) {
    tariffIndex.set(`${r.rateGroupId}:${r.vehicleClass}:${r.serviceType}:${'MXN'}`, r.amount)
  }

  const zero = new Prisma.Decimal(0)
  const rowsWithFare = trips.map(t => ({ trip: t, fare: computeFare(t, tariffIndex) }))

  const afterHours = rowsWithFare.filter(r => classifyServicePeriod(r.trip.scheduledAt) === 'after_hours')
  const am = rowsWithFare.filter(r => classifyServicePeriod(r.trip.scheduledAt) === 'morning')
  const pm = rowsWithFare.filter(r => classifyServicePeriod(r.trip.scheduledAt) === 'afternoon')

  const toRow = ({ trip, fare }: typeof rowsWithFare[number]) => ({
    id: trip.id,
    folio: trip.folio,
    scheduledAt: trip.scheduledAt,
    scheduledEndAt: trip.scheduledEndAt,
    category: trip.category,
    passengerName: trip.passengerName,
    passengers: trip.passengers,
    pickup: trip.pickup,
    dropoff: trip.dropoff,
    status: trip.status,
    operationalStatus: trip.operationalStatus,
    driverConfirmedAt: trip.driverConfirmedAt,
    client: trip.client ? { id: trip.client.id, name: trip.client.commercialName ?? trip.client.name, logo: trip.client.logo } : null,
    driver: trip.driver,
    vehicle: trip.vehicle ? { id: trip.vehicle.id, plate: trip.vehicle.plate, brand: trip.vehicle.brand, model: trip.vehicle.model } : null,
    fare,
    payment: paymentLabel(trip),
    invoiceTreatment: invoiceTreatment(trip),
    comments: trip.notes ?? trip.internalNotes ?? null,
  })

  const countByCategory = (cat: string) => trips.filter(t => t.category === cat).length
  const totalRevenue = rowsWithFare.reduce((sum, r) => sum.add(r.fare ?? zero), zero)
  const directPaymentTrips = trips.filter(t => t.paymentType === 'direct')
  const cxcTrips = trips.filter(t => t.paymentType === 'cxc')
  const courtesyTrips = trips.filter(t => t.paymentType === 'courtesy')
  const prepaid50Trips = trips.filter(t => t.paymentType === 'prepaid_50')
  const prepaid100Trips = trips.filter(t => t.paymentType === 'prepaid_100')
  const revenueByPaymentType = (type: string) => rowsWithFare
    .filter(r => r.trip.paymentType === type)
    .reduce((sum, r) => sum.add(r.fare ?? zero), zero)
  const directPaymentRevenue = revenueByPaymentType('direct')
  const cxcRevenue = revenueByPaymentType('cxc')
  const courtesyRevenue = revenueByPaymentType('courtesy')
  const prepaid50Revenue = revenueByPaymentType('prepaid_50')
  const prepaid100Revenue = revenueByPaymentType('prepaid_100')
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
    client: inv.client ? (inv.client.commercialName ?? inv.client.name) : 'Cuenta personal',
    balance: inv.amount.sub(inv.amountPaid).toFixed(2),
    dueAt: inv.dueAt,
    status: inv.status,
  }))

  const upcomingCollections = upcomingCollectionServices.map(mapScheduledCollection)
    .filter(service => Math.abs(Number(service.total)) >= 0.005)

  const autoAlerts: { id: string; message: string; severity: 'info' | 'warning' | 'urgent' }[] = []
  if (unassignedCount > 0) {
    const periodLabel = dateKey === businessDateKey(now) ? 'de hoy' : 'del día seleccionado'
    autoAlerts.push({ id: 'auto-unassigned', message: `${unassignedCount} reservación(es) ${periodLabel} sin unidad asignada`, severity: 'warning' })
  }
  if (incidentVehicles > 0) {
    autoAlerts.push({ id: 'auto-incident', message: `${incidentVehicles} unidad(es) con incidencia mecánica reportada`, severity: 'urgent' })
  } else {
    autoAlerts.push({ id: 'auto-no-incident', message: 'Sin incidencias mecánicas reportadas', severity: 'info' })
  }
  if (unassignedCount === 0) {
    autoAlerts.push({ id: 'auto-all-assigned', message: 'Todas las unidades del día están asignadas', severity: 'info' })
  }
  const currentBalance = currentInvoices.reduce((sum, inv) => sum.add(inv.amount.sub(inv.amountPaid)), zero)
  const pastDueBalance = pastDueInvoices.reduce((sum, inv) => sum.add(inv.amount.sub(inv.amountPaid)), zero)
  if (currentInvoices.length > 0) {
    autoAlerts.push({
      id: 'auto-invoices-current',
      message: `${currentInvoices.length} factura(s) pendientes de pago ($${currentBalance.toFixed(2)} MXN)`,
      severity: 'warning',
    })
  }
  if (pastDueInvoices.length > 0) {
    autoAlerts.push({
      id: 'auto-invoices-overdue',
      message: `${pastDueInvoices.length} factura(s) plazo vencido ($${pastDueBalance.toFixed(2)} MXN)`,
      severity: 'urgent',
    })
  }

  return {
    generatedAt: now.toISOString(),
    operationalDate: dateKey,
    timeZone: BUSINESS_TIME_ZONE,
    kpis: {
      totalServices: trips.length,
      afterHours: afterHours.length,
      morning: am.length,
      afternoon: pm.length,
      cruce: countByCategory('cruce'),
      cruceExpress: countByCategory('cruce_express'),
      local: countByCategory('local'),
      localElPaso: countByCategory('local_el_paso'),
      passengers: totalPassengers,
      directPaymentCount: directPaymentTrips.length,
      cxcCount: cxcTrips.length,
      courtesyCount: courtesyTrips.length,
      prepaid50Count: prepaid50Trips.length,
      prepaid100Count: prepaid100Trips.length,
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
      courtesyRevenue: courtesyRevenue.toFixed(2),
      prepaid50Revenue: prepaid50Revenue.toFixed(2),
      prepaid100Revenue: prepaid100Revenue.toFixed(2),
      pendingCollectionCount: pendingCollection,
      avgPerTrip: trips.length > 0 ? totalRevenue.div(trips.length).toFixed(2) : '0.00',
      avgPerPassenger: totalPassengers > 0 ? totalRevenue.div(totalPassengers).toFixed(2) : '0.00',
    },
    afterHoursTrips: afterHours.map(toRow),
    morningTrips: am.map(toRow),
    afternoonTrips: pm.map(toRow),
    revenueByCategory,
    revenueByVehicle,
    topClients,
    pendingInvoices,
    upcomingCollections,
    alerts: {
      auto: autoAlerts,
      manual: openNotes.map(n => ({
        id: n.id, message: n.message, severity: n.severity, createdAt: n.createdAt,
        reservation: n.reservation,
      })),
    },
  }
}
