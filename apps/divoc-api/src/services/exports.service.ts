import { readForaneoPricing } from '@divoc/shared-types'

function foraneoDescription(value: unknown): string {
  const p = readForaneoPricing(value)
  return p ? `Distancia recorrida: ${p.distanceKm} km × $${p.ratePerKm}/km = $${p.distanceAmount}\n${p.concepts.map(line => `${line.description}: $${line.amount.toFixed(2)}`).join('\n')}${p.settlement ? `\nAdicionales COT: $${(p.settlement.tolls + p.settlement.floorFee + p.settlement.pets + p.settlement.additionalPurchases).toFixed(2)}` : ''}${p.closeBreakdown ? `\nDescuento COT: -$${p.closeBreakdown.discountAmount}` : ''}` : ''
}
import { prisma, Prisma } from '@divoc/db'
import { businessDateKey, businessDateTimeToInstant, type ExportCatalogItem, type ExportQuery, type ExportReportKey, type JwtPayload } from '@divoc/shared-types'
import { getIncomeStatement, getBalanceSheet, getCashFlowStatement } from './accounting.service'
import { getTripsReport, getRevenueReport, getFuelReport, getVehicleReport } from './reports.service'
import type { ExportCell, ExportDataset, ExportRow } from './export-renderer'

const MAX_EXPORT_ROWS = 25_000

export const exportCatalog: ExportCatalogItem[] = [
  { key: 'trips', title: 'Viajes', description: 'Reservaciones y resultados del periodo', group: 'operation', adminOnly: false, filters: ['from', 'to', 'clientId', 'driverId', 'vehicleId', 'category', 'status'] },
  { key: 'revenue', title: 'Servicios e ingresos', description: 'Servicios cerrados y cobranza', group: 'operation', adminOnly: false, filters: ['from', 'to', 'clientId', 'driverId', 'vehicleId'] },
  { key: 'operational_notes', title: 'Notas operativas', description: 'Alertas y seguimiento del Centro de Control', group: 'operation', adminOnly: false, filters: ['from', 'to', 'status'] },
  { key: 'drivers', title: 'Choferes', description: 'Directorio, modalidad y disponibilidad', group: 'people', adminOnly: false, filters: ['status'] },
  { key: 'passengers', title: 'Pasajeros', description: 'Directorio operativo de pasajeros', group: 'people', adminOnly: false, filters: ['clientId', 'status'] },
  { key: 'clients', title: 'Clientes', description: 'Directorio comercial y condiciones de crédito', group: 'people', adminOnly: false, filters: ['status'] },
  { key: 'client_statements', title: 'Estados de cuenta', description: 'Saldos y facturas por cliente', group: 'finance', adminOnly: false, filters: ['clientId', 'from', 'to'] },
  { key: 'vehicles', title: 'Unidades', description: 'Inventario y estado de flotilla', group: 'fleet', adminOnly: false, filters: ['status'] },
  { key: 'vehicle_profitability', title: 'Rentabilidad por unidad', description: 'Ingresos, costos y utilidad', group: 'fleet', adminOnly: false, filters: ['from', 'to', 'vehicleId'] },
  { key: 'fuel', title: 'Combustible', description: 'Cargas, litros y costo por unidad', group: 'fleet', adminOnly: false, filters: ['from', 'to', 'driverId', 'vehicleId'] },
  { key: 'vehicle_expenses', title: 'Gastos de flotilla', description: 'Gastos operativos por unidad', group: 'fleet', adminOnly: false, filters: ['from', 'to', 'vehicleId', 'category'] },
  { key: 'patrimonial', title: 'Patrimonial', description: 'Mantenimiento, limpieza y revisiones', group: 'fleet', adminOnly: false, filters: ['from', 'to', 'vehicleId', 'category', 'status'] },
  { key: 'invoices', title: 'Facturas', description: 'Facturación y cuentas por cobrar', group: 'finance', adminOnly: false, filters: ['from', 'to', 'clientId', 'status'] },
  { key: 'payments', title: 'Pagos', description: 'Cobros recibidos y referencias', group: 'finance', adminOnly: false, filters: ['from', 'to'] },
  { key: 'accounting_entries', title: 'Movimientos contables', description: 'Ingresos y egresos generales', group: 'finance', adminOnly: false, filters: ['from', 'to', 'driverId', 'vehicleId', 'category', 'status'] },
  { key: 'income_statement', title: 'Estado de resultados', description: 'Ingresos, egresos y utilidad', group: 'finance', adminOnly: false, filters: ['from', 'to'] },
  { key: 'balance_sheet', title: 'Balance general', description: 'Activo, pasivo y capital estimado', group: 'finance', adminOnly: false, filters: ['asOf'] },
  { key: 'cash_flow', title: 'Flujo de efectivo', description: 'Entradas, salidas y flujo neto', group: 'finance', adminOnly: false, filters: ['from', 'to'] },
  { key: 'rate_catalog', title: 'Tarifario', description: 'Grupos y tarifas vigentes', group: 'configuration', adminOnly: false, filters: [] },
  { key: 'audit_logs', title: 'Auditoría', description: 'Accesos, cambios y exportaciones', group: 'governance', adminOnly: true, filters: ['from', 'to', 'status'] },
]

type Filters = Omit<ExportQuery, 'format'>

function dates(filters: Filters): { from: Date; to: Date } {
  const to = filters.to ? new Date(filters.to) : new Date()
  const from = filters.from
    ? new Date(filters.from)
    : businessDateTimeToInstant(`${businessDateKey(to).slice(0, 7)}-01`, '00:00')
  return { from, to }
}

function filterLabels(filters: Filters): Record<string, string> {
  return Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== undefined) as [string, string][])
}

function number(value: unknown): number {
  return value === null || value === undefined ? 0 : Number(value)
}

function nullableNumber(value: unknown): number | null {
  return value === null || value === undefined ? null : Number(value)
}

function rowCount(dataset: ExportDataset): number {
  return dataset.sheets.reduce((total, sheet) => total + sheet.rows.length, 0)
}

function assertLimit(dataset: ExportDataset): ExportDataset {
  if (rowCount(dataset) > MAX_EXPORT_ROWS) {
    throw Object.assign(new Error('La exportación supera 25,000 filas; reduce el periodo o los filtros.'), { statusCode: 413 })
  }
  return dataset
}

function dataset(key: ExportReportKey, filters: Filters, summary: Record<string, ExportCell>, sheets: ExportDataset['sheets']): ExportDataset {
  const item = exportCatalog.find(entry => entry.key === key)!
  return assertLimit({
    title: item.title,
    filename: `${key}-${businessDateKey()}`,
    filters: filterLabels(filters),
    summary,
    sheets,
  })
}

function objectRows(value: unknown, prefix = ''): ExportRow[] {
  if (value === null || typeof value !== 'object' || value instanceof Date || value instanceof Prisma.Decimal) {
    return [{ Concepto: prefix || 'Valor', Valor: value instanceof Prisma.Decimal ? value.toNumber() : value as ExportCell }]
  }
  return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) =>
    objectRows(child, prefix ? `${prefix} · ${key}` : key),
  )
}

export function catalogForRole(role: JwtPayload['role']): ExportCatalogItem[] {
  return exportCatalog.filter(item => !item.adminOnly || role === 'admin')
}

export async function buildExport(key: ExportReportKey, filters: Filters): Promise<ExportDataset> {
  const { from, to } = dates(filters)

  if (key === 'trips') {
    const report = await getTripsReport({
      dateBasis: filters.dateBasis,
      from, to, clientId: filters.clientId, driverId: filters.driverId,
      vehicleId: filters.vehicleId, category: filters.category, status: filters.status,
    })
    const rows = report.reservations.map(r => ({
      Folio: r.folio, Fecha: r.scheduledAt, 'Programado original / base migrada': r.originalScheduledAt, 'Origen del dato': r.originalScheduleSource, 'Inicio real': r.actualServiceAt, Pasajero: r.passengerName,
      Realizado: r.completedAt, Capturado: r.createdAt, Registro: r.manuallyRegularizedAt ? 'Regularización manual' : r.registrationMode === 'historical' ? 'Extemporáneo' : 'Ordinario',
      Origen: r.pickup, Destino: r.dropoff, Categoría: r.category,
      Estatus: r.status, Canal: r.channel, Cliente: r.client?.name ?? null,
      Chofer: r.driver?.name ?? null, Unidad: r.vehicle?.plate ?? null,
      Tarifa: number(r.service?.fare), Propina: number(r.service?.tip), Servicio: number(r.service?.serviceAmount),
      FdH: number(r.service?.nightAmount), IVA: number(r.service?.vatAmount), Total: number(r.service?.total),
    }))
    return dataset(key, filters, {
      Viajes: report.summary.total, Completados: report.summary.completed,
      Cancelados: report.summary.cancelled, Ingresos: report.summary.revenue,
    }, [{ name: 'Viajes', rows }, { name: 'Por categoría', rows: Object.entries(report.byCategory).map(([Categoría, Cantidad]) => ({ Categoría, Cantidad })) }])
  }

  if (key === 'revenue') {
    const report = await getRevenueReport({
      dateBasis: filters.dateBasis,
      from, to, clientId: filters.clientId, driverId: filters.driverId, vehicleId: filters.vehicleId,
    })
    const rows = report.services.map(s => ({
      Folio: s.reservation.folio, Fecha: s.reservation.scheduledAt, 'Programado original / base migrada': s.reservation.originalScheduledAt, 'Origen del dato': s.reservation.originalScheduleSource, 'Inicio real': s.reservation.actualServiceAt,
      Realizado: s.reservation.completedAt, Registro: s.reservation.manuallyRegularizedAt ? 'Regularización manual' : s.reservation.registrationMode === 'historical' ? 'Extemporáneo' : 'Ordinario',
      Cliente: s.reservation.client?.name ?? null, Chofer: s.reservation.driver?.name ?? null,
      Tarifa: number(s.fare), Propina: number(s.tip), Servicio: number(s.serviceAmount),
      FdH: number(s.nightAmount), IVA: number(s.vatAmount), Total: number(s.total),
      Método: s.paymentMethod, Cobrado: s.paidAt,
    }))
    return dataset(key, filters, {
      Servicios: report.summary.count, Ingresos: report.summary.totalRevenue,
      Tarifas: report.summary.totalFares, Propinas: report.summary.totalTips,
      Servicio: report.summary.totalService, FdH: report.summary.totalNight, IVA: report.summary.totalVat,
    }, [{ name: 'Servicios', rows }, { name: 'Por chofer', rows: report.byDriver.map(d => ({ Chofer: d.name, Servicios: d.count, Ingresos: d.revenue })) }])
  }

  if (key === 'fuel') {
    const report = await getFuelReport({ from, to, driverId: filters.driverId, vehicleId: filters.vehicleId })
    return dataset(key, filters, {
      Cargas: report.summary.count, Litros: report.summary.totalLiters, Costo: report.summary.totalCost,
    }, [{ name: 'Cargas', rows: report.logs.map(l => ({
      Fecha: l.filledAt, Unidad: l.vehicle.plate, Vehículo: `${l.vehicle.brand} ${l.vehicle.model}`,
      Chofer: l.driver?.name ?? null,
      'Nivel combustible': l.fuelLevelEighths === null ? null : `${l.fuelLevelEighths}/8`,
      'Monto solicitado': nullableNumber(l.requestedAmount), 'Monto cargado': number(l.cost),
      'Odómetro anterior': l.previousOdometerKm, 'Odómetro actual': l.odometer,
      'Kilómetros recorridos': l.distanceKm, 'Litros cargados': number(l.liters),
      'Precio por litro': nullableNumber(l.pricePerLiter), 'Rendimiento km/L': nullableNumber(l.efficiencyKmL),
      'Kilómetros estimados': nullableNumber(l.estimatedKm), 'Kilómetros reales': nullableNumber(l.actualOperationalKm),
      'Variación KM': nullableNumber(l.varianceKm),
      Servicios: l.services.map(link => link.reservation.folio).join(', ') || null,
      Estado: l.status, Justificación: l.justification,
    })) }, { name: 'Por unidad', rows: report.byVehicle.map(v => ({ Unidad: v.plate, Cargas: v.count, Litros: v.liters, Costo: v.cost })) }])
  }

  if (key === 'operational_notes') {
    const notes = await prisma.operationalNote.findMany({
      where: {
        createdAt: { gte: from, lte: to },
        ...(filters.status === 'open' ? { resolvedAt: null } : filters.status === 'resolved' ? { resolvedAt: { not: null } } : {}),
      },
      select: { message: true, severity: true, createdAt: true, resolvedAt: true, reservation: { select: { folio: true } }, createdBy: { select: { name: true } }, resolvedBy: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
    })
    return dataset(key, filters, { Notas: notes.length, Abiertas: notes.filter(n => !n.resolvedAt).length }, [{ name: 'Notas', rows: notes.map(n => ({
      Fecha: n.createdAt, Severidad: n.severity, Servicio: n.reservation?.folio ?? null,
      Mensaje: n.message, Creó: n.createdBy?.name ?? null, Resuelta: n.resolvedAt, Resolvió: n.resolvedBy?.name ?? null,
    })) }])
  }

  if (key === 'drivers') {
    const rows = await prisma.driver.findMany({
      where: filters.status ? { status: filters.status as never } : undefined,
      select: { name: true, phone: true, email: true, license: true, licenseExpiry: true, status: true, modality: true, commissionPct: true, baseSalary: true, rating: true, notes: true, createdAt: true },
      orderBy: { name: 'asc' },
    })
    return dataset(key, filters, { Choferes: rows.length }, [{ name: 'Choferes', rows: rows.map(r => ({
      Nombre: r.name, Teléfono: r.phone, Correo: r.email, Licencia: r.license, Vencimiento: r.licenseExpiry,
      Estatus: r.status, Modalidad: r.modality, Comisión: number(r.commissionPct), Sueldo: number(r.baseSalary),
      Calificación: number(r.rating), Notas: r.notes, Alta: r.createdAt,
    })) }])
  }

  if (key === 'passengers') {
    const rows = await prisma.passenger.findMany({
      where: { ...(filters.clientId ? { clientId: filters.clientId } : {}), ...(filters.status ? { active: filters.status === 'active' } : {}) },
      select: { name: true, phone: true, email: true, frequent: true, active: true, position: true, department: true, nationality: true, costCenter: true, notes: true, client: { select: { name: true } }, createdAt: true },
      orderBy: { name: 'asc' },
    })
    return dataset(key, filters, { Pasajeros: rows.length, Frecuentes: rows.filter(r => r.frequent).length }, [{ name: 'Pasajeros', rows: rows.map(r => ({
      Nombre: r.name, Cliente: r.client?.name ?? null, Teléfono: r.phone, Correo: r.email,
      Puesto: r.position, Departamento: r.department, Nacionalidad: r.nationality,
      'Centro de costo': r.costCenter, Frecuente: r.frequent, Activo: r.active, Notas: r.notes, Alta: r.createdAt,
    })) }])
  }

  if (key === 'clients') {
    const rows = await prisma.client.findMany({
      where: filters.status ? { active: filters.status === 'active' } : undefined,
      select: { rfc: true, name: true, commercialName: true, address: true, phone: true, email: true, contactName: true, contactRole: true, creditDays: true, creditLimit: true, paymentTerms: true, tipAllowed: true, vatRate: true, contractType: true, active: true, rateGroup: { select: { name: true } }, createdAt: true },
      orderBy: { name: 'asc' },
    })
    return dataset(key, filters, { Clientes: rows.length, Activos: rows.filter(r => r.active).length }, [{ name: 'Clientes', rows: rows.map(r => ({
      RFC: r.rfc, Razón: r.name, Comercial: r.commercialName, Dirección: r.address,
      Teléfono: r.phone, Correo: r.email, Contacto: r.contactName, Puesto: r.contactRole,
      'Días crédito': r.creditDays, 'Límite crédito': number(r.creditLimit), Condiciones: r.paymentTerms,
      Propina: r.tipAllowed, IVA: r.vatRate === 'reduced_8' ? '8%' : '16%', Contrato: r.contractType,
      Tarifario: r.rateGroup?.name ?? null, Activo: r.active, Alta: r.createdAt,
    })) }])
  }

  if (key === 'client_statements') {
    const clients = await prisma.client.findMany({ where: filters.clientId ? { id: filters.clientId } : {}, select: { id: true, rfc: true, name: true } })
    const invoices = await prisma.invoice.findMany({
      where: {
        ...(filters.clientId ? { clientId: filters.clientId } : {}),
        ...((filters.from || filters.to) ? { issuedAt: { gte: from, lte: to } } : {}),
      },
      select: { folio: true, purpose: true, amount: true, amountPaid: true, currency: true, status: true, issuedAt: true, dueAt: true, recipientName: true, client: { select: { rfc: true, name: true } } },
      orderBy: { issuedAt: 'desc' },
    })
    const accountInvoices = invoices.filter(invoice => invoice.purpose === 'standard' || invoice.purpose === 'final')
    const total = accountInvoices.reduce((sum, inv) => sum + number(inv.amount), 0)
    const paid = accountInvoices.reduce((sum, inv) => sum + number(inv.amountPaid), 0)
    return dataset(key, filters, { Clientes: clients.length, Facturado: total, Pagado: paid, Saldo: total - paid }, [{ name: 'Facturas', rows: invoices.map(i => ({
      Cliente: i.client?.name ?? i.recipientName ?? 'Cuenta personal', RFC: i.client?.rfc ?? null, Folio: i.folio, Emisión: i.issuedAt, Vencimiento: i.dueAt,
      Tipo: i.purpose, Estatus: i.status, Moneda: i.currency, Monto: number(i.amount), Pagado: number(i.amountPaid), Saldo: number(i.amount) - number(i.amountPaid),
    })) }])
  }

  if (key === 'vehicles') {
    const rows = await prisma.vehicle.findMany({
      where: filters.status ? { status: filters.status as never } : undefined,
      select: { plate: true, econNumber: true, ownerName: true, vehicleType: true, brand: true, model: true, year: true, color: true, capacity: true, vin: true, oilType: true, sentriStatus: true, status: true, lastService: true, nextService: true, pettyCashBalance: true, notes: true, createdAt: true },
      orderBy: { plate: 'asc' },
    })
    return dataset(key, filters, { Unidades: rows.length }, [{ name: 'Unidades', rows: rows.map(r => ({
      Placa: r.plate, Económico: r.econNumber, Propietario: r.ownerName, Tipo: r.vehicleType,
      Marca: r.brand, Modelo: r.model, Año: r.year, Color: r.color, Capacidad: r.capacity, VIN: r.vin,
      Aceite: r.oilType, SENTRI: r.sentriStatus, Estatus: r.status, 'Último servicio': r.lastService,
      'Próximo servicio': r.nextService, 'Caja chica': number(r.pettyCashBalance), Notas: r.notes, Alta: r.createdAt,
    })) }])
  }

  if (key === 'vehicle_profitability') {
    const vehicles = await prisma.vehicle.findMany({ where: filters.vehicleId ? { id: filters.vehicleId } : {}, select: { id: true } })
    const reports = await Promise.all(vehicles.map(v => getVehicleReport(v.id, { from, to })))
    return dataset(key, filters, {
      Unidades: reports.length, Ingresos: reports.reduce((s, r) => s + r.revenue, 0),
      Costos: reports.reduce((s, r) => s + r.costs, 0), Utilidad: reports.reduce((s, r) => s + r.utility, 0),
    }, [{ name: 'Rentabilidad', rows: reports.map(r => ({
      Unidad: r.vehicle.plate, Viajes: r.tripCount, Ingresos: r.revenue, Combustible: r.fuelCost,
      'Gastos operativos': r.expensesCost, Patrimonial: r.patrimonialCost, Costos: r.costs, Utilidad: r.utility, Litros: r.fuelLiters,
    })) }])
  }

  if (key === 'vehicle_expenses') {
    const rows = await prisma.vehicleExpense.findMany({
      where: { incurredAt: { gte: from, lte: to }, ...(filters.vehicleId ? { vehicleId: filters.vehicleId } : {}), ...(filters.category ? { category: filters.category as never } : {}) },
      select: { category: true, amount: true, incurredAt: true, description: true, receiptUrl: true, vehicle: { select: { plate: true } }, recordedBy: { select: { name: true } } },
      orderBy: { incurredAt: 'desc' },
    })
    return dataset(key, filters, { Gastos: rows.length, Total: rows.reduce((s, r) => s + number(r.amount), 0) }, [{ name: 'Gastos', rows: rows.map(r => ({
      Fecha: r.incurredAt, Unidad: r.vehicle.plate, Categoría: r.category, Monto: number(r.amount),
      Descripción: r.description, Comprobante: r.receiptUrl, Registró: r.recordedBy?.name ?? null,
    })) }])
  }

  if (key === 'patrimonial') {
    const rows = await prisma.patrimonialRecord.findMany({
      where: { startedAt: { gte: from, lte: to }, ...(filters.vehicleId ? { vehicleId: filters.vehicleId } : {}), ...(filters.status ? { status: filters.status as never } : {}), ...(filters.category ? { type: filters.category as never } : {}) },
      select: { type: true, status: true, priority: true, availabilityMode: true, startedAt: true, estimatedEndAt: true, completedAt: true, destination: true, provider: true, responsible: true, estimatedCost: true, finalCost: true, notes: true, dropoffDriver: { select: { name: true } }, pickupDriver: { select: { name: true } }, vehicle: { select: { plate: true } } },
      orderBy: { startedAt: 'desc' },
    })
    return dataset(key, filters, { Registros: rows.length, 'Costo final': rows.reduce((s, r) => s + number(r.finalCost), 0) }, [{ name: 'Patrimonial', rows: rows.map(r => ({
      Unidad: r.vehicle.plate, Tipo: r.type, Estatus: r.status, Prioridad: r.priority,
      Modalidad: r.availabilityMode, Destino: r.destination,
      Inicio: r.startedAt, 'Fin estimado': r.estimatedEndAt, Completado: r.completedAt,
      'Chofer entrega': r.dropoffDriver?.name ?? null, 'Chofer recogida': r.pickupDriver?.name ?? null,
      Proveedor: r.provider, Responsable: r.responsible, Estimado: number(r.estimatedCost),
      Final: number(r.finalCost), Notas: r.notes,
    })) }])
  }

  if (key === 'invoices') {
    const rows = await prisma.invoice.findMany({
      where: { issuedAt: { gte: from, lte: to }, ...(filters.clientId ? { clientId: filters.clientId } : {}), ...(filters.status ? { status: filters.status as never } : {}) },
      select: { folio: true, uuid: true, documentType: true, purpose: true, billingScope: true, recipientName: true, subjectPassengerName: true, amount: true, amountPaid: true, currency: true, issuedAt: true, dueAt: true, status: true, pdfUrl: true, xmlUrl: true, evidenceNotes: true, notes: true, client: { select: { rfc: true, name: true } }, _count: { select: { services: true, lines: true, payments: true, paymentApplications: { where: { replacements: { none: {} } } }, reminders: true } } },
      orderBy: { issuedAt: 'desc' },
    })
    return dataset(key, filters, { Facturas: rows.length, Total: rows.reduce((s, r) => s + number(r.amount), 0), Saldo: rows.reduce((s, r) => s + number(r.amount) - number(r.amountPaid), 0) }, [{ name: 'Facturas', rows: rows.map(r => ({
      Documento: r.documentType === 'credit_note' ? 'Nota de crédito' : 'Factura', Propósito: r.purpose, Alcance: r.billingScope === 'segment' ? 'Tramo completo' : 'Por pasajero', Folio: r.folio, UUID: r.uuid, Cliente: r.client?.name ?? r.recipientName ?? 'Cuenta personal', RFC: r.client?.rfc ?? null, Pasajero: r.subjectPassengerName, Emisión: r.issuedAt,
      Vencimiento: r.dueAt, Estatus: r.status, Moneda: r.currency, Monto: number(r.amount),
      Pagado: number(r.amountPaid), Saldo: number(r.amount) - number(r.amountPaid),
      Servicios: r._count.lines || r._count.services, Pagos: r._count.payments + r._count.paymentApplications, Recordatorios: r._count.reminders,
      PDF: r.pdfUrl, XML: r.xmlUrl, Evidencia: r.evidenceNotes, Notas: r.notes,
    })) }])
  }

  if (key === 'payments') {
    const rows = await prisma.payment.findMany({
      where: { receivedAt: { gte: from, lte: to } },
      select: { kind: true, amount: true, method: true, reference: true, receivedAt: true, notes: true, paymentRequest: { select: { folio: true, client: { select: { name: true } } } }, invoice: { select: { folio: true, client: { select: { name: true } } } }, service: { select: { reservation: { select: { folio: true } } } }, recordedBy: { select: { name: true } } },
      orderBy: { receivedAt: 'desc' },
    })
    return dataset(key, filters, { Pagos: rows.length, Total: rows.reduce((s, r) => s + number(r.amount), 0) }, [{ name: 'Pagos', rows: rows.map(r => ({
      Fecha: r.receivedAt, Tipo: r.kind, Cliente: r.invoice?.client?.name ?? r.paymentRequest?.client?.name ?? null, Factura: r.invoice?.folio ?? null, Solicitud: r.paymentRequest?.folio ?? null,
      Servicio: r.service?.reservation.folio ?? null, Método: r.method, Referencia: r.reference,
      Monto: number(r.amount), Registró: r.recordedBy?.name ?? null, Notas: r.notes,
    })) }])
  }

  if (key === 'accounting_entries') {
    const rows = await prisma.accountingEntry.findMany({
      where: { occurredAt: { gte: from, lte: to }, ...(filters.status ? { type: filters.status as never } : {}), ...(filters.category ? { category: filters.category as never } : {}), ...(filters.vehicleId ? { vehicleId: filters.vehicleId } : {}), ...(filters.driverId ? { driverId: filters.driverId } : {}) },
      select: { type: true, category: true, amount: true, currency: true, description: true, occurredAt: true, paymentMethod: true, receiptUrl: true, vehicle: { select: { plate: true } }, driver: { select: { name: true } }, recordedBy: { select: { name: true } }, createdAt: true },
      orderBy: { occurredAt: 'desc' },
    })
    return dataset(key, filters, { Movimientos: rows.length, Ingresos: rows.filter(r => r.type === 'income').reduce((s, r) => s + number(r.amount), 0), Egresos: rows.filter(r => r.type === 'expense').reduce((s, r) => s + number(r.amount), 0) }, [{ name: 'Movimientos', rows: rows.map(r => ({
      Tipo: r.type, Categoría: r.category, Fecha: r.occurredAt, Monto: number(r.amount), Moneda: r.currency,
      Descripción: r.description, Método: r.paymentMethod, Unidad: r.vehicle?.plate ?? null,
      Chofer: r.driver?.name ?? null, Comprobante: r.receiptUrl, Registró: r.recordedBy?.name ?? null, Alta: r.createdAt,
    })) }])
  }

  if (key === 'income_statement') {
    const statement = await getIncomeStatement(from, to)
    return dataset(key, filters, { 'Utilidad neta': statement.netIncome }, [{ name: 'Estado de resultados', rows: objectRows(statement) }])
  }
  if (key === 'balance_sheet') {
    const statement = await getBalanceSheet(filters.asOf ? new Date(filters.asOf) : to)
    return dataset(key, filters, { 'Total activo': statement.assets.total, 'Total pasivo': statement.liabilities.total, Capital: statement.equity.total }, [{ name: 'Balance general', rows: objectRows(statement) }])
  }
  if (key === 'cash_flow') {
    const statement = await getCashFlowStatement(from, to)
    return dataset(key, filters, { 'Flujo neto': statement.netCashFlow }, [{ name: 'Flujo de efectivo', rows: objectRows(statement) }])
  }

  if (key === 'rate_catalog') {
    const groups = await prisma.rateGroup.findMany({ select: { name: true, notes: true, rates: { select: { vehicleClass: true, serviceType: true, currency: true, amount: true } } }, orderBy: { name: 'asc' } })
    return dataset(key, filters, { Grupos: groups.length, Tarifas: groups.reduce((s, g) => s + g.rates.length, 0) }, [{ name: 'Tarifas', rows: groups.flatMap(g => g.rates.map(r => ({
      Grupo: g.name, Notas: g.notes, 'Clase de unidad': r.vehicleClass,
      'Tipo de servicio': r.serviceType, Moneda: r.currency, Monto: number(r.amount),
    }))) }])
  }

  const rows = await prisma.auditLog.findMany({
    where: { timestamp: { gte: from, lte: to }, ...(filters.status ? { action: filters.status as never } : {}) },
    select: { timestamp: true, action: true, resource: true, resourceId: true, userEmail: true, payload: true, ip: true, userAgent: true, user: { select: { name: true, role: true } } },
    orderBy: { timestamp: 'desc' },
  })
  return dataset('audit_logs', filters, { Eventos: rows.length }, [{ name: 'Auditoría', rows: rows.map(r => ({
    Fecha: r.timestamp, Acción: r.action, Recurso: r.resource, 'ID recurso': r.resourceId,
    Usuario: r.user?.name ?? r.userEmail, Rol: r.user?.role ?? null, IP: r.ip,
    Navegador: r.userAgent, Detalle: r.payload ? JSON.stringify(r.payload) : null,
  })) }])
}

export async function buildReservationLog(reservationId: string): Promise<ExportDataset> {
  const reservation = await prisma.reservation.findUnique({
    where: { id: reservationId },
    select: { folio: true, passengerName: true, originalScheduledAt: true, originalScheduleSource: true, actualServiceAt: true, scheduledAt: true, pickup: true, dropoff: true, itineraryId: true },
  })
  if (!reservation) throw Object.assign(new Error('Reservación no encontrada'), { statusCode: 404 })
  const events = await prisma.reservationEvent.findMany({
    where: { reservationId },
    select: { type: true, source: true, actorName: true, previousValue: true, newValue: true, reason: true, metadata: true, durationSeconds: true, createdAt: true },
    orderBy: { createdAt: 'asc' },
  })
  return assertLimit({
    title: `Bitácora del tramo ${reservation.folio}`,
    filename: `bitacora-${reservation.folio}`,
    filters: {},
    summary: { Pasajero: reservation.passengerName, Fecha: reservation.scheduledAt, 'Original / base migrada': reservation.originalScheduledAt, 'Origen del dato': reservation.originalScheduleSource, 'Inicio real': reservation.actualServiceAt, Origen: reservation.pickup, Destino: reservation.dropoff },
    sheets: [{ name: 'Bitácora', rows: events.map(e => ({
      Fecha: e.createdAt, Evento: e.type, Fuente: e.source, Actor: e.actorName,
      Anterior: e.previousValue, Nuevo: e.newValue, Motivo: e.reason, 'Detalle del ajuste': e.metadata ? JSON.stringify(e.metadata) : null, 'Duración (seg)': e.durationSeconds,
    })) }],
  })
}

export async function buildItineraryLog(itineraryId: string): Promise<ExportDataset> {
  const itinerary = await prisma.itinerary.findUnique({
    where: { id: itineraryId },
    select: { folio: true, reservations: { select: { id: true, folio: true, itinerarySequence: true }, orderBy: { itinerarySequence: 'asc' } } },
  })
  if (!itinerary) throw Object.assign(new Error('Servicio no encontrado'), { statusCode: 404 })
  const ids = itinerary.reservations.map(r => r.id)
  const events = await prisma.reservationEvent.findMany({
    where: { reservationId: { in: ids } },
    select: { reservationId: true, type: true, source: true, actorName: true, previousValue: true, newValue: true, reason: true, metadata: true, durationSeconds: true, createdAt: true },
    orderBy: { createdAt: 'asc' },
  })
  const reservations = new Map(itinerary.reservations.map(r => [r.id, r]))
  return assertLimit({
    title: `Bitácora del servicio ${itinerary.folio}`,
    filename: `bitacora-servicio-${itinerary.folio}`,
    filters: {},
    summary: { Tramos: itinerary.reservations.length, Eventos: events.length },
    sheets: [{ name: 'Bitácora del servicio', rows: events.map(e => {
      const reservation = reservations.get(e.reservationId)!
      return {
        Fecha: e.createdAt, Tramo: reservation.itinerarySequence, Folio: reservation.folio,
        Evento: e.type, Fuente: e.source, Actor: e.actorName, Anterior: e.previousValue,
        Nuevo: e.newValue, Motivo: e.reason, 'Detalle del ajuste': e.metadata ? JSON.stringify(e.metadata) : null, 'Duración (seg)': e.durationSeconds,
      }
    }) }],
  })
}

export async function buildServiceNote(noteId: string): Promise<ExportDataset> {
  const note = await prisma.serviceNote.findUnique({
    where: { id: noteId },
    select: {
      itineraryId: true,
      folio: true,
      version: true,
      status: true,
      billingScope: true,
      issuedAt: true,
      currency: true,
      budgetTotal: true,
      waitingTotal: true,
      adjustmentTotal: true,
      fareTotal: true,
      tipTotal: true,
      serviceTotal: true,
      nightTotal: true,
      vatTotal: true,
      total: true,
      itinerary: { select: { folio: true } },
      client: { select: { name: true, rfc: true } },
      recipientName: true,
      recipientClient: { select: { rfc: true } },
      passengerName: true,
      issuedBy: { select: { name: true } },
      lines: {
        orderBy: { sequence: 'asc' },
        select: {
          sequence: true,
          reservationFolio: true,
          scheduledAt: true,
          passengerName: true,
          pickup: true,
          dropoff: true,
          terminalStatus: true,
          foraneoPricing: true,
          budgetAmount: true,
          waitingCost: true,
          adjustment: true,
          fare: true,
          tip: true,
          tipPercent: true,
          serviceAmount: true,
          nightAmount: true,
          vatRate: true,
          vatAmount: true,
          total: true,
        },
      },
    },
  })
  if (!note) throw Object.assign(new Error('Nota no encontrada'), { statusCode: 404 })
  // Choose the accepted version that existed when this note was issued, including
  // versions later superseded. Never apply today's policies to an older agreement.
  const quote = await prisma.serviceQuote.findFirst({
    where: { itineraryId: note.itineraryId, acceptedAt: { lte: note.issuedAt } },
    orderBy: [{ acceptedAt: 'desc' }, { version: 'desc' }],
    select: { snapshot: true },
  })
  const conditions = commercialConditionRows(await recoverCommercialPolicies(quote?.snapshot))
  const reportLines = note.billingScope === 'passenger'
    ? note.lines
    : [...note.lines.reduce((groups, line) => {
        groups.set(line.reservationFolio, [...(groups.get(line.reservationFolio) ?? []), line])
        return groups
      }, new Map<string, typeof note.lines>()).values()].map(lines => {
        const first = lines[0]!
        const sum = (field: keyof typeof first) => lines.reduce(
          (total, line) => total.add((line[field] as Prisma.Decimal | null) ?? 0),
          new Prisma.Decimal(0),
        )
        return {
          ...first,
          passengerName: `${new Set(lines.map(line => line.passengerName)).size} pasajero${new Set(lines.map(line => line.passengerName)).size === 1 ? '' : 's'}`,
          budgetAmount: lines.every(line => line.budgetAmount != null) ? sum('budgetAmount') : null,
          waitingCost: sum('waitingCost'),
          adjustment: sum('adjustment'),
          fare: sum('fare'),
          tip: sum('tip'),
          serviceAmount: sum('serviceAmount'),
          nightAmount: sum('nightAmount'),
          vatAmount: sum('vatAmount'),
          total: sum('total'),
        }
      })
  return assertLimit({
    title: `Nota de servicio ${note.folio}`,
    filename: `nota-${note.folio}`,
    filters: {},
    summary: {
      Receptor: note.recipientName,
      Alcance: note.billingScope === 'segment' ? 'Tramo completo' : 'Por pasajero',
      RFC: note.recipientClient?.rfc ?? note.client?.rfc ?? null,
      Pasajero: note.billingScope === 'passenger' ? note.passengerName : null,
      Servicio: note.itinerary.folio,
      Versión: note.version,
      Estado: note.status,
      Emisión: note.issuedAt,
      'Emitió': note.issuedBy.name,
      Presupuesto: number(note.budgetTotal),
      WT: number(note.waitingTotal),
      Ajuste: number(note.adjustmentTotal),
      Tarifa: number(note.fareTotal),
      Propinas: number(note.tipTotal),
      'Cargo de servicio': number(note.serviceTotal),
      'Recargo FdH': number(note.nightTotal),
      IVA: number(note.vatTotal),
      Total: number(note.total),
      Moneda: note.currency,
    },
    sheets: [
      ...(conditions.length ? [{ name: 'Condiciones comerciales', rows: conditions }] : []),
      {
        name: 'Desglose financiero',
        rows: reportLines.map(line => ({
          Tramo: line.sequence,
          Folio: line.reservationFolio,
          Pasajero: line.passengerName,
          Estado: line.terminalStatus,
          Presupuesto: number(line.budgetAmount),
          WT: number(line.waitingCost),
          Ajuste: number(line.adjustment),
          Tarifa: number(line.fare),
          'Desglose foráneo del tramo': foraneoDescription(line.foraneoPricing),
          Propina: number(line.tip),
          '% Propina': number(line.tipPercent),
          Servicio: number(line.serviceAmount),
          FdH: number(line.nightAmount),
          'Tasa IVA': line.vatRate === 'reduced_8' ? '8%' : '16%',
          IVA: number(line.vatAmount),
          Total: number(line.total),
        })),
      },
      {
        name: 'Rutas y pasajeros',
        rows: reportLines.map(line => ({
        Tramo: line.sequence,
        Folio: line.reservationFolio,
        Fecha: line.scheduledAt,
        Pasajero: line.passengerName,
        Origen: line.pickup,
        Destino: line.dropoff,
        })),
      },
    ],
  })
}

export async function buildServiceQuote(quoteId: string): Promise<ExportDataset> {
  const quote = await prisma.serviceQuote.findUnique({
    where: { id: quoteId },
    select: {
      folio: true,
      version: true,
      status: true,
      publishedAt: true,
      acceptedAt: true,
      currency: true,
      budgetTotal: true,
      snapshot: true,
      itinerary: { select: { folio: true } },
      client: { select: { name: true, rfc: true } },
      publishedBy: { select: { name: true } },
      lines: {
        orderBy: { sequence: 'asc' },
        select: {
          sequence: true,
          reservationFolio: true,
          scheduledAt: true,
          passengerName: true,
          pickup: true,
          dropoff: true,
          category: true,
          passengers: true,
          vehicleClass: true,
          vehiclePlate: true,
          terminalStatus: true,
          budgetAmount: true,
        },
      },
    },
  })
  if (!quote) throw Object.assign(new Error('Cotización no encontrada'), { statusCode: 404 })
  const document = quote.snapshot as unknown as { totals?: { financialBreakdown?: { foraneoSegments?: Array<{ folio: string; pricing: unknown }> } } } | null
  const foraneoSegments = document?.totals?.financialBreakdown?.foraneoSegments ?? []
  return assertLimit({
    title: `Cotización de servicio ${quote.folio}`,
    filename: `cotizacion-${quote.folio}`,
    filters: {},
    summary: {
      Cliente: quote.client?.name ?? 'Público general',
      RFC: quote.client?.rfc ?? '—',
      Servicio: quote.itinerary.folio,
      Versión: quote.version,
      Estado: quote.status,
      Publicación: quote.publishedAt,
      Aceptación: quote.acceptedAt,
      'Publicó': quote.publishedBy.name,
      Presupuesto: number(quote.budgetTotal),
      Moneda: quote.currency,
    },
    sheets: [
      {
        name: 'Presupuesto',
        rows: quote.lines.map(line => ({
          Tramo: line.sequence,
          Folio: line.reservationFolio,
          Fecha: line.scheduledAt,
          Estado: line.terminalStatus,
          Categoría: line.category,
          Pasajeros: line.passengers,
          'Clase unidad': line.vehicleClass,
          Unidad: line.vehiclePlate,
          Presupuesto: number(line.budgetAmount),
          ...(foraneoSegments.length ? { 'Desglose foráneo del tramo': foraneoDescription(foraneoSegments.find(row => row.folio === line.reservationFolio)?.pricing) } : {}),
        })),
      },
      {
        name: 'Rutas y pasajeros',
        rows: quote.lines.map(line => ({
          Tramo: line.sequence,
          Folio: line.reservationFolio,
          Fecha: line.scheduledAt,
          Pasajero: line.passengerName,
          Origen: line.pickup,
          Destino: line.dropoff,
        })),
      },
    ],
  })
}

export async function recordExport(userId: string, ip: string | null, key: string, format: string, filters: Record<string, unknown>, rows: number): Promise<void> {
  await prisma.auditLog.create({
    data: {
      userId,
      action: 'EXPORT',
      resource: key,
      ip,
      payload: { format, filters, rows } as Prisma.InputJsonObject,
    },
  })
}

export function exportedRows(dataset: ExportDataset): number {
  return rowCount(dataset)
}

export function commercialConditionRows(snapshot: unknown): ExportRow[] {
  if (!snapshot || typeof snapshot !== 'object' || !('terms' in snapshot)) return []
  const terms = snapshot.terms
  if (!terms || typeof terms !== 'object' || Array.isArray(terms)) return []
  const t = terms as Record<string, unknown>
  const list = (value: unknown) => Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string' && Boolean(item.trim())).join('; ') : ''
  const text = (value: unknown) => typeof value === 'string' ? value.trim() : ''
  return [
    ['Incluye', list(t.inclusions)], ['No incluye', list(t.exclusions)],
    ['Cargos adicionales', text(t.additionalCharges)], ['Política de cancelación', text(t.cancellationPolicy)],
    ['Forma y condiciones de pago', text(t.paymentTerms)],
  ].filter(([, value]) => Boolean(value)).map(([Concepto, Condición]) => ({ Concepto: Concepto!, Condición: Condición! }))
}

async function recoverCommercialPolicies(snapshot: unknown): Promise<unknown> {
  if (!snapshot || typeof snapshot !== 'object' || !('terms' in snapshot)) return snapshot
  const terms = snapshot.terms
  if (!terms || typeof terms !== 'object' || Array.isArray(terms)) return snapshot
  const t = terms as Record<string, unknown>
  const missing = (value: unknown) => value == null || (typeof value === 'string' && !value.trim())
  if (!Number.isInteger(t.templateVersion) || (!missing(t.additionalCharges) && !missing(t.cancellationPolicy))) return snapshot
  // Empty Docker overrides used to erase these fields. Recover only the exact
  // historical template referenced by the quote, never the current active one.
  const template = await prisma.quoteTermsTemplate.findUnique({
    where: { version: t.templateVersion as number },
    select: { additionalCharges: true, cancellationPolicy: true },
  })
  if (!template) return snapshot
  return { ...snapshot, terms: {
    ...t,
    additionalCharges: missing(t.additionalCharges) ? template.additionalCharges : t.additionalCharges,
    cancellationPolicy: missing(t.cancellationPolicy) ? template.cancellationPolicy : t.cancellationPolicy,
  } }
}
