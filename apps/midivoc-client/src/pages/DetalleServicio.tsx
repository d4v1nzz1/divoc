import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  Car,
  Phone,
  UserRound,
  CheckCircle2,
  FileText,
} from 'lucide-react'
import { PdfButton } from '@divoc/ui'
import { formatBusinessDate, formatBusinessDateTime } from '@divoc/shared-types'
import { useRealtimeRefresh } from '@divoc/realtime-client'
import { api } from '@/lib/api'
import { useClientConnectionState } from '@/contexts/RealtimeContext'
import {
  RouteInfo,
  StatusBadge,
  Failure,
  Loading,
  money,
  isActive,
} from '@/components/PortalUI'
import type { ClientItineraryDetail } from '@/types'

export default function DetalleServicio() {
  const { id } = useParams<{ id: string }>()
  const [params, setParams] = useSearchParams()
  const selectedId = params.get('segment')
  const fromHome = params.get('from') === 'home'
  const selectedCard = useRef<HTMLElement | null>(null)
  const lastFocused = useRef('')
  function setView(view: string, segmentId?: string) {
    const next = new URLSearchParams(params)
    next.set('view', view)
    if (segmentId) next.set('segment', segmentId)
    setParams(next)
  }
  const tab = ['team', 'documents'].includes(params.get('view') ?? '')
    ? params.get('view')!
    : 'itinerary'
  const connectionState = useClientConnectionState()
  const [service, setService] = useState<ClientItineraryDetail | null>(null)
  const [busy, setBusy] = useState(true)
  const [failed, setFailed] = useState(false)
  const [quoteBusy, setQuoteBusy] = useState(false)
  const [reviewAcceptance, setReviewAcceptance] = useState(false)
  const [termsReviewed, setTermsReviewed] = useState(false)
  const [actionError, setActionError] = useState('')
  const generation = useRef(0)
  const load = useCallback(async () => {
    if (!id) return
    const current = ++generation.current
    setBusy(true)
    setFailed(false)
    try {
      const result = await api.getMyItinerary(id)
      if (current === generation.current) setService(result.itinerary)
    } catch {
      if (current === generation.current) {
        setService(null)
        setFailed(true)
      }
    } finally {
      if (current === generation.current) setBusy(false)
    }
  }, [id])
  useEffect(() => {
    setActionError('')
    setReviewAcceptance(false)
    void load()
    return () => {
      generation.current++
    }
  }, [load])
  useEffect(() => {
    setTermsReviewed(false)
    setReviewAcceptance(false)
  }, [service?.quote?.id])
  useRealtimeRefresh(
    ['itineraries', 'reservations', 'quotes', 'service-notes'],
    load,
    { connectionState },
  )
  useEffect(() => {
    if (busy || !service || !selectedId) return
    const key = `${service.id}:${selectedId}:${tab}`
    if (lastFocused.current === key || !selectedCard.current) return
    lastFocused.current = key
    selectedCard.current.focus({ preventScroll: true })
    selectedCard.current.scrollIntoView({
      block: 'start',
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'auto'
        : 'smooth',
    })
  }, [busy, service, selectedId, tab])
  async function download(action: () => Promise<void>) {
    setActionError('')
    try {
      await action()
    } catch {
      setActionError('No pudimos descargar el documento. Intente nuevamente.')
    }
  }
  async function acceptQuote() {
    if (!service?.quote || quoteBusy || !termsReviewed) return
    const targetId = service.id
    setQuoteBusy(true)
    setActionError('')
    try {
      const result = await api.acceptMyServiceQuote(service.quote.id)
      setService((current) =>
        current?.id === targetId
          ? { ...current, quote: result.quote }
          : current,
      )
      setReviewAcceptance(false)
      await load()
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : 'No fue posible aceptar la cotización.',
      )
    } finally {
      setQuoteBusy(false)
    }
  }
  if (busy) return <Loading />
  if (failed || !service)
    return (
      <div className="space-y-5">
        <Link
          className="portal-secondary"
          to={fromHome ? '/' : '/servicios'}
          aria-label={fromHome ? 'Volver a Inicio' : 'Mis servicios'}
        >
          <ArrowLeft size={16} />
          {fromHome ? 'Inicio' : 'Mis servicios'}
        </Link>
        <Failure retry={load} title="No pudimos abrir este servicio" />
      </div>
    )
  const active =
    service.reservations.find((segment) => segment.status === 'in_progress') ??
    service.reservations.find((segment) => isActive(segment.status))
  const selected = service.reservations.find(
    (segment) => segment.id === selectedId,
  )
  const completed = service.reservations.filter(
    (segment) => segment.status === 'completed',
  ).length
  const days = new Map<string, ClientItineraryDetail['reservations']>()
  for (const segment of service.reservations) {
    const day = formatBusinessDate(segment.scheduledAt)
    days.set(day, [...(days.get(day) ?? []), segment])
  }
  const quote = service.quote
  const canAccept =
    quote &&
    quote.status === 'published' &&
    new Date(quote.validUntil).getTime() > Date.now()
  return (
    <div className="space-y-6">
      <Link
        to={fromHome ? '/' : '/servicios'}
        aria-label={fromHome ? 'Volver a Inicio' : 'Mis servicios'}
        className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-content-secondary"
      >
        <ArrowLeft size={16} />
        {fromHome ? 'Inicio' : 'Mis servicios'}
      </Link>
      <header className="portal-panel overflow-hidden">
        <div className="h-1 bg-divoc-gold" />
        <div className="p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="portal-eyebrow">{service.folio}</p>
            {(selected || active) && (
              <StatusBadge status={(selected || active)!.status} />
            )}
          </div>
          <h1 className="mt-4 text-3xl font-semibold tracking-tight">
            Detalle del servicio
          </h1>
          {selected && (
            <div className="mt-4 rounded-xl border border-line p-4">
              <p className="portal-eyebrow">
                TRASLADO SELECCIONADO · TRAMO {selected.itinerarySequence}
              </p>
              <p className="mt-2 font-semibold">{selected.passengerName}</p>
              <p className="mt-2 text-sm text-content-secondary">
                {formatBusinessDateTime(selected.scheduledAt)}
              </p>
              <p className="mt-2 break-words text-sm">
                {selected.pickup} → {selected.dropoff}
              </p>
            </div>
          )}
          {selectedId && !selected && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-line p-4"
            >
              <p className="text-sm">
                El traslado seleccionado no está disponible en este servicio.
                Actualice la información o consulte los otros tramos.
              </p>
              <button
                className="portal-secondary mt-3"
                onClick={() => {
                  const next = new URLSearchParams(params)
                  next.delete('segment')
                  setParams(next)
                }}
              >
                Consultar servicio completo
              </button>
            </div>
          )}
          <Link
            to={`/solicitar?repeat=${service.id}`}
            className="portal-secondary mt-4"
          >
            Repetir como nueva solicitud
          </Link>
          {service.sourceRequestId && (
            <Link
              to={`/solicitudes/${service.sourceRequestId}`}
              className="portal-secondary mt-4 sm:ml-3"
            >
              Ver solicitud original
            </Link>
          )}
          <p className="mt-3 text-sm text-content-secondary">
            {service.reservations[0] && (
              <>{formatBusinessDate(service.reservations[0].scheduledAt)} · </>
            )}
            {service.reservations.length} tramos · {completed} completados
          </p>
          <div className="mt-6 flex flex-wrap gap-4 border-t border-line pt-5 text-sm">
            <span>Pasajeros y traslados de su servicio</span>
            <span className="text-content-secondary">
              Horarios de Ciudad Juárez
            </span>
          </div>
          {quote && quote.status !== 'accepted' && (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line p-4">
              <p className="text-sm">
                {canAccept
                  ? 'Su cotización está disponible para revisión.'
                  : 'Consulte la vigencia y el estado de su cotización.'}
              </p>
              <button
                className="portal-secondary"
                onClick={() => setView('documents')}
              >
                Revisar cotización
              </button>
            </div>
          )}
        </div>
      </header>
      <nav
        data-tour="service-views"
        aria-label="Vistas del servicio"
        className="flex flex-wrap gap-1 rounded-xl border border-line bg-white p-2"
      >
        {[
          { id: 'itinerary', label: 'Itinerario' },
          { id: 'team', label: 'Conductor y unidad' },
          { id: 'documents', label: 'Importes y documentos' },
        ].map((item) => (
          <button
            key={item.id}
            className="portal-tab flex-1 sm:flex-none"
            aria-current={tab === item.id ? 'page' : undefined}
            onClick={() => setView(item.id)}
          >
            {item.label}
          </button>
        ))}
      </nav>
      {tab === 'itinerary' && (
        <section aria-label="Itinerario" className="space-y-6">
          {Array.from(days).map(([day, segments]) => (
            <div key={day}>
              <div className="mb-3 flex items-center gap-3">
                <span className="h-1.5 w-1.5 rounded-full bg-divoc-gold" />
                <h2 className="text-sm font-semibold">{day}</h2>
              </div>
              <div className="space-y-3">
                {segments.map((segment) => (
                  <article
                    key={segment.id}
                    ref={(element) => {
                      if (segment.id === selectedId)
                        selectedCard.current = element
                    }}
                    tabIndex={segment.id === selectedId ? -1 : undefined}
                    data-selected={
                      segment.id === selectedId ? 'true' : undefined
                    }
                    className={`portal-panel scroll-mt-6 grid gap-5 p-6 sm:grid-cols-[155px_minmax(0,1fr)] ${segment.id === selectedId ? 'border-divoc-navy ring-1 ring-divoc-navy' : ''}`}
                  >
                    <div>
                      <p className="portal-eyebrow">
                        TRAMO {segment.itinerarySequence}
                      </p>
                      <p className="mt-3 text-2xl font-semibold tabular-nums">
                        {formatBusinessDateTime(segment.scheduledAt, 'es-MX', {
                          hour: '2-digit',
                          minute: '2-digit',
                          hour12: true,
                        })}
                      </p>
                      <p className="mt-2 break-all text-xs text-content-secondary">
                        {segment.folio}
                      </p>
                      <div className="mt-4">
                        <StatusBadge status={segment.status} />
                      </div>
                    </div>
                    <div>
                      <p className="mb-4 font-semibold">
                        {segment.passengerName}
                      </p>
                      <RouteInfo
                        pickup={segment.pickup}
                        dropoff={segment.dropoff}
                      />
                      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                        <p className="text-xs text-content-secondary">
                          {segment.passengers} pasajero(s) · {segment.luggage}{' '}
                          maleta(s)
                        </p>
                        <button
                          className="inline-flex min-h-11 items-center gap-2 text-sm font-medium"
                          onClick={() => setView('team', segment.id)}
                        >
                          <UserRound size={16} />
                          Ver conductor y unidad
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          ))}
        </section>
      )}
      {tab === 'team' && (
        <section
          aria-label="Conductor y unidad"
          className="grid gap-4 lg:grid-cols-2"
        >
          {service.reservations.map((segment) => (
            <article
              key={segment.id}
              ref={(element) => {
                if (segment.id === selectedId) selectedCard.current = element
              }}
              tabIndex={segment.id === selectedId ? -1 : undefined}
              data-selected={segment.id === selectedId ? 'true' : undefined}
              className={`portal-panel scroll-mt-6 p-6 ${segment.id === selectedId ? 'border-divoc-navy ring-1 ring-divoc-navy' : ''}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="portal-eyebrow">
                  TRAMO {segment.itinerarySequence}
                </p>
                <StatusBadge status={segment.status} />
              </div>
              <p className="mt-3 text-xs text-content-secondary">
                {formatBusinessDateTime(segment.scheduledAt)}
              </p>
              <h2 className="mt-2 font-semibold">{segment.passengerName}</h2>
              <div className="mt-6 flex items-start gap-3">
                <UserRound size={22} className="text-content-accent" />
                <div>
                  <p className="text-xs text-content-secondary">Conductor</p>
                  <p className="mt-1 font-medium">
                    {segment.driver?.name ?? 'Por asignar'}
                  </p>
                  {segment.driver?.phone && isActive(segment.status) && (
                    <a
                      className="mt-2 inline-flex min-h-11 items-center gap-2 text-sm font-medium underline underline-offset-4"
                      href={`tel:${segment.driver.phone}`}
                    >
                      <Phone size={15} />
                      {segment.driver.phone}
                    </a>
                  )}
                </div>
              </div>
              <div className="mt-5 flex items-start gap-3 border-t border-line pt-5">
                <Car size={22} className="text-content-accent" />
                <div>
                  <p className="text-xs text-content-secondary">Unidad</p>
                  <p className="mt-1 font-medium">
                    {segment.vehicle
                      ? `${segment.vehicle.brand} ${segment.vehicle.model}`
                      : 'Por asignar'}
                  </p>
                  {segment.vehicle && (
                    <p className="mt-2 text-sm">
                      Placas · {segment.vehicle.plate}
                    </p>
                  )}
                </div>
              </div>
            </article>
          ))}
        </section>
      )}
      {tab === 'documents' && (
        <section aria-label="Importes y documentos" className="space-y-5">
          {quote ? (
            <>
              <section className="portal-panel p-6">
                <h2 className="text-lg font-semibold">Antes de aceptar</h2>
                <p className="mt-3 text-sm leading-relaxed text-content-secondary">
                  Revise las rutas, fechas, pasajeros e importes de cada tramo y
                  las condiciones publicadas. Aceptar la cotización registra su
                  aprobación; consulte después el estado de cada traslado para
                  conocer su confirmación.
                </p>
                {quote.status === 'accepted' && (
                  <p className="mt-4 text-sm font-medium">
                    Su cotización ya fue aceptada. La preparación y confirmación
                    de los traslados se consultan en Itinerario.
                  </p>
                )}
              </section>
              <div className="portal-panel p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="portal-eyebrow">COTIZACIÓN · {quote.folio}</p>
                    <h2 className="mt-3 text-2xl font-semibold">
                      {money(quote.budgetTotal, quote.currency)}
                    </h2>
                    <p className="mt-2 text-xs text-content-secondary">
                      Vigencia: {formatBusinessDateTime(quote.validUntil)}
                    </p>
                  </div>
                  <PdfButton
                    onClick={() =>
                      download(() =>
                        api.downloadMyServiceQuote(quote.id, quote.folio),
                      )
                    }
                  >
                    Descargar cotización
                  </PdfButton>
                </div>
                {quote.status === 'accepted' ? (
                  <p className="mt-5 flex items-center gap-2 text-sm font-medium">
                    <CheckCircle2 size={17} />
                    Aceptada
                    {quote.acceptedAt
                      ? ` · ${formatBusinessDateTime(quote.acceptedAt)}`
                      : ''}
                  </p>
                ) : (
                  canAccept && (
                    <div className="mt-5 border-t border-line pt-5">
                      {reviewAcceptance ? (
                        <div className="space-y-4">
                          <label className="flex items-start gap-3 text-sm leading-relaxed">
                            <input
                              type="checkbox"
                              checked={termsReviewed}
                              onChange={(event) =>
                                setTermsReviewed(event.target.checked)
                              }
                              className="mt-1 h-5 w-5 shrink-0 accent-divoc-navy"
                            />
                            Revisé el itinerario, los importes y las condiciones
                            de la cotización.
                          </label>
                          <p className="text-sm leading-relaxed">
                            Al confirmar acepta la cotización {quote.folio} por{' '}
                            {money(quote.budgetTotal, quote.currency)}. Revise
                            el desglose y las condiciones del PDF antes de
                            continuar.
                          </p>
                          <div className="flex flex-wrap gap-3">
                            <button
                              className="portal-primary"
                              disabled={quoteBusy || !termsReviewed}
                              onClick={acceptQuote}
                            >
                              {quoteBusy
                                ? 'Confirmando…'
                                : 'Confirmar aceptación'}
                            </button>
                            <button
                              className="portal-secondary"
                              disabled={quoteBusy}
                              onClick={() => setReviewAcceptance(false)}
                            >
                              Volver a revisar
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          className="portal-primary"
                          onClick={() => {
                            setActionError('')
                            setReviewAcceptance(true)
                          }}
                        >
                          Aceptar cotización
                        </button>
                      )}
                    </div>
                  )
                )}
              </div>
              <div className="portal-panel p-6">
                <h2 className="text-lg font-semibold">
                  Desglose de la cotización
                </h2>
                <p className="mt-2 text-sm text-content-secondary">
                  Importes publicados por tramo en {quote.currency}.
                </p>
                <div className="mt-5 divide-y divide-line">
                  {quote.lines.map((line) => (
                    <div
                      key={line.id}
                      className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between sm:gap-4"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-content-secondary">
                          Tramo {line.sequence} · {line.reservationFolio}
                        </p>
                        <p className="mt-2 text-sm font-medium">
                          {line.passengerName}
                        </p>
                        <p className="mt-1 break-words text-sm text-content-secondary">
                          {line.pickup} → {line.dropoff}
                        </p>
                      </div>
                      <p className="text-sm font-semibold tabular-nums">
                        {money(line.budgetAmount, quote.currency)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <div className="portal-panel p-6">
              <FileText className="mb-3 text-content-accent" size={24} />
              <h2 className="font-semibold">Sin cotización vinculada</h2>
              <p className="mt-2 text-sm text-content-secondary">
                Los documentos emitidos del servicio se muestran a continuación
                cuando están disponibles.
              </p>
            </div>
          )}
          {quote && (
            <section className="portal-panel p-6">
              <h2 className="text-lg font-semibold">Condiciones publicadas</h2>
              {quote.terms ? (
                <div className="mt-5 space-y-5">
                  {[
                    {
                      title: 'Condiciones de pago',
                      value: quote.terms.paymentTerms,
                    },
                    {
                      title: 'Incluye',
                      value: quote.terms.inclusions.join('\n'),
                    },
                    {
                      title: 'No incluye',
                      value: quote.terms.exclusions.join('\n'),
                    },
                    {
                      title: 'Cargos adicionales',
                      value: quote.terms.additionalCharges,
                    },
                    {
                      title: 'Cancelación',
                      value: quote.terms.cancellationPolicy,
                    },
                  ].map(
                    (item) =>
                      item.value && (
                        <div key={item.title}>
                          <h3 className="text-sm font-semibold">
                            {item.title}
                          </h3>
                          <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-content-secondary">
                            {item.value}
                          </p>
                        </div>
                      ),
                  )}
                  <p className="text-xs text-content-secondary">
                    Consulte el PDF de la cotización para revisar el documento
                    completo.
                  </p>
                </div>
              ) : (
                <p className="mt-3 text-sm text-content-secondary">
                  Consulte las condiciones en el PDF de la cotización.
                </p>
              )}
            </section>
          )}
          <div className="portal-panel p-6">
            <h2 className="text-lg font-semibold">Notas emitidas</h2>
            <p className="mt-2 text-sm text-content-secondary">
              Cada nota identifica los tramos y pasajeros documentados. Su
              emisión no acredita el pago.
            </p>
            {service.notes.length === 0 ? (
              <p className="mt-5 border-t border-line pt-5 text-sm text-content-secondary">
                Aún no hay notas emitidas para este servicio.
              </p>
            ) : (
              <div className="mt-5 divide-y divide-line">
                {service.notes.map((note) => (
                  <div
                    key={note.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-4"
                  >
                    <div>
                      <p className="text-xs text-content-secondary">
                        {note.folio}
                      </p>
                      <p className="mt-1 text-sm font-medium">
                        {note.passengerName ??
                          note.subjectPassengerName ??
                          note.lines[0]?.passengerName ??
                          'Servicio'}{' '}
                        · {money(note.total, note.currency)}
                      </p>
                    </div>
                    <PdfButton
                      onClick={() =>
                        download(() =>
                          api.downloadMyServiceNote(note.id, note.folio),
                        )
                      }
                    >
                      Descargar nota
                    </PdfButton>
                  </div>
                ))}
              </div>
            )}
            <Link to="/cuenta" className="portal-secondary mt-5">
              Consultar estado de cuenta
            </Link>
          </div>
          {actionError && (
            <p
              role="alert"
              className="rounded-xl border border-red-200 bg-white p-4 text-sm text-red-700"
            >
              {actionError}
            </p>
          )}
        </section>
      )}
    </div>
  )
}
