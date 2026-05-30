import { useState } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { Download, Loader2, BarChart2 } from 'lucide-react'

type ReportType = 'trips' | 'revenue'

function mxn(v: number) {
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(v)
}

interface TripsSummary { total: number; completed: number; cancelled: number; revenue: number }
interface RevenueSummary { totalRevenue: number; totalFares: number; totalTips: number; count: number }
interface ByDriver { name: string; revenue: number; count: number }

export default function Reportes() {
  const { user } = useAuth()
  const token = localStorage.getItem('divoc_ops_token') ?? ''

  const today = new Date().toISOString().slice(0, 10)
  const firstOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10)

  const [from, setFrom] = useState(firstOfMonth)
  const [to, setTo] = useState(today)
  const [type, setType] = useState<ReportType>('trips')
  const [loading, setLoading] = useState(false)
  const [tripsSummary, setTripsSummary] = useState<TripsSummary | null>(null)
  const [revenueSummary, setRevenueSummary] = useState<RevenueSummary | null>(null)
  const [byDriver, setByDriver] = useState<ByDriver[]>([])
  const [byMethod, setByMethod] = useState<Record<string, number>>({})

  async function loadReport() {
    setLoading(true)
    try {
      const params = new URLSearchParams({ from, to })
      const res = await fetch(`/api/reports/${type}?${params}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      const data = await res.json() as Record<string, unknown>
      if (type === 'trips') setTripsSummary(data.summary as TripsSummary)
      else {
        setRevenueSummary(data.summary as RevenueSummary)
        setByDriver((data.byDriver as ByDriver[]) ?? [])
        setByMethod((data.byPaymentMethod as Record<string, number>) ?? {})
      }
    } finally {
      setLoading(false)
    }
  }

  function downloadCSV() {
    const params = new URLSearchParams({ from, to, format: 'csv' })
    const url = `/api/reports/${type}?${params}`
    const a = document.createElement('a')
    a.href = url
    // Pass auth via header is not possible for download links; use query param workaround
    window.open(`${url}&token=${token}`, '_blank')
  }

  const METHOD_LABEL: Record<string, string> = {
    cash: 'Efectivo', card_zettle: 'Tarjeta Zettle', transfer: 'Transferencia',
    check: 'Cheque', credit: 'Crédito',
  }

  const isAdmin = user?.role === 'admin'

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Reportes</h1>
          <p className="text-white/40 text-sm mt-0.5">Análisis de viajes e ingresos</p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-divoc-navy-2 rounded-2xl border border-white/8 p-5">
        <div className="flex flex-wrap gap-4 items-end">
          <div>
            <label className="block text-xs text-white/40 mb-1.5">Tipo de reporte</label>
            <select
              value={type}
              onChange={e => { setType(e.target.value as ReportType); setTripsSummary(null); setRevenueSummary(null) }}
              className="bg-divoc-navy border border-white/10 rounded-xl px-3 py-2 text-white text-sm focus:outline-none focus:ring-2 focus:ring-divoc-gold/40"
            >
              <option value="trips">Viajes</option>
              <option value="revenue">Ingresos</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-white/40 mb-1.5">Desde</label>
            <input type="date" value={from} onChange={e => setFrom(e.target.value)}
              className="bg-divoc-navy border border-white/10 rounded-xl px-3 py-2 text-white text-sm focus:outline-none focus:ring-2 focus:ring-divoc-gold/40 [color-scheme:dark]" />
          </div>
          <div>
            <label className="block text-xs text-white/40 mb-1.5">Hasta</label>
            <input type="date" value={to} onChange={e => setTo(e.target.value)}
              className="bg-divoc-navy border border-white/10 rounded-xl px-3 py-2 text-white text-sm focus:outline-none focus:ring-2 focus:ring-divoc-gold/40 [color-scheme:dark]" />
          </div>
          <div className="flex gap-2">
            <button
              onClick={loadReport}
              disabled={loading}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-divoc-gold text-divoc-navy text-sm font-semibold hover:opacity-90 transition disabled:opacity-50"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <BarChart2 className="w-4 h-4" />}
              Generar
            </button>
            {(tripsSummary || revenueSummary) && isAdmin && (
              <button
                onClick={downloadCSV}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white/8 border border-white/10 text-white text-sm hover:bg-white/15 transition"
              >
                <Download className="w-4 h-4" />
                CSV
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Results */}
      {type === 'trips' && tripsSummary && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { label: 'Total viajes', value: String(tripsSummary.total) },
            { label: 'Completados', value: String(tripsSummary.completed) },
            { label: 'Cancelados', value: String(tripsSummary.cancelled) },
            { label: 'Ingresos', value: mxn(tripsSummary.revenue) },
          ].map(({ label, value }) => (
            <div key={label} className="bg-divoc-navy-2 rounded-2xl border border-white/8 p-5">
              <p className="text-white/40 text-xs mb-2">{label}</p>
              <p className="text-white font-bold text-2xl">{value}</p>
            </div>
          ))}
        </div>
      )}

      {type === 'revenue' && revenueSummary && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { label: 'Ingresos totales', value: mxn(revenueSummary.totalRevenue) },
              { label: 'Tarifas', value: mxn(revenueSummary.totalFares) },
              { label: 'Propinas', value: mxn(revenueSummary.totalTips) },
              { label: 'Servicios cobrados', value: String(revenueSummary.count) },
            ].map(({ label, value }) => (
              <div key={label} className="bg-divoc-navy-2 rounded-2xl border border-white/8 p-5">
                <p className="text-white/40 text-xs mb-2">{label}</p>
                <p className="text-white font-bold text-2xl">{value}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {Object.keys(byMethod).length > 0 && (
              <div className="bg-divoc-navy-2 rounded-2xl border border-white/8 p-5">
                <p className="text-white/60 text-sm font-semibold mb-4">Por método de pago</p>
                <div className="space-y-3">
                  {Object.entries(byMethod).sort(([,a],[,b]) => b - a).map(([method, amount]) => (
                    <div key={method} className="flex items-center justify-between">
                      <span className="text-white/60 text-sm">{METHOD_LABEL[method] ?? method}</span>
                      <span className="text-white font-medium text-sm">{mxn(amount)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {byDriver.length > 0 && (
              <div className="bg-divoc-navy-2 rounded-2xl border border-white/8 p-5">
                <p className="text-white/60 text-sm font-semibold mb-4">Por chofer</p>
                <div className="space-y-3">
                  {byDriver.map(d => (
                    <div key={d.name} className="flex items-center justify-between">
                      <div>
                        <p className="text-white text-sm">{d.name}</p>
                        <p className="text-white/40 text-xs">{d.count} servicio{d.count !== 1 ? 's' : ''}</p>
                      </div>
                      <span className="text-white font-medium text-sm">{mxn(d.revenue)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {!tripsSummary && !revenueSummary && !loading && (
        <div className="bg-divoc-navy-2 rounded-2xl border border-white/8 py-16 text-center">
          <BarChart2 className="w-10 h-10 text-white/10 mx-auto mb-3" />
          <p className="text-white/30 text-sm">Seleccione el tipo y rango de fechas, luego presione Generar</p>
        </div>
      )}
    </div>
  )
}
