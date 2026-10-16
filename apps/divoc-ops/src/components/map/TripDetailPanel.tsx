import { canRegularizeServices } from '@divoc/shared-types'
import { useAuth } from '@/contexts/AuthContext'
import { useEffect, useRef, useState, useCallback, type KeyboardEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  MapPin, Flag, Phone, IdCard, Car, Clock, User, AlertTriangle, CheckCircle,
  Info, Calendar, ArrowRight, ExternalLink, Loader2, RefreshCw, X,
} from 'lucide-react'
import {
  computeSeverity,
  PAYMENT_METHOD_LABELS,
  type OperationalStatus,
  type SeverityLevel,
} from '@divoc/shared-types'
import { useRealtimeRefresh } from '@divoc/realtime-client'
import { api } from '@/lib/api'
import RouteEndpointsEditor from './RouteEndpointsEditor'
import { useOpsConnectionState } from '@/contexts/RealtimeContext'
import { fmt } from '@/lib/format'
import { waitingTransitionPresentation } from '@/lib/reservation-event-presentation'
import {
  OPERATIONAL_FORWARD_TRANSITIONS,
  OPERATIONAL_STATUS_CLASSES,
  OPERATIONAL_STATUS_LABELS,
} from '@/lib/operational'
import type { ReservationSummary, ReservationDetail, DriverDetail, DriverAvailability, ReservationEvent } from '@/types'

const SEVERITY_CONFIG: Record<SeverityLevel, { badge: string; label: string }> = {
  verde: { badge: 'bg-emerald-50 text-emerald-700', label: 'A tiempo' },
  amarillo: { badge: 'bg-amber-50 text-amber-700', label: 'Atención preventiva' },
  naranja: { badge: 'bg-orange-50 text-orange-700', label: 'Posible retraso' },
  rojo: { badge: 'bg-red-50 text-red-700', label: 'Retraso crítico' },
}

// ── helpers ─────────────────────────────────────────────────────────────────

const CHANNEL_LABELS: Record<string, string> = {
  web: 'Sitio web', whatsapp: 'WhatsApp', phone: 'Teléfono',
  email: 'Correo', in_person: 'En persona',
}

const MODALITY_LABELS: Record<string, string> = {
  commission: 'Comisión', salary: 'Salario', mixed: 'Mixto',
}

const ACTION_LABELS: Record<string, string> = {
  service_created: 'Servicio creado',
  driver_assigned: 'Chofer asignado',
  driver_reassigned: 'Chofer reasignado',
  vehicle_assigned: 'Unidad asignada',
  vehicle_reassigned: 'Unidad reasignada',
  scheduled_at_changed: 'Hora modificada',
  destination_changed: 'Destino modificado',
  operational_status_changed: 'Estado operativo actualizado',
  service_cancelled: 'Servicio cancelado',
  service_no_show: 'Pasajero no se presentó',
  financial_closed: 'Cierre financiero registrado',
  waiting_time_registered: 'Tiempo de espera registrado',
  driver_trip_confirmed: 'Viaje confirmado por el chofer',
  authorized_amount_set: 'Monto autorizado',
  direct_payment_method_set: 'Forma de pago definida',
}

function daysUntil(dateStr: string | null): number | null {
  if (!dateStr) return null
  return Math.floor((new Date(dateStr).getTime() - Date.now()) / 86_400_000)
}

function elapsedLabel(from: string): string {
  const diff = Date.now() - new Date(from).getTime()
  const h = Math.floor(diff / 3_600_000)
  const m = Math.floor((diff % 3_600_000) / 60_000)
  const s = Math.floor((diff % 60_000) / 1_000)
  return h > 0 ? `${h}h ${m}m ${s}s` : `${m}m ${s}s`
}

// ── tab bar ──────────────────────────────────────────────────────────────────

const TABS = ['Detalles del viaje', 'Chofer', 'Métricas', 'Eventos'] as const

function TabBar({ active, onChange, idBase }: { active: number; onChange: (i: number) => void; idBase: string }) {
  const tabsRef = useRef<Array<HTMLButtonElement | null>>([])

  function moveFocus(event: KeyboardEvent<HTMLButtonElement>, current: number) {
    let next: number | null = null
    if (event.key === 'ArrowRight') next = (current + 1) % TABS.length
    if (event.key === 'ArrowLeft') next = (current - 1 + TABS.length) % TABS.length
    if (event.key === 'Home') next = 0
    if (event.key === 'End') next = TABS.length - 1
    if (next === null) return

    event.preventDefault()
    onChange(next)
    tabsRef.current[next]?.focus()
  }

  return (
    <div
      role="tablist"
      aria-label="Información de la operación"
      className="flex shrink-0 overflow-x-auto border-b border-slate-200 bg-white"
    >
      {TABS.map((label, i) => (
        <button
          key={label}
          ref={element => { tabsRef.current[i] = element }}
          id={`${idBase}-tab-${i}`}
          type="button"
          role="tab"
          aria-selected={active === i}
          aria-controls={`${idBase}-panel-${i}`}
          tabIndex={active === i ? 0 : -1}
          onClick={() => onChange(i)}
          onKeyDown={event => moveFocus(event, i)}
          className={`-mb-px min-h-11 whitespace-nowrap border-b-2 px-4 py-2.5 text-xs font-semibold transition focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus ${
            active === i
              ? 'border-divoc-gold text-divoc-navy'
              : 'border-transparent text-slate-500 hover:bg-slate-50 hover:text-divoc-ink'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

function SectionSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-live="polite" className="space-y-2 py-2">
      <span className="sr-only">Cargando {label}</span>
      {[70, 50, 85, 60].map((width, index) => (
        <div key={index} className="h-3 animate-pulse rounded bg-slate-200" style={{ width: `${width}%` }} />
      ))}
    </div>
  )
}

function SectionError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-col gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-start gap-2">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{message}</span>
      </div>
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex min-h-10 items-center justify-center gap-1.5 self-start rounded-lg border border-red-300 px-3 py-2 text-xs font-semibold transition hover:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 sm:self-auto"
      >
        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
        Reintentar
      </button>
    </div>
  )
}

// ── tab: detalles del viaje ──────────────────────────────────────────────────

function TripDetailsTab({ res, detail, onEndpointsSaved }: {
  res: ReservationSummary
  detail: ReservationDetail | null
  onEndpointsSaved: () => void
}) {
  const points = [
    { label: 'Punto de partida', address: res.pickup,  icon: <MapPin className="w-3.5 h-3.5 text-emerald-600" />, dot: 'bg-emerald-500' },
    { label: 'Destino final',    address: res.dropoff, icon: <Flag   className="w-3.5 h-3.5 text-red-500" />,       dot: 'bg-red-500'    },
  ]
  return (
    <div className="flex flex-col gap-5">
      <section aria-labelledby="trip-route-heading">
        <h3 id="trip-route-heading" className="mb-3 text-xs font-bold uppercase tracking-wider text-divoc-navy">Ruta</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {points.map((p, i) => (
            <div key={p.label} className="flex min-w-0 gap-2.5">
              <div className="flex flex-col items-center pt-0.5">
                <span className={`h-3 w-3 shrink-0 rounded-full ${p.dot}`} />
                {i === 0 && <span className="my-1 w-px flex-1 bg-slate-200" />}
              </div>
              <div className="min-w-0 pb-2">
                <p className="mb-0.5 flex items-center gap-1 text-xs uppercase tracking-wide text-slate-500">
                  {p.icon}{p.label}
                </p>
                <p title={p.address} className="text-sm font-semibold leading-snug text-divoc-ink">{p.address}</p>
                {i === 0 && (
                  <p className="mt-0.5 text-xs text-slate-500">
                    {fmt.date(res.scheduledAt)} · {fmt.time(res.scheduledAt)}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      <RouteEndpointsEditor key={res.id} reservation={res} onSaved={onEndpointsSaved} />

      <section aria-labelledby="trip-service-heading" className="border-t border-slate-200 pt-4">
        <h3 id="trip-service-heading" className="mb-3 text-xs font-bold uppercase tracking-wider text-divoc-navy">Datos del servicio</h3>
        <div className="flex items-start gap-3">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-divoc-navy">
            <User className="h-4 w-4 text-divoc-gold" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-xs uppercase tracking-wide text-slate-500">Pasajero</p>
            <p title={res.passengerName} className="truncate text-sm font-semibold text-divoc-ink">{res.passengerName}</p>
            {res.passengerPhone && (
              <a href={`tel:${res.passengerPhone}`} className="inline-flex min-h-10 items-center text-xs font-semibold text-divoc-navy underline decoration-divoc-gold decoration-2 underline-offset-2 hover:text-divoc-navy-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2">
                {res.passengerPhone}
              </a>
            )}
            {detail?.passengerEmail && (
              <p className="break-all text-xs text-slate-500">{detail.passengerEmail}</p>
            )}
          </div>
        </div>

        <dl className="mt-3 grid grid-cols-2 gap-4 rounded-xl bg-slate-50 p-3 sm:grid-cols-3">
          <div>
            <dt className="mb-0.5 text-xs uppercase tracking-wide text-slate-500">Pasajeros</dt>
            <dd className="text-sm font-semibold text-divoc-ink">{res.passengers}</dd>
          </div>
          <div>
            <dt className="mb-0.5 text-xs uppercase tracking-wide text-slate-500">Equipaje</dt>
            <dd className="text-sm font-semibold text-divoc-ink">{res.luggage} pzas</dd>
          </div>
          <div>
            <dt className="mb-0.5 text-xs uppercase tracking-wide text-slate-500">Canal</dt>
            <dd className="text-sm font-semibold text-divoc-ink">{CHANNEL_LABELS[res.channel] ?? res.channel}</dd>
          </div>
        </dl>
      </section>

      {(detail?.notes || detail?.internalNotes) && (
        <section aria-labelledby="trip-notes-heading" className="space-y-3 border-t border-slate-200 pt-4">
          <h3 id="trip-notes-heading" className="text-xs font-bold uppercase tracking-wider text-divoc-navy">Notas</h3>
          {detail.notes && (
            <div>
              <p className="mb-0.5 text-xs uppercase tracking-wide text-slate-500">Notas del pasajero</p>
              <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-600">{detail.notes}</p>
            </div>
          )}
          {detail.internalNotes && (
            <div>
              <p className="mb-0.5 text-xs uppercase tracking-wide text-slate-500">Notas internas</p>
              <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-600">{detail.internalNotes}</p>
            </div>
          )}
        </section>
      )}
    </div>
  )
}

// ── tab: chofer ───────────────────────────────────────────────────────────────

function DriverTab({ res, driver, availability }: {
  res: ReservationSummary
  driver: DriverDetail | null
  availability: DriverAvailability | null
}) {
  if (!res.driver) {
    return <p className="py-4 text-center text-sm text-slate-500">Sin chofer asignado</p>
  }
  if (!driver) {
    return <p className="py-4 text-center text-sm text-slate-500">No hay información del chofer disponible.</p>
  }

  const days = daysUntil(driver.licenseExpiry)
  const licenseColor = days === null ? 'text-slate-500'
    : days < 0 ? 'text-red-600' : days < 30 ? 'text-amber-600' : 'text-emerald-600'
  const licenseBg = days === null ? 'bg-slate-100'
    : days < 0 ? 'bg-red-50' : days < 30 ? 'bg-amber-50' : 'bg-emerald-50'
  const licenseLabel = days === null ? 'Sin fecha' : days < 0 ? `Vencida hace ${-days} días` : days < 30 ? `Vence en ${days} días` : `Vigente · vence ${fmt.date(driver.licenseExpiry!)}`
  const nextPatrimonial = availability?.upcomingPatrimonialMovements?.[0]

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(11rem,0.45fr)] lg:gap-6">
      {/* Left: driver info */}
      <div className="flex-1 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-divoc-navy flex items-center justify-center text-divoc-gold text-sm font-bold shrink-0">
            {fmt.initials(driver.name)}
          </div>
          <div>
            <p className="font-semibold text-divoc-ink text-sm">{driver.name}</p>
            <p className="text-xs text-slate-500">{MODALITY_LABELS[driver.modality] ?? driver.modality}</p>
          </div>
          {driver.phone && (
            <a href={`tel:${driver.phone}`}
              className="flex min-h-10 items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 sm:ml-auto">
              <Phone className="w-3.5 h-3.5" />{driver.phone}
            </a>
          )}
        </div>

        {/* License */}
        <div className={`flex items-center gap-2 px-3 py-2 rounded-xl ${licenseBg}`}>
          <IdCard className={`w-4 h-4 shrink-0 ${licenseColor}`} />
          <div>
            <p className="text-xs font-mono font-semibold text-slate-600">{driver.license}</p>
            <p className={`text-xs ${licenseColor}`}>{licenseLabel}</p>
          </div>
        </div>

        {/* Vehicle */}
        {res.vehicle && (
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Car className="w-4 h-4 text-slate-500" />
            <span>{res.vehicle.brand} {res.vehicle.model} · <span className="font-mono font-semibold">{res.vehicle.plate}</span></span>
          </div>
        )}
      </div>

      {/* Right: next assignment */}
      {(availability?.nextReservation || nextPatrimonial) && (
        <div className="space-y-4 border-t border-slate-100 pt-4 lg:border-l lg:border-t-0 lg:pl-4 lg:pt-0">
          {availability?.nextReservation && (
            <div>
              <p className="mb-1.5 flex items-center gap-1 text-xs uppercase tracking-wide text-slate-500">
                <Calendar className="w-3 h-3" />Próximo viaje
              </p>
              <p className="text-xs font-mono text-slate-500">{availability.nextReservation.folio}</p>
              <p className="text-xs font-semibold text-divoc-ink mt-0.5">{availability.nextReservation.passengerName}</p>
              <p className="mt-0.5 text-xs text-slate-500">{fmt.datetime(availability.nextReservation.scheduledAt)}</p>
              <p className="truncate text-xs text-slate-500">{availability.nextReservation.pickup}</p>
            </div>
          )}
          {nextPatrimonial && (
            <div className="rounded-lg bg-amber-50 p-2.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-amber-700">
                {nextPatrimonial.movement === 'dropoff' ? 'Entrega patrimonial' : 'Recogida patrimonial'}
              </p>
              <p className="mt-1 text-xs font-semibold text-divoc-ink">Unidad {nextPatrimonial.vehicle.plate}</p>
              <p className="text-xs text-slate-600">{fmt.datetime(nextPatrimonial.scheduledAt)}</p>
              <p className="truncate text-xs text-slate-500">{nextPatrimonial.destination ?? 'Destino pendiente'}</p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ── tab: métricas ─────────────────────────────────────────────────────────────

function MetricsTab({ res, detail }: { res: ReservationSummary; detail: ReservationDetail | null }) {
  const [elapsed, setElapsed] = useState('')
  const [wtElapsed, setWtElapsed] = useState('')

  useEffect(() => {
    const startedAt = detail?.startedAt
    if (res.status !== 'in_progress' || !startedAt) return
    const tick = () => setElapsed(elapsedLabel(startedAt))
    tick()
    const id = setInterval(tick, 1_000)
    return () => clearInterval(id)
  }, [res.status, detail?.startedAt])

  useEffect(() => {
    const sessionStartedAt = res.waitingTimeSessionStartedAt
    if (!sessionStartedAt) { setWtElapsed(''); return }
    const tick = () => setWtElapsed(elapsedLabel(sessionStartedAt))
    tick()
    const id = setInterval(tick, 1_000)
    return () => clearInterval(id)
  }, [res.waitingTimeSessionStartedAt])

  const delayMin = detail?.startedAt && detail?.confirmedAt
    ? Math.round((new Date(detail.startedAt).getTime() - new Date(res.scheduledAt).getTime()) / 60_000)
    : null

  const durationMin = detail?.startedAt && detail?.completedAt
    ? Math.round((new Date(detail.completedAt).getTime() - new Date(detail.startedAt).getTime()) / 60_000)
    : null

  const severity = detail?.confirmedAt
    ? computeSeverity(res.operationalStatus, res.scheduledAt, detail?.startedAt ?? null)
    : null
  const severityConfig = severity ? SEVERITY_CONFIG[severity] : null

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-3">
      {/* Puntualidad */}
      {severityConfig && (
        <div>
          <p className="mb-1 text-xs uppercase tracking-wide text-slate-500">Puntualidad</p>
          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold ${severityConfig.badge}`}>
            {severity === 'verde' ? <CheckCircle className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
            {delayMin !== null && delayMin > 0 ? `${severityConfig.label} · ${delayMin} min` : severityConfig.label}
          </span>
        </div>
      )}

      {/* Tiempo en servicio */}
      {res.status === 'in_progress' && elapsed && (
        <div>
          <p className="mb-1 flex items-center gap-1 text-xs uppercase tracking-wide text-slate-500">
            <Clock className="w-3 h-3" />En servicio
          </p>
          <p className="text-sm font-bold text-divoc-ink tabular-nums">{elapsed}</p>
        </div>
      )}

      {/* Duración total (si completado) */}
      {durationMin !== null && (
        <div>
          <p className="mb-1 text-xs uppercase tracking-wide text-slate-500">Duración total</p>
          <p className="text-sm font-bold text-divoc-ink">{Math.floor(durationMin / 60) > 0 ? `${Math.floor(durationMin / 60)}h ` : ''}{durationMin % 60}min</p>
        </div>
      )}

      {/* Hora programada */}
      <div>
        <p className="mb-1 text-xs uppercase tracking-wide text-slate-500">Hora programada</p>
        <p className="text-sm font-semibold text-divoc-ink">{fmt.time(res.scheduledAt)}</p>
      </div>

      {/* Hora de inicio */}
      {detail?.startedAt && (
        <div>
          <p className="mb-1 text-xs uppercase tracking-wide text-slate-500">Inició</p>
          <p className="text-sm font-semibold text-divoc-ink">{fmt.time(detail.startedAt)}</p>
        </div>
      )}

      {/* Tiempo de espera en vivo — distinto de "espera cotizada" (waitingHours) */}
      {res.waitingTimeSessionType && wtElapsed && (
        <div>
          <p className="text-xs text-amber-600 uppercase tracking-wide mb-1 flex items-center gap-1">
            <Clock className="w-3 h-3" />
            {res.waitingTimeSessionType === 'pre_transit' ? 'Retraso previo al inicio' : 'Espera en vivo'}
          </p>
          <p className="text-sm font-bold text-amber-700 tabular-nums">{wtElapsed}</p>
          {res.waitingTimeMarksCount > 0 && (
            <p className="text-xs text-amber-600">{res.waitingTimeMarksCount} marca{res.waitingTimeMarksCount !== 1 ? 's' : ''} registrada{res.waitingTimeMarksCount !== 1 ? 's' : ''}</p>
          )}
        </div>
      )}
    </div>
  )
}

// ── tab: eventos y advertencias ───────────────────────────────────────────────

function EventsTab({ res, detail, driver, availability, logs }: {
  res: ReservationSummary
  detail: ReservationDetail | null
  driver: DriverDetail | null
  availability: DriverAvailability | null
  logs: ReservationEvent[]
}) {
  const warnings: { color: string; text: string }[] = []

  // License warnings
  if (availability?.licenseExpired) {
    warnings.push({ color: 'bg-red-50 text-red-700 border-red-200', text: 'Licencia del chofer vencida' })
  } else if (driver?.licenseExpiry) {
    const days = daysUntil(driver.licenseExpiry)
    if (days !== null && days < 30) {
      warnings.push({ color: 'bg-amber-50 text-amber-700 border-amber-200', text: `Licencia vence en ${days} días` })
    }
  }

  // Delay warning
  if (detail?.startedAt) {
    const delay = Math.round((new Date(detail.startedAt).getTime() - new Date(res.scheduledAt).getTime()) / 60_000)
    if (delay > 15) {
      warnings.push({ color: 'bg-amber-50 text-amber-700 border-amber-200', text: `Viaje inició con ${delay} min de retraso` })
    }
  }

  return (
    <div className="space-y-3">
      {/* Warnings */}
      {warnings.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {warnings.map((w, i) => (
            <span key={i} className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full border ${w.color}`}>
              <AlertTriangle className="w-3 h-3" />{w.text}
            </span>
          ))}
        </div>
      )}

      {/* Timeline */}
      {logs.length === 0 ? (
        <div className="flex items-center gap-2 py-2 text-xs text-slate-500">
          <Info className="w-4 h-4" />Sin eventos registrados para esta reservación
        </div>
      ) : (
        <ol className="space-y-2">
          {logs.map(log => {
            const waitingTransition = waitingTransitionPresentation(log)
            return (
            <li key={log.id} className="flex items-start gap-2.5">
              <span className="w-1.5 h-1.5 rounded-full bg-divoc-gold mt-1.5 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-divoc-ink">
                  {waitingTransition?.title ?? (ACTION_LABELS[log.type] ?? log.type)}
                  {!waitingTransition && log.actorName && <span className="font-normal text-slate-500"> · {log.actorName}</span>}
                </p>
                {waitingTransition && <p className="text-xs text-slate-500">{waitingTransition.detail}</p>}
                {log.type === 'authorized_amount_set' && log.newValue && (
                  <p className="text-xs text-slate-500">
                    {fmt.currencyDecimal(log.newValue)} · {(() => {
                      const metadata = log.metadata as { paymentMethod?: keyof typeof PAYMENT_METHOD_LABELS } | null
                      return metadata?.paymentMethod
                        ? PAYMENT_METHOD_LABELS[metadata.paymentMethod]
                        : 'Forma de pago no registrada'
                    })()}
                  </p>
                )}
                {log.type === 'direct_payment_method_set' && log.newValue && (
                  <p className="text-xs text-slate-500">
                    {log.previousValue ? `${PAYMENT_METHOD_LABELS[log.previousValue as keyof typeof PAYMENT_METHOD_LABELS] ?? log.previousValue} → ` : ''}
                    {PAYMENT_METHOD_LABELS[log.newValue as keyof typeof PAYMENT_METHOD_LABELS] ?? log.newValue}
                    {log.source === 'driver' ? ' · Registrado al cobrar' : ''}
                  </p>
                )}
                {log.type === 'waiting_time_registered' && (
                  <p className="text-xs text-slate-500">
                    {(() => {
                      const meta = log.metadata as { markNumber?: number; thresholdMinutes?: number; sessionType?: string } | null
                      const sessionLabel = meta?.sessionType === 'pre_transit' ? 'espera previa al tránsito' : 'parada en tránsito'
                      return `Marca #${meta?.markNumber ?? '?'} · ${meta?.thresholdMinutes ?? '?'} min acumulados · ${sessionLabel}`
                    })()}
                  </p>
                )}
                {!waitingTransition && log.reason && <p className="text-xs text-amber-700">Motivo: {log.reason}</p>}
                <p className="text-xs text-slate-500">{fmt.datetime(log.createdAt)}</p>
              </div>
            </li>
            )
          })}
        </ol>
      )}
    </div>
  )
}

// ── main component ────────────────────────────────────────────────────────────

interface Props {
  reservation: ReservationSummary
  refreshToken?: string | null
  onUpdated?: (reservation: ReservationDetail) => void
  onClose?: () => void
}

type ResourceKey = 'detail' | 'events' | 'driver' | 'availability'

function resourceError(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? `${fallback}: ${error.message}` : fallback
}

function TripDetailPanelContent({ reservation, refreshToken, onUpdated, onClose }: Props) {
  const { user } = useAuth()
  const connectionState = useOpsConnectionState()
  const [tab, setTab] = useState(0)
  const [detail, setDetail]           = useState<ReservationDetail | null>(null)
  const [driver, setDriver]           = useState<DriverDetail | null>(null)
  const [availability, setAvail]      = useState<DriverAvailability | null>(null)
  const [logs, setLogs]               = useState<ReservationEvent[]>([])
  const [detailLoading, setDetailLoading] = useState(true)
  const [eventsLoading, setEventsLoading] = useState(true)
  const [driverLoading, setDriverLoading] = useState(!!reservation.driver)
  const [availabilityLoading, setAvailabilityLoading] = useState(!!reservation.driver)
  const [detailError, setDetailError] = useState('')
  const [eventsError, setEventsError] = useState('')
  const [driverError, setDriverError] = useState('')
  const [availabilityError, setAvailabilityError] = useState('')
  const [transitioning, setTransitioning] = useState(false)
  const [transitionError, setTransitionError] = useState('')
  const selectionGeneration = useRef(0)
  const previousRefreshToken = useRef(refreshToken)
  const requestIds = useRef<Record<ResourceKey, number>>({
    detail: 0,
    events: 0,
    driver: 0,
    availability: 0,
  })

  const requestIsCurrent = useCallback((resource: ResourceKey, generation: number, requestId: number) => (
    selectionGeneration.current === generation && requestIds.current[resource] === requestId
  ), [])

  const loadDetail = useCallback(async (generation: number) => {
    const requestId = ++requestIds.current.detail
    setDetailLoading(true)
    setDetailError('')
    try {
      const result = await api.reservations.get(reservation.id)
      if (requestIsCurrent('detail', generation, requestId)) setDetail(result.reservation)
      return result
    } catch (error) {
      if (requestIsCurrent('detail', generation, requestId)) {
        setDetailError(resourceError(error, 'No se pudo cargar el detalle del viaje'))
      }
      throw error
    } finally {
      if (requestIsCurrent('detail', generation, requestId)) setDetailLoading(false)
    }
  }, [requestIsCurrent, reservation.id])

  const loadEvents = useCallback(async (generation: number) => {
    const requestId = ++requestIds.current.events
    setEventsLoading(true)
    setEventsError('')
    try {
      const result = await api.reservations.events(reservation.id)
      if (requestIsCurrent('events', generation, requestId)) setLogs(result.events)
      return result
    } catch (error) {
      if (requestIsCurrent('events', generation, requestId)) {
        setEventsError(resourceError(error, 'No se pudo cargar la bitácora'))
      }
      throw error
    } finally {
      if (requestIsCurrent('events', generation, requestId)) setEventsLoading(false)
    }
  }, [requestIsCurrent, reservation.id])

  const loadDriver = useCallback(async (generation: number) => {
    const requestId = ++requestIds.current.driver
    const driverId = reservation.driver?.id
    if (!driverId) {
      if (requestIsCurrent('driver', generation, requestId)) {
        setDriver(null)
        setDriverError('')
        setDriverLoading(false)
      }
      return null
    }

    setDriverLoading(true)
    setDriverError('')
    try {
      const result = await api.drivers.get(driverId)
      if (requestIsCurrent('driver', generation, requestId)) setDriver(result.driver)
      return result
    } catch (error) {
      if (requestIsCurrent('driver', generation, requestId)) {
        setDriverError(resourceError(error, 'No se pudo cargar el chofer'))
      }
      throw error
    } finally {
      if (requestIsCurrent('driver', generation, requestId)) setDriverLoading(false)
    }
  }, [requestIsCurrent, reservation.driver?.id])

  const loadAvailability = useCallback(async (generation: number) => {
    const requestId = ++requestIds.current.availability
    const driverId = reservation.driver?.id
    if (!driverId) {
      if (requestIsCurrent('availability', generation, requestId)) {
        setAvail(null)
        setAvailabilityError('')
        setAvailabilityLoading(false)
      }
      return null
    }

    setAvailabilityLoading(true)
    setAvailabilityError('')
    try {
      const result = await api.drivers.availability(driverId)
      if (requestIsCurrent('availability', generation, requestId)) setAvail(result)
      return result
    } catch (error) {
      if (requestIsCurrent('availability', generation, requestId)) {
        setAvailabilityError(resourceError(error, 'No se pudo consultar la disponibilidad del chofer'))
      }
      throw error
    } finally {
      if (requestIsCurrent('availability', generation, requestId)) setAvailabilityLoading(false)
    }
  }, [requestIsCurrent, reservation.driver?.id])

  useEffect(() => {
    const generation = ++selectionGeneration.current
    setDetail(null)
    setDriver(null)
    setAvail(null)
    setLogs([])
    setDetailError('')
    setEventsError('')
    setDriverError('')
    setAvailabilityError('')
    setTransitionError('')
    setTransitioning(false)
    setTab(0)
    void Promise.allSettled([
      loadDetail(generation),
      loadEvents(generation),
      loadDriver(generation),
      loadAvailability(generation),
    ])

    return () => {
      if (selectionGeneration.current === generation) selectionGeneration.current += 1
    }
  }, [loadAvailability, loadDetail, loadDriver, loadEvents])

  useEffect(() => {
    if (previousRefreshToken.current === refreshToken) return
    previousRefreshToken.current = refreshToken
    if (!refreshToken) return

    const generation = selectionGeneration.current
    void Promise.allSettled([
      loadDetail(generation),
      loadEvents(generation),
      loadDriver(generation),
      loadAvailability(generation),
    ])
  }, [loadAvailability, loadDetail, loadDriver, loadEvents, refreshToken])

  const refreshRealtimeDetail = useCallback(async () => {
    const generation = selectionGeneration.current
    await Promise.allSettled([
      loadDetail(generation),
      loadEvents(generation),
      loadDriver(generation),
      loadAvailability(generation),
    ])
  }, [loadAvailability, loadDetail, loadDriver, loadEvents])

  useRealtimeRefresh(
    ['reservations', 'itineraries', 'payments'],
    refreshRealtimeDetail,
    { connectionState, entityId: reservation.id, dirty: transitioning },
  )

  const effectiveReservation = detail ?? reservation
  const operationalStatus = effectiveReservation.operationalStatus
  const nextOperationalStatuses = operationalStatus
    ? OPERATIONAL_FORWARD_TRANSITIONS[operationalStatus]
    : []
  const idBase = `trip-inspector-${reservation.id}`
  const assignedVehicleLabel = effectiveReservation.vehicle
    ? `${effectiveReservation.vehicle.brand} ${effectiveReservation.vehicle.model} · ${effectiveReservation.vehicle.plate}`
    : 'Sin asignar'

  async function advanceOperation(nextOperationalStatus: OperationalStatus) {
    if (transitioning) return
    const generation = selectionGeneration.current
    setTransitioning(true)
    setTransitionError('')
    try {
      const result = await api.reservations.operationalStatus(reservation.id, nextOperationalStatus)
      if (selectionGeneration.current !== generation) return
      setDetail(result.reservation)
      onUpdated?.(result.reservation)
      void Promise.allSettled([
        loadEvents(generation),
        loadDriver(generation),
        loadAvailability(generation),
      ])
    } catch (error) {
      if (selectionGeneration.current === generation) {
        setTransitionError(resourceError(error, 'No se pudo actualizar el estado operativo'))
      }
    } finally {
      if (selectionGeneration.current === generation) setTransitioning(false)
    }
  }

  const retryDetail = () => { void loadDetail(selectionGeneration.current).catch(() => undefined) }
  const retryEvents = () => { void loadEvents(selectionGeneration.current).catch(() => undefined) }
  const retryDriver = () => { void loadDriver(selectionGeneration.current).catch(() => undefined) }
  const retryAvailability = () => { void loadAvailability(selectionGeneration.current).catch(() => undefined) }

  return (
    <section aria-labelledby={`${idBase}-title`} className="flex h-full min-h-0 w-full flex-col overflow-hidden border-t border-slate-200 bg-white lg:border-l lg:border-t-0">
      <header className="relative shrink-0 border-b border-slate-200 bg-white p-4 pr-16">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id={`${idBase}-title`} className="font-mono text-sm font-bold text-divoc-ink">
              {effectiveReservation.folio}
            </h2>
            {operationalStatus && (
              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${OPERATIONAL_STATUS_CLASSES[operationalStatus]}`}>
                {reservation.manuallyRegularizedAt ? "Realizado – regularización manual" : OPERATIONAL_STATUS_LABELS[operationalStatus]}
              </span>
            )}
          </div>
          <p title={effectiveReservation.passengerName} className="mt-1 truncate text-base font-semibold text-divoc-ink">{effectiveReservation.passengerName}</p>
          <dl className="mt-2 grid grid-cols-1 gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
            <div className="flex gap-1.5">
              <dt className="font-medium text-slate-500">Programado:</dt>
              <dd className="font-semibold text-divoc-ink">{fmt.date(effectiveReservation.scheduledAt)} · {fmt.time(effectiveReservation.scheduledAt)}</dd>
            </div>
            <div className="flex min-w-0 gap-1.5">
              <dt className="font-medium text-slate-500">Chofer:</dt>
              <dd title={effectiveReservation.driver?.name ?? 'Sin asignar'} className="truncate font-semibold text-divoc-ink">{effectiveReservation.driver?.name ?? 'Sin asignar'}</dd>
            </div>
            <div className="flex min-w-0 gap-1.5 sm:col-span-2">
              <dt className="font-medium text-slate-500">Unidad:</dt>
              <dd title={assignedVehicleLabel} className="truncate font-semibold text-divoc-ink">
                {assignedVehicleLabel}
              </dd>
            </div>
          </dl>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar detalle de la operación"
            className="absolute right-4 top-4 inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-line-control bg-white text-slate-600 transition hover:bg-slate-50 hover:text-divoc-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </header>

      <TabBar active={tab} onChange={setTab} idBase={idBase} />

      <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
        <div
          id={`${idBase}-panel-0`}
          role="tabpanel"
          aria-labelledby={`${idBase}-tab-0`}
          tabIndex={0}
          hidden={tab !== 0}
          className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
        >
          <div className="space-y-3">
            {detailLoading && !detail && <SectionSkeleton label="el detalle del viaje" />}
            {detailError && <SectionError message={detailError} onRetry={retryDetail} />}
            {(!detailLoading || detail) && (
              <TripDetailsTab
                res={effectiveReservation}
                detail={detail}
                onEndpointsSaved={() => {
                  void loadDetail(selectionGeneration.current).then(result => onUpdated?.(result.reservation)).catch(() => {})
                }}
              />
            )}
          </div>
        </div>

        <div
          id={`${idBase}-panel-1`}
          role="tabpanel"
          aria-labelledby={`${idBase}-tab-1`}
          tabIndex={0}
          hidden={tab !== 1}
          className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
        >
          <div className="space-y-3">
            {driverError && <SectionError message={driverError} onRetry={retryDriver} />}
            {availabilityError && <SectionError message={availabilityError} onRetry={retryAvailability} />}
            {driverLoading && !driver
              ? <SectionSkeleton label="el chofer" />
              : <DriverTab res={effectiveReservation} driver={driver} availability={availability} />}
            {availabilityLoading && driver && (
              <p role="status" className="text-xs font-medium text-slate-500">Consultando la próxima asignación…</p>
            )}
          </div>
        </div>

        <div
          id={`${idBase}-panel-2`}
          role="tabpanel"
          aria-labelledby={`${idBase}-tab-2`}
          tabIndex={0}
          hidden={tab !== 2}
          className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
        >
          <div className="space-y-3">
            {detailError && <SectionError message={detailError} onRetry={retryDetail} />}
            {detailLoading && !detail
              ? <SectionSkeleton label="las métricas" />
              : <MetricsTab res={effectiveReservation} detail={detail} />}
          </div>
        </div>

        <div
          id={`${idBase}-panel-3`}
          role="tabpanel"
          aria-labelledby={`${idBase}-tab-3`}
          tabIndex={0}
          hidden={tab !== 3}
          className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
        >
          <div className="space-y-3">
            {detailError && <SectionError message={detailError} onRetry={retryDetail} />}
            {driverError && <SectionError message={driverError} onRetry={retryDriver} />}
            {availabilityError && <SectionError message={availabilityError} onRetry={retryAvailability} />}
            {eventsError && <SectionError message={eventsError} onRetry={retryEvents} />}
            {eventsLoading
              ? <SectionSkeleton label="la bitácora" />
              : !eventsError && (
                <EventsTab
                  res={effectiveReservation}
                  detail={detail}
                  driver={driver}
                  availability={availability}
                  logs={logs}
                />
              )}
          </div>
        </div>
      </div>

      <footer className="shrink-0 border-t border-slate-200 bg-white p-3 sm:p-4">
        {transitionError && (
          <div role="alert" className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
            {transitionError}
          </div>
        )}
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          {canRegularizeServices(user) && (reservation.manuallyRegularizedAt || ['cancelled','pending','confirmed','assigned'].includes(reservation.status)) && <Link className="rounded-xl border px-3 py-2 text-sm" to={`/reservaciones/${reservation.id}/regularizar`}>{reservation.manuallyRegularizedAt ? 'Ver regularización' : 'Regularizar servicio realizado'}</Link>}
          <Link
            to={`/reservaciones?open=${encodeURIComponent(reservation.id)}`}
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-line-control bg-white px-3 py-2 text-xs font-semibold text-divoc-navy transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            Abrir expediente
          </Link>
          {nextOperationalStatuses.map(nextOperationalStatus => (
            <button
              key={nextOperationalStatus}
              type="button"
              onClick={() => { void advanceOperation(nextOperationalStatus) }}
              disabled={transitioning}
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg bg-divoc-navy px-3 py-2 text-xs font-semibold text-white transition hover:bg-divoc-navy-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {transitioning
                ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                : <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
              {transitioning ? 'Actualizando…' : `Avanzar a ${OPERATIONAL_STATUS_LABELS[nextOperationalStatus]}`}
            </button>
          ))}
        </div>
      </footer>
    </section>
  )
}

export default function TripDetailPanel(props: Props) {
  // The keyed boundary resets all visual and request state before a newly
  // selected reservation can paint, while generation guards protect late I/O.
  return <TripDetailPanelContent key={props.reservation.id} {...props} />
}
