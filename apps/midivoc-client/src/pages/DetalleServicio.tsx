import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, MapPin } from 'lucide-react'
import { ActionButton, PdfButton, ServiceFinancialBreakdown } from '@divoc/ui'
import { api } from '@/lib/api'
import { reservationStatusClass, reservationStatusLabel } from '@/lib/reservation-status'
import type { ClientItineraryDetail } from '@/types'
import { useRealtimeRefresh } from '@divoc/realtime-client'
import { useClientConnectionState } from '@/contexts/RealtimeContext'
import { formatBusinessDateTime } from '@divoc/shared-types'

const mxn = (value: string | number) =>
  new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(Number(value))

export default function DetalleServicio() {
  const connectionState = useClientConnectionState()
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [itinerary, setItinerary] = useState<ClientItineraryDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [quoteBusy, setQuoteBusy] = useState(false)
  const [quoteError, setQuoteError] = useState('')

  const load = useCallback(() => {
    if (!id) return
    return api.getMyItinerary(id)
      .then(result => setItinerary(result.itinerary))
      .catch(e => setError((e as Error).message))
      .finally(() => setLoading(false))
  }, [id])

  useEffect(() => { void load() }, [load])
  useRealtimeRefresh(['itineraries', 'reservations', 'quotes', 'service-notes'], load, { connectionState })

  if (loading) return <div className="h-40 animate-pulse rounded-2xl bg-gray-100" />
  if (!itinerary) return <p className="text-sm text-red-500">{error || 'Servicio no encontrado'}</p>

  const quoteLineByFolio = new Map(itinerary.quote?.lines.map(line => [line.reservationFolio, line]))
  const noteLinesByFolio = new Map<string, typeof itinerary.notes[number]['lines']>()
  for (const note of itinerary.notes) {
    for (const line of note.lines) {
      const existing = noteLinesByFolio.get(line.reservationFolio) ?? []
      existing.push(line)
      noteLinesByFolio.set(line.reservationFolio, existing)
    }
  }

  async function acceptQuote() {
    if (!itinerary?.quote || quoteBusy) return
    setQuoteBusy(true)
    setQuoteError('')
    try {
      const result = await api.acceptMyServiceQuote(itinerary.quote.id)
      setItinerary(current => current ? { ...current, quote: result.quote } : current)
    } catch (e) {
      setQuoteError((e as Error).message)
    } finally {
      setQuoteBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <button onClick={() => navigate('/servicios')} className="flex items-center gap-2 text-sm text-gray-500 hover:text-divoc-navy">
        <ArrowLeft className="h-4 w-4" /> Mis servicios
      </button>
      <div>
        <p className="font-mono text-xs text-content-secondary">{itinerary.folio}</p>
        <h1 className="text-2xl font-bold text-divoc-navy">Detalle del servicio</h1>
      </div>

      <div className="space-y-3">
        {itinerary.reservations.map(segment => {
          const quoteLine = quoteLineByFolio.get(segment.folio)
          const noteLines = noteLinesByFolio.get(segment.folio) ?? []
          const documentedTotal = noteLines.reduce((sum, line) => sum + Number(line.total), 0)
          const waitingTotal = noteLines.reduce((sum, line) => sum + Number(line.waitingCost ?? 0), 0)
          return (
            <div key={segment.id} className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-mono text-xs text-content-secondary">Tramo {segment.itinerarySequence} · {segment.folio}</p>
                  <p className="font-semibold text-divoc-navy">{segment.passengerName}</p>
                </div>
                <span className={`rounded-lg px-2.5 py-1 text-xs font-medium ${reservationStatusClass(segment.status)}`}>{reservationStatusLabel(segment.status)}</span>
              </div>
              <p className="mb-2 text-xs text-gray-500">{formatBusinessDateTime(segment.scheduledAt)}</p>
              <p className="flex items-start gap-2 text-sm text-gray-600">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-divoc-gold" />
                {segment.pickup} → {segment.dropoff}
              </p>
              {(segment.driver || segment.vehicle) && (
                <p className="mt-3 text-xs text-content-secondary">
                  {segment.driver?.name ?? 'Chofer pendiente'} · {segment.vehicle ? `${segment.vehicle.brand} ${segment.vehicle.model} · ${segment.vehicle.plate}` : 'Unidad pendiente'}
                </p>
              )}
              {(quoteLine || noteLines.length > 0) && (
                <div className="mt-4 grid gap-3 border-t border-gray-100 pt-3 text-sm sm:grid-cols-3">
                  {quoteLine && <div><p className="text-xs text-content-secondary">Presupuesto</p><p className="font-semibold text-divoc-navy">{mxn(quoteLine.budgetAmount)}</p></div>}
                  {waitingTotal > 0 && <div><p className="text-xs text-gray-500">Tiempo de espera</p><p className="font-semibold text-divoc-navy">{mxn(waitingTotal)}</p></div>}
                  {noteLines.length > 0 && <div><p className="text-xs text-content-secondary">Total documentado</p><p className="font-bold text-divoc-navy">{mxn(documentedTotal)}</p></div>}
                </div>
              )}
            </div>
          )
        })}
      </div>

      <ServiceFinancialBreakdown
        quote={itinerary.quote}
        note={null}
        quoteActions={itinerary.quote && (
          <div className="flex flex-wrap gap-2">
            <PdfButton variant="light" onClick={() => api.downloadMyServiceQuote(itinerary.quote!.id, itinerary.quote!.folio)}>
              Descargar PDF
            </PdfButton>
            {itinerary.quote.status !== 'accepted' && (
              <ActionButton onClick={acceptQuote} disabled={quoteBusy}>
                {quoteBusy ? 'Aceptando...' : 'Aceptar'}
              </ActionButton>
            )}
          </div>
        )}
      />
      {itinerary.notes.length > 0 && (
        <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <h2 className="font-semibold text-divoc-navy">Notas emitidas</h2>
          <p className="mt-1 text-xs text-content-secondary">Cada Nota incluye únicamente los tramos y el pasajero documentados.</p>
          <div className="mt-3 divide-y divide-gray-100">
            {itinerary.notes.map(note => (
              <div key={note.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <div><p className="font-mono text-xs text-content-secondary">{note.folio}</p><p className="font-medium text-divoc-navy">{note.passengerName ?? note.subjectPassengerName ?? note.lines[0]?.passengerName ?? 'Pasajero'} · {mxn(note.total)}</p></div>
                <PdfButton onClick={() => api.downloadMyServiceNote(note.id, note.folio)}>Descargar PDF</PdfButton>
              </div>
            ))}
          </div>
        </section>
      )}
      {quoteError && <p className="text-sm text-red-600">{quoteError}</p>}
    </div>
  )
}
