import { prisma } from '@divoc/db'
import { getVehicleBalance } from './vehicles.service'

interface TripRow {
  originalScheduledAt: Date; originalScheduleSource: string; actualServiceAt: Date | null
  completedAt: Date | null; createdAt: Date; registrationMode: string; manuallyRegularizedAt: Date | null
  id: string; folio: string; passengerName: string; pickup: string; dropoff: string
  scheduledAt: Date; status: string; channel: string; passengers: number
  category: string | null
  client: { id: string; name: string; commercialName: string | null } | null
  driver: { id: string; name: string } | null
  vehicle: { id: string; plate: string; brand: string; model: string } | null
  service: { fare: unknown; tip: unknown; serviceAmount: unknown; nightAmount: unknown; vatAmount: unknown; total: unknown; paymentMethod: string | null } | null
}

interface ServiceRow {
  fare: unknown; tip: unknown; serviceAmount: unknown; nightAmount: unknown; vatAmount: unknown
  total: unknown; paymentMethod: string | null; paidAt: Date | null
  reservation: {
    completedAt: Date | null; registrationMode: string; manuallyRegularizedAt: Date | null
    originalScheduledAt: Date; originalScheduleSource: string; actualServiceAt: Date | null
    folio: string; scheduledAt: Date
    client: { id: string; name: string } | null
    driver: { id: string; name: string } | null
  }
}

export interface TripsReport {
  reservations: TripRow[]
  summary: { total: number; completed: number; cancelled: number; revenue: number }
  byCategory: Record<string, number>
}

export interface RevenueReport {
  services: ServiceRow[]
  summary: { totalRevenue: number; totalFares: number; totalTips: number; totalService: number; totalNight: number; totalVat: number; count: number }
  byPaymentMethod: Record<string, number>
  byDriver: { name: string; revenue: number; count: number }[]
}

export interface ReportFilters {
  dateBasis?: 'scheduled' | 'completed'
  from: Date
  to: Date
  clientId?: string
  driverId?: string
  vehicleId?: string
  category?: string
  status?: string
}

export async function getTripsReport(filters: ReportFilters): Promise<TripsReport> {
  const rawReservations = await prisma.reservation.findMany({
    where: {
      requestDraft: false,
      consolidationId: null,
      archivedAt: null,
      [filters.dateBasis === 'completed' ? 'completedAt' : 'scheduledAt']: { gte: filters.from, lte: filters.to },
      ...(filters.clientId ? { clientId: filters.clientId } : {}),
      ...(filters.driverId ? { driverId: filters.driverId } : {}),
      ...(filters.vehicleId ? { vehicleId: filters.vehicleId } : {}),
      ...(filters.category ? { category: filters.category as never } : {}),
      ...(filters.status === 'manual_completed' ? { status: 'completed', manuallyRegularizedAt: { not: null } } : filters.status ? { status: filters.status as never } : {}),
    },
    select: {
      completedAt: true, createdAt: true, registrationMode: true, manuallyRegularizedAt: true,
      operatedConsolidation: { select: { status: true, financials: true } },
      id: true,
      folio: true,
      passengerName: true,
      pickup: true,
      dropoff: true,
      originalScheduledAt: true, originalScheduleSource: true, actualServiceAt: true,
      scheduledAt: true,
      status: true,
      channel: true,
      passengers: true,
      category: true,
      client: { select: { id: true, name: true, commercialName: true } },
      driver: { select: { id: true, name: true } },
      vehicle: { select: { id: true, plate: true, brand: true, model: true } },
      service: { select: { fare: true, tip: true, serviceAmount: true, nightAmount: true, vatAmount: true, total: true, paymentMethod: true } },
    },
    orderBy: { scheduledAt: 'asc' },
  })

  // Report-only aggregate; the operational reservation never owns a Service.
  const reservations = rawReservations.map(r => {
    if (r.operatedConsolidation?.status !== 'closed') return r
    const f = r.operatedConsolidation.financials as Record<string, string>
    return { ...r, service: { fare: f.fare, tip: '0.00', serviceAmount: f.serviceAmount,
      nightAmount: f.nightAmount, vatAmount: f.vatAmount, total: f.total,
      paymentMethod: f.closedPaymentMethod ?? null } }
  })
  const total = reservations.length
  const completed = reservations.filter(r => r.status === 'completed').length
  const cancelled = reservations.filter(r => r.status === 'cancelled').length
  const revenue = reservations.reduce((s, r) => s + Number(r.service?.total ?? 0), 0)
  const byCategory = reservations.reduce<Record<string, number>>((acc, r) => {
    const key = r.category ?? 'sin_categoria'
    acc[key] = (acc[key] ?? 0) + 1
    return acc
  }, {})

  return { reservations, summary: { total, completed, cancelled, revenue }, byCategory }
}

export async function getRevenueReport(filters: ReportFilters): Promise<RevenueReport> {
  const services = await prisma.service.findMany({
    where: {
      reservation: {
        [filters.dateBasis === 'completed' ? 'completedAt' : 'scheduledAt']: { gte: filters.from, lte: filters.to },
        ...(filters.clientId ? { clientId: filters.clientId } : {}),
        ...(filters.driverId ? { driverId: filters.driverId } : {}),
        ...(filters.vehicleId ? { vehicleId: filters.vehicleId } : {}),
        status: 'completed',
      },
    },
    select: {
      fare: true,
      tip: true,
      serviceAmount: true,
      nightAmount: true,
      vatAmount: true,
      total: true,
      paymentMethod: true,
      paidAt: true,
      reservation: {
        select: {
          completedAt: true, registrationMode: true, manuallyRegularizedAt: true,
          folio: true,
          originalScheduledAt: true, originalScheduleSource: true, actualServiceAt: true,
      scheduledAt: true,
          client: { select: { id: true, name: true } },
          driver: { select: { id: true, name: true } },
        },
      },
    },
    orderBy: { reservation: { scheduledAt: 'asc' } },
  })

  const totalRevenue = services.reduce((s, v) => s + Number(v.total), 0)
  const totalFares = services.reduce((s, v) => s + Number(v.fare), 0)
  const totalTips = services.reduce((s, v) => s + Number(v.tip), 0)
  const totalService = services.reduce((s, v) => s + Number(v.serviceAmount), 0)
  const totalNight = services.reduce((s, v) => s + Number(v.nightAmount), 0)
  const totalVat = services.reduce((s, v) => s + Number(v.vatAmount), 0)

  const byPaymentMethod = services.reduce<Record<string, number>>((acc, s) => {
    const m = s.paymentMethod ?? 'unknown'
    acc[m] = (acc[m] ?? 0) + Number(s.total)
    return acc
  }, {})

  const byDriver = services.reduce<Record<string, { name: string; revenue: number; count: number }>>((acc, s) => {
    if (!s.reservation.driver) return acc
    const { id, name } = s.reservation.driver
    if (!acc[id]) acc[id] = { name, revenue: 0, count: 0 }
    acc[id].revenue += Number(s.total)
    acc[id].count += 1
    return acc
  }, {})

  return {
    services,
    summary: { totalRevenue, totalFares, totalTips, totalService, totalNight, totalVat, count: services.length },
    byPaymentMethod,
    byDriver: Object.values(byDriver).sort((a, b) => b.revenue - a.revenue),
  }
}

export interface FuelReport {
  logs: {
    id: string; liters: unknown; cost: unknown; odometer: number | null; filledAt: Date
    fuelLevelEighths: number | null; requestedAmount: unknown; previousOdometerKm: number | null
    distanceKm: number | null; pricePerLiter: unknown; efficiencyKmL: unknown
    estimatedKm: unknown; actualOperationalKm: unknown; varianceKm: unknown
    status: string; justification: string | null
    vehicle: { id: string; plate: string; brand: string; model: string }
    driver: { id: string; name: string } | null
    services: { reservation: { folio: string } }[]
  }[]
  summary: { totalLiters: number; totalCost: number; count: number }
  byVehicle: { vehicleId: string; plate: string; liters: number; cost: number; count: number }[]
}

export async function getFuelReport(filters: ReportFilters): Promise<FuelReport> {
  const logs = await prisma.fuelLog.findMany({
    where: {
      filledAt: { gte: filters.from, lte: filters.to },
      ...(filters.vehicleId ? { vehicleId: filters.vehicleId } : {}),
      ...(filters.driverId ? { driverId: filters.driverId } : {}),
    },
    select: {
      id: true,
      liters: true,
      cost: true,
      odometer: true,
      filledAt: true,
      fuelLevelEighths: true,
      requestedAmount: true,
      previousOdometerKm: true,
      distanceKm: true,
      pricePerLiter: true,
      efficiencyKmL: true,
      estimatedKm: true,
      actualOperationalKm: true,
      varianceKm: true,
      status: true,
      justification: true,
      vehicle: { select: { id: true, plate: true, brand: true, model: true } },
      driver: { select: { id: true, name: true } },
      services: { select: { reservation: { select: { folio: true } } } },
    },
    orderBy: { filledAt: 'desc' },
  })

  const totalLiters = logs.reduce((s, l) => s + Number(l.liters), 0)
  const totalCost = logs.reduce((s, l) => s + Number(l.cost), 0)

  const byVehicle = logs.reduce<Record<string, { vehicleId: string; plate: string; liters: number; cost: number; count: number }>>(
    (acc, l) => {
      const { id, plate } = l.vehicle
      if (!acc[id]) acc[id] = { vehicleId: id, plate, liters: 0, cost: 0, count: 0 }
      acc[id].liters += Number(l.liters)
      acc[id].cost += Number(l.cost)
      acc[id].count += 1
      return acc
    },
    {},
  )

  return {
    logs,
    summary: { totalLiters, totalCost, count: logs.length },
    byVehicle: Object.values(byVehicle).sort((a, b) => b.cost - a.cost),
  }
}

export interface VehicleReport {
  vehicle: { id: string; plate: string }
  revenue: number
  costs: number
  expensesCost: number
  patrimonialCost: number
  fuelCost: number
  utility: number
  tripCount: number
  fuelLiters: number
}

export async function getVehicleReport(vehicleId: string, filters: ReportFilters): Promise<VehicleReport> {
  const [balance, fuelLogs] = await Promise.all([
    getVehicleBalance(vehicleId, { from: filters.from.toISOString(), to: filters.to.toISOString() }),
    prisma.fuelLog.findMany({
      where: { vehicleId, filledAt: { gte: filters.from, lte: filters.to } },
      select: { cost: true, liters: true },
    }),
  ])

  const fuelCost = fuelLogs.reduce((s, l) => s + Number(l.cost), 0)
  const fuelLiters = fuelLogs.reduce((s, l) => s + Number(l.liters), 0)
  const costs = balance.costs + fuelCost

  return {
    vehicle: balance.vehicle,
    revenue: balance.revenue,
    costs,
    expensesCost: balance.expensesCost,
    patrimonialCost: balance.patrimonialCost,
    fuelCost,
    utility: balance.revenue - costs,
    tripCount: balance.tripCount,
    fuelLiters,
  }
}

export interface PassengerReport {
  passenger: { id: string; name: string }
  tripCount: number
  totalSpent: number
  trips: {
    id: string; folio: string; scheduledAt: Date; status: string
    service: { total: unknown } | null
  }[]
}

export async function getPassengerReport(passengerId: string, filters: ReportFilters): Promise<PassengerReport> {
  const passenger = await prisma.passenger.findUnique({
    where: { id: passengerId },
    select: { id: true, name: true },
  })
  if (!passenger) throw Object.assign(new Error('Passenger not found'), { statusCode: 404 })

  const trips = await prisma.reservation.findMany({
    where: {
      passengerId,
      requestDraft: false,
      archivedAt: null,
      scheduledAt: { gte: filters.from, lte: filters.to },
    },
    select: {
      id: true,
      folio: true,
      scheduledAt: true,
      status: true,
      service: { select: { total: true } },
    },
    orderBy: { scheduledAt: 'desc' },
  })

  const totalSpent = trips.reduce((s, t) => s + (t.service ? Number(t.service.total) : 0), 0)

  return { passenger, tripCount: trips.length, totalSpent, trips }
}

export function toCSV(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return ''
  const first = rows[0]
  if (!first) return ''
  const headers = Object.keys(first)
  const lines = [
    headers.join(','),
    ...rows.map(r =>
      headers.map(h => {
        const v = r[h]
        const str = v === null || v === undefined ? '' : String(v)
        return str.includes(',') || str.includes('"') ? `"${str.replace(/"/g, '""')}"` : str
      }).join(',')
    ),
  ]
  return lines.join('\r\n')
}
