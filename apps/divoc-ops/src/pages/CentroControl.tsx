import { useEffect, useState, useCallback } from 'react'
import {
  CalendarDays, Clock, RefreshCw, AlertTriangle, CheckCircle2, Info, Plus, Loader2, X,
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
import { api } from '@/lib/api'
import { fmt } from '@/lib/format'
import type {
  DriverSummary, OperationalAlert, Paginated, TodaySummary, TodayTripRow, VehicleSummary,
} from '@/types'
import { useNotifications } from '@/contexts/NotificationsContext'
import { useRealtimeRefresh } from '@divoc/realtime-client'
import { useOpsConnectionState } from '@/contexts/RealtimeContext'
import { NotificationCard } from '@/components/layout/NotificationCenter'
import {
  businessDayRange, canManageOperationalAssignments, operationalAssignmentState,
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

function KpiTile({ label, value, sublabel }: { label: string; value: string | number; sublabel?: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 shadow-sm">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-content-secondary">{label}</p>
      <p className="mt-1 text-xl font-bold text-divoc-ink font-display">{value}</p>
      {sublabel && <p className="mt-0.5 text-[11px] text-content-secondary">{sublabel}</p>}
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
                const missingDriver = r.driver && !drivers.some(driver => driver.id === r.driver?.id)
                const missingVehicle = r.vehicle && !vehicles.some(vehicle => vehicle.id === r.vehicle?.id)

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
                              {drivers.map(driver => (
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
                              {vehicles.map(vehicle => (
                                <option
                                  key={vehicle.id}
                                  value={vehicle.id}
                                  disabled={vehicle.status !== 'available'}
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
        <button onClick={() => onResolve(alert.id)} title="Resolver" className={`shrink-0 ${s.text} hover:opacity-60`}>
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  )
}

function AlertsPanel({ summary, onChanged }: { summary: TodaySummary; onChanged: () => void }) {
  const { notifications, reservationRequestOpenCount } = useNotifications()
  const reservationRequests = notifications.filter(notification => (
    notification.type === 'public_reservation_request' && notification.status !== 'resolved'
  ))
  const sharedAlerts = notifications.filter(notification => (
    notification.status !== 'resolved' && notification.type !== 'public_reservation_request'
  )).slice(0, 5)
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
    <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-100">
        <p className="text-xs font-bold uppercase tracking-widest text-divoc-navy">Alertas operativas</p>
        <button onClick={() => setAdding(a => !a)} className="text-content-secondary hover:text-content-accent">
          <Plus className="w-4 h-4" />
        </button>
      </div>
      <div className="p-3 space-y-2">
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
        {summary.alerts.manual.map(a => <AlertRow key={a.id} alert={a} onResolve={resolve} />)}
        {summary.alerts.auto.map(a => <AlertRow key={a.id} alert={a} />)}
        {reservationRequests.map(notification => (
          <NotificationCard key={notification.id} notification={notification} />
        ))}
        {sharedAlerts.length > 0 && (
          <>
            <p className="pt-2 text-[10px] font-bold uppercase tracking-widest text-content-secondary">
              Pendientes compartidos
            </p>
            {sharedAlerts.map(notification => (
              <NotificationCard key={notification.id} notification={notification} />
            ))}
          </>
        )}
      </div>
    </div>
  )
}

export default function CentroControl() {
  const { user } = useAuth()
  const connectionState = useOpsConnectionState()
  const canManageAssignments = canManageOperationalAssignments(user)
  const [summary, setSummary] = useState<TodaySummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [drivers, setDrivers] = useState<DriverSummary[]>([])
  const [vehicles, setVehicles] = useState<VehicleSummary[]>([])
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

  const loadAssignmentData = useCallback(async () => {
    if (!canManageAssignments) {
      setDrivers([])
      setVehicles([])
      setAssignmentDataError('')
      return
    }
    setAssignmentDataError('')
    try {
      const [allDrivers, allVehicles] = await Promise.all([
        loadEveryPage(page => api.drivers.list({ page, limit: 100 })),
        loadEveryPage(page => api.vehicles.list({ page, limit: 100 })),
      ])
      setDrivers(allDrivers)
      setVehicles(allVehicles)
    } catch (cause) {
      setAssignmentDataError((cause as Error).message)
    }
  }, [canManageAssignments])

  const refreshOperationalData = useCallback(async () => {
    await Promise.all([load(), loadAssignmentData()])
  }, [load, loadAssignmentData])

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
      await refreshOperationalData()
    } catch (cause) {
      setAssignmentFeedback(current => ({
        ...current,
        [row.id]: { error: (cause as Error).message },
      }))
    } finally {
      setAssigningId('')
    }
  }, [canManageAssignments, refreshOperationalData])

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
  useRealtimeRefresh(
    ['dashboard', 'reservations', 'drivers', 'vehicles', 'invoices', 'notifications'],
    refreshOperationalData,
    { connectionState },
  )
  useEffect(() => {
    const interval = setInterval(refreshOperationalData, 60_000)
    return () => clearInterval(interval)
  }, [refreshOperationalData])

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

  return (
    <>
      <TopBar title="Centro de Control Operativo" subtitle="Resumen operativo del día">
        <div className="flex items-center gap-3 text-xs text-content-secondary">
          <span className="flex items-center gap-1"><CalendarDays className="w-3.5 h-3.5" /> {fmt.date(summary.generatedAt)}</span>
          <span className="flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> {fmt.time(summary.generatedAt)}</span>
          <button onClick={load} className="text-content-secondary hover:text-content-accent"><RefreshCw className="w-3.5 h-3.5" /></button>
        </div>
      </TopBar>

      <div className="bg-slate-50 min-h-full p-5 space-y-4">

        {/* KPI strip */}
        <div className="grid grid-cols-2 md:grid-cols-5 xl:grid-cols-9 gap-2">
          <KpiTile label="Servicios totales" value={kpis.totalServices} />
          <KpiTile label="Fuera de horario" value={kpis.afterHours} />
          <KpiTile label="Matutinos" value={kpis.morning} />
          <KpiTile label="Vespertinos" value={kpis.afternoon} />
          <KpiTile label="Cruces" value={kpis.cruce} sublabel={`+${kpis.cruceExpress} express`} />
          <KpiTile label="Locales" value={kpis.local} sublabel={`+${kpis.localElPaso} ELP`} />
          <KpiTile label="Pasajeros" value={kpis.passengers} />
          <KpiTile label="Finalizados" value={kpis.completed} />
          <KpiTile label="Activos" value={kpis.active} />
        </div>

        {/* Tables + alerts/financial */}
        <div className="grid grid-cols-1 xl:grid-cols-[1fr_320px] gap-4">
          <div className="space-y-4 min-w-0">
            {assignmentDataError && canManageAssignments && (
              <InlineError
                message={`No se pudieron consultar choferes y unidades: ${assignmentDataError}`}
                onRetry={loadAssignmentData}
              />
            )}
            <TripTable
              title="Servicios fuera de horario (FdH)"
              rows={summary.afterHoursTrips}
              drivers={drivers}
              vehicles={vehicles}
              canManageAssignments={canManageAssignments}
              drafts={assignmentDrafts}
              assigningId={assigningId}
              feedback={assignmentFeedback}
              onDraftChange={changeAssignmentDraft}
              onAssign={assignTrip}
            />
            <TripTable
              title="Servicios matutinos"
              rows={summary.morningTrips}
              drivers={drivers}
              vehicles={vehicles}
              canManageAssignments={canManageAssignments}
              drafts={assignmentDrafts}
              assigningId={assigningId}
              feedback={assignmentFeedback}
              onDraftChange={changeAssignmentDraft}
              onAssign={assignTrip}
            />
            <TripTable
              title="Servicios vespertinos"
              rows={summary.afternoonTrips}
              drivers={drivers}
              vehicles={vehicles}
              canManageAssignments={canManageAssignments}
              drafts={assignmentDrafts}
              assigningId={assigningId}
              feedback={assignmentFeedback}
              onDraftChange={changeAssignmentDraft}
              onAssign={assignTrip}
            />
          </div>
          <div className="space-y-4">
            <AlertsPanel summary={summary} onChanged={load} />
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="mb-3 text-xs font-bold uppercase tracking-widest text-divoc-navy">Resumen financiero</p>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between"><span className="text-content-secondary">Total ingresos</span><span className="font-semibold text-divoc-ink">{fmt.currency(financial.totalRevenue)}</span></div>
                <div className="flex justify-between"><span className="text-content-secondary">Cobros directos</span><span className="font-semibold text-divoc-ink">{fmt.currency(financial.directPaymentRevenue)}</span></div>
                <div className="flex justify-between"><span className="text-content-secondary">CxC</span><span className="font-semibold text-divoc-ink">{fmt.currency(financial.cxcRevenue)}</span></div>
                <div className="flex justify-between"><span className="text-content-secondary">Anticipado 50%</span><span className="font-semibold text-divoc-ink">{fmt.currency(financial.prepaid50Revenue)}</span></div>
                <div className="flex justify-between"><span className="text-content-secondary">Anticipado 100%</span><span className="font-semibold text-divoc-ink">{fmt.currency(financial.prepaid100Revenue)}</span></div>
                <div className="flex justify-between"><span className="text-content-secondary">Cortesía</span><span className="font-semibold text-divoc-ink">{fmt.currency(financial.courtesyRevenue)}</span></div>
                <div className="flex justify-between"><span className="text-content-secondary">Cobro pendiente</span><span className="font-semibold text-amber-600">{financial.pendingCollectionCount}</span></div>
                <div className="flex justify-between border-t border-slate-100 pt-2"><span className="text-content-secondary">Prom. por viaje</span><span className="font-semibold text-divoc-ink">{fmt.currency(financial.avgPerTrip)}</span></div>
                <div className="flex justify-between"><span className="text-content-secondary">Prom. por pasajero</span><span className="font-semibold text-divoc-ink">{fmt.currency(financial.avgPerPassenger)}</span></div>
              </div>
            </div>
          </div>
        </div>

        {/* Charts + top clients */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="mb-3 text-xs font-bold uppercase tracking-widest text-divoc-navy">Ingresos por tipo de servicio</p>
            {categoryData.length > 0 ? (
              <ResponsiveContainer width="100%" height={180}>
                <PieChart>
                  <Pie data={categoryData} cx="50%" cy="50%" innerRadius={44} outerRadius={68} dataKey="value" paddingAngle={3}>
                    {categoryData.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                  </Pie>
                  <Legend iconType="circle" iconSize={7} formatter={v => <span style={{ color: '#94a3b8', fontSize: 11 }}>{v}</span>} />
                  <Tooltip formatter={v => fmt.currency(v as number)} contentStyle={{ borderRadius: 10, border: '1px solid #e2e8f0', fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            ) : <p className="py-10 text-center text-xs text-slate-500">Sin ingresos hoy</p>}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="mb-3 text-xs font-bold uppercase tracking-widest text-divoc-navy">Ingresos por vehículo</p>
            {vehicleData.length > 0 ? (
              <ResponsiveContainer width="100%" height={180}>
                <BarChart data={vehicleData} layout="vertical" margin={{ left: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                  <YAxis type="category" dataKey="name" tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false} width={70} />
                  <Tooltip formatter={v => fmt.currency(v as number)} contentStyle={{ borderRadius: 10, border: '1px solid #e2e8f0', fontSize: 12 }} />
                  <Bar dataKey="value" fill="#C9A961" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : <p className="py-10 text-center text-xs text-slate-500">Sin ingresos hoy</p>}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="mb-3 text-xs font-bold uppercase tracking-widest text-divoc-navy">Top clientes por ingresos</p>
            {summary.topClients.length > 0 ? (
              <div className="space-y-2">
                {summary.topClients.map(c => (
                  <div key={c.clientId} className="flex items-center justify-between text-sm">
                    <span className="truncate text-divoc-ink">{c.name}</span>
                    <span className="font-semibold text-divoc-ink whitespace-nowrap ml-2">{fmt.currency(c.revenue)}</span>
                  </div>
                ))}
              </div>
            ) : <p className="py-10 text-center text-xs text-slate-500">Sin ingresos hoy</p>}
          </div>
        </div>

        {/* Calendario de vencimientos de factura (CxC) */}
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-widest text-divoc-navy">Calendario de vencimientos</p>
          {dueDateError && (
            <InlineError
              className="mb-2"
              message={`No se pudieron consultar los vencimientos del periodo: ${dueDateError}`}
              onRetry={dueDateRange ? () => loadDueDateRange(dueDateRange.from, dueDateRange.to) : undefined}
            />
          )}
          <DueDateCalendar events={dueDateEvents} onRangeChange={loadDueDateRange} />
        </div>

        {/* Cobros pendientes */}
        <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-100">
            <p className="text-xs font-bold uppercase tracking-widest text-divoc-navy">Cobros pendientes</p>
          </div>
          {summary.pendingInvoices.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-slate-500">Sin facturas pendientes</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 text-xs text-content-secondary uppercase tracking-wide">
                  <th className="px-4 py-2 text-left">Cliente</th>
                  <th className="px-4 py-2 text-left">Vence</th>
                  <th className="px-4 py-2 text-right">Monto</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {summary.pendingInvoices.map(inv => (
                  <tr key={inv.id}>
                    <td className="px-4 py-2.5 text-divoc-ink">{inv.client}</td>
                    <td className="px-4 py-2.5 text-slate-500">{fmt.date(inv.dueAt)}</td>
                    <td className="px-4 py-2.5 text-right font-semibold text-divoc-ink">{fmt.currency(inv.balance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Cobros CxC programados */}
        <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-100">
            <p className="text-xs font-bold uppercase tracking-widest text-divoc-navy">Cobros CxC programados</p>
          </div>
          {summary.upcomingCollections.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-slate-500">Sin cobros CxC programados</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 text-xs text-content-secondary uppercase tracking-wide">
                  <th className="px-4 py-2 text-left">Folio</th>
                  <th className="px-4 py-2 text-left">Cliente</th>
                  <th className="px-4 py-2 text-left">Fecha programada</th>
                  <th className="px-4 py-2 text-right">Monto</th>
                  <th className="px-4 py-2 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {summary.upcomingCollections.map(c => (
                  <tr key={c.serviceId}>
                    <td className="px-4 py-2.5 font-mono text-xs text-slate-500">{c.folio}</td>
                    <td className="px-4 py-2.5 text-divoc-ink">{c.client}</td>
                    <td className="px-4 py-2.5 text-slate-500">{fmt.date(c.scheduledCollectionAt)}</td>
                    <td className="px-4 py-2.5 text-right font-semibold text-divoc-ink">{fmt.currency(c.total)}</td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        onClick={() => setPendingCollection({ id: c.id, client: c.client, total: c.total })}
                        disabled={collectingId === c.id}
                        className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:opacity-90 transition disabled:opacity-40">
                        {collectingId === c.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Marcar como cobrado'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Footer summary */}
        <div className="grid grid-cols-2 md:grid-cols-9 gap-2">
          <KpiTile label="Finalizados" value={kpis.completed} />
          <KpiTile label="Activos" value={kpis.active} />
          <KpiTile label="Unidades operando" value={kpis.unitsInService} />
          <KpiTile label="Cobro directo" value={kpis.directPaymentCount} />
          <KpiTile label="CxC" value={kpis.cxcCount} />
          <KpiTile label="Anticipado 50%" value={kpis.prepaid50Count} />
          <KpiTile label="Anticipado 100%" value={kpis.prepaid100Count} />
          <KpiTile label="Cortesía" value={kpis.courtesyCount} />
          <KpiTile label="Incidencias" value={kpis.incidents} />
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
