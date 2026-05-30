import type { FastifyInstance } from 'fastify'
import { requireRole } from '../middleware/rbac'
import { getTripsReport, getRevenueReport, toCSV } from '../services/reports.service'

const opsAdmin = requireRole('admin', 'ops')

function parseFilters(query: Record<string, string>) {
  const from = query.from ? new Date(query.from) : (() => { const d = new Date(); d.setDate(1); d.setHours(0,0,0,0); return d })()
  const to   = query.to   ? new Date(query.to)   : new Date()
  return {
    from,
    to,
    clientId: query.clientId || undefined,
    driverId: query.driverId || undefined,
    status:   query.status   || undefined,
  }
}

export async function reportRoutes(app: FastifyInstance): Promise<void> {
  // ---- Trips report (JSON + CSV) ----
  app.get('/api/reports/trips', { preHandler: opsAdmin }, async (request, reply) => {
    const filters = parseFilters(request.query as Record<string, string>)
    const data = await getTripsReport(filters)

    if ((request.query as Record<string, string>).format === 'csv') {
      const rows = data.reservations.map(r => ({
        folio: r.folio,
        fecha: new Date(r.scheduledAt).toLocaleDateString('es-MX'),
        hora: new Date(r.scheduledAt).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' }),
        pasajero: r.passengerName,
        origen: r.pickup,
        destino: r.dropoff,
        estatus: r.status,
        canal: r.channel,
        pasajeros: r.passengers,
        cliente: r.client?.name ?? '',
        chofer: r.driver?.name ?? '',
        vehiculo: r.vehicle ? `${r.vehicle.brand} ${r.vehicle.model} ${r.vehicle.plate}` : '',
        tarifa: r.service ? Number(r.service.fare).toFixed(2) : '',
        propina: r.service ? Number(r.service.tip).toFixed(2) : '',
        total: r.service ? Number(r.service.total).toFixed(2) : '',
        metodo_pago: r.service?.paymentMethod ?? '',
      }))
      reply.header('Content-Type', 'text/csv; charset=utf-8')
      reply.header('Content-Disposition', `attachment; filename="reporte-viajes-${filters.from.toISOString().slice(0,10)}.csv"`)
      return reply.send('﻿' + toCSV(rows))
    }

    return reply.send(data)
  })

  // ---- Revenue report (JSON + CSV) ----
  app.get('/api/reports/revenue', { preHandler: opsAdmin }, async (request, reply) => {
    const filters = parseFilters(request.query as Record<string, string>)
    const data = await getRevenueReport(filters)

    if ((request.query as Record<string, string>).format === 'csv') {
      const rows = data.services.map(s => ({
        folio: s.reservation.folio,
        fecha: new Date(s.reservation.scheduledAt).toLocaleDateString('es-MX'),
        cliente: s.reservation.client?.name ?? '',
        chofer: s.reservation.driver?.name ?? '',
        tarifa: Number(s.fare).toFixed(2),
        propina: Number(s.tip).toFixed(2),
        total: Number(s.total).toFixed(2),
        metodo_pago: s.paymentMethod ?? '',
        fecha_cobro: s.paidAt ? new Date(s.paidAt).toLocaleDateString('es-MX') : '',
      }))
      reply.header('Content-Type', 'text/csv; charset=utf-8')
      reply.header('Content-Disposition', `attachment; filename="reporte-ingresos-${filters.from.toISOString().slice(0,10)}.csv"`)
      return reply.send('﻿' + toCSV(rows))
    }

    return reply.send(data)
  })
}
