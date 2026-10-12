import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, CheckCircle2 } from 'lucide-react'
import { formatBusinessDateTime } from '@divoc/shared-types'
import { useRealtimeRefresh } from '@divoc/realtime-client'
import { api } from '@/lib/api'
import { useClientConnectionState } from '@/contexts/RealtimeContext'
import {
  Loading,
  Failure,
  RouteInfo,
  StatusBadge,
  requestLabels,
} from '@/components/PortalUI'
import type { ClientServiceRequestDetail } from '@/types'

export default function DetalleSolicitud() {
  const { id } = useParams()
  const connectionState = useClientConnectionState()
  const [item, setItem] = useState<ClientServiceRequestDetail | null>(null)
  const [busy, setBusy] = useState(true)
  const [failed, setFailed] = useState(false)
  const generation = useRef(0)
  const load = useCallback(async () => {
    if (!id) return
    const current = ++generation.current
    setBusy(true)
    setFailed(false)
    try {
      const result = await api.getMyServiceRequest(id)
      if (current === generation.current) setItem(result.request)
    } catch {
      if (current === generation.current) {
        setItem(null)
        setFailed(true)
      }
    } finally {
      if (current === generation.current) setBusy(false)
    }
  }, [id])
  useEffect(() => {
    void load()
    return () => {
      generation.current++
    }
  }, [load])
  useRealtimeRefresh(
    ['dashboard', 'reservations', 'itineraries', 'quotes'],
    load,
    { connectionState },
  )
  const back = (
    <Link to="/servicios" className="portal-secondary">
      <ArrowLeft size={16} />
      Mis servicios
    </Link>
  )
  if (busy) return <Loading />
  if (failed || !item)
    return (
      <div className="space-y-5">
        {back}
        <Failure retry={load} title="No pudimos consultar esta solicitud" />
      </div>
    )
  const terminal = ['rejected', 'cancelled'].includes(item.status)
  const steps = [
    'received',
    'in_review',
    'in_design',
    'quote_sent',
    'quote_approved',
    'converted',
  ] as const
  const index = steps.indexOf(item.status as (typeof steps)[number])
  const next = {
    received:
      'DIVOC revisará la disponibilidad y los detalles de su solicitud.',
    in_review: 'El equipo de DIVOC está revisando su itinerario.',
    in_design: 'DIVOC está preparando la propuesta de su servicio.',
    quote_sent:
      'Revise el itinerario, los importes y las condiciones antes de aceptar la cotización.',
    quote_approved:
      'La aceptación está en proceso. Consulte el servicio para conocer el estado de cada traslado.',
    converted:
      'Su servicio fue creado. Consulte el estado individual de los traslados y la asignación de conductor y unidad.',
    rejected:
      'Consulte el motivo y prepare una nueva solicitud si desea ajustar el itinerario.',
    cancelled:
      'Esta solicitud está cancelada. Puede preparar una nueva solicitud cuando lo necesite.',
  }[item.status]
  return (
    <div className="space-y-6">
      {back}
      <header className="portal-panel overflow-hidden">
        <div className="h-1 bg-divoc-gold" />
        <div className="p-6 sm:p-8">
          <p className="portal-eyebrow">{item.folio}</p>
          <h1 className="mt-4 text-3xl font-semibold">
            Seguimiento de solicitud
          </h1>
          <p className="mt-3 font-medium">{requestLabels[item.status]}</p>
          <div className="mt-5 flex flex-wrap gap-4 text-xs text-content-secondary">
            <p>Recibida: {formatBusinessDateTime(item.receivedAt)}</p>
            <p>
              Última actualización: {formatBusinessDateTime(item.updatedAt)}
            </p>
          </div>
        </div>
      </header>
      {!terminal && (
        <ol
          aria-label="Etapas de la solicitud"
          className="grid grid-cols-2 gap-3 sm:grid-cols-3"
        >
          {steps.map((step, position) => (
            <li
              key={step}
              aria-current={position === index ? 'step' : undefined}
              className={`portal-panel p-4 ${position === index ? 'border-divoc-navy' : ''}`}
            >
              <p className="portal-eyebrow">ETAPA {position + 1}</p>
              <p className="mt-2 text-sm font-medium">{requestLabels[step]}</p>
              <p className="mt-2 text-xs text-content-secondary">
                {position === index ? 'Estado actual' : 'Etapa del proceso'}
              </p>
            </li>
          ))}
        </ol>
      )}
      <section className="portal-panel p-6">
        <p className="portal-eyebrow">QUÉ SIGUE</p>
        <p className="mt-3 text-sm leading-relaxed">{next}</p>
        {terminal && (
          <p className="mt-4 whitespace-pre-wrap text-sm">
            {item.status === 'rejected'
              ? (item.rejectionReason ?? 'Sin motivo disponible.')
              : (item.cancellationReason ?? 'Sin motivo disponible.')}
          </p>
        )}
        {item.itineraryId && !terminal && (
          <Link
            to={`/servicios/${item.itineraryId}${item.status === 'quote_sent' ? '?view=documents' : ''}`}
            className="portal-primary mt-5"
          >
            {item.status === 'quote_sent'
              ? 'Revisar cotización'
              : 'Consultar servicio'}
            <ArrowRight size={16} />
          </Link>
        )}
        {!item.itineraryId && !terminal && (
          <p className="mt-4 text-xs text-content-secondary">
            Su solicitud aún requiere validación. Los traslados no están
            confirmados.
          </p>
        )}
      </section>
      {item.resultReservations.length > 0 && (
        <section className="portal-panel p-6">
          <h2 className="text-lg font-semibold">Estado de sus traslados</h2>
          <p className="mt-2 text-sm text-content-secondary">
            La aceptación de la cotización y la confirmación de cada traslado
            son estados distintos.
          </p>
          <div className="mt-5 divide-y divide-line">
            {item.resultReservations.map((row) => (
              <div
                key={row.id}
                className="flex flex-wrap items-center justify-between gap-3 py-4"
              >
                <div>
                  <p className="text-sm">{row.folio}</p>
                  {row.confirmedAt && (
                    <p className="mt-2 flex items-center gap-2 text-xs text-content-secondary">
                      <CheckCircle2 size={14} />
                      Confirmación registrada:{' '}
                      {formatBusinessDateTime(row.confirmedAt)}
                    </p>
                  )}
                </div>
                <StatusBadge status={row.status} />
              </div>
            ))}
          </div>
        </section>
      )}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Itinerario solicitado</h2>
        {item.segments.map((segment) => (
          <article key={segment.id} className="portal-panel p-6">
            <p className="portal-eyebrow">TRAMO {segment.sequence}</p>
            <p className="my-3 text-sm font-semibold">
              {formatBusinessDateTime(segment.scheduledAt)} · Ciudad Juárez
            </p>
            <RouteInfo pickup={segment.pickup} dropoff={segment.dropoff} />
            <p className="mt-4 border-t border-line pt-4 text-sm">
              {segment.assignments
                .map(
                  (assignment) =>
                    item.requestPassengers.find(
                      (passenger) =>
                        passenger.id === assignment.requestPassengerId,
                    )?.name,
                )
                .filter(Boolean)
                .join(', ') || `${segment.passengers} pasajero(s)`}{' '}
              · {segment.luggage} maleta(s)
            </p>
            {segment.notes && (
              <p className="mt-3 whitespace-pre-wrap text-sm text-content-secondary">
                {segment.notes}
              </p>
            )}
          </article>
        ))}
      </section>
    </div>
  )
}
