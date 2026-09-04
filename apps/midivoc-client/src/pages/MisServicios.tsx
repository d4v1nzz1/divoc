import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, Clock, FileText, MapPin, RefreshCw, WifiOff } from 'lucide-react'
import { api } from '@/lib/api'
import type { ClientItinerarySummary, ClientServiceRequest } from '@/types'
import { useRealtimeRefresh } from '@divoc/realtime-client'
import { useClientConnectionState } from '@/contexts/RealtimeContext'
import { formatBusinessDate } from '@divoc/shared-types'

const mxn = (value: string | number) =>
  new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(Number(value))

const limit = 20

export default function MisServicios() {
  const connectionState = useClientConnectionState()
  const [itineraries, setItineraries] = useState<ClientItinerarySummary[]>([])
  const [requests, setRequests] = useState<ClientServiceRequest[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)

  const load = useCallback(() => {
    setLoading(true)
    setFailed(false)
    Promise.all([api.getMyItineraries(page, limit), api.getMyServiceRequests()])
      .then(([result, requestResult]) => { setItineraries(result.itineraries); setTotal(result.total); setRequests(requestResult.requests) })
      .catch(() => { setItineraries([]); setRequests([]); setTotal(0); setFailed(true) })
      .finally(() => setLoading(false))
  }, [page])

  useEffect(() => { load() }, [load])
  useRealtimeRefresh(['itineraries', 'reservations', 'quotes', 'service-notes'], load, { connectionState })

  const pages = Math.ceil(total / limit)
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-divoc-navy">Mis servicios</h1>
        <p className="mt-1 text-sm text-gray-500">Servicios completos, tramos y Notas emitidas</p>
      </div>
      {requests.length > 0 && (
        <section className="overflow-hidden rounded-2xl border border-amber-200 bg-amber-50/40">
          <div className="border-b border-amber-100 px-5 py-3">
            <h2 className="text-sm font-semibold text-divoc-navy">Solicitudes en proceso</h2>
            <p className="text-xs text-gray-500">Estos folios SOL aún no son viajes operativos.</p>
          </div>
          <div className="divide-y divide-amber-100">
            {requests.map(request => {
              const first = request.segments[0]
              const last = request.segments.at(-1)
              const status = {
                received: 'Recibida', in_review: 'En revisión', in_design: 'En diseño',
                quote_sent: 'Cotización disponible', quote_approved: 'Aprobación en proceso',
              }[request.status]
              return <div key={request.id} className="flex items-center justify-between gap-4 px-5 py-4">
                <div className="min-w-0"><p className="font-mono text-sm font-semibold text-divoc-navy">{request.folio}</p><p className="mt-1 truncate text-xs text-gray-500">{first?.pickup ?? 'Origen pendiente'} → {last?.dropoff ?? 'Destino pendiente'} · {request.segments.length} tramo{request.segments.length === 1 ? '' : 's'}</p></div>
                <span className="shrink-0 rounded-lg bg-white px-3 py-1 text-xs font-semibold text-amber-700">{status}</span>
              </div>
            })}
          </div>
        </section>
      )}
      <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
        {loading ? (
          <div className="space-y-3 p-5" aria-live="polite" aria-busy="true">{Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-24 animate-pulse rounded-xl bg-gray-50" />)}</div>
        ) : failed ? (
          <div role="alert" className="px-5 py-16 text-center">
            <WifiOff className="mx-auto mb-2 h-8 w-8 text-red-200" />
            <p className="text-sm font-semibold text-divoc-navy">No se pudo cargar su historial de servicios</p>
            <p className="mt-1 text-sm text-gray-600">Esto no significa que no tenga servicios registrados. Verifique su conexión e intente de nuevo.</p>
            <button
              type="button"
              onClick={load}
              className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-divoc-navy px-4 py-2 text-sm font-medium text-white transition hover:bg-divoc-navy-2"
            >
              <RefreshCw className="h-4 w-4" /> Reintentar
            </button>
          </div>
        ) : itineraries.length === 0 ? (
          <div className="px-5 py-16 text-center">
            <p className="text-sm text-gray-500">Aún no hay servicios registrados.</p>
            <Link to="/solicitar" className="mt-2 inline-block text-sm font-medium text-divoc-navy underline underline-offset-2">Solicitar un servicio →</Link>
          </div>
        ) : (
          <div className="divide-y divide-gray-50">
            {itineraries.map(itinerary => {
              const first = itinerary.reservations[0]
              const last = itinerary.reservations.at(-1)
              const noteTotal = itinerary.notes.reduce((sum, note) => sum + Number(note.total), 0)
              const financial = itinerary.notes.length > 0
                ? { label: `${itinerary.notes.length} Nota${itinerary.notes.length === 1 ? '' : 's'} emitida${itinerary.notes.length === 1 ? '' : 's'}`, tone: 'green', caption: 'Total documentado', amount: noteTotal }
                : itinerary.quote
                  ? {
                    label: itinerary.quote.status === 'accepted' ? 'Cotización aceptada' : `Cotización ${itinerary.quote.folio}`,
                    tone: 'blue',
                    caption: 'Presupuesto',
                    amount: itinerary.quote.budgetTotal,
                  }
                  : { label: 'Cotización pendiente', tone: 'amber', caption: null, amount: null }
              const toneClass = {
                green: 'bg-green-50 text-green-700',
                blue: 'bg-blue-50 text-divoc-electric',
                amber: 'bg-amber-50 text-amber-700',
              }[financial.tone]
              return (
                <Link key={itinerary.id} to={`/servicios/${itinerary.id}`} className="group flex items-start gap-4 px-5 py-4 transition hover:bg-gray-50">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs text-content-secondary">{itinerary.folio}</span>
                      <span className="rounded-lg bg-blue-50 px-2 py-0.5 text-xs font-medium text-divoc-electric">
                        {itinerary.segmentCount} tramo{itinerary.segmentCount !== 1 ? 's' : ''}
                      </span>
                      <span className={`rounded-lg px-2 py-0.5 text-xs font-medium ${toneClass}`}>{financial.label}</span>
                    </div>
                    <p className="text-sm font-semibold text-gray-900">{first?.passengerName ?? 'Servicio corporativo'}</p>
                    <div className="flex flex-wrap items-center gap-4 text-xs text-content-secondary">
                      <span className="flex items-center gap-1"><Clock className="h-3 w-3" />{formatBusinessDate(itinerary.scheduledFrom)}</span>
                      {first && last && <span className="flex min-w-0 items-center gap-1"><MapPin className="h-3 w-3" /><span className="truncate">{first.pickup} → {last.dropoff}</span></span>}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {financial.amount && (
                      <span className="text-right text-sm font-semibold text-divoc-navy">
                        <span className="block text-[11px] font-medium text-content-secondary">{financial.caption}</span>
                        <span className="flex items-center gap-1"><FileText className="h-4 w-4" />{mxn(financial.amount)}</span>
                      </span>
                    )}
                    <ChevronRight className="h-4 w-4 text-gray-300 transition group-hover:text-divoc-gold" />
                  </div>
                </Link>
              )
            })}
          </div>
        )}
        {pages > 1 && (
          <div className="flex items-center justify-between border-t border-gray-50 px-5 py-4">
            <button type="button" disabled={page === 1} onClick={() => setPage(value => value - 1)} className="inline-flex min-h-11 items-center rounded-xl px-4 py-2 text-sm font-medium text-divoc-navy transition hover:bg-gray-50 disabled:text-gray-400 disabled:hover:bg-transparent">← Anterior</button>
            <span className="text-xs text-gray-500">Página {page} de {pages}</span>
            <button type="button" disabled={page === pages} onClick={() => setPage(value => value + 1)} className="inline-flex min-h-11 items-center rounded-xl px-4 py-2 text-sm font-medium text-divoc-navy transition hover:bg-gray-50 disabled:text-gray-400 disabled:hover:bg-transparent">Siguiente →</button>
          </div>
        )}
      </div>
    </div>
  )
}
