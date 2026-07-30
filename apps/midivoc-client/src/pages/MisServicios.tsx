import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, Clock, FileText, MapPin } from 'lucide-react'
import { api } from '@/lib/api'
import type { ClientItinerarySummary } from '@/types'

const mxn = (value: string | number) =>
  new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(Number(value))

export default function MisServicios() {
  const [itineraries, setItineraries] = useState<ClientItinerarySummary[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const limit = 20

  useEffect(() => {
    setLoading(true)
    api.getMyItineraries(page, limit)
      .then(result => { setItineraries(result.itineraries); setTotal(result.total) })
      .finally(() => setLoading(false))
  }, [page])

  const pages = Math.ceil(total / limit)
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-divoc-navy">Mis servicios</h1>
        <p className="mt-1 text-sm text-gray-500">Servicios completos, tramos y Notas emitidas</p>
      </div>
      <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
        {loading ? (
          <div className="space-y-3 p-5">{Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-24 animate-pulse rounded-xl bg-gray-50" />)}</div>
        ) : itineraries.length === 0 ? (
          <div className="py-16 text-center text-sm text-gray-400">No hay servicios registrados.</div>
        ) : (
          <div className="divide-y divide-gray-50">
            {itineraries.map(itinerary => {
              const first = itinerary.reservations[0]
              const last = itinerary.reservations.at(-1)
              return (
                <Link key={itinerary.id} to={`/servicios/${itinerary.id}`} className="group flex items-start gap-4 px-5 py-4 transition hover:bg-gray-50">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs text-gray-400">{itinerary.folio}</span>
                      <span className="rounded-lg bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-600">
                        {itinerary.segmentCount} tramo{itinerary.segmentCount !== 1 ? 's' : ''}
                      </span>
                      {itinerary.note
                        ? <span className="rounded-lg bg-green-50 px-2 py-0.5 text-xs font-medium text-green-700">Nota {itinerary.note.folio}</span>
                        : <span className="rounded-lg bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">Nota pendiente</span>}
                    </div>
                    <p className="text-sm font-semibold text-gray-900">{first?.passengerName ?? 'Servicio corporativo'}</p>
                    <div className="flex flex-wrap items-center gap-4 text-xs text-gray-400">
                      <span className="flex items-center gap-1"><Clock className="h-3 w-3" />{new Date(itinerary.scheduledFrom).toLocaleDateString('es-MX')}</span>
                      {first && last && <span className="flex min-w-0 items-center gap-1"><MapPin className="h-3 w-3" /><span className="truncate">{first.pickup} → {last.dropoff}</span></span>}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {itinerary.note && <span className="flex items-center gap-1 text-sm font-semibold text-divoc-navy"><FileText className="h-4 w-4" />{mxn(itinerary.note.total)}</span>}
                    <ChevronRight className="h-4 w-4 text-gray-300 transition group-hover:text-divoc-gold" />
                  </div>
                </Link>
              )
            })}
          </div>
        )}
        {pages > 1 && (
          <div className="flex items-center justify-between border-t border-gray-50 px-5 py-4">
            <button disabled={page === 1} onClick={() => setPage(value => value - 1)} className="text-sm text-gray-500 disabled:opacity-30">← Anterior</button>
            <span className="text-xs text-gray-400">Página {page} de {pages}</span>
            <button disabled={page === pages} onClick={() => setPage(value => value + 1)} className="text-sm text-gray-500 disabled:opacity-30">Siguiente →</button>
          </div>
        )}
      </div>
    </div>
  )
}
