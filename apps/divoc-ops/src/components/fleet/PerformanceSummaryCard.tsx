import { useState } from 'react'
import { AlertCircle, ArrowRight, Fuel, Gauge, Plus } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { currentMonthPeriod } from '@/lib/fleet-performance'
import { fmt } from '@/lib/format'
import PerformanceEntryModal from './PerformanceEntryModal'

interface Props {
  vehicleId: string
  onOpenFull: () => void
}

export default function PerformanceSummaryCard({ vehicleId, onOpenFull }: Props) {
  const [registering, setRegistering] = useState(false)
  const period = currentMonthPeriod()
  const summary = useQuery({
    queryKey: ['fuel-logs', 'performance-summary', vehicleId, period.from, period.to],
    queryFn: () => api.fleetPerformance.summary(vehicleId, { from: period.from, to: period.to }),
  })
  const data = summary.data

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-divoc-gold/10 text-content-accent"><Fuel className="h-4 w-4" /></span>
          <div><h3 className="text-sm font-bold text-divoc-ink">Rendimiento y combustible</h3><p className="text-ops-caption text-slate-500">Mes calendario actual</p></div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setRegistering(true)} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-divoc-gold px-3 text-xs font-semibold text-divoc-navy shadow-gold"><Plus className="h-3.5 w-3.5" />Registrar carga</button>
          <button type="button" onClick={onOpenFull} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-divoc-ink hover:border-divoc-gold"><span>Ver bitácora completa</span><ArrowRight className="h-3.5 w-3.5" /></button>
        </div>
      </div>

      {summary.isLoading ? (
        <div aria-label="Cargando rendimiento" className="mt-4 grid animate-pulse gap-2 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 8 }, (_, index) => <div key={index} className="h-16 rounded-lg bg-slate-100" />)}</div>
      ) : summary.isError ? (
        <div role="alert" className="mt-4 flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"><span className="flex items-center gap-2"><AlertCircle className="h-4 w-4" />No fue posible cargar el resumen.</span><button type="button" onClick={() => summary.refetch()} className="font-semibold underline">Reintentar</button></div>
      ) : !data?.lastMovement ? (
        <div className="mt-4 rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center"><Gauge className="mx-auto h-7 w-7 text-slate-600" /><p className="mt-2 text-sm font-semibold text-divoc-ink">Sin movimientos registrados</p><p className="mt-1 text-xs text-slate-500">Registre la primera carga para iniciar el historial de la unidad.</p></div>
      ) : (
        <>
          {data.lastMovement.status === 'needs_review' && <div role="status" className="mt-4 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800"><AlertCircle className="h-4 w-4" />El último movimiento está incompleto o pendiente de revisión.</div>}
          <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <Metric label="Odómetro actual" value={data.currentOdometerKm === null ? 'Sin lectura' : `${data.currentOdometerKm.toLocaleString('es-MX')} km`} />
            <Metric label="Última carga" value={fmt.datetime(data.lastMovement.filledAt)} detail={fmt.currencyDecimal(data.lastMovement.cost)} />
            <Metric label="Rendimiento promedio" value={data.period.averageEfficiencyKmL === null ? 'Sin datos' : `${Number(data.period.averageEfficiencyKmL).toFixed(2)} km/L`} />
            <Metric label="Kilómetros recorridos" value={`${data.period.distanceKm.toLocaleString('es-MX')} km`} />
            <Metric label="Litros cargados" value={`${Number(data.period.litersLoaded).toLocaleString('es-MX', { maximumFractionDigits: 2 })} L`} />
            <Metric label="Gasto de combustible" value={fmt.currencyDecimal(data.period.loadedAmount)} />
            <Metric label="Variación KM" value={data.period.varianceKm === null ? 'Sin datos suficientes' : `${Number(data.period.varianceKm).toFixed(2)} km`} />
            <Metric label="Integridad" value={data.lastMovement.status === 'complete' ? 'Completo' : 'Requiere revisión'} tone={data.lastMovement.status === 'complete' ? 'good' : 'warning'} />
          </div>
        </>
      )}

      {registering && <PerformanceEntryModal vehicleId={vehicleId} onClose={() => setRegistering(false)} />}
    </section>
  )
}

function Metric({ label, value, detail, tone = 'default' }: { label: string; value: string; detail?: string; tone?: 'default' | 'good' | 'warning' }) {
  const color = tone === 'good' ? 'text-emerald-700' : tone === 'warning' ? 'text-amber-700' : 'text-divoc-ink'
  return <div className="min-h-16 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2"><p className="text-ops-caption font-medium uppercase tracking-wide text-slate-500">{label}</p><p className={`mt-1 text-sm font-bold ${color}`}>{value}</p>{detail && <p className="text-ops-caption text-slate-500">{detail}</p>}</div>
}
