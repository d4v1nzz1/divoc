import { Link } from 'react-router-dom'
import { useEffect, useMemo, useState, useId } from 'react'
import { BarChart2, Download, Loader2 } from 'lucide-react'
import TopBar from '@/components/layout/TopBar'
import { api } from '@/lib/api'
import { fmt } from '@/lib/format'
import { addBusinessDateDays, businessDateKey, businessDayRange, TRIP_CATEGORY_LABELS } from '@divoc/shared-types'
import type {
  DriverSummary,
  FuelReport,
  PassengerReport,
  PassengerSummary,
  RevenueReport,
  TripsReport,
  VehicleReport,
  VehicleSummary,
} from '@/types'
import type { ExportCatalogItem } from '@divoc/shared-types'
import ExportButtons from '@/components/ui/ExportButtons'
import { useRealtimeRefresh } from '@divoc/realtime-client'
import { useOpsConnectionState } from '@/contexts/RealtimeContext'
import BackupPanel from '@/components/ui/BackupPanel'
import { useAuth } from '@/contexts/AuthContext'

type ReportType = 'trips' | 'revenue' | 'fuel' | 'vehicle' | 'passenger'
type Preset = 'daily' | 'weekly' | 'monthly' | 'custom'

const METHOD_LABELS: Record<string, string> = {
  cash: 'Efectivo', card_zettle: 'Tarjeta Zettle', transfer: 'Transferencia',
  check: 'Cheque', credit: 'Crédito',
}

function localDate(value = new Date()): string {
  return businessDateKey(value)
}

function toIso(date: string, endOfDay = false): string {
  const range = businessDayRange(date)
  return (endOfDay ? range.to : range.from).toISOString()
}

function rangeForPreset(preset: Preset): { from: string; to: string } {
  const today = new Date()
  const todayKey = localDate(today)
  if (preset === 'daily') return { from: todayKey, to: todayKey }
  if (preset === 'weekly') {
    return { from: addBusinessDateDays(todayKey, -6), to: todayKey }
  }
  if (preset === 'monthly') {
    return { from: `${todayKey.slice(0, 7)}-01`, to: todayKey }
  }
  return { from: todayKey, to: todayKey }
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-white p-5 shadow-lux">
      <p className="mb-2 text-xs text-content-secondary">{label}</p>
      <p className="text-2xl font-bold text-divoc-ink">{value}</p>
    </div>
  )
}

export default function Reportes() {
  const connectionState = useOpsConnectionState()
  const fieldId = useId()
  const { user } = useAuth()
  const [catalog, setCatalog] = useState<ExportCatalogItem[]>([])
  const [type, setType] = useState<ReportType>('trips')
  const [dateBasis, setDateBasis] = useState('completed')
  const [preset, setPreset] = useState<Preset>('monthly')
  const [from, setFrom] = useState(rangeForPreset('monthly').from)
  const [to, setTo] = useState(rangeForPreset('monthly').to)
  const [category, setCategory] = useState('')
  const [vehicleId, setVehicleId] = useState('')
  const [passengerId, setPassengerId] = useState('')
  const [vehicles, setVehicles] = useState<VehicleSummary[]>([])
  const [passengers, setPassengers] = useState<PassengerSummary[]>([])
  const [drivers, setDrivers] = useState<DriverSummary[]>([])
  const [driverId, setDriverId] = useState('')

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [tripsReport, setTripsReport] = useState<TripsReport | null>(null)
  const [revenueReport, setRevenueReport] = useState<RevenueReport | null>(null)
  const [fuelReport, setFuelReport] = useState<FuelReport | null>(null)
  const [vehicleReport, setVehicleReport] = useState<VehicleReport | null>(null)
  const [passengerReport, setPassengerReport] = useState<PassengerReport | null>(null)

  useEffect(() => {
    api.vehicles.list({ limit: 100 }).then(r => setVehicles(r.data)).catch(() => {})
    api.passengers.list({ limit: 100 }).then(r => setPassengers(r.data)).catch(() => {})
    api.drivers.list({ limit: 100 }).then(r => setDrivers(r.data)).catch(() => {})
    api.exports.catalog().then(r => setCatalog(r.data)).catch(() => {})
  }, [])

  function applyPreset(next: Preset) {
    setPreset(next)
    if (next === 'custom') return
    const range = rangeForPreset(next)
    setFrom(range.from); setTo(range.to)
  }

  function clearReports() {
    setTripsReport(null); setRevenueReport(null); setFuelReport(null)
    setVehicleReport(null); setPassengerReport(null)
  }

  async function generate() {
    setLoading(true); setError(''); clearReports()
    const params: Record<string, string> = { from: toIso(from), to: toIso(to, true) }
    if (type === 'trips' || type === 'revenue') params.dateBasis = dateBasis
    if (driverId) params.driverId = driverId
    if (vehicleId && type !== 'vehicle') params.vehicleId = vehicleId
    if (category && type === 'trips') params.category = category

    try {
      if (type === 'trips') setTripsReport(await api.reports.trips(params))
      else if (type === 'revenue') setRevenueReport(await api.reports.revenue(params))
      else if (type === 'fuel') setFuelReport(await api.reports.fuel(params))
      else if (type === 'vehicle') {
        if (!vehicleId) { setError('Selecciona una unidad.'); return }
        setVehicleReport(await api.reports.byVehicle(vehicleId, params))
      } else if (type === 'passenger') {
        if (!passengerId) { setError('Selecciona un pasajero.'); return }
        setPassengerReport(await api.reports.byPassenger(passengerId, params))
      }
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }

  async function downloadCSV() {
    const params: Record<string, string> = { from: toIso(from), to: toIso(to, true) }
    params.dateBasis = dateBasis
    if (driverId) params.driverId = driverId
    if (vehicleId) params.vehicleId = vehicleId
    if (category) params.category = category
    if (type === 'trips') await api.reports.downloadTripsCSV(params, `reporte-viajes-${from}.csv`)
    else if (type === 'revenue') await api.reports.downloadRevenueCSV(params, `reporte-ingresos-${from}.csv`)
  }

  const hasResult = tripsReport || revenueReport || fuelReport || vehicleReport || passengerReport
  useRealtimeRefresh(
    ['reservations', 'payments', 'accounting', 'vehicles', 'drivers', 'passengers', 'fuel-logs'],
    () => { if (hasResult) void generate() },
    { connectionState },
  )
  const canDownload = type === 'trips' || type === 'revenue'

  const categoryRows = useMemo(() => {
    if (!tripsReport) return []
    return Object.entries(tripsReport.byCategory).sort(([, a], [, b]) => b - a)
  }, [tripsReport])

  const input = 'rounded-xl border border-line-control bg-white px-4 py-2 text-sm text-divoc-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2'
  function exportParamsFor(item: ExportCatalogItem): Record<string, string> {
    const params: Record<string, string> = {}
    if (item.key === 'trips' || item.key === 'revenue') params.dateBasis = dateBasis
    if (item.filters.includes('from')) params.from = toIso(from)
    if (item.filters.includes('to')) params.to = toIso(to, true)
    if (driverId && item.filters.includes('driverId')) params.driverId = driverId
    if (vehicleId && item.filters.includes('vehicleId')) params.vehicleId = vehicleId
    // This selector contains TripCategory values; other reports have their own contextual category filters.
    if (category && item.key === 'trips') params.category = category
    return params
  }
  const groupLabels: Record<ExportCatalogItem['group'], string> = {
    operation: 'Operación', people: 'Personas y clientes', fleet: 'Flota',
    finance: 'Finanzas', configuration: 'Configuración', governance: 'Gobierno',
  }

  return (
    <>
      <TopBar title="Reportes" subtitle="Viajes, ingresos, combustible, unidades y pasajeros" />
      <div className="p-8"><Link className="mb-5 inline-block rounded-xl border px-4 py-2 font-medium" to="/reportes/comisiones">Comisiones al cobrar</Link>
        <section className="mb-6 rounded-2xl bg-white p-5 shadow-lux">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-divoc-ink">Centro integral de exportaciones</h2>
            <p className="text-xs text-content-secondary">PDF ejecutivo y Excel detallado. Los filtros de periodo, chofer, unidad y categoría se aplican cuando corresponden.</p>
          </div>
          <div className="space-y-5">
            {Object.entries(groupLabels).map(([group, label]) => {
              const items = catalog.filter(item => item.group === group)
              if (!items.length) return null
              return (
                <div key={group}>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-content-secondary">{label}</p>
                  <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                    {items.map(item => (
                      <div key={item.key} className="rounded-xl border border-slate-100 bg-slate-50/60 p-4">
                        <p className="text-sm font-medium text-divoc-ink">{item.title}</p>
                        <p className="mb-3 min-h-8 text-xs text-content-secondary">{item.description}</p>
                        <ExportButtons reportKey={item.key} params={exportParamsFor(item)} compact onError={setError} />
                      </div>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        </section>

        <div className="mb-6 rounded-2xl bg-white p-5 shadow-lux">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="mb-1 block text-xs text-slate-500" htmlFor={`${fieldId}-tipo-de-reporte`}>Tipo de reporte</label>
              <select id={`${fieldId}-tipo-de-reporte`} className={input} value={type} onChange={e => { setType(e.target.value as ReportType); clearReports() }}>
                <option value="trips">Viajes</option>
                <option value="revenue">Ingresos</option>
                <option value="fuel">Combustible</option>
                <option value="vehicle">Por unidad</option>
                <option value="passenger">Por pasajero</option>
              </select>
            </div>

            <div className="flex rounded-xl border border-slate-200 bg-slate-50 p-1">
              {(['daily', 'weekly', 'monthly', 'custom'] as const).map(p => (
                <button key={p} onClick={() => applyPreset(p)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${preset === p ? 'bg-divoc-navy text-white' : 'text-slate-500 hover:bg-white'}`}>
                  {p === 'daily' ? 'Diario' : p === 'weekly' ? 'Semanal' : p === 'monthly' ? 'Mensual' : 'Rango libre'}
                </button>
              ))}
            </div>

            <div>
              <label className="mb-1 block text-xs text-slate-500" htmlFor={`${fieldId}-desde`}>Desde</label>
              <input id={`${fieldId}-desde`} type="date" className={input} value={from} onChange={e => { setFrom(e.target.value); setPreset('custom') }} />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-500" htmlFor={`${fieldId}-hasta`}>Hasta</label>
              <input id={`${fieldId}-hasta`} type="date" className={input} value={to} onChange={e => { setTo(e.target.value); setPreset('custom') }} />
            </div>

            {type === 'trips' && (
              <div>
                <label className="mb-1 block text-xs text-slate-500" htmlFor={`${fieldId}-categoria`}>Categoría</label>
                <select id={`${fieldId}-categoria`} className={input} value={category} onChange={e => setCategory(e.target.value)}>
                  <option value="">Todas</option>
                  {Object.entries(TRIP_CATEGORY_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </div>
            )}

            {(type === 'trips' || type === 'revenue') && <label className="block text-xs text-slate-500">Fecha del período<select className={`${input} mt-1 block`} value={dateBasis} onChange={e => { setDateBasis(e.target.value); clearReports() }}><option value="completed">Realización (finalización)</option><option value="scheduled">Programación</option></select></label>}
            {(type === 'trips' || type === 'revenue' || type === 'fuel') && (
              <div>
                <label className="mb-1 block text-xs text-slate-500" htmlFor={`${fieldId}-chofer`}>Chofer</label>
                <select id={`${fieldId}-chofer`} className={input} value={driverId} onChange={e => setDriverId(e.target.value)}>
                  <option value="">Todos</option>
                  {drivers.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </div>
            )}

            {(type === 'trips' || type === 'revenue' || type === 'fuel' || type === 'vehicle') && (
              <div>
                <label className="mb-1 block text-xs text-slate-500" htmlFor={`${fieldId}-unidad`}>Unidad</label>
                <select id={`${fieldId}-unidad`} className={input} value={vehicleId} onChange={e => setVehicleId(e.target.value)}>
                  <option value="">{type === 'vehicle' ? '— Seleccionar —' : 'Todas'}</option>
                  {vehicles.map(v => <option key={v.id} value={v.id}>{v.plate} — {v.brand} {v.model}</option>)}
                </select>
              </div>
            )}

            {type === 'passenger' && (
              <div>
                <label className="mb-1 block text-xs text-slate-500" htmlFor={`${fieldId}-pasajero`}>Pasajero</label>
                <select id={`${fieldId}-pasajero`} className={input} value={passengerId} onChange={e => setPassengerId(e.target.value)}>
                  <option value="">— Seleccionar —</option>
                  {passengers.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
            )}

            <div className="ml-auto flex gap-2">
              <button onClick={generate} disabled={loading}
                className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-divoc-gold to-divoc-gold-2 px-5 py-2 text-sm font-semibold text-divoc-navy shadow-gold hover:opacity-90 disabled:opacity-50">
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <BarChart2 className="h-4 w-4" />}
                Generar
              </button>
              {hasResult && canDownload && (
                <button onClick={downloadCSV}
                  className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm text-slate-600 hover:border-divoc-gold">
                  <Download className="h-4 w-4" /> CSV
                </button>
              )}
            </div>
          </div>
        </div>

        {error && <p className="mb-4 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-500">{error}</p>}

        {type === 'trips' && tripsReport && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
              <Stat label="Total viajes" value={String(tripsReport.summary.total)} />
              <Stat label="Completados" value={String(tripsReport.summary.completed)} />
              <Stat label="Cancelados" value={String(tripsReport.summary.cancelled)} />
              <Stat label="Ingresos" value={fmt.currency(tripsReport.summary.revenue)} />
            </div>
            <div className="overflow-x-auto rounded-xl bg-white p-4">
              <table className="w-full text-left text-xs"><thead><tr><th className="p-2">Folio</th><th className="p-2">Programado original / base migrada</th><th className="p-2">Programado vigente</th><th className="p-2">Inicio real</th></tr></thead><tbody>
                {tripsReport.reservations.map(trip => <tr key={trip.id} className="border-t border-slate-100"><td className="p-2">{trip.folio}</td><td className="p-2">{trip.originalScheduledAt ? fmt.datetime(trip.originalScheduledAt) : 'Sin registrar'}{trip.originalScheduleSource === 'migration_baseline' && <span className="block text-slate-500">Conocido al migrar</span>}</td><td className="p-2">{fmt.datetime(trip.scheduledAt)}</td><td className="p-2">{trip.actualServiceAt ? fmt.datetime(trip.actualServiceAt) : 'Sin registrar'}</td></tr>)}
              </tbody></table>
            </div>
            {categoryRows.length > 0 && (
              <div className="rounded-2xl bg-white p-5 shadow-lux">
                <p className="mb-4 text-sm font-semibold text-divoc-ink">Por categoría</p>
                <div className="space-y-2">
                  {categoryRows.map(([cat, count]) => (
                    <div key={cat} className="flex items-center justify-between text-sm">
                      <span className="text-slate-600">{TRIP_CATEGORY_LABELS[cat as keyof typeof TRIP_CATEGORY_LABELS] ?? (cat === 'sin_categoria' ? 'Sin categoría' : cat)}</span>
                      <span className="font-medium text-divoc-ink">{count}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {type === 'revenue' && revenueReport && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
              <Stat label="Ingresos totales" value={fmt.currency(revenueReport.summary.totalRevenue)} />
              <Stat label="Tarifas" value={fmt.currency(revenueReport.summary.totalFares)} />
              <Stat label="Propinas" value={fmt.currency(revenueReport.summary.totalTips)} />
              <Stat label="Servicio" value={fmt.currency(revenueReport.summary.totalService)} />
              <Stat label="FdH (Fuera de Horario)" value={fmt.currency(revenueReport.summary.totalNight)} />
              <Stat label="IVA" value={fmt.currency(revenueReport.summary.totalVat)} />
              <Stat label="Servicios cobrados" value={String(revenueReport.summary.count)} />
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {Object.keys(revenueReport.byPaymentMethod).length > 0 && (
                <div className="rounded-2xl bg-white p-5 shadow-lux">
                  <p className="mb-4 text-sm font-semibold text-divoc-ink">Por método de pago</p>
                  <div className="space-y-2">
                    {Object.entries(revenueReport.byPaymentMethod).sort(([, a], [, b]) => b - a).map(([method, amount]) => (
                      <div key={method} className="flex items-center justify-between text-sm">
                        <span className="text-slate-600">{METHOD_LABELS[method] ?? method}</span>
                        <span className="font-medium text-divoc-ink">{fmt.currency(amount)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {revenueReport.byDriver.length > 0 && (
                <div className="rounded-2xl bg-white p-5 shadow-lux">
                  <p className="mb-4 text-sm font-semibold text-divoc-ink">Por chofer</p>
                  <div className="space-y-2">
                    {revenueReport.byDriver.map(d => (
                      <div key={d.name} className="flex items-center justify-between text-sm">
                        <div>
                          <p className="text-divoc-ink">{d.name}</p>
                          <p className="text-xs text-content-secondary">{d.count} servicio{d.count !== 1 ? 's' : ''}</p>
                        </div>
                        <span className="font-medium text-divoc-ink">{fmt.currency(d.revenue)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {type === 'fuel' && fuelReport && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
              <Stat label="Litros totales" value={fuelReport.summary.totalLiters.toFixed(1)} />
              <Stat label="Costo total" value={fmt.currency(fuelReport.summary.totalCost)} />
              <Stat label="Cargas registradas" value={String(fuelReport.summary.count)} />
            </div>
            <div className="rounded-2xl bg-white p-5 shadow-lux">
              <p className="mb-4 text-sm font-semibold text-divoc-ink">Por unidad</p>
              <div className="space-y-2">
                {fuelReport.byVehicle.map(v => (
                  <div key={v.vehicleId} className="flex items-center justify-between text-sm">
                    <span className="text-slate-600">{v.plate} · {v.count} carga{v.count !== 1 ? 's' : ''}</span>
                    <span className="font-medium text-divoc-ink">{fmt.currency(v.cost)} · {v.liters.toFixed(1)} L</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {type === 'vehicle' && vehicleReport && (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <Stat label="Ingresos" value={fmt.currency(vehicleReport.revenue)} />
            <Stat label="Costos totales" value={fmt.currency(vehicleReport.costs)} />
            <Stat label="Utilidad" value={fmt.currency(vehicleReport.utility)} />
            <Stat label="Viajes" value={String(vehicleReport.tripCount)} />
            <Stat label="Gastos operativos" value={fmt.currency(vehicleReport.expensesCost)} />
            <Stat label="Costo patrimonial" value={fmt.currency(vehicleReport.patrimonialCost)} />
            <Stat label="Combustible" value={fmt.currency(vehicleReport.fuelCost)} />
            <Stat label="Litros cargados" value={vehicleReport.fuelLiters.toFixed(1)} />
          </div>
        )}

        {type === 'passenger' && passengerReport && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
              <Stat label="Pasajero" value={passengerReport.passenger.name} />
              <Stat label="Viajes" value={String(passengerReport.tripCount)} />
              <Stat label="Inversión total" value={fmt.currency(passengerReport.totalSpent)} />
            </div>
            {passengerReport.trips.length > 0 && (
              <div className="rounded-2xl bg-white p-5 shadow-lux">
                <p className="mb-4 text-sm font-semibold text-divoc-ink">Viajes en el periodo</p>
                <div className="space-y-2">
                  {passengerReport.trips.map(t => (
                    <div key={t.id} className="flex items-center justify-between text-sm">
                      <span className="text-slate-600">
                        <span className="font-mono text-xs text-content-secondary">{t.folio}</span>
                        <span className="ml-2">{fmt.date(t.scheduledAt)}</span>
                      </span>
                      <span className="font-medium text-divoc-ink">{t.service ? fmt.currencyDecimal(t.service.total) : '—'}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {!hasResult && !loading && !error && (
          <div className="rounded-2xl bg-white py-16 text-center shadow-lux">
            <BarChart2 className="mx-auto mb-3 h-10 w-10 text-slate-200" />
            <p className="text-sm text-content-secondary">Selecciona el tipo de reporte y el rango, luego presiona Generar.</p>
          </div>
        )}

        {user?.role === 'admin' && <div className="mt-6"><BackupPanel /></div>}
      </div>
    </>
  )
}
