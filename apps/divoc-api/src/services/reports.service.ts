import { prisma } from '@divoc/db'

interface TripRow {
  id: string; folio: string; passengerName: string; pickup: string; dropoff: string
  scheduledAt: Date; status: string; channel: string; passengers: number
  client: { id: string; name: string; commercialName: string | null } | null
  driver: { id: string; name: string } | null
  vehicle: { id: string; plate: string; brand: string; model: string } | null
  service: { fare: unknown; tip: unknown; total: unknown; paymentMethod: string | null } | null
}

interface ServiceRow {
  fare: unknown; tip: unknown; total: unknown; paymentMethod: string | null; paidAt: Date | null
  reservation: {
    folio: string; scheduledAt: Date
    client: { id: string; name: string } | null
    driver: { id: string; name: string } | null
  }
}

export interface TripsReport {
  reservations: TripRow[]
  summary: { total: number; completed: number; cancelled: number; revenue: number }
}

export interface RevenueReport {
  services: ServiceRow[]
  summary: { totalRevenue: number; totalFares: number; totalTips: number; count: number }
  byPaymentMethod: Record<string, number>
  byDriver: { name: string; revenue: number; count: number }[]
}

export interface ReportFilters {
  from: Date
  to: Date
  clientId?: string
  driverId?: string
  status?: string
}

export async function getTripsReport(filters: ReportFilters): Promise<TripsReport> {
  const reservations = await prisma.reservation.findMany({
    where: {
      scheduledAt: { gte: filters.from, lte: filters.to },
      ...(filters.clientId ? { clientId: filters.clientId } : {}),
      ...(filters.driverId ? { driverId: filters.driverId } : {}),
      ...(filters.status ? { status: filters.status as never } : {}),
    },
    select: {
      id: true,
      folio: true,
      passengerName: true,
      pickup: true,
      dropoff: true,
      scheduledAt: true,
      status: true,
      channel: true,
      passengers: true,
      client: { select: { id: true, name: true, commercialName: true } },
      driver: { select: { id: true, name: true } },
      vehicle: { select: { id: true, plate: true, brand: true, model: true } },
      service: { select: { fare: true, tip: true, total: true, paymentMethod: true } },
    },
    orderBy: { scheduledAt: 'asc' },
  })

  const total = reservations.length
  const completed = reservations.filter(r => r.status === 'completed').length
  const cancelled = reservations.filter(r => r.status === 'cancelled').length
  const revenue = reservations.reduce((s, r) => s + (r.service ? Number(r.service.total) : 0), 0)

  return { reservations, summary: { total, completed, cancelled, revenue } }
}

export async function getRevenueReport(filters: ReportFilters): Promise<RevenueReport> {
  const services = await prisma.service.findMany({
    where: {
      reservation: {
        scheduledAt: { gte: filters.from, lte: filters.to },
        ...(filters.clientId ? { clientId: filters.clientId } : {}),
        ...(filters.driverId ? { driverId: filters.driverId } : {}),
        status: 'completed',
      },
    },
    select: {
      fare: true,
      tip: true,
      total: true,
      paymentMethod: true,
      paidAt: true,
      reservation: {
        select: {
          folio: true,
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
    summary: { totalRevenue, totalFares, totalTips, count: services.length },
    byPaymentMethod,
    byDriver: Object.values(byDriver).sort((a, b) => b.revenue - a.revenue),
  }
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
