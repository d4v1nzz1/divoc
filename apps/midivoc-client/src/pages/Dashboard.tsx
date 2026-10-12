import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '@/lib/api'
import { useAuth } from '@/contexts/AuthContext'
import { reservationStatusClass, reservationStatusLabel } from '@/lib/reservation-status'
import type { StatementSummary, ReservationSummary } from '@/types'
import { TrendingUp, Car, AlertTriangle, ChevronRight, Clock, RefreshCw, WifiOff } from 'lucide-react'
import { useRealtimeRefresh } from '@divoc/realtime-client'
import { useClientConnectionState } from '@/contexts/RealtimeContext'
import { formatBusinessDateTime } from '@divoc/shared-types'

function fmt(date: string) {
  return formatBusinessDateTime(date, 'es-MX', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true })
}
function mxn(v: number) {
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(v)
}

export default function Dashboard() {
  const connectionState = useClientConnectionState()
  const { user } = useAuth()
  const [summary, setSummary] = useState<StatementSummary | null>(null)
  const [upcoming, setUpcoming] = useState<ReservationSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [summaryFailed, setSummaryFailed] = useState(false)
  const [upcomingFailed, setUpcomingFailed] = useState(false)

  const load = useCallback(() => {
    setLoading(true)
    setSummaryFailed(false)
    setUpcomingFailed(false)

    // Each request owns its own error branch: a failure in one must never be
    // rendered as a valid zero in the other. Financial figures are only painted
    // when the statement actually arrived (backlog UX-138).
    const statement = api.getMyStatement()
      .then(stmt => setSummary(stmt.summary))
      .catch(() => { setSummary(null); setSummaryFailed(true) })

    const reservations = api.getMyReservations(1, 5)
      .then(result => setUpcoming(
        result.reservations.filter(r =>
          ['pending', 'confirmed', 'assigned', 'in_progress'].includes(r.status),
        ),
      ))
      .catch(() => { setUpcoming([]); setUpcomingFailed(true) })

    void Promise.all([statement, reservations]).finally(() => setLoading(false))
  }, [])

  useEffect(() => { load() }, [load])
  useRealtimeRefresh(['reservations', 'itineraries', 'invoices', 'payments', 'dashboard'], load, { connectionState })

  const overdue = summary?.overdueBalance ?? 0

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-divoc-navy">Bienvenido, {user?.name?.split(' ')[0]}</h1>
        <p className="text-gray-500 text-sm mt-1">Resumen de su cuenta corporativa · MXN</p>
      </div>

      {summary?.byCurrency?.filter(row => row.currency !== 'MXN').map(row => <Link key={row.currency} to="/cuenta" className="block rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm">Saldo {row.currency}: {new Intl.NumberFormat('es-MX', { style: 'currency', currency: row.currency }).format(row.balance)} · Ver estado de cuenta</Link>)}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4" aria-live="polite" aria-busy="true">
          {[1,2,3].map(i => <div key={i} className="h-28 rounded-2xl bg-gray-100 animate-pulse" />)}
        </div>
      ) : summaryFailed || !summary ? (
        <div role="alert" className="rounded-2xl border border-red-100 bg-white p-6 shadow-sm">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-red-50 flex items-center justify-center shrink-0">
              <WifiOff className="w-4 h-4 text-red-600" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-divoc-navy">No se pudo cargar su saldo</p>
              <p className="text-sm text-gray-600 mt-1">
                No fue posible consultar su estado de cuenta, por lo que no mostramos cifras.
                Los importes que aparecen en pantalla no reflejan su saldo real hasta que la consulta
                se complete. Verifique su conexión e intente de nuevo.
              </p>
              <button
                type="button"
                onClick={load}
                className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-divoc-navy px-4 py-2 text-sm font-medium text-white transition hover:bg-divoc-navy-2"
              >
                <RefreshCw className="w-4 h-4" /> Reintentar
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-9 h-9 rounded-xl bg-blue-50 flex items-center justify-center">
                <TrendingUp className="w-4 h-4 text-divoc-electric" />
              </div>
              <p className="text-sm text-gray-500">Saldo pendiente</p>
            </div>
            <p className="text-2xl font-bold text-divoc-navy">{mxn(summary.balance)}</p>
            <p className="text-xs text-content-secondary mt-1">{mxn(summary.totalInvoiced)} facturado en total</p>
          </div>

          <div className={`rounded-2xl border p-5 shadow-sm ${overdue > 0 ? 'bg-red-50 border-red-100' : 'bg-white border-gray-100'}`}>
            <div className="flex items-center gap-3 mb-3">
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${overdue > 0 ? 'bg-red-100' : 'bg-green-50'}`}>
                <AlertTriangle className={`w-4 h-4 ${overdue > 0 ? 'text-red-600' : 'text-green-600'}`} />
              </div>
              <p className="text-sm text-gray-500">Saldo vencido</p>
            </div>
            <p className={`text-2xl font-bold ${overdue > 0 ? 'text-red-600' : 'text-green-600'}`}>
              {mxn(overdue)}
            </p>
            {/* The caption sits on `bg-red-50` when there is overdue balance, where
                `content-secondary` measures 4.35:1 and misses AA; `content` is 16.32:1
                there. On the white variant `content-secondary` is 4.76:1. */}
            <p className={`text-xs mt-1 ${overdue > 0 ? 'text-content' : 'text-content-secondary'}`}>{overdue > 0 ? 'Requiere atención' : 'Sin vencimientos'}</p>
          </div>

          <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-9 h-9 rounded-xl bg-divoc-gold/10 flex items-center justify-center">
                <Car className="w-4 h-4 text-divoc-gold" />
              </div>
              <p className="text-sm text-gray-500">Servicios completados</p>
            </div>
            <p className="text-2xl font-bold text-divoc-navy">{summary.reservationCount}</p>
            <p className="text-xs text-content-secondary mt-1">En total con DIVOC</p>
          </div>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-50">
          <h2 className="font-semibold text-divoc-navy text-sm">Servicios activos</h2>
          <Link to="/servicios" className="text-xs font-medium text-divoc-navy hover:underline flex items-center gap-1">
            Ver todos <ChevronRight className="w-3 h-3" />
          </Link>
        </div>
        {loading ? (
          <div className="p-5 space-y-3" aria-live="polite" aria-busy="true">
            {[1,2].map(i => <div key={i} className="h-14 rounded-xl bg-gray-50 animate-pulse" />)}
          </div>
        ) : upcomingFailed ? (
          <div role="alert" className="px-5 py-10 text-center">
            <WifiOff className="w-8 h-8 text-red-200 mx-auto mb-2" />
            <p className="text-sm text-gray-600">No se pudieron cargar sus servicios activos.</p>
            <button
              type="button"
              onClick={load}
              className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-divoc-navy transition hover:bg-gray-50"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Reintentar
            </button>
          </div>
        ) : upcoming.length === 0 ? (
          <div className="px-5 py-10 text-center">
            <Car className="w-8 h-8 text-gray-200 mx-auto mb-2" />
            <p className="text-sm text-gray-500">No hay servicios activos</p>
            <Link to="/solicitar" className="text-xs font-medium text-divoc-navy hover:underline mt-1 inline-block">Solicitar un servicio →</Link>
          </div>
        ) : (
          <div className="divide-y divide-gray-50">
            {upcoming.map(r => (
              <Link key={r.id} to={`/servicios/${r.itineraryId ?? r.id}`} className="flex items-center gap-4 px-5 py-4 hover:bg-gray-50 transition">
                <div className="w-9 h-9 rounded-xl bg-gray-100 flex items-center justify-center shrink-0">
                  <Clock className="w-4 h-4 text-gray-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-900 truncate">{r.passengerName}</p>
                  <p className="text-xs text-content-secondary truncate">{fmt(r.scheduledAt)} · {r.pickup}</p>
                </div>
                <span className={`text-xs font-medium px-2.5 py-1 rounded-lg shrink-0 ${reservationStatusClass(r.status)}`}>
                  {reservationStatusLabel(r.status)}
                </span>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
