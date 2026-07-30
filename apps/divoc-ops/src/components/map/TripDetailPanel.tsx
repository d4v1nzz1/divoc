import { useEffect, useState, useCallback } from 'react'
import { MapPin, Flag, Phone, IdCard, Car, Clock, User, AlertTriangle, CheckCircle, Info, Calendar } from 'lucide-react'
import { computeSeverity, type SeverityLevel } from '@divoc/shared-types'
import { api } from '@/lib/api'
import { fmt } from '@/lib/format'
import AuthorizedAmountEditor from '@/components/ui/AuthorizedAmountEditor'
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

function TabBar({ active, onChange }: { active: number; onChange: (i: number) => void }) {
  return (
    <div className="flex border-b border-slate-200 bg-white shrink-0">
      {TABS.map((label, i) => (
        <button
          key={label}
          onClick={() => onChange(i)}
          className={`px-4 py-2.5 text-xs font-semibold whitespace-nowrap transition border-b-2 -mb-px ${
            active === i
              ? 'border-divoc-gold text-divoc-gold'
              : 'border-transparent text-slate-400 hover:text-slate-600'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

// ── tab: detalles del viaje ──────────────────────────────────────────────────

function TripDetailsTab({ res, detail, onAuthorized }: {
  res: ReservationSummary
  detail: ReservationDetail | null
  onAuthorized: (amount: string, at: string, by: { id: string; name: string } | null) => void
}) {
  const points = [
    { label: 'Punto de partida', address: res.pickup,  icon: <MapPin className="w-3.5 h-3.5 text-emerald-600" />, dot: 'bg-emerald-500' },
    { label: 'Destino final',    address: res.dropoff, icon: <Flag   className="w-3.5 h-3.5 text-red-500" />,       dot: 'bg-red-500'    },
  ]
  return (
    <div className="flex flex-col gap-3">

      {/* Pasajero */}
      <div className="flex items-start gap-3 pb-3 border-b border-slate-100">
        <div className="w-8 h-8 rounded-full bg-divoc-navy flex items-center justify-center flex-shrink-0">
          <User className="w-4 h-4 text-divoc-gold" />
        </div>
        <div className="min-w-0">
          <p className="text-xs text-slate-400 uppercase tracking-wide">Pasajero</p>
          <p className="font-semibold text-divoc-ink text-sm">{res.passengerName}</p>
          {res.passengerPhone && (
            <a href={`tel:${res.passengerPhone}`} className="text-xs text-divoc-gold hover:underline">
              {res.passengerPhone}
            </a>
          )}
          {detail?.passengerEmail && (
            <p className="text-xs text-slate-400">{detail.passengerEmail}</p>
          )}
        </div>
      </div>

      {/* Stepper */}
      <div className="flex items-stretch gap-3">
        {points.map((p, i) => (
          <div key={p.label} className="flex-1 flex gap-2.5">
            <div className="flex flex-col items-center pt-0.5">
              <span className={`w-3 h-3 rounded-full shrink-0 ${p.dot}`} />
              {i === 0 && <span className="w-px flex-1 bg-slate-200 my-1" />}
            </div>
            <div className="pb-2">
              <p className="text-xs text-slate-400 uppercase tracking-wide mb-0.5 flex items-center gap-1">
                {p.icon}{p.label}
              </p>
              <p className="text-sm font-semibold text-divoc-ink leading-snug">{p.address}</p>
              {i === 0 && (
                <p className="text-xs text-slate-400 mt-0.5">
                  {fmt.date(res.scheduledAt)} · {fmt.time(res.scheduledAt)}
                </p>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Pasajeros · Equipaje · Canal */}
      <div className="flex gap-6 pt-2 border-t border-slate-100">
        <div>
          <p className="text-xs text-slate-400 uppercase tracking-wide mb-0.5">Pasajeros</p>
          <p className="text-sm font-semibold text-divoc-ink">{res.passengers}</p>
        </div>
        <div>
          <p className="text-xs text-slate-400 uppercase tracking-wide mb-0.5">Equipaje</p>
          <p className="text-sm font-semibold text-divoc-ink">{res.luggage} pzas</p>
        </div>
        <div>
          <p className="text-xs text-slate-400 uppercase tracking-wide mb-0.5">Canal</p>
          <p className="text-sm font-semibold text-divoc-ink">{CHANNEL_LABELS[res.channel] ?? res.channel}</p>
        </div>
      </div>

      {/* Authorized amount (cobro directo) */}
      {res.paymentType === 'direct' && detail && !detail.service && (
        <div className="pt-1 border-t border-slate-100">
          <AuthorizedAmountEditor
            reservationId={res.id}
            authorizedAmount={detail.authorizedAmount}
            authorizedAt={detail.authorizedAt}
            authorizedBy={detail.authorizedBy}
            hasService={!!detail.service}
            onAuthorized={onAuthorized}
          />
        </div>
      )}

      {/* Notes */}
      {(detail?.notes || detail?.internalNotes) && (
        <div className="space-y-2 pt-1 border-t border-slate-100">
          {detail.notes && (
            <div>
              <p className="text-xs text-slate-400 uppercase tracking-wide mb-0.5">Notas del pasajero</p>
              <p className="text-xs text-slate-600">{detail.notes}</p>
            </div>
          )}
          {detail.internalNotes && (
            <div>
              <p className="text-xs text-slate-400 uppercase tracking-wide mb-0.5">Notas internas</p>
              <p className="text-xs text-slate-600">{detail.internalNotes}</p>
            </div>
          )}
        </div>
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
    return <p className="text-sm text-slate-400 text-center py-4">Sin chofer asignado</p>
  }
  if (!driver) {
    return <p className="text-sm text-slate-400 text-center py-4">Cargando...</p>
  }

  const days = daysUntil(driver.licenseExpiry)
  const licenseColor = days === null ? 'text-slate-400'
    : days < 0 ? 'text-red-600' : days < 30 ? 'text-amber-600' : 'text-emerald-600'
  const licenseBg = days === null ? 'bg-slate-100'
    : days < 0 ? 'bg-red-50' : days < 30 ? 'bg-amber-50' : 'bg-emerald-50'
  const licenseLabel = days === null ? 'Sin fecha' : days < 0 ? `Vencida hace ${-days} días` : days < 30 ? `Vence en ${days} días` : `Vigente · vence ${fmt.date(driver.licenseExpiry!)}`

  return (
    <div className="flex gap-6">
      {/* Left: driver info */}
      <div className="flex-1 space-y-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-divoc-navy flex items-center justify-center text-divoc-gold text-sm font-bold shrink-0">
            {fmt.initials(driver.name)}
          </div>
          <div>
            <p className="font-semibold text-divoc-ink text-sm">{driver.name}</p>
            <p className="text-xs text-slate-400">{MODALITY_LABELS[driver.modality] ?? driver.modality}</p>
          </div>
          {driver.phone && (
            <a href={`tel:${driver.phone}`}
              className="ml-auto flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-semibold hover:bg-emerald-100 transition">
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
            <Car className="w-4 h-4 text-slate-400" />
            <span>{res.vehicle.brand} {res.vehicle.model} · <span className="font-mono font-semibold">{res.vehicle.plate}</span></span>
          </div>
        )}
      </div>

      {/* Right: next assignment */}
      {availability?.nextReservation && (
        <div className="w-44 shrink-0 border-l border-slate-100 pl-4">
          <p className="text-xs text-slate-400 uppercase tracking-wide mb-1.5 flex items-center gap-1">
            <Calendar className="w-3 h-3" />Próximo viaje
          </p>
          <p className="text-xs font-mono text-slate-500">{availability.nextReservation.folio}</p>
          <p className="text-xs font-semibold text-divoc-ink mt-0.5">{availability.nextReservation.passengerName}</p>
          <p className="text-xs text-slate-400 mt-0.5">{fmt.time(availability.nextReservation.scheduledAt)}</p>
          <p className="text-xs text-slate-400 truncate">{availability.nextReservation.pickup}</p>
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
          <p className="text-xs text-slate-400 uppercase tracking-wide mb-1">Puntualidad</p>
          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold ${severityConfig.badge}`}>
            {severity === 'verde' ? <CheckCircle className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
            {delayMin !== null && delayMin > 0 ? `${severityConfig.label} · ${delayMin} min` : severityConfig.label}
          </span>
        </div>
      )}

      {/* Tiempo en servicio */}
      {res.status === 'in_progress' && elapsed && (
        <div>
          <p className="text-xs text-slate-400 uppercase tracking-wide mb-1 flex items-center gap-1">
            <Clock className="w-3 h-3" />En servicio
          </p>
          <p className="text-sm font-bold text-divoc-ink tabular-nums">{elapsed}</p>
        </div>
      )}

      {/* Duración total (si completado) */}
      {durationMin !== null && (
        <div>
          <p className="text-xs text-slate-400 uppercase tracking-wide mb-1">Duración total</p>
          <p className="text-sm font-bold text-divoc-ink">{Math.floor(durationMin / 60) > 0 ? `${Math.floor(durationMin / 60)}h ` : ''}{durationMin % 60}min</p>
        </div>
      )}

      {/* Hora programada */}
      <div>
        <p className="text-xs text-slate-400 uppercase tracking-wide mb-1">Hora programada</p>
        <p className="text-sm font-semibold text-divoc-ink">{fmt.time(res.scheduledAt)}</p>
      </div>

      {/* Hora de inicio */}
      {detail?.startedAt && (
        <div>
          <p className="text-xs text-slate-400 uppercase tracking-wide mb-1">Inició</p>
          <p className="text-sm font-semibold text-divoc-ink">{fmt.time(detail.startedAt)}</p>
        </div>
      )}

      {/* Tiempo de espera en vivo — distinto de "espera cotizada" (waitingHours) */}
      {res.waitingTimeSessionType && wtElapsed && (
        <div>
          <p className="text-xs text-amber-600 uppercase tracking-wide mb-1 flex items-center gap-1">
            <Clock className="w-3 h-3" />
            {res.waitingTimeSessionType === 'pre_transit' ? 'Espera antes de iniciar' : 'Tiempo de espera'}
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
        <div className="flex items-center gap-2 text-slate-400 text-xs py-2">
          <Info className="w-4 h-4" />Sin eventos registrados para esta reservación
        </div>
      ) : (
        <ol className="space-y-2">
          {logs.map(log => (
            <li key={log.id} className="flex items-start gap-2.5">
              <span className="w-1.5 h-1.5 rounded-full bg-divoc-gold mt-1.5 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-divoc-ink">
                  {ACTION_LABELS[log.type] ?? log.type}
                  {log.actorName && <span className="font-normal text-slate-400"> · {log.actorName}</span>}
                </p>
                {log.type === 'waiting_time_registered' && (
                  <p className="text-xs text-slate-500">
                    {(() => {
                      const meta = log.metadata as { markNumber?: number; thresholdMinutes?: number; sessionType?: string } | null
                      const sessionLabel = meta?.sessionType === 'pre_transit' ? 'espera previa al tránsito' : 'parada en tránsito'
                      return `Marca #${meta?.markNumber ?? '?'} · ${meta?.thresholdMinutes ?? '?'} min acumulados · ${sessionLabel}`
                    })()}
                  </p>
                )}
                {log.reason && <p className="text-xs text-amber-700">Motivo: {log.reason}</p>}
                <p className="text-xs text-slate-400">{fmt.datetime(log.createdAt)}</p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

// ── main component ────────────────────────────────────────────────────────────

interface Props {
  reservation: ReservationSummary
}

export default function TripDetailPanel({ reservation }: Props) {
  const [tab, setTab] = useState(0)
  const [detail, setDetail]           = useState<ReservationDetail | null>(null)
  const [driver, setDriver]           = useState<DriverDetail | null>(null)
  const [availability, setAvail]      = useState<DriverAvailability | null>(null)
  const [logs, setLogs]               = useState<ReservationEvent[]>([])
  const [loading, setLoading]         = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    const driverId = reservation.driver?.id

    const [resResult, logsResult, driverResult, availResult] = await Promise.allSettled([
      api.reservations.get(reservation.id),
      api.reservations.events(reservation.id),
      driverId ? api.drivers.get(driverId) : Promise.resolve(null),
      driverId ? api.drivers.availability(driverId) : Promise.resolve(null),
    ])

    if (resResult.status === 'fulfilled')    setDetail(resResult.value.reservation)
    if (logsResult.status === 'fulfilled')   setLogs(logsResult.value.events)
    if (driverResult.status === 'fulfilled' && driverResult.value) {
      setDriver((driverResult.value as { driver: DriverDetail }).driver)
    }
    if (availResult.status === 'fulfilled')  setAvail(availResult.value as DriverAvailability | null)

    setLoading(false)
  }, [reservation.id, reservation.driver?.id])

  useEffect(() => {
    setDetail(null); setDriver(null); setAvail(null); setLogs([])
    setTab(0)
    load()
  }, [load])

  return (
    <div className="flex flex-col border-t border-slate-200 bg-white" style={{ height: '260px' }}>
      <TabBar active={tab} onChange={setTab} />

      <div className="flex-1 overflow-y-auto px-5 py-3">
        {loading ? (
          <div className="space-y-2 animate-pulse">
            {[70, 50, 85, 60].map((w, i) => (
              <div key={i} className="h-3 bg-slate-200 rounded" style={{ width: `${w}%` }} />
            ))}
          </div>
        ) : (
          <>
            {tab === 0 && (
              <TripDetailsTab
                res={reservation}
                detail={detail}
                onAuthorized={(amount, at, by) => setDetail(d => d ? { ...d, authorizedAmount: amount, authorizedAt: at, authorizedBy: by } : d)}
              />
            )}
            {tab === 1 && <DriverTab res={reservation} driver={driver} availability={availability} />}
            {tab === 2 && <MetricsTab res={reservation} detail={detail} />}
            {tab === 3 && <EventsTab res={reservation} detail={detail} driver={driver} availability={availability} logs={logs} />}
          </>
        )}
      </div>
    </div>
  )
}
