import { useEffect, useRef, useState, useCallback, type ReactNode } from 'react'
import {
  Activity, AlertTriangle, Bell, CalendarClock, CalendarDays, CarFront, CheckCircle2,
  ChartNoAxesColumnIncreasing, ChevronDown, ChevronRight, CircleDollarSign, Clock, FileText, Info,
  ListTodo, Loader2, Plus, ReceiptText, RefreshCw, Users, WalletCards, X,
} from 'lucide-react'
import { DueDateCalendar, type DueDateEvent, type IsoDate } from '@divoc/ui'
import { Link, useNavigate } from 'react-router-dom'
import TopBar from '@/components/layout/TopBar'
import ClientLogo from '@/components/clients/ClientLogo'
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
import { canAccessOpsModule } from '@divoc/shared-types'

const CATEGORY_LABELS: Record<string, string> = {
  local: 'Local', local_el_paso: 'Local ELP', cruce: 'Cruce', cruce_express: 'Express',
  disposicion: 'Disposición', patrimonial: 'Patrimonial', especial_multidia: 'Multi-día',
}
const PAYMENT_CLASSES: Record<string, string> = {
  'CXC': 'bg-slate-100 text-slate-600',
  'PAGO DIRECTO': 'bg-emerald-50 text-emerald-700',
  'COBRAR': 'bg-amber-50 text-amber-700',
  'CORTESÍA': 'bg-purple-50 text-purple-700',
}
const INVOICE_TREATMENT: Record<TodayTripRow['invoiceTreatment'], { label: string; className: string }> = {
  unavailable: { label: 'No disponible', className: 'bg-slate-100 text-slate-600' },
  no_charge: { label: 'Sin cargo', className: 'bg-slate-100 text-slate-600' },
  pending: { label: 'Pendiente', className: 'bg-amber-100 text-amber-800' },
  partial: { label: 'Parcial', className: 'bg-blue-100 text-blue-800' },
  invoiced: { label: 'Facturado', className: 'bg-emerald-100 text-emerald-800' },
}

function CompactFolio({ folio, reservationId }: { folio: string; reservationId: string }) {
  const parts = folio.split('-')
  return (
    <Link
      to={`/reservaciones?open=${encodeURIComponent(reservationId)}`}
      className="inline-flex min-w-[4.25rem] flex-col rounded font-mono text-ops-caption font-semibold leading-[1.15] text-content-accent underline decoration-divoc-gold/60 underline-offset-2 transition hover:text-divoc-navy hover:decoration-divoc-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
      title={folio}
      aria-label={`Abrir tramo ${folio}`}
    >
      {parts.map((part, index) => (
        <span key={`${part}-${index}`} aria-hidden="true">{part}{index < parts.length - 1 ? '-' : ''}</span>
      ))}
    </Link>
  )
}

type KpiTone = 'neutral' | 'positive' | 'warning' | 'danger'

const KPI_TONES: Record<KpiTone, { icon: string; value: string; card: string }> = {
  neutral: { icon: 'bg-slate-100 text-slate-600', value: 'text-divoc-ink', card: 'border-slate-200 bg-white' },
  positive: { icon: 'bg-emerald-50 text-emerald-700', value: 'text-divoc-ink', card: 'border-slate-200 bg-white' },
  warning: { icon: 'bg-amber-50 text-amber-700', value: 'text-amber-800', card: 'border-slate-200 bg-white' },
  danger: { icon: 'bg-red-50 text-red-600', value: 'text-red-700', card: 'border-red-200 bg-red-50/20' },
}

function KpiTile({
  label,
  value,
  sublabel,
  icon: Icon,
  tone = 'neutral',
  compact = false,
  progress,
}: {
  label: string
  value: string | number
  sublabel?: string
  icon?: typeof Info
  tone?: KpiTone
  compact?: boolean
  progress?: number
}) {
  const styles = KPI_TONES[tone]
  return (
    <div className={`flex min-w-0 items-start rounded-xl border shadow-sm ${styles.card} ${compact ? 'gap-2.5 px-3 py-2.5' : 'min-h-[96px] gap-3 px-3.5 py-3'}`}>
      {Icon && (
        <span className={`mt-0.5 flex shrink-0 items-center justify-center rounded-lg ${styles.icon} ${compact ? 'h-9 w-9' : 'h-11 w-11'}`}>
          <Icon className={compact ? 'h-4 w-4' : 'h-5 w-5'} aria-hidden="true" />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="text-ops-caption font-semibold uppercase tracking-wide text-content-secondary">{label}</p>
        <p className={`mt-0.5 font-sans text-xl font-bold leading-none ${styles.value}`}>{value}</p>
        {sublabel && <p className="mt-1 truncate text-ops-caption text-content-secondary">{sublabel}</p>}
        {progress != null && (
          <div className="mt-2 flex items-center gap-2" aria-label={`${progress}% de cumplimiento`}>
            <span
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress}
              className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100"
            >
              <span className="block h-full rounded-full bg-divoc-gold transition-[width]" style={{ width: `${Math.max(0, Math.min(100, progress))}%` }} />
            </span>
            <span className="text-ops-caption font-semibold text-content-secondary">{progress}%</span>
          </div>
        )}
      </div>
    </div>
  )
}

function SectionHeading({ id, title, description, icon: Icon }: { id?: string; title: string; description: string; icon?: typeof Info }) {
  return (
    <div className="flex items-start gap-2.5">
      {Icon && <Icon className="mt-0.5 h-5 w-5 shrink-0 text-divoc-gold" aria-hidden="true" />}
      <div>
        <h2 id={id} className="text-[15px] font-bold leading-tight text-divoc-navy">{title}</h2>
        <p className="mt-0.5 text-ops-caption leading-tight text-content-secondary">{description}</p>
      </div>
    </div>
  )
}

function CompactListCard({
  title,
  icon: Icon,
  empty,
  emptyLabel,
  children,
}: {
  title: string
  icon: typeof Info
  empty: boolean
  emptyLabel: string
  children?: ReactNode
}) {
  return (
    <article className="min-h-28 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center gap-2 border-b border-slate-100 px-3 py-2.5">
        <Icon className="h-4 w-4 shrink-0 text-divoc-navy" aria-hidden="true" />
        <h3 className="truncate text-xs font-semibold text-divoc-navy">{title}</h3>
      </div>
      {empty ? (
        <div className="flex min-h-20 flex-col items-center justify-center px-3 py-3 text-center text-content-secondary">
          <ChartNoAxesColumnIncreasing className="h-5 w-5 text-slate-600" aria-hidden="true" />
          <p className="mt-1 text-ops-caption">{emptyLabel}</p>
        </div>
      ) : (
        <div className="max-h-32 divide-y divide-slate-100 overflow-y-auto px-3">{children}</div>
      )}
    </article>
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
    <div className="overflow-hidden border-t border-slate-100 bg-white">
      <div className="overflow-x-auto">
        {rows.length === 0 ? (
          <p className="flex min-h-[86px] items-center justify-center px-4 py-5 text-sm text-slate-500">Sin servicios para este filtro</p>
        ) : (
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 text-content-secondary uppercase tracking-wide">
                <th colSpan={2} scope="colgroup" className="px-2.5 py-2 text-left font-semibold whitespace-nowrap">Cliente</th>
                {['Folio', 'Hora', 'Tipo', 'Ruta', 'Chofer', 'Unidad', 'Asignación', 'Pax', 'Estatus', 'Tarifa', 'Pago', 'Factura', 'Comentarios'].map(h => (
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
                    <td className="w-20 py-2 pl-2.5 pr-1">
                      <ClientLogo name={r.client?.name ?? 'cliente'} logo={r.client?.logo} />
                    </td>
                    <td className="px-2.5 py-2 max-w-[9rem] truncate" title={r.client?.name}>{r.client?.name ?? '—'}</td>
                    <td className="w-[4.75rem] px-2.5 py-2 align-top">
                      <CompactFolio folio={r.folio} reservationId={r.id} />
                    </td>
                    <td className="px-2.5 py-2 font-mono text-divoc-ink whitespace-nowrap">{fmt.time(r.scheduledAt)}</td>
                    <td className="px-2.5 py-2 whitespace-nowrap">{r.category ? CATEGORY_LABELS[r.category] ?? r.category : '—'}</td>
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
                        {(canSubmit || rowFeedback?.error || rowFeedback?.warnings?.length) && <div className="col-span-2 pt-1">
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
                        </div>}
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
                      <span className={`rounded-full px-2 py-0.5 text-ops-caption font-medium whitespace-nowrap ${PAYMENT_CLASSES[r.payment] ?? 'bg-slate-100 text-slate-600'}`}>
                        {r.payment}
                      </span>
                    </td>
                    <td className="px-2.5 py-2">
                      <span className={`inline-flex rounded-full px-2 py-0.5 text-ops-caption font-medium whitespace-nowrap ${INVOICE_TREATMENT[r.invoiceTreatment].className}`}>
                        {INVOICE_TREATMENT[r.invoiceTreatment].label}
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
  const [expanded, setExpanded] = useState(false)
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
            <span className="flex items-center gap-2">
              <ListTodo className="h-5 w-5 text-divoc-gold" aria-hidden="true" />
              <span>
                <span id="operational-alerts-title" className="block text-[15px] font-bold leading-tight text-divoc-navy">Bandeja operativa</span>
                <span className="mt-0.5 block text-ops-caption text-content-secondary">Pendientes priorizados del equipo</span>
              </span>
            </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setAdding(current => !current)
              setExpanded(true)
            }}
            aria-label={adding ? 'Cerrar nueva alerta' : 'Agregar alerta operativa'}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-content-secondary transition hover:bg-slate-100 hover:text-content-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
          >
            {adding ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          </button>
          <button
            type="button"
            aria-controls="operational-alerts-details"
            aria-expanded={expanded}
            aria-label={expanded ? 'Contraer bandeja operativa' : 'Desplegar bandeja operativa'}
            title={expanded ? 'Contraer' : 'Desplegar'}
            onClick={() => setExpanded(current => !current)}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-content-secondary transition hover:bg-slate-100 hover:text-content-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
          >
            <ChevronDown className={`h-4 w-4 transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`} aria-hidden="true" />
          </button>
        </div>
      </div>
      <div className={`grid grid-cols-3 gap-2 p-3 ${expanded ? 'border-b border-slate-100' : ''}`}>
        <div className="flex items-center justify-center gap-2 rounded-lg bg-red-50 px-2 py-2">
          <AlertTriangle className="h-4 w-4 text-red-600" />
          <span><p className="text-base font-bold leading-none text-red-700">{urgentCount}</p><p className="mt-1 text-ops-caption font-semibold uppercase text-red-600">Críticas</p></span>
        </div>
        <div className="flex items-center justify-center gap-2 rounded-lg bg-amber-50 px-2 py-2">
          <ListTodo className="h-4 w-4 text-amber-700" />
          <span><p className="text-base font-bold leading-none text-amber-800">{openCount}</p><p className="mt-1 text-ops-caption font-semibold uppercase text-amber-700">Pendientes</p></span>
        </div>
        <div className="flex items-center justify-center gap-2 rounded-lg bg-blue-50 px-2 py-2">
          <Users className="h-4 w-4 text-blue-700" />
          <span><p className="text-base font-bold leading-none text-blue-800">{reservationRequestOpenCount}</p><p className="mt-1 text-ops-caption font-semibold uppercase text-blue-700">Solicitudes</p></span>
        </div>
      </div>
      {expanded && <div id="operational-alerts-details" className="max-h-64 space-y-2 overflow-y-auto p-3">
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
                  <span className="mt-0.5 block max-h-8 overflow-hidden text-ops-caption leading-4 text-content-secondary">{notification.message}</span>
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
      </div>}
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
  const [expanded, setExpanded] = useState(false)

  return (
    <section className="rounded-xl border border-slate-200 bg-white shadow-sm" aria-labelledby="due-date-watch-title">
      <div className="border-b border-slate-100 px-4 py-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p id="due-date-watch-title" className="text-[15px] font-bold leading-tight text-divoc-navy">Vencimientos</p>
            <p className="mt-0.5 text-ops-caption text-content-secondary">Facturas y cobros por atender</p>
          </div>
          <div className="flex items-center gap-1">
            <CalendarClock className="h-4 w-4 text-divoc-gold" aria-hidden="true" />
            <button
              type="button"
              aria-controls="due-date-watch-details"
              aria-expanded={expanded}
              aria-label={expanded ? 'Contraer vencimientos' : 'Desplegar vencimientos'}
              title={expanded ? 'Contraer' : 'Desplegar'}
              onClick={() => setExpanded(current => !current)}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-content-secondary transition hover:bg-slate-100 hover:text-content-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
            >
              <ChevronDown className={`h-4 w-4 transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
      <div className="p-3">
        <div className="grid grid-cols-2 gap-2">
          <div className="flex items-center gap-3 rounded-lg bg-red-50 px-3 py-2">
            <Clock className="h-5 w-5 shrink-0 text-red-600" />
            <span><p className="text-lg font-bold leading-none text-red-700">{overdue.length}</p><p className="mt-1 text-ops-caption font-semibold uppercase text-red-600">Vencidos</p></span>
          </div>
          <div className="flex items-center gap-3 rounded-lg bg-amber-50 px-3 py-2">
            <CalendarDays className="h-5 w-5 shrink-0 text-amber-700" />
            <span><p className="text-lg font-bold leading-none text-amber-800">{nextSevenDays.length}</p><p className="mt-1 text-ops-caption font-semibold uppercase text-amber-700">Próx. 7 días</p></span>
          </div>
        </div>
        {expanded && <div id="due-date-watch-details">{priorityEvents.length === 0 ? (
          <p className="py-4 text-center text-xs text-content-secondary">Sin vencimientos en el periodo visible.</p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100">
            {priorityEvents.map(event => (
              <li key={`${event.kind}-${event.id}`} className="flex items-center gap-2 py-2">
                <span className={`h-2 w-2 shrink-0 rounded-full ${event.overdue || event.date < today ? 'bg-red-500' : 'bg-amber-500'}`} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-medium text-divoc-ink">{event.label}</span>
                  <span className="text-ops-caption text-content-secondary">{fmt.date(`${event.date}T12:00:00`)}</span>
                </span>
                <span className="shrink-0 text-xs font-semibold text-divoc-ink">{fmt.currency(event.amount)}</span>
              </li>
            ))}
          </ul>
        )}
        <a href="#vencimientos" className="mt-2 block rounded-lg border border-slate-200 px-3 py-2 text-center text-xs font-semibold text-divoc-navy transition hover:border-divoc-gold hover:bg-divoc-gold/5">
          Ver calendario completo
        </a>
        </div>}
      </div>
    </section>
  )
}

export default function CentroControl() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const connectionState = useOpsConnectionState()
  const canManageAssignments = canManageOperationalAssignments(user)
  const canAccessBilling = canAccessOpsModule(user, '/facturacion')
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
      canAccessBilling ? api.invoices.list({ dueFrom: fromIso, dueTo: toIso, limit: 100 }) : Promise.resolve({ data: [] }),
      api.dashboardToday.collections(fromIso, toIso),
    ]).then(([invoices, { collections }]) => {
      const invoiceEvents: DueDateEvent[] = invoices.data
        .filter(inv => (inv.status === 'emitted' || inv.status === 'overdue') && inv.dueAt != null)
        .map(inv => ({
          id: inv.id,
          date: businessDateKey(inv.dueAt!),
          label: inv.client?.commercialName ?? inv.client?.name ?? inv.responsiblePassenger?.name ?? inv.recipientName ?? 'Cuenta personal',
          amount: (parseFloat(inv.amount) - parseFloat(inv.amountPaid)).toFixed(2),
          overdue: inv.isOverdue || inv.status === 'overdue',
          kind: 'invoice_due',
        }))
      const collectionEvents: DueDateEvent[] = collections.map(c => ({
        id: c.serviceId,
        date: businessDateKey(c.scheduledCollectionAt),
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
  }, [canAccessBilling])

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
    ['dashboard', 'reservations', 'clients', 'drivers', 'vehicles', 'patrimonial', 'invoices', 'notifications'],
    refreshControlData,
    { connectionState },
  )
  useEffect(() => {
    const interval = setInterval(refreshControlData, 60_000)
    return () => clearInterval(interval)
  }, [refreshControlData])

  if (loading) return (
    <>
      <TopBar title="Centro de Control Operativo" subtitle="Resumen operativo del día" compact />
      <Spinner className="mt-24" />
    </>
  )
  if (error || !summary) return (
    <>
      <TopBar title="Centro de Control Operativo" subtitle="Resumen operativo del día" compact />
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
  const completionRate = kpis.totalServices > 0 ? Math.round((kpis.completed / kpis.totalServices) * 100) : 0
  const watchEvents: DueDateEvent[] = [
    ...summary.pendingInvoices.map(invoice => ({
      id: invoice.id,
      date: businessDateKey(invoice.dueAt) as IsoDate,
      label: invoice.client,
      amount: invoice.balance,
      overdue: invoice.status === 'overdue' || businessDateKey(invoice.dueAt) < summary.operationalDate,
      kind: 'invoice_due' as const,
    })),
    ...summary.upcomingCollections.map(collection => ({
      id: collection.serviceId,
      date: businessDateKey(collection.scheduledCollectionAt) as IsoDate,
      label: collection.client,
      amount: collection.total,
      overdue: businessDateKey(collection.scheduledCollectionAt) < summary.operationalDate,
      kind: 'cxc_collection' as const,
    })),
  ]

  return (
    <>
      <TopBar title="Centro de Control Operativo" subtitle="Resumen operativo del día" compact>
        <div className="hidden items-center gap-3 text-xs text-content-secondary lg:flex">
          <span className="flex items-center gap-1.5 whitespace-nowrap"><CalendarDays className="h-4 w-4" /> {fmt.date(summary.generatedAt)}</span>
          <span className="flex items-center gap-1.5 whitespace-nowrap"><Clock className="h-4 w-4" /> {fmt.time(summary.generatedAt)}</span>
          <button
            type="button"
            aria-label="Actualizar Centro de Control"
            onClick={() => {
              void refreshControlData()
              if (dueDateRange) loadDueDateRange(dueDateRange.from, dueDateRange.to)
            }}
            className="rounded-lg p-1.5 text-content-secondary transition hover:bg-slate-100 hover:text-content-accent"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </TopBar>

      <div className="min-h-full bg-[#f5f8fc] p-3 md:p-4">
        <div className="mx-auto max-w-[1800px] space-y-3.5">
          <section className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6" aria-label="Estado de la operación">
            <KpiTile label="Activos" value={kpis.active} sublabel="Servicios en operación" icon={Activity} tone={kpis.active > 0 ? 'positive' : 'neutral'} />
            <KpiTile label="Sin asignar" value={todayUnassignedTrips.length} sublabel="Requieren chofer o unidad" icon={AlertTriangle} tone={todayUnassignedTrips.length > 0 ? 'danger' : 'positive'} />
            <KpiTile label="Unidades operando" value={kpis.unitsInService} sublabel="Flotilla ocupada ahora" icon={CarFront} />
            <KpiTile label="Pasajeros" value={kpis.passengers} sublabel="Programados para hoy" icon={Users} />
            <KpiTile label="Finalizados" value={`${kpis.completed}/${kpis.totalServices}`} sublabel="Cumplimiento del día" icon={CheckCircle2} tone={completionRate === 100 ? 'positive' : 'neutral'} progress={completionRate} />
            <KpiTile label="Incidencias" value={kpis.incidents} sublabel="Requieren seguimiento" icon={AlertTriangle} tone={kpis.incidents > 0 ? 'warning' : 'positive'} />
          </section>

          <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2" aria-label="Monitoreo y pendientes operativos">
            <DueDateWatch events={watchEvents} today={summary.operationalDate} />
            <AlertsPanel summary={summary} onChanged={load} />
          </div>

          <main className="min-w-0 space-y-3.5">
              <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm" aria-labelledby="today-operation-title">
                <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5">
                  <SectionHeading id="today-operation-title" title="Operación del día" description="Consulte cualquier jornada y atienda primero los servicios sin asignación." icon={CalendarDays} />
                  <AgendaDateNavigator
                    selectedDate={selectedDate}
                    onChange={changeSelectedDate}
                    compact
                  />
                </div>
                {selectedDayError ? (
                  <div className="border-t border-slate-100 p-3">
                    <InlineError message={`No se pudo consultar la operación del día: ${selectedDayError}`} onRetry={loadSelectedDay} />
                  </div>
                ) : selectedDayLoading ? (
                  <div className="flex min-h-36 items-center justify-center border-t border-slate-100 bg-white">
                    <div className="flex items-center gap-2 text-sm text-content-secondary">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Cargando operación…
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="overflow-x-auto border-t border-slate-100 px-2.5 py-2">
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
                              <span className={`rounded-full px-1.5 py-0.5 text-ops-caption ${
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
                    <div id="today-trip-panel" role="tabpanel">
                      {assignmentDataError && canManageAssignments && (
                        <InlineError
                          className="mx-3 mb-2"
                          message={`No se pudieron consultar choferes y unidades: ${assignmentDataError}`}
                          onRetry={loadAssignmentData}
                        />
                      )}
                      <TripTable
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

              <section id="vencimientos" className="scroll-mt-24 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm" aria-labelledby="due-date-calendar-title">
                <div className="px-3.5 py-2.5">
                  <SectionHeading id="due-date-calendar-title" title="Vencimientos y cobros programados" description="Monitoreo de compromisos financieros por fecha." icon={CalendarDays} />
                </div>
                {dueDateError && (
                  <InlineError
                    className="mx-3 mb-2"
                    message={`No se pudieron consultar los vencimientos del periodo: ${dueDateError}`}
                    onRetry={dueDateRange ? () => loadDueDateRange(dueDateRange.from, dueDateRange.to) : undefined}
                  />
                )}
                <DueDateCalendar events={dueDateEvents} onRangeChange={loadDueDateRange} compact />
              </section>

              <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm" aria-labelledby="financial-summary-title">
                <div className="px-3.5 py-2.5">
                  <SectionHeading id="financial-summary-title" title="Resumen financiero" description="Ingresos generados hoy y composición por esquema de cobro." icon={WalletCards} />
                </div>
                <div className="grid grid-cols-2 gap-2 border-t border-slate-100 p-2.5 lg:grid-cols-4">
                  <KpiTile compact label="Ingresos de hoy" value={fmt.currency(financial.totalRevenue)} sublabel={`${kpis.completed} servicios finalizados`} icon={CircleDollarSign} tone="positive" />
                  <KpiTile compact label="Cobro directo" value={fmt.currency(financial.directPaymentRevenue)} sublabel={`${kpis.directPaymentCount} servicios`} icon={CircleDollarSign} />
                  <KpiTile compact label="Cuentas por cobrar" value={fmt.currency(financial.cxcRevenue)} sublabel={`${kpis.cxcCount} servicios`} icon={CalendarClock} tone={financial.pendingCollectionCount > 0 ? 'warning' : 'neutral'} />
                  <KpiTile compact label="Cobros pendientes" value={financial.pendingCollectionCount} sublabel="Requieren conciliación" icon={AlertTriangle} tone={financial.pendingCollectionCount > 0 ? 'warning' : 'positive'} />
                </div>
                <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 px-3 py-2 text-ops-caption">
                  <span className="font-semibold text-divoc-navy">Esquemas de hoy</span>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">CxC&nbsp; {kpis.cxcCount}</span>
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700">Directo&nbsp; {kpis.directPaymentCount}</span>
                  <span className="rounded-full bg-blue-50 px-2 py-0.5 text-blue-700">Anticipo 50%&nbsp; {kpis.prepaid50Count}</span>
                  <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-indigo-700">Anticipo 100%&nbsp; {kpis.prepaid100Count}</span>
                  <span className="rounded-full bg-purple-50 px-2 py-0.5 text-purple-700">Cortesía&nbsp; {kpis.courtesyCount}</span>
                  <span className="ml-auto text-content-secondary">Promedio por viaje: <strong className="text-divoc-ink">{fmt.currency(financial.avgPerTrip)}</strong></span>
                </div>
              </section>

              <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm" aria-labelledby="revenue-analysis-title">
                <div className="px-3.5 py-2.5">
                  <SectionHeading id="revenue-analysis-title" title="Composición de ingresos" description="Lectura comparativa por servicio, unidad y cliente." icon={ChartNoAxesColumnIncreasing} />
                </div>
                <div className="grid grid-cols-1 gap-2 border-t border-slate-100 p-2.5 sm:grid-cols-2 lg:grid-cols-5">
                  <CompactListCard title="Por tipo de servicio" icon={ChartNoAxesColumnIncreasing} empty={categoryData.length === 0} emptyLabel="Sin ingresos hoy">
                    {categoryData.slice(0, 4).map(item => (
                      <div key={item.name} className="flex items-center justify-between gap-2 py-2 text-ops-caption">
                        <span className="truncate text-content-secondary">{item.name}</span>
                        <strong className="shrink-0 text-divoc-ink">{fmt.currency(item.value)}</strong>
                      </div>
                    ))}
                  </CompactListCard>
                  <CompactListCard title="Por vehículo" icon={CarFront} empty={vehicleData.length === 0} emptyLabel="Sin ingresos hoy">
                    {vehicleData.slice(0, 4).map(item => (
                      <div key={item.name} className="flex items-center justify-between gap-2 py-2 text-ops-caption">
                        <span className="truncate font-mono text-content-secondary">{item.name}</span>
                        <strong className="shrink-0 text-divoc-ink">{fmt.currency(item.value)}</strong>
                      </div>
                    ))}
                  </CompactListCard>
                  <CompactListCard title="Top clientes" icon={Users} empty={summary.topClients.length === 0} emptyLabel="Sin ingresos hoy">
                    {summary.topClients.slice(0, 4).map((client, index) => (
                      <div key={client.clientId} className="flex items-center gap-2 py-2 text-ops-caption">
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-ops-caption font-bold text-slate-500">{index + 1}</span>
                        <span className="min-w-0 flex-1 truncate text-content-secondary">{client.name}</span>
                        <strong className="shrink-0 text-divoc-ink">{fmt.currency(client.revenue)}</strong>
                      </div>
                    ))}
                  </CompactListCard>
                  <CompactListCard title="Cobros pendientes" icon={FileText} empty={summary.pendingInvoices.length === 0} emptyLabel="Sin facturas pendientes">
                    {summary.pendingInvoices.slice(0, 4).map(invoice => (
                      <div key={invoice.id} className="flex items-center justify-between gap-2 py-2 text-ops-caption">
                        <span className="min-w-0">
                          <span className="block truncate text-divoc-ink">{invoice.client}</span>
                          <span className="block text-ops-caption text-content-secondary">Vence {fmt.date(invoice.dueAt)}</span>
                        </span>
                        <strong className="shrink-0 text-red-700">{fmt.currency(invoice.balance)}</strong>
                      </div>
                    ))}
                  </CompactListCard>
                  <CompactListCard title="Cobros CxC programados" icon={ReceiptText} empty={summary.upcomingCollections.length === 0} emptyLabel="Sin cobros CxC programados">
                    {summary.upcomingCollections.slice(0, 4).map(collection => (
                      <button
                        key={collection.serviceId}
                        type="button"
                        aria-label={`Abrir cuenta de ${collection.client} por ${fmt.currency(collection.total)}`}
                        title="Ver cuenta y seguimiento"
                        onClick={() => collection.itineraryId ? navigate('/invoice?account=' + encodeURIComponent(collection.itineraryId)) : setPendingCollection({ id: collection.id, client: collection.client, total: collection.total })}
                        disabled={collectingId === collection.id}
                        className="flex w-full items-center gap-2 py-2 text-left text-ops-caption transition hover:text-content-accent disabled:opacity-40"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium text-divoc-ink">{collection.client}</span>
                          <span className="block truncate font-mono text-ops-caption text-content-secondary">{collection.folio}</span>
                        </span>
                        <strong className="shrink-0 text-divoc-ink">{fmt.currency(collection.total)}</strong>
                        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-divoc-gold" />
                      </button>
                    ))}
                  </CompactListCard>
                </div>
              </section>
          </main>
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
