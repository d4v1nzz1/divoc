import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  AlertCircle,
  ArrowLeft,
  BarChart3,
  Camera,
  ChevronLeft,
  ChevronRight,
  Fuel,
  Loader2,
  Plus,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import StatusBadge from '@/components/ui/StatusBadge'
import PerformanceEntryModal from '@/components/fleet/PerformanceEntryModal'
import ExportButtons from '@/components/ui/ExportButtons'
import { api } from '@/lib/api'
import { currentMonthPeriod, datePeriod } from '@/lib/fleet-performance'
import { fmt } from '@/lib/format'
import type { FleetPerformanceEntry, FleetPerformanceStatus, FleetPerformanceSummary } from '@/types'

type Tab = 'movements' | 'performance' | 'evidence'

export default function FleetPerformance() {
  const { vehicleId = '' } = useParams()
  const navigate = useNavigate()
  const initial = useMemo(currentMonthPeriod, [])
  const [fromDate, setFromDate] = useState(initial.fromDate)
  const [toDate, setToDate] = useState(initial.toDate)
  const [status, setStatus] = useState<'' | FleetPerformanceStatus>('')
  const [page, setPage] = useState(1)
  const [tab, setTab] = useState<Tab>('movements')
  const [registering, setRegistering] = useState(false)
  const period = useMemo(() => {
    try { return datePeriod(fromDate, toDate) } catch { return initial }
  }, [fromDate, initial, toDate])
  const filters = { from: period.from, to: period.to, ...(status ? { status } : {}) }

  const vehicle = useQuery({
    queryKey: ['vehicles', 'detail', vehicleId],
    queryFn: () => api.vehicles.get(vehicleId),
    enabled: Boolean(vehicleId),
  })
  const summary = useQuery({
    queryKey: ['fuel-logs', 'performance-summary', vehicleId, filters],
    queryFn: () => api.fleetPerformance.summary(vehicleId, filters),
    enabled: Boolean(vehicleId),
  })
  const entries = useQuery({
    queryKey: ['fuel-logs', 'performance-entries', vehicleId, filters, page],
    queryFn: () => api.fleetPerformance.entries(vehicleId, { ...filters, page, limit: 25 }),
    enabled: Boolean(vehicleId),
  })
  const analytics = useQuery({
    queryKey: ['fuel-logs', 'performance-analytics', vehicleId, filters],
    queryFn: () => api.fleetPerformance.analytics(vehicleId, filters),
    enabled: Boolean(vehicleId) && tab === 'performance',
  })

  const selectedVehicle = vehicle.data?.vehicle
  const loading = vehicle.isLoading || summary.isLoading
  const failed = vehicle.isError || summary.isError

  return (
    <div className="min-h-screen bg-slate-50 text-divoc-ink">
      <header className="border-b border-slate-200 bg-white px-4 py-4 sm:px-6">
        <div className="mx-auto flex max-w-[1700px] flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <button type="button" onClick={() => navigate(`/flotilla?unit=${vehicleId}`)} aria-label="Volver a la unidad" className="mt-0.5 flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 hover:border-divoc-gold"><ArrowLeft className="h-4 w-4" /></button>
            <div><p className="text-ops-caption font-semibold uppercase tracking-[0.2em] text-content-secondary">Flotilla · Bitácora de rendimiento</p><div className="mt-1 flex flex-wrap items-center gap-2"><h1 className="font-display text-xl font-semibold">{selectedVehicle?.plate ?? 'Unidad'}</h1>{selectedVehicle && <StatusBadge status={selectedVehicle.status} variant="vehicle" />}</div>{selectedVehicle && <p className="text-xs text-slate-500">{selectedVehicle.brand} {selectedVehicle.model} · {selectedVehicle.year}</p>}</div>
          </div>
          <button type="button" onClick={() => setRegistering(true)} disabled={!selectedVehicle} className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-divoc-gold px-4 text-sm font-semibold text-divoc-navy shadow-gold disabled:opacity-50"><Plus className="h-4 w-4" />Registrar carga</button>
        </div>
      </header>

      <main className="mx-auto max-w-[1700px] space-y-4 px-4 py-5 sm:px-6">
        <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-wrap gap-3">
            <label className="text-xs font-medium text-slate-600">Desde<input type="date" value={fromDate} max={toDate} onChange={event => { setFromDate(event.target.value); setPage(1) }} className="mt-1 block h-9 rounded-lg border border-line-control px-3" /></label>
            <label className="text-xs font-medium text-slate-600">Hasta<input type="date" value={toDate} min={fromDate} onChange={event => { setToDate(event.target.value); setPage(1) }} className="mt-1 block h-9 rounded-lg border border-line-control px-3" /></label>
            <label className="text-xs font-medium text-slate-600">Estado<select value={status} onChange={event => { setStatus(event.target.value as '' | FleetPerformanceStatus); setPage(1) }} className="mt-1 block h-9 rounded-lg border border-line-control px-3"><option value="">Todos</option><option value="complete">Completo</option><option value="needs_review">Requiere revisión</option></select></label>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <ExportButtons reportKey="fuel" params={{ vehicleId, from: period.from, to: period.to }} compact />
            <div role="tablist" aria-label="Secciones de la bitácora" className="flex rounded-lg bg-slate-100 p-1">
              <TabButton active={tab === 'movements'} onClick={() => setTab('movements')}>Movimientos</TabButton>
              <TabButton active={tab === 'performance'} onClick={() => setTab('performance')}>Rendimiento</TabButton>
              <TabButton active={tab === 'evidence'} onClick={() => setTab('evidence')}>Evidencias</TabButton>
            </div>
          </div>
        </section>

        {loading ? <div className="flex min-h-72 items-center justify-center rounded-xl border border-slate-200 bg-white"><Loader2 className="h-7 w-7 animate-spin text-content-accent" /></div> : failed ? <ErrorState onRetry={() => { vehicle.refetch(); summary.refetch(); entries.refetch() }} /> : tab === 'movements' ? (
          <MovementsTab summary={summary.data!} entries={entries.data?.data ?? []} loading={entries.isLoading} error={entries.isError} onRetry={() => entries.refetch()} page={page} totalPages={entries.data?.meta.totalPages ?? 0} onPage={setPage} />
        ) : tab === 'performance' ? (
          <PerformanceTab data={analytics.data} loading={analytics.isLoading} error={analytics.isError} onRetry={() => analytics.refetch()} />
        ) : <EvidenceTab entries={entries.data?.data ?? []} />}
      </main>
      {registering && <PerformanceEntryModal vehicleId={vehicleId} onClose={() => setRegistering(false)} />}
    </div>
  )
}

function TabButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: string }) {
  return <button type="button" role="tab" aria-selected={active} onClick={onClick} className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${active ? 'bg-white text-divoc-ink shadow-sm' : 'text-slate-500 hover:text-divoc-ink'}`}>{children}</button>
}

function MovementsTab({ summary, entries, loading, error, onRetry, page, totalPages, onPage }: {
  summary: FleetPerformanceSummary
  entries: FleetPerformanceEntry[]
  loading: boolean
  error: boolean
  onRetry: () => void
  page: number
  totalPages: number
  onPage: (page: number) => void
}) {
  const metrics = summary.period
  return <>
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
      <Kpi label="Monto solicitado" value={metrics.requestedAmount === null ? '—' : fmt.currencyDecimal(metrics.requestedAmount)} />
      <Kpi label="Monto cargado" value={fmt.currencyDecimal(metrics.loadedAmount)} />
      <Kpi label="Litros cargados" value={`${Number(metrics.litersLoaded).toLocaleString('es-MX', { maximumFractionDigits: 2 })} L`} />
      <Kpi label="Kilómetros" value={`${metrics.distanceKm.toLocaleString('es-MX')} km`} />
      <Kpi label="Rendimiento" value={metrics.averageEfficiencyKmL === null ? '—' : `${Number(metrics.averageEfficiencyKmL).toFixed(2)} km/L`} />
      <Kpi label="Movimientos" value={String(metrics.movementCount)} />
    </section>
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      {loading ? <div className="flex h-52 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-content-accent" /></div> : error ? <ErrorState onRetry={onRetry} compact /> : entries.length === 0 ? <div className="px-6 py-14 text-center"><Fuel className="mx-auto h-9 w-9 text-slate-600" /><p className="mt-3 text-sm font-semibold">Sin movimientos en el periodo</p><p className="mt-1 text-xs text-slate-500">Ajuste los filtros o registre una carga.</p></div> : <div className="overflow-x-auto"><table className="min-w-[2300px] w-full text-left text-xs"><thead className="bg-slate-50 text-ops-caption uppercase tracking-wide text-slate-500"><tr>{['Fecha y hora','Chofer','Nivel','Solicitado','Cargado','Odómetro anterior','Odómetro actual','Recorrido','Litros','Precio/L','Rendimiento','KM estimados','KM reales','Variación KM','Servicios','Estado','Justificación','Evidencias'].map(label => <th key={label} className="whitespace-nowrap px-3 py-3 font-semibold">{label}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{entries.map(entry => <MovementRow key={entry.id} entry={entry} />)}</tbody></table></div>}
      {totalPages > 1 && <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs"><span>Página {page} de {totalPages}</span><div className="flex gap-2"><button type="button" aria-label="Página anterior" disabled={page <= 1} onClick={() => onPage(page - 1)} className="rounded-lg border p-2 disabled:opacity-40"><ChevronLeft className="h-4 w-4" /></button><button type="button" aria-label="Página siguiente" disabled={page >= totalPages} onClick={() => onPage(page + 1)} className="rounded-lg border p-2 disabled:opacity-40"><ChevronRight className="h-4 w-4" /></button></div></div>}
    </section>
  </>
}

function MovementRow({ entry }: { entry: FleetPerformanceEntry }) {
  const n = (value: string | null, suffix = '') => value === null ? '—' : `${Number(value).toLocaleString('es-MX', { maximumFractionDigits: 2 })}${suffix}`
  return <tr className={entry.status === 'needs_review' ? 'bg-amber-50/50' : 'hover:bg-slate-50'}>
    <td className="whitespace-nowrap px-3 py-3">{fmt.datetime(entry.filledAt)}</td><td className="px-3 py-3">{entry.driver?.name ?? 'Sin responsable'}</td><td className="px-3 py-3">{entry.fuelLevelEighths === null ? '—' : `${entry.fuelLevelEighths}/8`}</td><td className="px-3 py-3">{entry.requestedAmount === null ? '—' : fmt.currencyDecimal(entry.requestedAmount)}</td><td className="px-3 py-3">{fmt.currencyDecimal(entry.cost)}</td><td className="px-3 py-3">{entry.previousOdometerKm?.toLocaleString('es-MX') ?? '—'}</td><td className="px-3 py-3">{entry.odometer?.toLocaleString('es-MX') ?? '—'}</td><td className="px-3 py-3">{entry.distanceKm?.toLocaleString('es-MX') ?? '—'}</td><td className="px-3 py-3">{n(entry.liters, ' L')}</td><td className="px-3 py-3">{entry.pricePerLiter === null ? '—' : fmt.currencyDecimal(entry.pricePerLiter)}</td><td className="px-3 py-3">{n(entry.efficiencyKmL, ' km/L')}</td><td className="px-3 py-3">{n(entry.estimatedKm, ' km')}</td><td className="px-3 py-3">{n(entry.actualOperationalKm, ' km')}</td><td className="px-3 py-3">{n(entry.varianceKm, ' km')}</td><td className="max-w-52 px-3 py-3">{entry.services.length ? entry.services.map(service => service.folio).join(', ') : '—'}</td><td className="px-3 py-3"><span className={`rounded-full px-2 py-1 text-ops-caption font-semibold ${entry.status === 'complete' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-100 text-amber-800'}`}>{entry.status === 'complete' ? 'Completo' : 'Revisión'}</span></td><td className="max-w-56 truncate px-3 py-3" title={entry.justification ?? ''}>{entry.justification ?? '—'}</td><td className="px-3 py-3">{entry.evidence.length}</td>
  </tr>
}

function PerformanceTab({ data, loading, error, onRetry }: { data: import('@/types').FleetPerformanceAnalytics | undefined; loading: boolean; error: boolean; onRetry: () => void }) {
  if (loading) return <div className="flex h-72 items-center justify-center rounded-xl border bg-white"><Loader2 className="h-6 w-6 animate-spin text-content-accent" /></div>
  if (error) return <ErrorState onRetry={onRetry} />
  const chartData = (data?.entries ?? []).map(entry => ({
    name: fmt.date(entry.filledAt),
    rendimiento: entry.efficiencyKmL === null ? null : Number(entry.efficiencyKmL),
    gasto: Number(entry.cost),
    recorrido: entry.distanceKm,
    estimados: entry.estimatedKm === null ? null : Number(entry.estimatedKm),
    reales: entry.actualOperationalKm === null ? null : Number(entry.actualOperationalKm),
  }))
  if (chartData.length === 0) return <div className="rounded-xl border border-slate-200 bg-white px-6 py-14 text-center"><BarChart3 className="mx-auto h-9 w-9 text-slate-600" /><p className="mt-3 text-sm font-semibold">Sin datos para analizar</p></div>
  return <div className="grid gap-4 xl:grid-cols-2">
    <ChartCard title="Evolución del rendimiento (km/L)"><ResponsiveContainer width="100%" height={260}><LineChart data={chartData}><CartesianGrid strokeDasharray="3 3" stroke="var(--divoc-line)" /><XAxis dataKey="name" fontSize={10} /><YAxis fontSize={10} /><Tooltip /><Line type="monotone" dataKey="rendimiento" stroke="var(--divoc-content-accent)" strokeWidth={2} connectNulls={false} /></LineChart></ResponsiveContainer></ChartCard>
    <ChartCard title="Gasto de combustible"><ResponsiveContainer width="100%" height={260}><BarChart data={chartData}><CartesianGrid strokeDasharray="3 3" stroke="var(--divoc-line)" /><XAxis dataKey="name" fontSize={10} /><YAxis fontSize={10} /><Tooltip formatter={(value: number) => fmt.currencyDecimal(value)} /><Bar dataKey="gasto" fill="var(--divoc-content-accent)" /></BarChart></ResponsiveContainer></ChartCard>
    <ChartCard title="Kilómetros recorridos"><ResponsiveContainer width="100%" height={260}><BarChart data={chartData}><CartesianGrid strokeDasharray="3 3" stroke="var(--divoc-line)" /><XAxis dataKey="name" fontSize={10} /><YAxis fontSize={10} /><Tooltip /><Bar dataKey="recorrido" fill="var(--divoc-status-success)" /></BarChart></ResponsiveContainer></ChartCard>
    <ChartCard title="Estimados contra reales"><ResponsiveContainer width="100%" height={260}><LineChart data={chartData}><CartesianGrid strokeDasharray="3 3" stroke="var(--divoc-line)" /><XAxis dataKey="name" fontSize={10} /><YAxis fontSize={10} /><Tooltip /><Legend /><Line dataKey="estimados" stroke="var(--divoc-content-accent)" /><Line dataKey="reales" stroke="var(--divoc-status-success)" /></LineChart></ResponsiveContainer><p className="mt-2 text-xs text-slate-500">La comparación aparecerá cuando exista distancia planeada persistida y kilometraje operativo.</p></ChartCard>
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm xl:col-span-2"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Promedio de la flotilla</p><p className="mt-2 text-2xl font-bold">{data?.fleetAverageEfficiencyKmL === null || data?.fleetAverageEfficiencyKmL === undefined ? 'Sin datos suficientes' : `${Number(data.fleetAverageEfficiencyKmL).toFixed(2)} km/L`}</p><p className="mt-1 text-xs text-slate-500">Los movimientos marcados para revisión funcionan como señal objetiva de atipicidad; no se aplican umbrales porcentuales no aprobados.</p></section>
  </div>
}

function EvidenceTab({ entries }: { entries: FleetPerformanceEntry[] }) {
  const evidenceCount = entries.reduce((total, entry) => total + entry.evidence.length, 0)
  return <section className="rounded-xl border border-slate-200 bg-white px-6 py-14 text-center shadow-sm"><Camera className="mx-auto h-10 w-10 text-slate-600" /><p className="mt-3 text-sm font-semibold">{evidenceCount ? `${evidenceCount} evidencias` : 'Sin evidencias vinculadas'}</p><p className="mx-auto mt-1 max-w-xl text-xs leading-5 text-slate-500">La infraestructura actual solo administra fotografías de la unidad y URLs históricas; no existe todavía un repositorio seguro de evidencias por movimiento. La carga permanece deshabilitada para evitar archivos sin persistencia o control de acceso.</p></section>
}

function Kpi({ label, value }: { label: string; value: string }) { return <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><p className="text-ops-caption font-semibold uppercase tracking-wide text-slate-500">{label}</p><p className="mt-2 text-lg font-bold">{value}</p></div> }
function ChartCard({ title, children }: { title: string; children: React.ReactNode }) { return <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><h2 className="mb-4 text-sm font-bold">{title}</h2>{children}</section> }
function ErrorState({ onRetry, compact = false }: { onRetry: () => void; compact?: boolean }) { return <div role="alert" className={`flex flex-col items-center justify-center rounded-xl border border-red-200 bg-red-50 text-center text-red-700 ${compact ? 'h-52' : 'min-h-72'}`}><AlertCircle className="h-7 w-7" /><p className="mt-2 text-sm font-semibold">No fue posible cargar la bitácora.</p><button type="button" onClick={onRetry} className="mt-2 text-xs font-semibold underline">Reintentar</button></div> }
