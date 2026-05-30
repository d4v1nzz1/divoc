import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '@/lib/api'
import { useAuth } from '@/contexts/AuthContext'
import type { StatementSummary, ReservationSummary } from '@/types'
import { TrendingUp, Car, AlertTriangle, ChevronRight, Clock } from 'lucide-react'

const STATUS_LABEL: Record<string, string> = {
  pending: 'Pendiente', confirmed: 'Confirmado', assigned: 'Asignado',
  in_progress: 'En curso', completed: 'Completado', cancelled: 'Cancelado', no_show: 'No se presentó',
}
const STATUS_CLASS: Record<string, string> = {
  pending: 'text-amber-600 bg-amber-50', confirmed: 'text-blue-600 bg-blue-50',
  assigned: 'text-violet-600 bg-violet-50', in_progress: 'text-green-600 bg-green-50',
  completed: 'text-gray-500 bg-gray-100', cancelled: 'text-red-500 bg-red-50',
}

function fmt(date: string) {
  return new Date(date).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true })
}
function mxn(v: number) {
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(v)
}

export default function Dashboard() {
  const { user } = useAuth()
  const [summary, setSummary] = useState<StatementSummary | null>(null)
  const [upcoming, setUpcoming] = useState<ReservationSummary[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([api.getMyStatement(), api.getMyReservations(1, 5)])
      .then(([stmt, reservations]) => {
        setSummary(stmt.summary)
        setUpcoming(
          reservations.reservations.filter(r =>
            ['pending', 'confirmed', 'assigned', 'in_progress'].includes(r.status),
          ),
        )
      })
      .finally(() => setLoading(false))
  }, [])

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-divoc-navy">Bienvenido, {user?.name?.split(' ')[0]}</h1>
        <p className="text-gray-500 text-sm mt-1">Resumen de su cuenta corporativa</p>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[1,2,3].map(i => <div key={i} className="h-28 rounded-2xl bg-gray-100 animate-pulse" />)}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-9 h-9 rounded-xl bg-blue-50 flex items-center justify-center">
                <TrendingUp className="w-4 h-4 text-blue-500" />
              </div>
              <p className="text-sm text-gray-500">Saldo pendiente</p>
            </div>
            <p className="text-2xl font-bold text-divoc-navy">{mxn(summary?.balance ?? 0)}</p>
            <p className="text-xs text-gray-400 mt-1">{mxn(summary?.totalInvoiced ?? 0)} facturado en total</p>
          </div>

          <div className={`rounded-2xl border p-5 shadow-sm ${(summary?.overdueBalance ?? 0) > 0 ? 'bg-red-50 border-red-100' : 'bg-white border-gray-100'}`}>
            <div className="flex items-center gap-3 mb-3">
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${(summary?.overdueBalance ?? 0) > 0 ? 'bg-red-100' : 'bg-green-50'}`}>
                <AlertTriangle className={`w-4 h-4 ${(summary?.overdueBalance ?? 0) > 0 ? 'text-red-500' : 'text-green-500'}`} />
              </div>
              <p className="text-sm text-gray-500">Saldo vencido</p>
            </div>
            <p className={`text-2xl font-bold ${(summary?.overdueBalance ?? 0) > 0 ? 'text-red-600' : 'text-green-600'}`}>
              {mxn(summary?.overdueBalance ?? 0)}
            </p>
            <p className="text-xs text-gray-400 mt-1">{(summary?.overdueBalance ?? 0) > 0 ? 'Requiere atención' : 'Sin vencimientos'}</p>
          </div>

          <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-9 h-9 rounded-xl bg-divoc-gold/10 flex items-center justify-center">
                <Car className="w-4 h-4 text-divoc-gold" />
              </div>
              <p className="text-sm text-gray-500">Servicios completados</p>
            </div>
            <p className="text-2xl font-bold text-divoc-navy">{summary?.reservationCount ?? 0}</p>
            <p className="text-xs text-gray-400 mt-1">En total con DIVOC</p>
          </div>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-50">
          <h2 className="font-semibold text-divoc-navy text-sm">Servicios activos</h2>
          <Link to="/servicios" className="text-xs text-divoc-gold hover:underline flex items-center gap-1">
            Ver todos <ChevronRight className="w-3 h-3" />
          </Link>
        </div>
        {loading ? (
          <div className="p-5 space-y-3">
            {[1,2].map(i => <div key={i} className="h-14 rounded-xl bg-gray-50 animate-pulse" />)}
          </div>
        ) : upcoming.length === 0 ? (
          <div className="px-5 py-10 text-center">
            <Car className="w-8 h-8 text-gray-200 mx-auto mb-2" />
            <p className="text-sm text-gray-400">No hay servicios activos</p>
            <Link to="/solicitar" className="text-xs text-divoc-gold hover:underline mt-1 block">Solicitar un servicio →</Link>
          </div>
        ) : (
          <div className="divide-y divide-gray-50">
            {upcoming.map(r => (
              <Link key={r.id} to={`/servicios/${r.id}`} className="flex items-center gap-4 px-5 py-4 hover:bg-gray-50 transition">
                <div className="w-9 h-9 rounded-xl bg-gray-100 flex items-center justify-center shrink-0">
                  <Clock className="w-4 h-4 text-gray-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-900 truncate">{r.passengerName}</p>
                  <p className="text-xs text-gray-400 truncate">{fmt(r.scheduledAt)} · {r.pickup}</p>
                </div>
                <span className={`text-xs font-medium px-2.5 py-1 rounded-lg shrink-0 ${STATUS_CLASS[r.status] ?? 'text-gray-500 bg-gray-100'}`}>
                  {STATUS_LABEL[r.status] ?? r.status}
                </span>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
