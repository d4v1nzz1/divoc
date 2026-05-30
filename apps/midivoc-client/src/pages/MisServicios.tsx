import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '@/lib/api'
import type { ReservationSummary } from '@/types'
import { ChevronRight, MapPin, Clock, Users } from 'lucide-react'

const STATUS_LABEL: Record<string, string> = {
  pending: 'Pendiente', confirmed: 'Confirmado', assigned: 'Asignado',
  in_progress: 'En curso', completed: 'Completado', cancelled: 'Cancelado', no_show: 'No se presentó',
}
const STATUS_CLASS: Record<string, string> = {
  pending: 'text-amber-600 bg-amber-50', confirmed: 'text-blue-600 bg-blue-50',
  assigned: 'text-violet-600 bg-violet-50', in_progress: 'text-green-600 bg-green-50',
  completed: 'text-gray-500 bg-gray-100', cancelled: 'text-red-500 bg-red-50', no_show: 'text-orange-600 bg-orange-50',
}

export default function MisServicios() {
  const [reservations, setReservations] = useState<ReservationSummary[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const LIMIT = 20

  useEffect(() => {
    setLoading(true)
    api.getMyReservations(page, LIMIT)
      .then(r => { setReservations(r.reservations); setTotal(r.total) })
      .finally(() => setLoading(false))
  }, [page])

  const pages = Math.ceil(total / LIMIT)

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-divoc-navy">Mis servicios</h1>
        <p className="text-gray-500 text-sm mt-1">Historial completo de traslados</p>
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-5 space-y-3">
            {Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-20 rounded-xl bg-gray-50 animate-pulse" />)}
          </div>
        ) : reservations.length === 0 ? (
          <div className="py-16 text-center">
            <p className="text-gray-400 text-sm">No hay servicios registrados.</p>
            <Link to="/solicitar" className="text-divoc-gold text-sm hover:underline mt-1 block">Solicite su primer servicio →</Link>
          </div>
        ) : (
          <div className="divide-y divide-gray-50">
            {reservations.map(r => (
              <Link key={r.id} to={`/servicios/${r.id}`} className="flex items-start gap-4 px-5 py-4 hover:bg-gray-50 transition group">
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xs text-gray-400">{r.folio}</span>
                    <span className={`text-xs font-medium px-2 py-0.5 rounded-lg ${STATUS_CLASS[r.status] ?? 'text-gray-500 bg-gray-100'}`}>
                      {STATUS_LABEL[r.status] ?? r.status}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-gray-900">{r.passengerName}</p>
                  <div className="flex items-center gap-4 text-xs text-gray-400">
                    <span className="flex items-center gap-1"><Clock className="w-3 h-3" />
                      {new Date(r.scheduledAt).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true })}
                    </span>
                    <span className="flex items-center gap-1"><Users className="w-3 h-3" />{r.passengers ?? 1} pax</span>
                  </div>
                  <div className="flex items-start gap-1 text-xs text-gray-400">
                    <MapPin className="w-3 h-3 mt-0.5 shrink-0" />
                    <span className="truncate">{r.pickup} → {r.dropoff}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {r.service && (
                    <span className="text-sm font-semibold text-divoc-navy">
                      {new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(Number(r.service.total))}
                    </span>
                  )}
                  <ChevronRight className="w-4 h-4 text-gray-300 group-hover:text-divoc-gold transition" />
                </div>
              </Link>
            ))}
          </div>
        )}

        {pages > 1 && (
          <div className="flex items-center justify-between px-5 py-4 border-t border-gray-50">
            <button
              onClick={() => setPage(p => Math.max(1, p - 1))}
              disabled={page === 1}
              className="text-sm text-gray-500 hover:text-divoc-navy disabled:opacity-30 transition"
            >← Anterior</button>
            <span className="text-xs text-gray-400">Página {page} de {pages}</span>
            <button
              onClick={() => setPage(p => Math.min(pages, p + 1))}
              disabled={page === pages}
              className="text-sm text-gray-500 hover:text-divoc-navy disabled:opacity-30 transition"
            >Siguiente →</button>
          </div>
        )}
      </div>
    </div>
  )
}
