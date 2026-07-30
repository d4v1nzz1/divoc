import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Download, MapPin } from 'lucide-react'
import { api } from '@/lib/api'
import type { ClientItineraryDetail } from '@/types'

const mxn = (value: string | number) =>
  new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(Number(value))

export default function DetalleServicio() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [itinerary, setItinerary] = useState<ClientItineraryDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!id) return
    api.getMyItinerary(id)
      .then(result => setItinerary(result.itinerary))
      .catch(e => setError((e as Error).message))
      .finally(() => setLoading(false))
  }, [id])

  if (loading) return <div className="h-40 animate-pulse rounded-2xl bg-gray-100" />
  if (!itinerary) return <p className="text-sm text-red-500">{error || 'Servicio no encontrado'}</p>

  return (
    <div className="space-y-6">
      <button onClick={() => navigate('/servicios')} className="flex items-center gap-2 text-sm text-gray-500 hover:text-divoc-navy">
        <ArrowLeft className="h-4 w-4" /> Mis servicios
      </button>
      <div>
        <p className="font-mono text-xs text-gray-400">{itinerary.folio}</p>
        <h1 className="text-2xl font-bold text-divoc-navy">Detalle del servicio</h1>
      </div>

      <div className="space-y-3">
        {itinerary.reservations.map(segment => (
          <div key={segment.id} className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-mono text-xs text-gray-400">Tramo {segment.itinerarySequence} · {segment.folio}</p>
                <p className="font-semibold text-divoc-navy">{segment.passengerName}</p>
              </div>
              <span className="rounded-lg bg-gray-100 px-2.5 py-1 text-xs text-gray-600">{segment.status}</span>
            </div>
            <p className="mb-2 text-xs text-gray-500">{new Date(segment.scheduledAt).toLocaleString('es-MX')}</p>
            <p className="flex items-start gap-2 text-sm text-gray-600"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-divoc-gold" />{segment.pickup} → {segment.dropoff}</p>
            {(segment.driver || segment.vehicle) && (
              <p className="mt-3 text-xs text-gray-400">
                {segment.driver?.name ?? 'Chofer pendiente'} · {segment.vehicle ? `${segment.vehicle.brand} ${segment.vehicle.model} · ${segment.vehicle.plate}` : 'Unidad pendiente'}
              </p>
            )}
          </div>
        ))}
      </div>

      {itinerary.note ? (
        <div className="rounded-2xl border border-green-100 bg-green-50 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-green-700">Nota emitida</p>
              <p className="font-mono text-sm text-green-800">{itinerary.note.folio} · versión {itinerary.note.version}</p>
            </div>
            <button onClick={() => api.downloadMyServiceNote(itinerary.note!.id, itinerary.note!.folio)}
              className="flex items-center gap-2 rounded-xl bg-divoc-navy px-4 py-2 text-sm font-semibold text-white">
              <Download className="h-4 w-4" /> Descargar PDF
            </button>
          </div>
          <div className="mt-5 grid grid-cols-3 gap-3">
            <div><p className="text-xs text-gray-500">Tarifa</p><p className="font-semibold">{mxn(itinerary.note.fareTotal)}</p></div>
            <div><p className="text-xs text-gray-500">Propinas</p><p className="font-semibold">{mxn(itinerary.note.tipTotal)}</p></div>
            <div><p className="text-xs text-gray-500">Total Nota</p><p className="text-lg font-bold text-divoc-navy">{mxn(itinerary.note.total)}</p></div>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-amber-100 bg-amber-50 p-5 text-sm text-amber-700">
          La Nota estará disponible cuando Operaciones concluya y revise el cierre financiero de todos los tramos.
        </div>
      )}
    </div>
  )
}
