import { useEffect, useRef, useState, useCallback } from 'react'
import {
  Activity, AlertTriangle, Bell, CalendarClock, CalendarDays, CarFront, CheckCircle2,
  CircleDollarSign, Clock, Info, Loader2, Plus, RefreshCw, Users, X,
} from 'lucide-react'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend,
} from 'recharts'
import { DueDateCalendar, type DueDateEvent, type IsoDate } from '@divoc/ui'
import TopBar from '@/components/layout/TopBar'
import Spinner from '@/components/ui/Spinner'
import StatusBadge, { DRIVER_STATUS_LABELS, VEHICLE_STATUS_LABELS } from '@/components/ui/StatusBadge'
import ErrorState, { InlineError } from '@/components/ui/ErrorState'
import ConfirmDialog from '@/components/ui/ConfirmDialog'
import AgendaDateNavigator from '@/components/ui/AgendaDateNavigator'
import { api } from '@/lib/api'
import { fmt } from '@/lib/format'
import type {
  DriverSummary, OperationalAlert, Paginated, PatrimonialRecord, TodaySummary, TodayTripRow, VehicleSummary,
} from '@/types'
import { useNotifications } from '@/contexts/NotificationsContext'
import { useRealtimeRefresh } from '@divoc/realtime-client'
import { useOpsConnectionState } from '@/contexts/RealtimeContext'
import {
  AVERAGE_SERVICE_DURATION_MIN, businessDateKey, businessDayRange,
  canManageOperationalAssignments, operationalAssignmentState,
} from '@divoc/shared-types'
import { useAuth } from '@/contexts/AuthContext'

const CATEGORY_LABELS: Record<string, string> = {
  local: 'Local', local_el_paso: 'Local ELP', cruce: 'Cruce', cruce_express: 'Express',
  disposicion: 'Disposición', patrimonial: 'Patrimonial', especial_multidia: 'Multi-día',
}
const PIE_COLORS = ['#C9A961', '#1565C0', '#10B981', '#6366F1']

const PAYMENT_CLASSES: Record<string, string> = {
  'CXC': 'bg-slate-100 text-slate-600',
  'PAGO DIRECTO': 'bg-emerald-50 text-emerald-700',
  'COBRAR': 'bg-amber-50 text-amber-700',
  'CORTESÍA': 'bg-purple-50 text-purple-700',
}

type KpiTone = 'neutral' | 'positive' | 'warning' | 'danger'

const KPI_TONES: Record<KpiTone, { icon: string; value: string }> = {
  neutral: { icon: 'bg-slate-100 text-slate-600', value: 'text-divoc-ink' },
  positive: { icon: 'bg-emerald-50 text-emerald-700', value: 'text-emerald-800' },
  warning: { icon: 'bg-amber-50 text-amber-700', value: 'text-amber-800' },
  danger: { icon: 'bg-red-50 text-red-700', value: 'text-red-800' },
}

function KpiTile({
  label,
  value,
  sublabel,
  icon: Icon,
  tone = 'neutral',
}: {
  label: string
  value: string | number
  sublabel?: string
  icon?: typeof Info
  tone?: KpiTone
}) {
  const styles = KPI_TONES[tone]
  return (
    <div className="flex min-w-0 items-start gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3.5 shadow-sm">
      {Icon && (
        <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${styles.icon}`}>
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
      )}
      <div className="min-w-0">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-content-secondary">{label}</p>
        <p className={`mt-0.5 text-xl font-bold font-display ${styles.value}`}>{value}</p>
        {sublabel && <p className="mt-0.5 truncate text-[11px] text-content-secondary">{sublabel}</p>}
      </div>
    </div>
  )
}

function SectionHeading({ id, title, description }: { id?: string; title: string; description: string }) {
  return (
    <div>
      <h2 id={id} className="text-sm font-bold text-divoc-navy">{title}</h2>
      <p className="mt-0.5 text-xs text-content-secondary">{description}</p>
    </div>
  )
}

async function loadEveryPage<T>(loadPage: (page: number) => Promise<Paginated<T>>): Promise<T[]> {
  const first = await loadPage(1)
  const data = [...first.data]
  for (let page = 2; page <= first.meta.totalPages; page += 1) {
    const result = await loadPage(page)
    data.push(...result.data)
  }
  return data
}

interface AssignmentDraft {
  driverId: string
  vehicleId: string
}

interface AssignmentFeedback {
  error?: string
  warnings?: string[]
}

type TripView = 'all' | 'unassigned' | 'afterHours' | 'morning' | 'afternoon' | 'crossings' | 'local'

function overlaps(start: number, end: number, otherStart: number, otherEnd: number): boolean {
  return start < otherEnd && end > otherStart
}

function tripInterval(row: TodayTripRow): [number, number] {
  const start = new Date(row.scheduledAt).getTime()
  const end = row.scheduledEndAt
    ? new Date(row.scheduledEndAt).getTime()
    : start + AVERAGE_SERVICE_DURATION_MIN * 60_000
  return [start, end]
}

function vehicleBlockedForTrip(record: PatrimonialRecord, row: TodayTripRow): boolean {
  const [tripStart, tripEnd] = tripInterval(row)
  const start = new Date(record.startedAt).getTime()
  const end = record.availabilityMode === 'immediate_hold'
    ? Number.POSITIVE_INFINITY
    : record.estimatedEndAt ? new Date(record.estimatedEndAt).getTime() : Number.POSITIVE_INFINITY
  return overlaps(tripStart, tripEnd, start, end)
}

function driverBlockedForTrip(record: PatrimonialRecord, driverId: string, row: TodayTripRow): boolean {
  const [tripStart, tripEnd] = tripInterval(row)
  const dropoffStart = new Date(record.startedAt).getTime()
  if (record.dropoffDriverId === driverId && overlaps(
    tripStart, tripEnd, dropoffStart, dropoffStart + record.dropoffDurationMinutes * 60_000,
  )) return true
  if (!record.estimatedEndAt || record.pickupDriverId !== driverId) return false
  const pickupStart = new Date(record.estimatedEndAt).getTime()
  return overlaps(tripStart, tripEnd, pickupStart, pickupStart + record.pickupDurationMinutes * 60_000)
}

function canAssignTrip(row: TodayTripRow): boolean {
  if (row.status === 'confirmed') return true
  return row.status === 'assigned'
    && (row.operationalStatus === 'assigned' || row.operationalStatus === 'en_route_pickup')
}

function TripTable({
  title,
  rows,
  drivers,
  vehicles,
  patrimonialRecords,
  canManageAssignments,
  drafts,
  assigningId,
  feedback,
  onDraftChange,
  onAssign,
}: {
  title: string
  rows: TodayTripRow[]
  drivers: DriverSummary[]
  vehicles: VehicleSummary[]
  patrimonialRecords: PatrimonialRecord[]
  canManageAssignments: boolean
  drafts: Record<string, AssignmentDraft>
  assigningId: string
  feedback: Record<string, AssignmentFeedback>
  onDraftChange: (id: string, draft: AssignmentDraft) => void
  onAssign: (row: TodayTripRow, draft: AssignmentDraft) => void
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      <div className="px-4 py-2.5 border-b border-slate-100">
        <p className="text-xs font-bold uppercase tracking-widest text-divoc-navy">{title}</p>
      </div>
      <div className="overflow-x-auto">
        {rows.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-slate-500">Sin servicios</p>
        ) : (
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 text-content-secondary uppercase tracking-wide">
                {['Hora', 'Tipo', 'Cliente', 'Ruta', 'Chofer', 'Unidad', 'Asignación', 'Pax', 'Estatus', 'Tarifa', 'Pago', 'Comentarios'].map(h => (
                  <th key={h} className="px-2.5 py-2 text-left font-semibold whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {rows.map(r => {
                const eligibleDrivers = drivers.filter(driver =>
                  !patrimonialRecords.some(record => driverBlockedForTrip(record, driver.id, r)))
                const eligibleVehicles = vehicles.filter(vehicle =>
                  !patrimonialRecords.some(record => record.vehicle.id === vehicle.id && vehicleBlockedForTrip(record, r)))
                const draft = drafts[r.id] ?? {
                  driverId: r.driver?.id ?? '',
                  vehicleId: r.vehicle?.id ?? '',
                }
                const changed = draft.driverId !== (r.driver?.id ?? '')
                  || draft.vehicleId !== (r.vehicle?.id ?? '')
                const canEdit = canManageAssignments && canAssignTrip(r)
                const canSubmit = canEdit && changed && Boolean(draft.driverId && draft.vehicleId)
                const isAssigning = assigningId === r.id
                const rowFeedback = feedback[r.id]
                const assignmentState = operationalAssignmentState(r.driver?.id, r.driverConfirmedAt)
                const missingDriver = r.driver && !eligibleDrivers.some(driver => driver.id === r.driver?.id)
                const missingVehicle = r.vehicle && !eligibleVehicles.some(vehicle => vehicle.id === r.vehicle?.id)

                return (
                  <tr key={r.id} className="hover:bg-slate-50/60">
                    <td className="px-2.5 py-2 font-mono text-divoc-ink whitespace-nowrap">{fmt.time(r.scheduledAt)}</td>
                    <td className="px-2.5 py-2 whitespace-nowrap">{r.category ? CATEGORY_LABELS[r.category] ?? r.category : '—'}</td>
                    <td className="px-2.5 py-2 max-w-[9rem] truncate">{r.client?.name ?? '—'}</td>
                    <td className="px-2.5 py-2 text-slate-500" title={`Origen: ${r.pickup}\nDestino: ${r.dropoff}`}>
                      <div className="max-w-[14rem] min-w-0" aria-label={`Origen: ${r.pickup}. Destino: ${r.dropoff}`}>
                        <span className="block truncate">{r.pickup}</span>
                        <div className="flex min-w-0 items-start gap-1">
                          <span className="shrink-0" aria-hidden="true">↳</span>
                          <span className="block min-w-0 truncate">{r.dropoff}</span>
                        </div>
                      </div>
                    </td>
                    <td colSpan={2} className="px-2.5 py-2">
                      <div className="grid min-w-[20rem] grid-cols-2 gap-x-2">
                        {canEdit ? (
                          <>
                            <select
                              aria-label={`Chofer para ${r.folio}`}
                              value={draft.driverId}
                              disabled={isAssigning}
                              onChange={event => onDraftChange(r.id, { ...draft, driverId: event.target.value })}
                              className="w-full rounded-lg border border-line-control px-2 py-1.5 text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 disabled:opacity-40"
                            >
                              <option value="">— Seleccionar —</option>
                              {missingDriver && <option value={r.driver!.id}>{r.driver!.name}</option>}
                              {eligibleDrivers.map(driver => (
                                <option
                                  key={driver.id}
                                  value={driver.id}
                                  disabled={driver.status !== 'available'}
                                >
                                  {driver.name} · {DRIVER_STATUS_LABELS[driver.status]}
                                </option>
                              ))}
                            </select>
                            <select
                              aria-label={`Unidad para ${r.folio}`}
                              value={draft.vehicleId}
                              disabled={isAssigning}
                              onChange={event => onDraftChange(r.id, { ...draft, vehicleId: event.target.value })}
                              className="w-full rounded-lg border border-line-control px-2 py-1.5 text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 disabled:opacity-40"
                            >
                              <option value="">— Seleccionar —</option>
                              {missingVehicle && (
                                <option value={r.vehicle!.id}>
                                  {r.vehicle!.plate} — {r.vehicle!.brand} {r.vehicle!.model}
                                </option>
                              )}
                              {eligibleVehicles.map(vehicle => (
                                <option
                                  key={vehicle.id}
                                  value={vehicle.id}
                                  disabled={vehicle.status !== 'available' && !patrimonialRecords.some(record =>
                                    record.vehicle.id === vehicle.id && record.availabilityMode === 'scheduled_window')}
                                >
                                  {vehicle.plate} — {vehicle.brand} {vehicle.model} ({vehicle.capacity} pax) · {VEHICLE_STATUS_LABELS[vehicle.status]}
                                </option>
                              ))}
                            </select>
                          </>
                        ) : (
                          <>
                            <span className="whitespace-nowrap">{r.driver?.name ?? '—'}</span>
                            <span className="whitespace-nowrap">{r.vehicle ? `${r.vehicle.brand} ${r.vehicle.model}` : '—'}</span>
                          </>
                        )}
                        <div className="col-span-2 min-h-8 pt-1">
                          {canSubmit && (
                            <button
                              type="button"
                              disabled={isAssigning}
                              onClick={() => onAssign(r, draft)}
                              className="w-full rounded-lg bg-divoc-gold px-3 py-1.5 text-xs font-semibold text-divoc-navy transition hover:opacity-90 disabled:opacity-40"
                            >
                              {isAssigning ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Asignar'}
                            </button>
                          )}
                          {rowFeedback?.error && <p role="alert" className="text-xs text-red-600">{rowFeedback.error}</p>}
                          {rowFeedback?.warnings?.map((warning, index) => (
                            <p key={index} className="text-xs text-amber-700">{warning}</p>
                          ))}
                        </div>
                      </div>
                    </td>
                    <td className="px-2.5 py-2 whitespace-nowrap" aria-disabled={assignmentState === 'unassigned'}>
                      {assignmentState === 'confirmed' && '✓ Confirmada'}
                      {assignmentState === 'sent' && '— Enviada'}
                      {assignmentState === 'unassigned' && '— Sin asignar'}
                    </td>
                    <td className="px-2.5 py-2 text-center">{r.passengers}</td>
                    <td className="px-2.5 py-2">
                      <StatusBadge status={r.status} size="sm" />
                    </td>
                    <td className="px-2.5 py-2 text-right font-medium text-divoc-ink whitespace-nowrap">
                      {r.fare ? fmt.currency(r.fare) : '—'}
                    </td>
                    <td className="px-2.5 py-2">
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${PAYMENT_CLASSES[r.payment] ?? 'bg-slate-100 text-slate-600'}`}>
                        {r.payment}
                      </span>
                    </td>
                    <td className="px-2.5 py-2 max-w-[10rem] truncate text-content-secondary">{r.comments ?? '—'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}

function AlertRow({ alert, onResolve }: { alert: OperationalAlert; onResolve?: (id: string) => void }) {
  const styles: Record<string, { border: string; bg: string; text: string; Icon: typeof Info }> = {
    info: { border: 'border-emerald-200', bg: 'bg-emerald-50', text: 'text-emerald-700', Icon: CheckCircle2 },
    warning: { border: 'border-amber-300', bg: 'bg-amber-50', text: 'text-amber-700', Icon: AlertTriangle },
    urgent: { border: 'border-red-300', bg: 'bg-red-50', text: 'text-red-700', Icon: AlertTriangle },
  }
  const s = styles[alert.severity] ?? styles.info
  const Icon = s.Icon
  return (
    <div className={`flex items-start gap-2 rounded-lg border ${s.border} ${s.bg} px-3 py-2`}>
      <Icon className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${s.text}`} />
      <p className={`flex-1 text-xs font-medium ${s.text}`}>{alert.message}</p>
      {onResolve && (
        <button type="button" onClick={() => onResolve(alert.id)} title="Resolver" className={`shrink-0 ${s.text} hover:opacity-60`}>
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  )
}

function AlertsPanel({ summary, onChanged }: { summary: TodaySummary; onChanged: () => void }) {
  const { notifications, openCount, reservationRequestOpenCount, setDrawerOpen } = useNotifications()
  const activeNotifications = notifications
    .filter(notification => notification.status !== 'resolved')
    .sort((left, right) => {
      if (left.severity === right.severity) return right.createdAt.localeCompare(left.createdAt)
      return left.severity === 'urgent' ? -1 : 1
    })
  const visibleNotifications = activeNotifications.slice(0, 4)
  const manualIds = new Set(summary.alerts.manual.map(alert => alert.id))
  const operationalAlerts = [...summary.alerts.manual, ...summary.alerts.auto]
    .sort((left, right) => {
      const priority = { urgent: 0, warning: 1, info: 2 }
      return priority[left.severity] - priority[right.severity]
    })
    .slice(0, 5)
  const urgentCount = activeNotifications.filter(notification => notification.severity === 'urgent').length
    + operationalAlerts.filter(alert => alert.severity === 'urgent').length
  const [adding, setAdding] = useState(false)
  const [message, setMessage] = useState('')
  const [severity, setSeverity] = useState<'info' | 'warning' | 'urgent'>('warning')
  const [busy, setBusy] = useState(false)

  async function submit() {
    if (!message.trim()) return
    setBusy(true)
    try {
      await api.operationalNotes.create({ message: message.trim(), severity })
      setMessage(''); setAdding(false)
      onChanged()
    } finally {
      setBusy(false)
    }
  }

  async function resolve(id: string) {
    await api.operationalNotes.resolve(id)
    onChanged()
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white shadow-sm" aria-labelledby="operational-alerts-title">
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
        <div>
          <p id="operational-alerts-title" className="text-xs font-bold uppercase tracking-widest text-divoc-navy">Bandeja operativa</p>
          <p className="mt-0.5 text-[11px] text-content-secondary">Pendientes priorizados del equipo</p>
        </div>
        <button
          type="button"
          onClick={() => setAdding(a => !a)}
          aria-label={adding ? 'Cerrar nueva alerta' : 'Agregar alerta operativa'}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-content-secondary hover:bg-slate-100 hover:text-content-accent"
        >
          {adding ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
        </button>
      </div>
      <div className="grid grid-cols-3 gap-2 border-b border-slate-100 p-3">
        <div className="rounded-lg bg-red-50 px-2 py-2 text-center">
          <p className="text-base font-bold text-red-700">{urgentCount}</p>
          <p className="text-[10px] font-semibold uppercase text-red-600">Críticas</p>
        </div>
        <div className="rounded-lg bg-amber-50 px-2 py-2 text-center">
          <p className="text-base font-bold text-amber-800">{openCount}</p>
          <p className="text-[10px] font-semibold uppercase text-amber-700">Pendientes</p>
        </div>
        <div className="rounded-lg bg-blue-50 px-2 py-2 text-center">
          <p className="text-base font-bold text-blue-800">{reservationRequestOpenCount}</p>
          <p className="text-[10px] font-semibold uppercase text-blue-700">Solicitudes</p>
        </div>
      </div>
      <div className="max-h-64 space-y-2 overflow-y-auto p-3">
        {reservationRequestOpenCount > 0 && (
          <a href="/solicitudes" className="block rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100">
            {reservationRequestOpenCount} solicitud{reservationRequestOpenCount === 1 ? '' : 'es'} SOL pendiente{reservationRequestOpenCount === 1 ? '' : 's'} de revisión · abrir Solicitudes
          </a>
        )}
        {adding && (
          <div className="mb-2 space-y-2 rounded-lg border border-slate-100 p-2.5">
            <textarea
              rows={2} value={message} onChange={e => setMessage(e.target.value)}
              placeholder="Ej. Vuelo WN1795 requiere gestión INM"
              className="w-full resize-none rounded-md border border-line-control px-2 py-1.5 text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
            />
            <div className="flex items-center gap-2">
              <select value={severity} onChange={e => setSeverity(e.target.value as typeof severity)}
                className="rounded-md border border-line-control px-2 py-1 text-xs">
                <option value="info">Info</option>
                <option value="warning">Atención</option>
                <option value="urgent">Urgente</option>
              </select>
              <button onClick={submit} disabled={busy}
                className="ml-auto flex items-center gap-1 rounded-md bg-divoc-gold px-3 py-1 text-xs font-semibold text-divoc-navy disabled:opacity-50">
                {busy && <Loader2 className="w-3 h-3 animate-spin" />}
                Agregar
              </button>
            </div>
          </div>
        )}
        {operationalAlerts.map(alert => (
          <AlertRow key={alert.id} alert={alert} onResolve={manualIds.has(alert.id) ? resolve : undefined} />
        ))}
        {visibleNotifications.length > 0 && (
          <div className="divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200">
            {visibleNotifications.map(notification => (
              <button
                type="button"
                key={notification.id}
                onClick={() => setDrawerOpen(true)}
                className="flex w-full items-start gap-2.5 bg-white px-3 py-2.5 text-left transition hover:bg-slate-50"
              >
                <span className={`mt-0.5 h-2 w-2 shrink-0 rounded-full ${notification.severity === 'urgent' ? 'bg-red-500' : 'bg-amber-500'}`} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-semibold text-divoc-ink">{notification.title}</span>
                  <span className="mt-0.5 block max-h-8 overflow-hidden text-[11px] leading-4 text-content-secondary">{notification.message}</span>
                </span>
              </button>
            ))}
          </div>
        )}
        {operationalAlerts.length === 0 && visibleNotifications.length === 0 && reservationRequestOpenCount === 0 && (
          <div className="py-6 text-center">
            <CheckCircle2 className="mx-auto h-6 w-6 text-emerald-500" />
            <p className="mt-2 text-xs font-medium text-slate-600">Sin alertas pendientes</p>
          </div>
        )}
        {openCount > 0 && (
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-divoc-navy transition hover:border-divoc-gold hover:bg-divoc-gold/5"
          >
            <Bell className="h-3.5 w-3.5" />
            Ver bandeja completa ({openCount})
          </button>
        )}
      </div>
    </section>
  )
}

function addIsoDays(date: string, days: number): string {
  const value = new Date(`${date}T12:00:00Z`)
  value.setUTCDate(value.getUTCDate() + days)
  return value.toISOString().slice(0, 10)
}

function DueDateWatch({ events, today }: { events: DueDateEvent[]; today: string }) {
  const ordered = [...events].sort((left, right) => left.date.localeCompare(right.date))
  const overdue = ordered.filter(event => event.overdue || event.date < today)
  const nextSevenDays = ordered.filter(event => !event.overdue && event.date >= today && event.date <= addIsoDays(today, 7))
  const upcoming = ordered.filter(event => !event.overdue && event.date >= today).slice(0, 4)
  const priorityEvents = [...overdue, ...upcoming.filter(event => !overdue.some(item => item.id === event.id))].slice(0, 4)

  return (
    <section className="rounded-xl border border-slate-200 bg-white shadow-sm" aria-labelledby="due-date-watch-title">
      <div className="border-b border-slate-100 px-4 py-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p id="due-date-watch-title" className="text-xs font-bold uppercase tracking-widest text-divoc-navy">Vencimientos</p>
            <p className="mt-0.5 text-[11px] text-content-secondary">Facturas y cobros por atender</p>
          </div>
          <CalendarClock className="h-4 w-4 text-divoc-gold" aria-hidden="true" />
        </div>
      </div>
      <div className="p-3">
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-lg bg-red-50 px-3 py-2">
            <p className="text-lg font-bold text-red-700">{overdue.length}</p>
            <p className="text-[10px] font-semibold uppercase text-red-600">Vencidos</p>
          </div>
          <div className="rounded-lg bg-amber-50 px-3 py-2">
            <p className="text-lg font-bold text-amber-800">{nextSevenDays.length}</p>
            <p className="text-[10px] font-semibold uppercase text-amber-700">Próx. 7 días</p>
          </div>
        </div>
        {priorityEvents.length === 0 ? (
          <p className="py-4 text-center text-xs text-content-secondary">Sin vencimientos en el periodo visible.</p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100">
            {priorityEvents.map(event => (
              <li key={`${event.kind}-${event.id}`} className="flex items-center gap-2 py-2">
                <span className={`h-2 w-2 shrink-0 rounded-full ${event.overdue || event.date < today ? 'bg-red-500' : 'bg-amber-500'}`} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-medium text-divoc-ink">{event.label}</span>
                  <span className="text-[10px] text-content-secondary">{fmt.date(`${event.date}T12:00:00`)}</span>
                </span>
                <span className="shrink-0 text-xs font-semibold text-divoc-ink">{fmt.currency(event.amount)}</span>
              </li>
            ))}
          </ul>
        )}
        <a href="#vencimientos" className="mt-2 block rounded-lg border border-slate-200 px-3 py-2 text-center text-xs font-semibold text-divoc-navy transition hover:border-divoc-gold hover:bg-divoc-gold/5">
          Ver calendario completo
        </a>
      </div>
    </section>
  )
}

export default function CentroControl() {
  const { user } = useAuth()
  const connectionState = useOpsConnectionState()
  const canManageAssignments = canManageOperationalAssignments(user)
  const [summary, setSummary] = useState<TodaySummary | null>(null)
  const [selectedDaySummary, setSelectedDaySummary] = useState<TodaySummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [selectedDayLoading, setSelectedDayLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedDayError, setSelectedDayError] = useState('')
  const [drivers, setDrivers] = useState<DriverSummary[]>([])
  const [vehicles, setVehicles] = useState<VehicleSummary[]>([])
  const [patrimonialRecords, setPatrimonialRecords] = useState<PatrimonialRecord[]>([])
  const [assignmentDataError, setAssignmentDataError] = useState('')
  const [assignmentDrafts, setAssignmentDrafts] = useState<Record<string, AssignmentDraft>>({})
  const [assignmentFeedback, setAssignmentFeedback] = useState<Record<string, AssignmentFeedback>>({})
  const [assigningId, setAssigningId] = useState('')
  const [collectingId, setCollectingId] = useState('')
  // UX-051: recording a collection is an irreversible financial entry from this view.
  const [pendingCollection, setPendingCollection] = useState<{ id: string; client: string; total: string } | null>(null)
  const [dueDateEvents, setDueDateEvents] = useState<DueDateEvent[]>([])
  const [dueDateError, setDueDateError] = useState('')
  const [dueDateRange, setDueDateRange] = useState<{ from: IsoDate; to: IsoDate } | null>(null)
  const [tripView, setTripView] = useState<TripView>('all')
  const [selectedDate, setSelectedDate] = useState(() => businessDateKey())
  const selectedDayRequestId = useRef(0)

  const loadDueDateRange = useCallback((from: IsoDate, to: IsoDate) => {
    setDueDateRange({ from, to })
    setDueDateError('')
    const fromIso = businessDayRange(from).from.toISOString()
    const toIso = businessDayRange(to).to.toISOString()
    const now = Date.now()

    Promise.all([
      api.invoices.list({ dueFrom: fromIso, dueTo: toIso, limit: 100 }),
      api.dashboardToday.collections(fromIso, toIso),
    ]).then(([invoices, { collections }]) => {
      const invoiceEvents: DueDateEvent[] = invoices.data
        .filter(inv => (inv.status === 'emitted' || inv.status === 'overdue') && inv.dueAt != null)
        .map(inv => ({
          id: inv.id,
          date: inv.dueAt!.slice(0, 10),
          label: inv.client?.commercialName ?? inv.client?.name ?? inv.responsiblePassenger?.name ?? inv.recipientName ?? 'Cuenta personal',
          amount: (parseFloat(inv.amount) - parseFloat(inv.amountPaid)).toFixed(2),
          overdue: inv.isOverdue || inv.status === 'overdue',
          kind: 'invoice_due',
        }))
      const collectionEvents: DueDateEvent[] = collections.map(c => ({
        id: c.serviceId,
        date: c.scheduledCollectionAt.slice(0, 10),
        label: c.client,
        amount: c.total,
        overdue: new Date(c.scheduledCollectionAt).getTime() < now,
        kind: 'cxc_collection',
      }))
      setDueDateEvents([...invoiceEvents, ...collectionEvents])
    }).catch((e: Error) => {
      // Tell "no due dates" apart from "the query failed": an empty calendar would
      // otherwise read as a receivables book that is up to date.
      setDueDateEvents([])
      setDueDateError(e.message)
    })
  }, [])

  const load = useCallback(() => {
    setError('')
    return api.dashboardToday.get()
      .then(setSummary)
      .catch(e => setError(e.message))
      .finally(() => setLoading(false))
  }, [])

  const loadSelectedDay = useCallback(async () => {
    const requestId = ++selectedDayRequestId.current
    setSelectedDayLoading(true)
    setSelectedDayError('')
    try {
      const daySummary = await api.dashboardToday.get(selectedDate)
      if (requestId === selectedDayRequestId.current) setSelectedDaySummary(daySummary)
    } catch (cause) {
      if (requestId === selectedDayRequestId.current) {
        setSelectedDaySummary(null)
        setSelectedDayError((cause as Error).message)
      }
    } finally {
      if (requestId === selectedDayRequestId.current) setSelectedDayLoading(false)
    }
  }, [selectedDate])

  const changeSelectedDate = useCallback((date: string) => {
    if (date === selectedDate) return
    selectedDayRequestId.current += 1
    setSelectedDaySummary(null)
    setSelectedDayError('')
    setSelectedDayLoading(true)
    setSelectedDate(date)
  }, [selectedDate])

  const loadAssignmentData = useCallback(async () => {
    if (!canManageAssignments) {
      setDrivers([])
      setVehicles([])
      setPatrimonialRecords([])
      setAssignmentDataError('')
      return
    }
    setAssignmentDataError('')
    try {
      const [allDrivers, allVehicles, activePatrimonial] = await Promise.all([
        loadEveryPage(page => api.drivers.list({ page, limit: 100 })),
        loadEveryPage(page => api.vehicles.list({ page, limit: 100 })),
        loadEveryPage(page => api.patrimonial.list({ active: true, page, limit: 100 })),
      ])
      setDrivers(allDrivers)
      setVehicles(allVehicles)
      setPatrimonialRecords(activePatrimonial)
    } catch (cause) {
      setAssignmentDataError((cause as Error).message)
    }
  }, [canManageAssignments])

  const refreshOperationalData = useCallback(async () => {
    await Promise.all([load(), loadAssignmentData()])
  }, [load, loadAssignmentData])

  const refreshControlData = useCallback(async () => {
    await Promise.all([refreshOperationalData(), loadSelectedDay()])
  }, [loadSelectedDay, refreshOperationalData])

  const changeAssignmentDraft = useCallback((id: string, draft: AssignmentDraft) => {
    setAssignmentDrafts(current => ({ ...current, [id]: draft }))
    setAssignmentFeedback(current => {
      if (!current[id]) return current
      const next = { ...current }
      delete next[id]
      return next
    })
  }, [])

  const assignTrip = useCallback(async (row: TodayTripRow, draft: AssignmentDraft) => {
    if (!draft.driverId || !draft.vehicleId || !canManageAssignments || !canAssignTrip(row)) return
    setAssigningId(row.id)
    setAssignmentFeedback(current => ({ ...current, [row.id]: {} }))
    try {
      const result = await api.reservations.assign(row.id, draft.driverId, draft.vehicleId)
      setAssignmentDrafts(current => {
        const next = { ...current }
        delete next[row.id]
        return next
      })
      setAssignmentFeedback(current => ({
        ...current,
        [row.id]: { warnings: result.warnings ?? [] },
      }))
      await refreshControlData()
    } catch (cause) {
      setAssignmentFeedback(current => ({
        ...current,
        [row.id]: { error: (cause as Error).message },
      }))
    } finally {
      setAssigningId('')
    }
  }, [canManageAssignments, refreshControlData])

  async function markCollected(reservationId: string) {
    setCollectingId(reservationId)
    try {
      await api.reservations.markCollected(reservationId)
      load()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setCollectingId('')
    }
  }

  useEffect(() => { void refreshOperationalData() }, [refreshOperationalData])
  useEffect(() => { void loadSelectedDay() }, [loadSelectedDay])
  useRealtimeRefresh(
    ['dashboard', 'reservations', 'drivers', 'vehicles', 'patrimonial', 'invoices', 'notifications'],
    refreshControlData,
    { connectionState },
  )
  useEffect(() => {
    const interval = setInterval(refreshControlData, 60_000)
    return () => clearInterval(interval)
  }, [refreshControlData])

  if (loading) return (
    <>
      <TopBar title="Centro de Control Operativo" subtitle="Resumen operativo del día" />
      <Spinner className="mt-24" />
    </>
  )
  if (error || !summary) return (
    <>
      <TopBar title="Centro de Control Operativo" subtitle="Resumen operativo del día" />
      <div className="p-8">
        <ErrorState
          message={error || 'El servidor no devolvió el resumen del día.'}
          onRetry={() => { setLoading(true); load() }}
        />
      </div>
    </>
  )

  const { kpis, financial } = summary
  const categoryData = summary.revenueByCategory
    .filter(c => parseFloat(c.revenue) > 0)
    .map(c => ({ name: CATEGORY_LABELS[c.category] ?? c.category, value: parseFloat(c.revenue) }))
  const vehicleData = summary.revenueByVehicle.slice(0, 10).map(v => ({ name: v.plate, value: parseFloat(v.revenue) }))
  const operationSummary = selectedDaySummary ?? summary
  const todayTripsById = new Map<string, TodayTripRow>()
  for (const trip of [...summary.afterHoursTrips, ...summary.morningTrips, ...summary.afternoonTrips]) {
    todayTripsById.set(trip.id, trip)
  }
  const todayUnassignedTrips = [...todayTripsById.values()].filter(trip => !trip.driver || !trip.vehicle)
  const tripsById = new Map<string, TodayTripRow>()
  for (const trip of [...operationSummary.afterHoursTrips, ...operationSummary.morningTrips, ...operationSummary.afternoonTrips]) {
    tripsById.set(trip.id, trip)
  }
  const allTrips = [...tripsById.values()].sort((left, right) => left.scheduledAt.localeCompare(right.scheduledAt))
  const unassignedTrips = allTrips.filter(trip => !trip.driver || !trip.vehicle)
  const tripGroups: Record<TripView, TodayTripRow[]> = {
    all: allTrips,
    unassigned: unassignedTrips,
    afterHours: operationSummary.afterHoursTrips,
    morning: operationSummary.morningTrips,
    afternoon: operationSummary.afternoonTrips,
    crossings: allTrips.filter(trip => trip.category === 'cruce' || trip.category === 'cruce_express'),
    local: allTrips.filter(trip => trip.category === 'local' || trip.category === 'local_el_paso'),
  }
  const tripTabs: { id: TripView; label: string; count: number; attention?: boolean }[] = [
    { id: 'all', label: 'Todos', count: allTrips.length },
    { id: 'unassigned', label: 'Sin asignar', count: unassignedTrips.length, attention: unassignedTrips.length > 0 },
    { id: 'morning', label: 'Matutinos', count: operationSummary.morningTrips.length },
    { id: 'afternoon', label: 'Vespertinos', count: operationSummary.afternoonTrips.length },
    { id: 'afterHours', label: 'Fuera de horario', count: operationSummary.afterHoursTrips.length },
    { id: 'crossings', label: 'Cruces', count: tripGroups.crossings.length },
    { id: 'local', label: 'Locales', count: tripGroups.local.length },
  ]
  const selectedTripTab = tripTabs.find(tab => tab.id === tripView) ?? tripTabs[0]
  const completionRate = kpis.totalServices > 0 ? Math.round((kpis.completed / kpis.totalServices) * 100) : 0
  const watchEvents: DueDateEvent[] = [
    ...summary.pendingInvoices.map(invoice => ({
      id: invoice.id,
      date: invoice.dueAt.slice(0, 10) as IsoDate,
      label: invoice.client,
      amount: invoice.balance,
      overdue: invoice.status === 'overdue' || invoice.dueAt.slice(0, 10) < summary.operationalDate,
      kind: 'invoice_due' as const,
    })),
    ...summary.upcomingCollections.map(collection => ({
      id: collection.serviceId,
      date: collection.scheduledCollectionAt.slice(0, 10) as IsoDate,
      label: collection.client,
      amount: collection.total,
      overdue: collection.scheduledCollectionAt.slice(0, 10) < summary.operationalDate,
      kind: 'cxc_collection' as const,
    })),
  ]

  return (
    <>
      <TopBar title="Centro de Control Operativo" subtitle="Resumen operativo del día">
        <div className="flex items-center gap-3 text-xs text-content-secondary">
          <span className="flex items-center gap-1"><CalendarDays className="w-3.5 h-3.5" /> {fmt.date(summary.generatedAt)}</span>
          <span className="flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> {fmt.time(summary.generatedAt)}</span>
          <button
            type="button"
            aria-label="Actualizar Centro de Control"
            onClick={() => {
              void refreshControlData()
              if (dueDateRange) loadDueDateRange(dueDateRange.from, dueDateRange.to)
            }}
            className="text-content-secondary hover:text-content-accent"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </TopBar>

      <div className="min-h-full bg-slate-50 p-4 md:p-5">
        <div className="mx-auto max-w-[1800px] space-y-5">
          <section aria-labelledby="operation-status-title">
            <SectionHeading id="operation-status-title" title="Estado de la operación" description="Lo que requiere lectura inmediata durante el turno de hoy." />
            <div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-3 2xl:grid-cols-6">
              <KpiTile label="Activos" value={kpis.active} sublabel="Servicios en operación" icon={Activity} tone={kpis.active > 0 ? 'positive' : 'neutral'} />
              <KpiTile label="Sin asignar" value={todayUnassignedTrips.length} sublabel="Requieren chofer o unidad" icon={AlertTriangle} tone={todayUnassignedTrips.length > 0 ? 'danger' : 'positive'} />
              <KpiTile label="Unidades operando" value={kpis.unitsInService} sublabel="Flotilla ocupada ahora" icon={CarFront} />
              <KpiTile label="Pasajeros" value={kpis.passengers} sublabel="Programados para hoy" icon={Users} />
              <KpiTile label="Finalizados" value={`${kpis.completed}/${kpis.totalServices}`} sublabel={`${completionRate}% de cumplimiento`} icon={CheckCircle2} tone={completionRate === 100 ? 'positive' : 'neutral'} />
              <KpiTile label="Incidencias" value={kpis.incidents} sublabel="Requieren seguimiento" icon={AlertTriangle} tone={kpis.incidents > 0 ? 'warning' : 'positive'} />
            </div>
          </section>

          <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_320px] 2xl:grid-cols-[minmax(0,1fr)_350px]">
            <main className="order-2 min-w-0 space-y-6 xl:order-1 xl:col-start-1 xl:row-start-1">
              <section aria-labelledby="today-operation-title">
                <SectionHeading id="today-operation-title" title="Operación del día" description="Consulte cualquier jornada y atienda primero los servicios sin asignación." />
                <AgendaDateNavigator
                  selectedDate={selectedDate}
                  onChange={changeSelectedDate}
                  className="my-4"
                />
                {selectedDayError ? (
                  <InlineError message={`No se pudo consultar la operación del día: ${selectedDayError}`} onRetry={loadSelectedDay} />
                ) : selectedDayLoading ? (
                  <div className="flex min-h-32 items-center justify-center rounded-xl border border-slate-200 bg-white shadow-sm">
                    <div className="flex items-center gap-2 text-sm text-content-secondary">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Cargando operación…
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white p-2 shadow-sm">
                      <div className="flex min-w-max gap-1" role="tablist" aria-label="Filtrar servicios del día">
                        {tripTabs.map(tab => {
                          const selected = tab.id === tripView
                          return (
                            <button
                              key={tab.id}
                              type="button"
                              role="tab"
                              aria-selected={selected}
                              aria-controls="today-trip-panel"
                              onClick={() => setTripView(tab.id)}
                              className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                                selected
                                  ? 'bg-divoc-navy text-white shadow-sm'
                                  : 'text-slate-600 hover:bg-slate-100 hover:text-divoc-ink'
                              }`}
                            >
                              {tab.label}
                              <span className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                                selected
                                  ? 'bg-white/15 text-white'
                                  : tab.attention
                                    ? 'bg-red-100 text-red-700'
                                    : 'bg-slate-100 text-slate-500'
                              }`}>
                                {tab.count}
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    </div>
                    <div id="today-trip-panel" role="tabpanel" className="mt-2">
                      {assignmentDataError && canManageAssignments && (
                        <InlineError
                          className="mb-2"
                          message={`No se pudieron consultar choferes y unidades: ${assignmentDataError}`}
                          onRetry={loadAssignmentData}
                        />
                      )}
                      <TripTable
                        title={`${selectedTripTab.label} · ${selectedTripTab.count}`}
                        rows={tripGroups[tripView]}
                        drivers={drivers}
                        vehicles={vehicles}
                        patrimonialRecords={patrimonialRecords}
                        canManageAssignments={canManageAssignments}
                        drafts={assignmentDrafts}
                        assigningId={assigningId}
                        feedback={assignmentFeedback}
                        onDraftChange={changeAssignmentDraft}
                        onAssign={assignTrip}
                      />
                    </div>
                  </>
                )}
              </section>

              <section id="vencimientos" className="scroll-mt-24" aria-labelledby="due-date-calendar-title">
                <SectionHeading id="due-date-calendar-title" title="Vencimientos y cobros programados" description="Monitoreo de compromisos financieros por fecha." />
                {dueDateError && (
                  <InlineError
                    className="mb-2 mt-3"
                    message={`No se pudieron consultar los vencimientos del periodo: ${dueDateError}`}
                    onRetry={dueDateRange ? () => loadDueDateRange(dueDateRange.from, dueDateRange.to) : undefined}
                  />
                )}
                <div className="mt-3 rounded-2xl bg-white shadow-sm">
                  <DueDateCalendar events={dueDateEvents} onRangeChange={loadDueDateRange} />
                </div>
              </section>

              <section aria-labelledby="financial-summary-title">
                <SectionHeading id="financial-summary-title" title="Resumen financiero" description="Ingresos generados hoy y composición por esquema de cobro." />
                <div className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
                  <KpiTile label="Ingresos de hoy" value={fmt.currency(financial.totalRevenue)} sublabel={`${kpis.completed} servicios finalizados`} icon={CircleDollarSign} tone="positive" />
                  <KpiTile label="Cobro directo" value={fmt.currency(financial.directPaymentRevenue)} sublabel={`${kpis.directPaymentCount} servicios`} icon={CircleDollarSign} />
                  <KpiTile label="Cuentas por cobrar" value={fmt.currency(financial.cxcRevenue)} sublabel={`${kpis.cxcCount} servicios`} icon={CalendarClock} tone={financial.pendingCollectionCount > 0 ? 'warning' : 'neutral'} />
                  <KpiTile label="Cobros pendientes" value={financial.pendingCollectionCount} sublabel="Requieren conciliación" icon={AlertTriangle} tone={financial.pendingCollectionCount > 0 ? 'warning' : 'positive'} />
                </div>
                <div className="mt-2 flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs shadow-sm">
                  <span className="font-semibold text-divoc-navy">Esquemas de hoy</span>
                  <span className="rounded-full bg-slate-100 px-2 py-1 text-slate-600">CxC {kpis.cxcCount}</span>
                  <span className="rounded-full bg-emerald-50 px-2 py-1 text-emerald-700">Directo {kpis.directPaymentCount}</span>
                  <span className="rounded-full bg-blue-50 px-2 py-1 text-blue-700">Anticipo 50% {kpis.prepaid50Count}</span>
                  <span className="rounded-full bg-indigo-50 px-2 py-1 text-indigo-700">Anticipo 100% {kpis.prepaid100Count}</span>
                  <span className="rounded-full bg-purple-50 px-2 py-1 text-purple-700">Cortesía {kpis.courtesyCount}</span>
                  <span className="ml-auto text-content-secondary">Promedio por viaje: <strong className="text-divoc-ink">{fmt.currency(financial.avgPerTrip)}</strong></span>
                </div>
              </section>

              <section aria-labelledby="revenue-analysis-title">
                <SectionHeading id="revenue-analysis-title" title="Composición de ingresos" description="Lectura comparativa por servicio, unidad y cliente." />
                <div className="mt-3 grid grid-cols-1 gap-4 lg:grid-cols-3">
                  <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                    <p className="mb-3 text-xs font-bold uppercase tracking-widest text-divoc-navy">Por tipo de servicio</p>
                    {categoryData.length > 0 ? (
                      <ResponsiveContainer width="100%" height={210}>
                        <PieChart>
                          <Pie data={categoryData} cx="50%" cy="45%" innerRadius={44} outerRadius={68} dataKey="value" paddingAngle={3}>
                            {categoryData.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                          </Pie>
                          <Legend iconType="circle" iconSize={7} formatter={v => <span style={{ color: '#64748b', fontSize: 11 }}>{v}</span>} />
                          <Tooltip formatter={v => fmt.currency(v as number)} contentStyle={{ borderRadius: 10, border: '1px solid #e2e8f0', fontSize: 12 }} />
                        </PieChart>
                      </ResponsiveContainer>
                    ) : <p className="py-16 text-center text-xs text-slate-500">Sin ingresos hoy</p>}
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                    <p className="mb-3 text-xs font-bold uppercase tracking-widest text-divoc-navy">Por vehículo</p>
                    {vehicleData.length > 0 ? (
                      <ResponsiveContainer width="100%" height={210}>
                        <BarChart data={vehicleData} layout="vertical" margin={{ left: 10 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
                          <XAxis type="number" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                          <YAxis type="category" dataKey="name" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} width={70} />
                          <Tooltip formatter={v => fmt.currency(v as number)} contentStyle={{ borderRadius: 10, border: '1px solid #e2e8f0', fontSize: 12 }} />
                          <Bar dataKey="value" fill="#C9A961" radius={[0, 4, 4, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    ) : <p className="py-16 text-center text-xs text-slate-500">Sin ingresos hoy</p>}
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                    <p className="mb-3 text-xs font-bold uppercase tracking-widest text-divoc-navy">Top clientes</p>
                    {summary.topClients.length > 0 ? (
                      <div className="space-y-1">
                        {summary.topClients.map((client, index) => (
                          <div key={client.clientId} className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-slate-50">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[10px] font-bold text-slate-600">{index + 1}</span>
                            <span className="min-w-0 flex-1 truncate text-sm text-divoc-ink">{client.name}</span>
                            <span className="shrink-0 text-sm font-semibold text-divoc-ink">{fmt.currency(client.revenue)}</span>
                          </div>
                        ))}
                      </div>
                    ) : <p className="py-16 text-center text-xs text-slate-500">Sin ingresos hoy</p>}
                  </div>
                </div>
              </section>

              <section className="grid grid-cols-1 gap-4 2xl:grid-cols-2" aria-label="Seguimiento de cobranza">
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                  <div className="border-b border-slate-100 px-4 py-3">
                    <p className="text-xs font-bold uppercase tracking-widest text-divoc-navy">Cobros pendientes</p>
                  </div>
                  {summary.pendingInvoices.length === 0 ? (
                    <p className="px-4 py-6 text-center text-sm text-slate-500">Sin facturas pendientes</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[30rem] text-sm">
                        <thead>
                          <tr className="bg-slate-50 text-xs uppercase tracking-wide text-content-secondary">
                            <th className="px-4 py-2 text-left">Cliente</th>
                            <th className="px-4 py-2 text-left">Vence</th>
                            <th className="px-4 py-2 text-right">Monto</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50">
                          {summary.pendingInvoices.map(invoice => (
                            <tr key={invoice.id}>
                              <td className="px-4 py-2.5 text-divoc-ink">{invoice.client}</td>
                              <td className="px-4 py-2.5 text-slate-500">{fmt.date(invoice.dueAt)}</td>
                              <td className="px-4 py-2.5 text-right font-semibold text-divoc-ink">{fmt.currency(invoice.balance)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                  <div className="border-b border-slate-100 px-4 py-3">
                    <p className="text-xs font-bold uppercase tracking-widest text-divoc-navy">Cobros CxC programados</p>
                  </div>
                  {summary.upcomingCollections.length === 0 ? (
                    <p className="px-4 py-6 text-center text-sm text-slate-500">Sin cobros CxC programados</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[42rem] text-sm">
                        <thead>
                          <tr className="bg-slate-50 text-xs uppercase tracking-wide text-content-secondary">
                            <th className="px-4 py-2 text-left">Folio</th>
                            <th className="px-4 py-2 text-left">Cliente</th>
                            <th className="px-4 py-2 text-left">Fecha</th>
                            <th className="px-4 py-2 text-right">Monto</th>
                            <th className="px-4 py-2 text-right">Acción</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50">
                          {summary.upcomingCollections.map(collection => (
                            <tr key={collection.serviceId}>
                              <td className="px-4 py-2.5 font-mono text-xs text-slate-500">{collection.folio}</td>
                              <td className="px-4 py-2.5 text-divoc-ink">{collection.client}</td>
                              <td className="px-4 py-2.5 text-slate-500">{fmt.date(collection.scheduledCollectionAt)}</td>
                              <td className="px-4 py-2.5 text-right font-semibold text-divoc-ink">{fmt.currency(collection.total)}</td>
                              <td className="px-4 py-2.5 text-right">
                                <button
                                  type="button"
                                  onClick={() => setPendingCollection({ id: collection.id, client: collection.client, total: collection.total })}
                                  disabled={collectingId === collection.id}
                                  className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-40"
                                >
                                  {collectingId === collection.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Marcar como cobrado'}
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </section>
            </main>

            <aside className="order-1 grid grid-cols-1 gap-4 self-start md:grid-cols-2 xl:order-2 xl:col-start-2 xl:row-start-1 xl:sticky xl:top-4 xl:block xl:max-h-[calc(100vh-2rem)] xl:space-y-4 xl:overflow-y-auto xl:pr-1">
              <DueDateWatch events={watchEvents} today={summary.operationalDate} />
              <AlertsPanel summary={summary} onChanged={load} />
            </aside>
          </div>
        </div>
      </div>

      {pendingCollection && (
        <ConfirmDialog
          title="Registrar el cobro del servicio"
          description={`Se registrará el cobro de ${fmt.currency(pendingCollection.total)} a ${pendingCollection.client}. El servicio saldrá de la lista de cobros pendientes y el registro no se revierte desde esta pantalla.`}
          confirmLabel="Registrar cobro"
          tone="default"
          busy={collectingId === pendingCollection.id}
          onCancel={() => setPendingCollection(null)}
          onConfirm={() => {
            const { id } = pendingCollection
            setPendingCollection(null)
            markCollected(id)
          }}
        />
      )}
    </>
  )
}
