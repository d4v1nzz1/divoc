import { Link } from 'react-router-dom'
import { ArrowUpRight, MapPin, Plus, RefreshCw } from 'lucide-react'
import {
  reservationStatusClass,
  reservationStatusLabel,
} from '@/lib/reservation-status'
import type { ClientServiceRequest } from '@/types'

export const money = (value: string | number, currency = 'MXN') =>
  new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
  }).format(Number(value)) + ` ${currency}`
export const isActive = (status: string) =>
  ['pending', 'confirmed', 'assigned', 'in_progress'].includes(status)

export function PageHeading({
  title,
  subtitle,
  action = true,
}: {
  title: string
  subtitle: string
  action?: boolean
}) {
  return (
    <header data-tour="page-heading" className="flex flex-wrap items-end justify-between gap-5">
      <div>
        <p className="portal-eyebrow mb-2">DIVOC · Portal corporativo</p>
        <h1 className="text-3xl font-semibold tracking-tight text-divoc-navy sm:text-4xl">
          {title}
        </h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-content-secondary">
          {subtitle}
        </p>
      </div>
      {action && (
        <Link className="portal-primary" to="/solicitar">
          <Plus size={17} />
          Solicitar servicio
        </Link>
      )}
    </header>
  )
}
export function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex shrink-0 rounded-md px-2.5 py-1 text-xs font-semibold ${reservationStatusClass(status)}`}
    >
      {reservationStatusLabel(status)}
    </span>
  )
}
export function RouteInfo({
  pickup,
  dropoff,
}: {
  pickup: string
  dropoff: string
}) {
  return (
    <div className="space-y-3 text-sm">
      <div className="flex gap-3">
        <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full border-2 border-divoc-navy" />
        <div className="min-w-0">
          <p className="portal-eyebrow">Origen</p>
          <p className="mt-1 break-words leading-relaxed">{pickup}</p>
        </div>
      </div>
      <div className="flex gap-2.5">
        <MapPin className="mt-1 shrink-0 text-content-accent" size={14} />
        <div className="min-w-0">
          <p className="portal-eyebrow">Destino</p>
          <p className="mt-1 break-words leading-relaxed">{dropoff}</p>
        </div>
      </div>
    </div>
  )
}
export function Failure({
  retry,
  title = 'No pudimos cargar esta información',
}: {
  retry: () => void
  title?: string
}) {
  return (
    <div className="portal-panel p-6" role="alert">
      <h2 className="font-semibold">{title}</h2>
      <p className="mt-2 text-sm text-content-secondary">
        Intente nuevamente para consultar la información actualizada.
      </p>
      <button className="portal-secondary mt-4" onClick={retry}>
        <RefreshCw size={16} />
        Reintentar
      </button>
    </div>
  )
}
export function Loading() {
  return (
    <div
      className="space-y-3"
      aria-busy="true"
      role="status"
      aria-label="Cargando información"
    >
      <div className="portal-panel h-36 animate-pulse bg-surface-raised" />
      <div className="portal-panel h-20 animate-pulse bg-surface-raised" />
    </div>
  )
}
export const requestLabels = {
  received: 'Solicitud recibida',
  in_review: 'En revisión',
  in_design: 'Preparando cotización',
  quote_sent: 'Cotización disponible',
  quote_approved: 'Aprobación en proceso',
  converted: 'Servicio creado',
  rejected: 'Solicitud no aceptada',
  cancelled: 'Solicitud cancelada',
}
export function RequestCard({ request }: { request: ClientServiceRequest }) {
  return (
    <details className="portal-panel group">
      <summary className="flex min-h-16 cursor-pointer list-none flex-wrap items-center justify-between gap-3 p-5">
        <div>
          <p className="text-xs text-content-secondary">{request.folio}</p>
          <p className="mt-1 font-medium">
            {requestLabels[request.status] ?? 'En revisión'}
          </p>
        </div>
        <span className="text-xs font-medium text-content-accent group-open:hidden">
          Ver solicitud +
        </span>
        <span className="hidden text-xs font-medium text-content-accent group-open:inline">
          Cerrar −
        </span>
      </summary>
      <div className="space-y-4 border-t border-line p-5">
        <Link to={`/solicitudes/${request.id}`} className="portal-secondary">
          Ver seguimiento de solicitud
          <ArrowUpRight size={16} />
        </Link>
        <p className="text-sm text-content-secondary">
          DIVOC está preparando su servicio. La solicitud requiere validación
          antes de confirmar los traslados.
        </p>
        {request.segments.map((segment) => (
          <div key={segment.id} className="border-l-2 border-divoc-gold pl-4">
            <p className="mb-2 text-xs font-semibold">
              Tramo {segment.sequence}
            </p>
            <RouteInfo pickup={segment.pickup} dropoff={segment.dropoff} />
          </div>
        ))}
        {request.itineraryId && (
          <Link
            to={`/servicios/${request.itineraryId}?view=documents`}
            className="portal-secondary"
          >
            {request.status === 'quote_sent'
              ? 'Revisar cotización'
              : 'Ver detalle del servicio'}
            <ArrowUpRight size={16} />
          </Link>
        )}
      </div>
    </details>
  )
}
