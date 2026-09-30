import ServiceSchedulePanel from '@/components/reservations/ServiceSchedulePanel'
import ForaneoPricingPanel from '@/components/reservations/ForaneoPricingPanel'
import { DirectCollectionModeSelector } from '@/components/ui/DirectCollectionModeSelector'
import { Fragment, useEffect, useMemo, useRef, useState, useCallback, useId } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Plus, RefreshCw, X, Loader2, UserCheck, Play, Flag, Ban, AlertCircle, Link2, Copy, Clock, Pencil, Save, ChevronDown, ChevronLeft, ChevronRight, CalendarDays, MapPin, Car, Mail, Calculator, ShieldCheck } from 'lucide-react'
import TopBar from '@/components/layout/TopBar'
import StatusBadge, { RESERVATION_STATUS_LABELS } from '@/components/ui/StatusBadge'
import Spinner from '@/components/ui/Spinner'
import Drawer from '@/components/ui/Drawer'
import Modal from '@/components/ui/Modal'
import DirectPaymentMethodEditor from '@/components/ui/DirectPaymentMethodEditor'
import ExportButtons from '@/components/ui/ExportButtons'
import MergeWizard, { type MergeCandidate } from '@/components/reservations/MergeWizard'
import { ActionButton, LocationAutocomplete, PdfButton } from '@divoc/ui'
import {
  DISPOSITION_HOURS_OPTIONS,
  DIRECT_PAYMENT_METHODS,
  FISCAL_TREATMENT_LABELS,
  PAYMENT_REQUEST_STATUS_LABELS,
  PAYMENT_TYPES,
  BOOKABLE_TRIP_CATEGORIES,
  RATE_VEHICLE_CLASSES,
  RATE_VEHICLE_CLASS_LABELS,
  TRIP_CATEGORY_LABELS,
  PAYMENT_METHODS, PAYMENT_METHOD_LABELS, PAYMENT_TYPE_LABELS,
  businessDateKey, businessDayRange, businessTimeValue, classifyServicePeriod,
  AVERAGE_SERVICE_DURATION_MIN,
  canManageOperationalAssignments,
  isPrepaidPaymentType,
  inferGeographicTripCategory,
  updateReservationSchema,
  quoteDiscountSchema,
  type QuoteDiscount,
  type LocationCountryCode,
  type PaymentType,
  type RateVehicleClass,
  type PaymentMethod,
  type PaymentRequestView,
  type FiscalTreatment,
  type UpdateQuotePricingPayload,
  type UpdateReservationPayload,
} from '@divoc/shared-types'
import { useRealtimeRefresh } from '@divoc/realtime-client'
import { useOpsConnectionState } from '@/contexts/RealtimeContext'
import { api } from '@/lib/api'
import { fmt } from '@/lib/format'
import { waitingTransitionPresentation } from '@/lib/reservation-event-presentation'
import {
  BACKWARD_OPERATIONAL_STATUS,
  canReassignOperationalStatus,
  OPERATIONAL_FORWARD_TRANSITIONS,
  OPERATIONAL_STATUS_CLASSES,
  OPERATIONAL_STATUS_LABELS,
} from '@/lib/operational'
import type {
  ReservationSummary,
  ReservationDetail,
  ReservationEvent,
  DriverSummary,
  VehicleSummary,
  ClientSummary,
  Paginated,
  OperationalStatus,
  WaitingTimeSessionType,
  ItineraryView,
  PassengerBillingAllocationView,
  PatrimonialRecord,
  RateGroupSummary,
} from '@/types'
import { useNotifications } from '@/contexts/NotificationsContext'
import { NotificationCard } from '@/components/layout/NotificationCenter'
import Pagination from '@/components/ui/Pagination'
import { useAuth } from '@/contexts/AuthContext'
import { canAccessOpsModule } from '@divoc/shared-types'

function formatWaitingElapsed(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000))
  const m = Math.floor(totalSeconds / 60)
  const s = totalSeconds % 60
  return `${m}m ${String(s).padStart(2, '0')}s`
}

// Live "espera en vivo" indicator — distinct from the static "espera cotizada"
// (waitingHours) badge, which is a pre-set quoted allowance, not a running clock.
function WaitingTimeBadge({ sessionType, sessionStartedAt, marksCount }: {
  sessionType: WaitingTimeSessionType | null
  sessionStartedAt: string | null
  marksCount: number
}) {
  const [elapsedMs, setElapsedMs] = useState(0)

  useEffect(() => {
    if (!sessionStartedAt) { setElapsedMs(0); return }
    const start = new Date(sessionStartedAt).getTime()
    const tick = () => setElapsedMs(Date.now() - start)
    tick()
    const intervalId = setInterval(tick, 1000)
    return () => clearInterval(intervalId)
  }, [sessionStartedAt])

  if (!sessionType) return null
  const label = sessionType === 'pre_transit' ? 'Retraso previo al inicio' : 'Espera en vivo'

  return (
    <span className="mt-1 flex w-fit items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
      <Clock className="h-3 w-3" />
      {label}: {formatWaitingElapsed(elapsedMs)}
      {marksCount > 0 ? ` · ${marksCount} marca${marksCount !== 1 ? 's' : ''}` : ''}
    </span>
  )
}

const STATUSES = ['manual_completed','pending','confirmed','assigned','in_progress','completed','cancelled','no_show','merged']

// Labels come from StatusBadge so filter options never drift from the badges.
const STATUS_LABELS = RESERVATION_STATUS_LABELS

const PAYMENT_TYPE_CLASSES: Record<PaymentType, string> = {
  cxc: 'bg-slate-100 text-slate-600',
  direct: 'bg-emerald-50 text-emerald-700',
  courtesy: 'bg-purple-50 text-purple-700',
  prepaid_50: 'bg-amber-50 text-amber-800',
  prepaid_100: 'bg-amber-100 text-amber-900',
}

const OPERATIONAL_EVENT_LABELS: Record<string, string> = {
  service_manually_regularized: 'Realizado – regularización manual',
  historical_registered: 'Servicio extemporáneo registrado',
  service_created: 'Servicio creado',
  driver_assigned: 'Chofer asignado',
  driver_reassigned: 'Chofer reasignado',
  vehicle_assigned: 'Unidad asignada',
  vehicle_reassigned: 'Unidad reasignada',
  scheduled_at_changed: 'Horario programado modificado',
  actual_service_at_changed: 'Horario real modificado',
  destination_changed: 'Destino modificado',
  operational_status_changed: 'Estado operativo actualizado',
  service_cancelled: 'Servicio cancelado',
  service_no_show: 'Pasajero no se presentó',
  financial_closed: 'Cierre financiero registrado',
  advance_payment_recorded: 'Pago anticipado registrado',
  advance_requirement_overridden: 'Excepción de anticipo autorizada',
  waiting_time_registered: 'Tiempo de espera registrado',
  driver_trip_confirmed: 'Viaje confirmado por el chofer',
  authorized_amount_set: 'Monto autorizado',
  direct_payment_method_set: 'Forma de pago definida',
}

// ---------- Passenger Link ----------

function PassengerLinkSection({ token }: { token: string }) {
  const [copied, setCopied] = useState(false)
  const baseUrl = window.location.hostname === 'localhost'
    ? 'http://localhost:5177'
    : 'https://pasajero.cdivoc.com'
  const url = `${baseUrl}/viaje/${token}`

  function copy() {
    navigator.clipboard.writeText(url).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    })
  }

  return (
    <div className="mb-4 rounded-xl border border-divoc-gold/30 bg-amber-50 p-3">
      <div className="flex items-center gap-2 mb-1.5">
        <Link2 className="w-3.5 h-3.5 text-divoc-gold" />
        <span className="text-xs font-semibold text-amber-700 uppercase tracking-wide">Enlace del pasajero</span>
      </div>
      <div className="flex items-center gap-2">
        <p className="flex-1 font-mono text-xs text-slate-500 truncate">{url}</p>
        <button onClick={copy}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-divoc-gold text-divoc-navy text-xs font-semibold hover:opacity-90 transition whitespace-nowrap">
          <Copy className="w-3 h-3" />
          {copied ? '¡Copiado!' : 'Copiar enlace'}
        </button>
      </div>
    </div>
  )
}

// ---------- Tramos tab ----------

function BillingStateBadge({ label, tone = 'neutral' }: {
  label: string
  tone?: 'neutral' | 'warning' | 'success' | 'info'
}) {
  const classes = {
    neutral: 'bg-slate-100 text-slate-600',
    warning: 'bg-amber-50 text-amber-700',
    success: 'bg-emerald-50 text-emerald-700',
    info: 'bg-blue-50 text-blue-700',
  }[tone]
  return <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${classes}`}>{label}</span>
}

function FinancialProgressSummary({ itinerary }: { itinerary: ItineraryView }) {
  const closed = itinerary.segments.filter(segment => segment.isClosed)
  const charges = itinerary.billingAllocations
  const money = (field: 'total' | 'notePending' | 'invoicePending') =>
    charges.reduce((sum, row) => sum + Number(row[field]), 0)
  const closedTotal = money('total')
  const notePending = money('notePending')
  const invoicePending = money('invoicePending')
  const documented = closedTotal - notePending
  const invoiced = closedTotal - invoicePending
  const paid = closed.reduce((sum, segment) => sum + (segment.service?.paidAt ? Number(segment.service.total) : 0), 0)

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 px-5 py-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-content-secondary">Avance financiero</p>
        <h3 className="mt-1 text-lg font-bold text-divoc-ink">Cierre y documentos por tramo</h3>
        <p className="mt-1 text-sm text-slate-500">Cada importe avanza de forma independiente: cerrar no significa documentar, facturar ni cobrar.</p>
      </div>
      <div className="grid grid-cols-2 gap-px bg-slate-100 md:grid-cols-5">
        {[
          ['Cierres', `${closed.length}/${itinerary.segmentCount}`, `${closed.length} tramo${closed.length === 1 ? '' : 's'} con cierre`],
          ['Importe cerrado', fmt.currencyDecimal(closedTotal), 'Base disponible para documentos'],
          ['En Notas', fmt.currencyDecimal(documented), notePending > 0.005 ? `${fmt.currencyDecimal(notePending)} pendiente` : 'Sin saldo pendiente'],
          ['Facturado', fmt.currencyDecimal(invoiced), invoicePending > 0.005 ? `${fmt.currencyDecimal(invoicePending)} pendiente` : 'Sin saldo pendiente'],
          ['Tramos liquidados', fmt.currencyDecimal(paid), paid + 0.005 >= closedTotal && closedTotal > 0 ? 'Todo liquidado' : 'Abonos parciales visibles en Facturación'],
        ].map(([label, value, meta]) => (
          <div key={label} className="bg-white px-4 py-4">
            <p className="text-xs font-medium text-slate-500">{label}</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-divoc-ink">{value}</p>
            <p className="mt-1 text-[11px] text-slate-400">{meta}</p>
          </div>
        ))}
      </div>
    </section>
  )
}

function PassengerBillingPanel({ itinerary, busy, setBusy, setError, onChanged, onGoToBilling }: {
  itinerary: ItineraryView
  busy: boolean
  setBusy: (value: boolean) => void
  setError: (value: string) => void
  onChanged: () => Promise<void>
  onGoToBilling?: () => void
}) {
  const allocations = itinerary.billingAllocations ?? []
  const [billingScope, setBillingScope] = useState<'segment' | 'passenger'>('segment')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [selectedSegments, setSelectedSegments] = useState<Set<string>>(new Set())
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [recipients, setRecipients] = useState<Record<string, 'client' | 'passenger'>>({})

  useEffect(() => {
    setDrafts(Object.fromEntries(allocations.map(row => [row.id, row.total])))
  }, [allocations])

  const byPassenger = useMemo(() => {
    const groups = new Map<string, PassengerBillingAllocationView[]>()
    allocations.forEach(row => groups.set(row.subjectKey, [...(groups.get(row.subjectKey) ?? []), row]))
    return [...groups.entries()]
  }, [allocations])
  const byService = useMemo(() => {
    const groups = new Map<string, PassengerBillingAllocationView[]>()
    allocations.forEach(row => groups.set(row.serviceId, [...(groups.get(row.serviceId) ?? []), row]))
    return groups
  }, [allocations])
  const segmentGroups = useMemo(() => [...byService.entries()].map(([serviceId, rows]) => {
    const total = rows.reduce((sum, row) => sum + Number(row.total), 0)
    const notePending = rows.reduce((sum, row) => sum + Number(row.notePending), 0)
    const invoicePending = rows.reduce((sum, row) => sum + Number(row.invoicePending), 0)
    return {
      serviceId,
      rows,
      first: rows[0]!,
      total,
      notePending,
      invoicePending,
      noteEligible: Math.abs(total) >= 0.005 && rows.every(row => Math.abs(Number(row.notePending) - Number(row.total)) < 0.005),
      invoiceEligible: Math.abs(total) >= 0.005 && rows.every(row => Math.abs(Number(row.invoicePending) - Number(row.total)) < 0.005),
    }
  }), [byService])

  async function saveService(serviceId: string) {
    const rows = byService.get(serviceId) ?? []
    const reason = window.prompt('Motivo del ajuste de distribución:')?.trim()
    if (!reason || reason.length < 3) return
    setBusy(true); setError('')
    try {
      await api.reservations.updatePassengerAllocations(serviceId, rows.map(row => ({
        allocationId: row.id,
        total: Number(drafts[row.id] ?? row.total),
      })), reason)
      await onChanged()
    } catch (error) {
      setError((error as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function issueForPassenger(subjectKey: string, rows: PassengerBillingAllocationView[]) {
    const chosen = rows.filter(row => selected.has(row.id) && Math.abs(Number(row.notePending)) >= 0.005)
    if (chosen.length === 0) return
    const mode = recipients[subjectKey] ?? (itinerary.customer.clientId ? 'client' : 'passenger')
    const recipientId = mode === 'client' ? itinerary.customer.clientId : rows[0]?.passengerId
    if (!recipientId) {
      setError(mode === 'passenger' ? 'Vincule este pasajero al padrón antes de emitir a su nombre.' : 'El servicio no tiene empresa receptora.')
      return
    }
    const total = chosen.reduce((sum, row) => sum + Number(row.notePending), 0)
    if (!window.confirm(`¿Emitir Nota para ${rows[0]?.passengerName} por ${fmt.currency(total)}?`)) return
    setBusy(true); setError('')
    try {
      await api.reservations.issueNote(itinerary.id, {
        billingScope: 'passenger',
        allocationIds: chosen.map(row => row.id),
        recipient: { type: mode, id: recipientId },
      })
      setSelected(previous => {
        const next = new Set(previous)
        chosen.forEach(row => next.delete(row.id))
        return next
      })
      await onChanged()
    } catch (error) {
      setError((error as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function issueForSegments() {
    if (!itinerary.customer.clientId) {
      setError('El tramo completo requiere una empresa receptora vinculada al Servicio.')
      return
    }
    const chosen = segmentGroups.filter(group => selectedSegments.has(group.serviceId) && group.noteEligible)
    if (chosen.length === 0) return
    const total = chosen.reduce((sum, group) => sum + group.notePending, 0)
    if (!window.confirm(`¿Emitir una Nota de tramo completo por ${fmt.currency(total)} a ${itinerary.customer.company ?? itinerary.customer.name ?? 'la empresa'}?`)) return
    setBusy(true); setError('')
    try {
      await api.reservations.issueNote(itinerary.id, {
        billingScope: 'segment',
        serviceIds: chosen.map(group => group.serviceId),
        recipient: { type: 'client', id: itinerary.customer.clientId },
      })
      setSelectedSegments(new Set())
      await onChanged()
    } catch (error) {
      setError((error as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function cancelNote(noteId: string) {
    const reason = window.prompt('Motivo de cancelación de la Nota:')?.trim()
    if (!reason || reason.length < 3) return
    setBusy(true); setError('')
    try {
      await api.reservations.cancelNote(noteId, reason)
      await onChanged()
    } catch (error) {
      setError((error as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (allocations.length === 0) return (
    <div className="rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500">
      Los cargos por pasajero aparecerán en cuanto se cierre financieramente el primer tramo ejecutado.
    </div>
  )

  return (
    <section id="passenger-billing" className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm scroll-mt-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold text-divoc-ink">Forma de cobro y documentación</h3>
          <p className="text-xs text-content-secondary">El cierre no cambia: elija si el documento cubrirá el tramo completo o participaciones individuales.</p>
        </div>
        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
          {(['segment', 'passenger'] as const).map(scope => (
            <button key={scope} type="button" onClick={() => { setBillingScope(scope); setSelected(new Set()); setSelectedSegments(new Set()) }}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${billingScope === scope ? 'bg-white text-divoc-ink shadow-sm' : 'text-slate-500'}`}>
              {scope === 'segment' ? 'Tramo completo' : 'Por pasajero'}
            </button>
          ))}
        </div>
      </div>
      {billingScope === 'segment' ? (
        <div className="overflow-hidden rounded-xl border border-slate-200">
          <div className="flex flex-wrap items-center gap-3 bg-slate-50 px-4 py-3">
            <div className="mr-auto">
              <p className="text-sm font-semibold text-divoc-ink">Cuenta consolidada de la empresa</p>
              <p className="text-xs text-slate-500">Puede agrupar varios tramos completos de este Servicio.</p>
            </div>
            <button type="button" disabled={busy || selectedSegments.size === 0 || !itinerary.customer.clientId}
              onClick={() => void issueForSegments()}
              className="rounded-lg bg-cyan-700 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40">
              Emitir Nota ({selectedSegments.size})
            </button>
            {onGoToBilling && <button type="button" onClick={onGoToBilling}
              className="rounded-lg border border-divoc-gold/50 bg-white px-3 py-1.5 text-xs font-semibold text-divoc-navy">
              Crear factura
            </button>}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-sm">
              <thead><tr className="border-t border-slate-200 text-left text-xs uppercase text-content-secondary">
                <th className="px-3 py-2">Incluir Nota</th><th className="px-3 py-2">Tramo</th><th className="px-3 py-2">Fecha</th>
                <th className="px-3 py-2 text-right">Total</th><th className="px-3 py-2">Nota</th><th className="px-3 py-2">Factura</th>
              </tr></thead>
              <tbody>{segmentGroups.map(group => {
                const noteState = group.noteEligible ? 'Disponible' : Math.abs(group.notePending) < 0.005 ? 'Cubierta' : 'Cobertura parcial'
                const invoiceState = group.invoiceEligible ? 'Disponible' : Math.abs(group.invoicePending) < 0.005 ? 'Facturado' : 'Cobertura parcial'
                return <tr key={group.serviceId} className="border-t border-slate-100">
                  <td className="px-3 py-3"><input type="checkbox" checked={selectedSegments.has(group.serviceId)} disabled={!group.noteEligible}
                    onChange={() => setSelectedSegments(current => { const next = new Set(current); next.has(group.serviceId) ? next.delete(group.serviceId) : next.add(group.serviceId); return next })} /></td>
                  <td className="px-3 py-3 font-mono text-xs">T{group.first.sequence} · {group.first.reservationFolio}<span className="ml-2 font-sans text-slate-400">{group.rows.length} pax</span></td>
                  <td className="px-3 py-3 text-xs text-slate-500">{fmt.date(group.first.scheduledAt)}</td>
                  <td className="px-3 py-3 text-right font-semibold">{fmt.currency(group.total)}</td>
                  <td className="px-3 py-3"><BillingStateBadge label={noteState} tone={group.noteEligible ? 'warning' : noteState === 'Cubierta' ? 'success' : 'neutral'} /></td>
                  <td className="px-3 py-3"><BillingStateBadge label={invoiceState} tone={group.invoiceEligible ? 'warning' : invoiceState === 'Facturado' ? 'success' : 'neutral'} /></td>
                </tr>
              })}</tbody>
            </table>
          </div>
          {segmentGroups.some(group => !group.noteEligible && Math.abs(group.notePending) >= 0.005) && (
            <p className="border-t border-amber-100 bg-amber-50 px-4 py-3 text-xs text-amber-700">Un tramo con cobertura parcial no puede consolidarse; cancele los documentos parciales antes de emitirlo como tramo completo.</p>
          )}
        </div>
      ) : byPassenger.map(([subjectKey, rows]) => {
        const passengerId = rows[0]?.passengerId
        const selectedCount = rows.filter(row => selected.has(row.id) && Math.abs(Number(row.notePending)) >= 0.005).length
        return (
          <div key={subjectKey} className="overflow-hidden rounded-xl border border-slate-200">
            <div className="flex flex-wrap items-center gap-3 bg-slate-50 px-4 py-3">
              <p className="mr-auto text-sm font-semibold text-divoc-ink">{rows[0]?.passengerName}</p>
              <select value={recipients[subjectKey] ?? (itinerary.customer.clientId ? 'client' : 'passenger')}
                onChange={event => setRecipients(current => ({ ...current, [subjectKey]: event.target.value as 'client' | 'passenger' }))}
                className="rounded-lg border border-line-control bg-white px-2 py-1.5 text-xs">
                {itinerary.customer.clientId && <option value="client">Receptor: empresa</option>}
                <option value="passenger" disabled={!passengerId}>Receptor: pasajero</option>
              </select>
              <button type="button" disabled={busy || selectedCount === 0} onClick={() => void issueForPassenger(subjectKey, rows)}
                className="rounded-lg bg-cyan-700 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40">
                Emitir Nota ({selectedCount})
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-sm">
                <thead><tr className="border-t border-slate-200 text-left text-xs uppercase text-content-secondary">
                  <th className="px-3 py-2">Incluir</th><th className="px-3 py-2">Tramo</th><th className="px-3 py-2">Fecha</th>
                  <th className="px-3 py-2 text-right">Asignado</th><th className="px-3 py-2 text-right">Pendiente Nota</th><th className="px-3 py-2 text-right">Pendiente factura</th><th className="px-3 py-2"></th>
                </tr></thead>
                <tbody>{rows.map(row => {
                  const siblings = byService.get(row.serviceId) ?? []
                  return (
                    <tr key={row.id} className="border-t border-slate-100">
                      <td className="px-3 py-2"><input type="checkbox" checked={selected.has(row.id)} disabled={Math.abs(Number(row.notePending)) < 0.005}
                        onChange={() => setSelected(current => { const next = new Set(current); next.has(row.id) ? next.delete(row.id) : next.add(row.id); return next })} /></td>
                      <td className="px-3 py-2 font-mono text-xs">T{row.sequence} · {row.reservationFolio}</td>
                      <td className="px-3 py-2 text-xs text-slate-500">{fmt.date(row.scheduledAt)}</td>
                      <td className="px-3 py-2 text-right"><input type="number" min="0" step="0.01" value={drafts[row.id] ?? row.total}
                        onChange={event => setDrafts(current => ({ ...current, [row.id]: event.target.value }))}
                        className="w-28 rounded-lg border border-line-control px-2 py-1 text-right" /></td>
                      <td className="px-3 py-2 text-right">{fmt.currencyDecimal(row.notePending)}</td>
                      <td className="px-3 py-2 text-right">{fmt.currencyDecimal(row.invoicePending)}</td>
                      <td className="px-3 py-2 text-right"><button type="button" disabled={busy} onClick={() => void saveService(row.serviceId)}
                        className="text-xs font-semibold text-divoc-navy underline disabled:opacity-40">Guardar tramo ({siblings.length} pax)</button></td>
                    </tr>
                  )
                })}</tbody>
              </table>
            </div>
          </div>
        )
      })}
      {(itinerary.notes ?? []).length > 0 && (
        <div>
          <p className="mb-2 text-xs font-semibold uppercase text-content-secondary">Historial de Notas</p>
          <div className="space-y-2">{itinerary.notes.map(note => (
            <div key={note.id} className="flex flex-wrap items-center gap-3 rounded-lg bg-slate-50 px-3 py-2 text-sm">
              <span className="font-mono text-xs">{note.folio}</span>
              <BillingStateBadge label={note.billingScope === 'segment' ? 'Tramo completo' : 'Por pasajero'} tone="info" />
              <span>{note.passengerName ?? itinerary.customer.company ?? itinerary.customer.name ?? 'Empresa'}</span>
              <span className="font-semibold">{fmt.currencyDecimal(note.total)}</span><span className="text-xs text-slate-500">{note.status === 'issued' ? 'Emitida' : 'Cancelada'}</span>
              <button type="button" onClick={() => api.exports.serviceNote(note.id, 'pdf')} className="ml-auto text-xs font-semibold underline">PDF</button>
              {note.status === 'issued' && <button type="button" disabled={busy} onClick={() => void cancelNote(note.id)} className="text-xs font-semibold text-red-600">Cancelar</button>}
            </div>
          ))}</div>
        </div>
      )}
    </section>
  )
}

function localDateTimeInput(date = new Date()): string {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

type QuotePricingDraft = {
  servicePercent: string
  tolls: string
  floorFee: string
  pets: string
  additionalPurchases: string
  waitingTime: string
  vatPercent: string
}

const EMPTY_QUOTE_PRICING: QuotePricingDraft = {
  servicePercent: '',
  tolls: '0.00',
  floorFee: '0.00',
  pets: '0.00',
  additionalPurchases: '0.00',
  waitingTime: '0.00',
  vatPercent: '',
}

type QuoteMoneyField = 'tolls' | 'floorFee' | 'pets' | 'additionalPurchases'

const QUOTE_AMOUNT_FIELDS: Array<{ key: QuoteMoneyField; label: string; help: string }> = [
  { key: 'tolls', label: 'Peaje', help: 'Casetas y cruces aplicables' },
  { key: 'floorFee', label: 'Derecho de piso', help: 'Accesos, terminales o recintos' },
  { key: 'pets', label: 'Mascotas', help: 'Cargo por traslado de mascotas' },
  { key: 'additionalPurchases', label: 'Compras adicionales', help: 'Gastos autorizados para el servicio' },
]

const QUOTE_INPUT_CLASS = 'w-full rounded-lg border border-line-control bg-white py-2 pl-7 pr-3 text-right text-sm font-semibold tabular-nums text-divoc-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:bg-slate-100 disabled:text-slate-500'

function QuoteMoneyInput({ field, label, help, fieldId, value, disabled, onChange }: {
  field: QuoteMoneyField
  label: string
  help: string
  fieldId: string
  value: string
  disabled: boolean
  onChange: (field: QuoteMoneyField, value: string) => void
}) {
  return (
    <label className="block rounded-xl border border-slate-200 bg-slate-50/70 p-3" htmlFor={`${fieldId}-${field}`}>
      <span className="flex items-center justify-between gap-2 text-xs font-semibold text-divoc-ink">
        {label}<span className="font-normal text-slate-400">MXN</span>
      </span>
      <span className="relative mt-2 block">
        <span className="pointer-events-none absolute left-3 top-2 text-sm text-slate-400">$</span>
        <input id={`${fieldId}-${field}`} type="number" min="0" max="999999999.99" step="0.01"
          value={value} disabled={disabled} onChange={event => onChange(field, event.target.value)} className={QUOTE_INPUT_CLASS} />
      </span>
      <span className="mt-1.5 block text-[11px] leading-4 text-slate-500">{help}</span>
    </label>
  )
}

function QuotePercentageSelector({ field, label, options, contractValue, contractDescription, value, disabled, onChange }: {
  field: 'servicePercent' | 'vatPercent'
  label: string
  options: number[]
  contractValue: number
  contractDescription: string
  value: string
  disabled: boolean
  onChange: (field: 'servicePercent' | 'vatPercent', value: string) => void
}) {
  const selectedValue = Number(value)
  const matchesContract = selectedValue === contractValue
  return (
    <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-emerald-950">{label}</p>
          <p className="mt-1 text-[11px] leading-4 text-emerald-700">{contractDescription}</p>
        </div>
        <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[10px] font-bold text-emerald-800">Contrato: {contractValue}%</span>
      </div>
      <div className="mt-3 flex gap-2" role="group" aria-label={`${label}: seleccione un porcentaje`}>
        {options.map(option => {
          const selected = selectedValue === option
          return (
            <button key={option} type="button" aria-pressed={selected} disabled={disabled}
              onClick={() => onChange(field, String(option))}
              className={`min-w-16 rounded-full border px-4 py-2 text-sm font-bold tabular-nums transition focus:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-50 ${selected ? 'border-divoc-gold bg-divoc-navy text-white shadow-sm' : 'border-slate-300 bg-white text-slate-600 hover:border-divoc-gold hover:text-divoc-navy'}`}>
              {option}%
            </button>
          )
        })}
      </div>
      <div className={`mt-3 flex flex-wrap items-center gap-2 text-[11px] font-medium ${matchesContract ? 'text-emerald-700' : 'text-amber-700'}`}>
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck className="h-3.5 w-3.5" />
          {matchesContract ? 'Aplicando contrato vigente' : 'Excepción para esta cotización'}
        </span>
        {!matchesContract && (
          <button type="button" disabled={disabled} onClick={() => onChange(field, String(contractValue))}
            className="rounded-full border border-amber-300 bg-white px-2 py-1 font-semibold text-amber-800 hover:bg-amber-50 disabled:opacity-50">
            Usar contrato
          </button>
        )}
      </div>
    </div>
  )
}

function QuoteResultRow({ operator, label, value, displayValue, strong = false }: {
  operator: string
  label: string
  value: number | null
  displayValue?: string
  strong?: boolean
}) {
  return (
    <div className={`grid grid-cols-[24px_1fr_auto] items-center gap-2 border-t px-4 py-3 ${strong ? 'border-divoc-gold/40 bg-divoc-navy text-white' : 'border-slate-100 bg-white'}`}>
      <span className={`text-center text-sm font-bold ${strong ? 'text-divoc-gold' : 'text-slate-400'}`}>{operator}</span>
      <span className={`text-sm ${strong ? 'font-semibold' : 'font-medium text-slate-600'}`}>{label}</span>
      <span className={`text-right tabular-nums ${strong ? 'text-xl font-bold' : 'font-semibold text-divoc-ink'}`}>{displayValue ?? (value == null ? '—' : fmt.currencyDecimal(value))}</span>
    </div>
  )
}

function truncateQuoteMoney(value: number): number {
  return Math.floor((value + Number.EPSILON) * 100) / 100
}

function QuotePricingStructure({ itinerary, busy, setBusy, setError, onChanged }: {
  itinerary: ItineraryView
  busy: boolean
  setBusy: (value: boolean) => void
  setError: (value: string) => void
  onChanged: () => Promise<void>
}) {
  const fieldId = useId()
  const [draft, setDraft] = useState<QuotePricingDraft>(EMPTY_QUOTE_PRICING)
  const [discountDraft, setDiscountDraft] = useState<{ type: QuoteDiscount['type']; value: string; reason: string }>({ type: 'none', value: '0', reason: '' })
  const [saved, setSaved] = useState(false)
  const locked = itinerary.quote?.status === 'accepted'
  const baseTariffCost = itinerary.totals.budgetTotal == null ? null : Number(itinerary.totals.budgetTotal)
  const contractTerms = itinerary.quoteContractTerms
  const contractServicePercent = contractTerms == null ? null : Number(contractTerms.servicePercent)
  const contractVatPercent = contractTerms == null ? null : Number(contractTerms.vatPercent)
  const servicePercent = draft.servicePercent === '' ? null : Number(draft.servicePercent)
  const vatPercent = draft.vatPercent === '' ? null : Number(draft.vatPercent)
  const quotedSegments = itinerary.segments.filter(segment => !['cancelled', 'no_show', 'merged'].includes(segment.status))
  const quotedSegmentCount = quotedSegments.length
  const foraneos = quotedSegments.filter(row => row.category === 'foraneo')
  const distanceTotal = foraneos.reduce((sum, row) => sum + Number(row.foraneoPricing?.distanceAmount ?? 0), 0)
  const foraneoExtras = foraneos.reduce((sum, row) => sum + Number(row.foraneoPricing?.conceptsTotal ?? 0), 0)
  const tariffOnly = (baseTariffCost ?? 0) - distanceTotal - foraneoExtras
  const registeredWaitingSegments = quotedSegments.filter(segment => segment.isClosed)
  const pendingWaitingSegments = quotedSegments.filter(segment => !segment.isClosed)
  const missingWaitingSnapshots = registeredWaitingSegments.filter(segment => segment.waitingCost == null)

  useEffect(() => {
    const pricing = itinerary.quotePricing
    setDraft({
      servicePercent: pricing?.servicePercent ?? contractTerms?.servicePercent ?? '',
      tolls: pricing?.tolls ?? EMPTY_QUOTE_PRICING.tolls,
      floorFee: pricing?.floorFee ?? EMPTY_QUOTE_PRICING.floorFee,
      pets: pricing?.pets ?? EMPTY_QUOTE_PRICING.pets,
      additionalPurchases: pricing?.additionalPurchases ?? EMPTY_QUOTE_PRICING.additionalPurchases,
      waitingTime: pricing?.waitingTime ?? itinerary.totals.waitingCostTotal,
      vatPercent: pricing?.vatPercent ?? contractTerms?.vatPercent ?? '',
    })
    setDiscountDraft({ type: pricing?.discount?.type ?? 'none', value: pricing?.discount?.value ?? '0', reason: pricing?.discount?.reason ?? '' })
    setSaved(false)
  }, [itinerary.id, itinerary.quotePricing, itinerary.totals.waitingCostTotal, contractTerms?.servicePercent, contractTerms?.vatPercent])

  const calculation = useMemo(() => {
    const parsed = Object.fromEntries(Object.entries(draft).map(([key, value]) => [key, value === '' ? null : Number(value)])) as Record<keyof QuotePricingDraft, number | null>
    const values = Object.values(parsed)
    const servicePercent = parsed.servicePercent
    const vatPercent = parsed.vatPercent
    const valid = baseTariffCost != null && (servicePercent === 0 || servicePercent === 10) && (vatPercent === 8 || vatPercent === 16)
      && values.every(value => value != null && Number.isFinite(value) && value >= 0 && value <= 999999999.99)
    if (!valid || baseTariffCost == null || servicePercent == null || vatPercent == null) return null
    const additionalCostsSubtotal = baseTariffCost
      + parsed.tolls! + parsed.floorFee! + parsed.pets! + parsed.additionalPurchases!
    const serviceAmount = truncateQuoteMoney(additionalCostsSubtotal * servicePercent / 100)
    const serviceSubtotal = additionalCostsSubtotal + serviceAmount
    const preDiscountSubtotal = Math.round((serviceSubtotal + parsed.waitingTime!) * 100) / 100
    const discount = quoteDiscountSchema.safeParse(discountDraft.type === 'none'
      ? { type: 'none', value: 0, reason: '' }
      : { ...discountDraft, value: discountDraft.value === '' ? NaN : Number(discountDraft.value) })
    // Work in centavos and hundredths of a percent to avoid floating-point truncation errors.
    const discountValue = Number(discountDraft.value)
    const discountAmount = discountDraft.type === 'none' ? 0
      : discountDraft.type === 'percentage'
        ? Math.floor(Math.round(preDiscountSubtotal * 100) * Math.round(discountValue * 100) / 10000) / 100
        : discountValue
    const discountIssue = !discount.success ? 'Capture un valor válido (máximo dos decimales) y el motivo del descuento.'
      : discountAmount > preDiscountSubtotal ? 'El descuento no puede exceder el subtotal disponible.' : null
    const preTaxSubtotal = discountIssue ? null : Math.round((preDiscountSubtotal - discountAmount) * 100) / 100
    const vatAmount = preTaxSubtotal == null ? null : Math.floor(Math.round(preTaxSubtotal * 100) * vatPercent / 100) / 100
    return { parsed, serviceAmount, serviceSubtotal, additionalCostsSubtotal, preDiscountSubtotal, discountAmount: discountIssue ? null : discountAmount, discount: discount.success ? discount.data : null, discountIssue, preTaxSubtotal, vatAmount, invoiceTotal: preTaxSubtotal == null || vatAmount == null ? null : Math.round((preTaxSubtotal + vatAmount) * 100) / 100 }
  }, [baseTariffCost, draft, discountDraft])

  function setField(field: keyof QuotePricingDraft, value: string) {
    setSaved(false)
    setDraft(current => ({ ...current, [field]: value }))
  }

  async function savePricing() {
    if (!calculation || calculation.discountIssue || !calculation.discount) {
      setError(calculation?.discountIssue ?? itinerary.quoteContractTermsIssue ?? 'Complete montos válidos antes de guardar la estructura de cotización.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const payload: UpdateQuotePricingPayload = {
        servicePercent: calculation.parsed.servicePercent as 0 | 10,
        tolls: calculation.parsed.tolls!,
        floorFee: calculation.parsed.floorFee!,
        pets: calculation.parsed.pets!,
        additionalPurchases: calculation.parsed.additionalPurchases!,
        vatPercent: calculation.parsed.vatPercent as 8 | 16,
        discount: calculation.discount,
      }
      await api.reservations.updateQuotePricing(itinerary.id, payload)
      await onChanged()
      setSaved(true)
    } catch (reason) {
      setError((reason as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="overflow-hidden rounded-2xl border-2 border-divoc-gold/40 bg-white shadow-sm" aria-labelledby={`${fieldId}-title`}>
      <div className="border-b border-divoc-gold/20 bg-gradient-to-r from-divoc-navy to-[#1c426b] px-5 py-4 text-white">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex gap-3">
            <span className="mt-0.5 rounded-xl bg-white/10 p-2"><Calculator className="h-5 w-5 text-divoc-gold" /></span>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-divoc-gold">Estructura de cotización</p>
              <h3 id={`${fieldId}-title`} className="mt-1 text-lg font-bold">Cálculo controlado del monto a emitir</h3>
              <p className="mt-1 max-w-2xl text-xs leading-5 text-blue-100">El contrato vigente propone los porcentajes. Puede elegir una excepción para esta cotización antes de guardarla.</p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" /> Cálculo protegido
          </span>
        </div>
      </div>

      <ForaneoPricingPanel itinerary={itinerary} onChanged={onChanged} />
      {baseTariffCost == null ? (
        <div className="m-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <p className="font-semibold">Falta el presupuesto de uno o más tramos.</p>
          <p className="mt-1 text-xs">Complete todos los presupuestos para habilitar el cálculo. El sistema no asumirá importes faltantes.</p>
        </div>
      ) : contractTerms == null ? (
        <div className="m-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <p className="font-semibold">No fue posible vincular los términos del contrato.</p>
          <p className="mt-1 text-xs">{itinerary.quoteContractTermsIssue ?? 'Revise el cliente y las condiciones contractuales de los tramos vigentes.'}</p>
        </div>
      ) : (
        <div className="grid lg:grid-cols-[minmax(0,1.15fr)_minmax(340px,.85fr)]">
          <div className="space-y-5 p-5 lg:border-r lg:border-slate-200">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">{foraneos.length ? 'Distancia recorrida' : 'Costo base tarifario · vinculado'}</p>
                  <p className="mt-1 text-xs text-emerald-700">Suma automática de {quotedSegmentCount} tramo{quotedSegmentCount === 1 ? '' : 's'} vigente{quotedSegmentCount === 1 ? '' : 's'}.</p>
                </div>
                <p className="text-2xl font-bold tabular-nums text-emerald-800">{fmt.currencyDecimal(foraneos.length ? distanceTotal : baseTariffCost)}</p>
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Costos adicionales</p>
              <div className="grid gap-3 sm:grid-cols-2">{QUOTE_AMOUNT_FIELDS.map(field => (
                <QuoteMoneyInput key={field.key} field={field.key} label={field.label} help={field.help}
                  fieldId={fieldId} value={draft[field.key]} disabled={locked || busy} onChange={setField} />
              ))}</div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <QuotePercentageSelector field="servicePercent" label="Porcentaje de servicio" options={[0, 10]}
                contractValue={contractServicePercent!}
                contractDescription={contractTerms.contractType === 'service_included' ? 'Contrato vigente con servicio incluido' : 'Contrato vigente sin servicio incluido'}
                value={draft.servicePercent} disabled={locked || busy} onChange={setField} />
              <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3">
                <p className="text-xs font-semibold text-blue-800">Costo del servicio · automático</p>
                <p className="mt-3 text-right text-xl font-bold tabular-nums text-blue-900">{calculation ? fmt.currencyDecimal(calculation.serviceAmount) : '—'}</p>
                <p className="mt-2 text-[11px] text-blue-700">(Costo base + costos adicionales) × porcentaje de servicio</p>
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-emerald-200 bg-emerald-50/70">
              <div className="flex flex-wrap items-start justify-between gap-3 p-4">
                <div>
                  <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-emerald-800">
                    <Link2 className="h-3.5 w-3.5" /> Waiting Time · vinculado
                  </p>
                  <p className="mt-1 max-w-md text-[11px] leading-4 text-emerald-700">
                    Suma automática de los importes confirmados al cierre financiero de cada tramo.
                  </p>
                </div>
                <p className="text-2xl font-bold tabular-nums text-emerald-900">{fmt.currencyDecimal(Number(draft.waitingTime || 0))}</p>
              </div>
              <div className="border-t border-emerald-200 bg-white/80">
                {quotedSegments.map(segment => (
                  <div key={segment.id} className="grid grid-cols-[1fr_auto] items-center gap-3 border-b border-emerald-100 px-4 py-2.5 last:border-b-0">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-slate-700">Tramo {segment.sequence} · {segment.folio}</p>
                      <p className={`mt-0.5 text-[10px] font-medium ${segment.isClosed ? (segment.waitingCost == null ? 'text-amber-700' : 'text-emerald-700') : 'text-slate-500'}`}>
                        {segment.isClosed
                          ? (segment.waitingCost == null ? 'Cierre sin importe WT registrado' : 'Importe confirmado al cierre')
                          : 'Pendiente de cierre financiero'}
                      </p>
                    </div>
                    <span className={`text-xs font-bold tabular-nums ${segment.isClosed && segment.waitingCost != null ? 'text-emerald-900' : 'text-slate-500'}`}>
                      {segment.isClosed && segment.waitingCost != null ? fmt.currencyDecimal(Number(segment.waitingCost)) : '—'}
                    </span>
                  </div>
                ))}
              </div>
              <div className="border-t border-emerald-200 px-4 py-2.5 text-[11px] leading-4 text-emerald-800">
                {registeredWaitingSegments.length} de {quotedSegmentCount} tramo{quotedSegmentCount === 1 ? '' : 's'} con cierre financiero.
                {pendingWaitingSegments.length > 0 && ` Los ${pendingWaitingSegments.length} pendiente${pendingWaitingSegments.length === 1 ? '' : 's'} no se suman hasta quedar confirmados.`}
                {missingWaitingSnapshots.length > 0 && (
                  <span className="mt-1 block font-semibold text-amber-700">
                    {missingWaitingSnapshots.length} cierre{missingWaitingSnapshots.length === 1 ? '' : 's'} histórico{missingWaitingSnapshots.length === 1 ? '' : 's'} sin desglose de Waiting Time; no se asumió ningún monto.
                  </span>
                )}
              </div>
            </div>

            <div className="space-y-3 rounded-xl border border-blue-200 bg-blue-50/50 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-blue-900">Descuento manual</p>
              <p className="text-xs text-slate-600">Se aplica al subtotal completo, incluido WT, antes del IVA.</p>
              <label className="block text-xs font-semibold text-divoc-ink" htmlFor={`${fieldId}-discount-type`}>
                Tipo de descuento
                <select id={`${fieldId}-discount-type`} value={discountDraft.type} disabled={locked || busy}
                  className="mt-1 w-full rounded-lg border border-line-control bg-white p-2 text-sm"
                  onChange={event => { setSaved(false); setDiscountDraft({ type: event.target.value as QuoteDiscount['type'], value: '0', reason: '' }) }}>
                  <option value="none">Sin descuento</option>
                  <option value="percentage">Porcentaje (%)</option>
                  <option value="fixed">Monto fijo (MXN)</option>
                </select>
              </label>
              {discountDraft.type !== 'none' && <>
                <label className="block text-xs font-semibold text-divoc-ink" htmlFor={`${fieldId}-discount-value`}>
                  {discountDraft.type === 'percentage' ? 'Descuento (%)' : 'Descuento (MXN)'}
                  <input id={`${fieldId}-discount-value`} type="number" min="0" step="0.01"
                    max={discountDraft.type === 'percentage' ? 100 : calculation?.preDiscountSubtotal ?? 9999999999.99}
                    value={discountDraft.value} disabled={locked || busy} className={`${QUOTE_INPUT_CLASS} mt-1`}
                    onChange={event => { setSaved(false); setDiscountDraft(current => ({ ...current, value: event.target.value })) }} />
                </label>
                <label className="block text-xs font-semibold text-divoc-ink" htmlFor={`${fieldId}-discount-reason`}>
                  Motivo del descuento
                  <textarea id={`${fieldId}-discount-reason`} required maxLength={1000} rows={2}
                    value={discountDraft.reason} disabled={locked || busy}
                    className="mt-1 w-full rounded-lg border border-line-control bg-white p-2 text-sm font-normal"
                    onChange={event => { setSaved(false); setDiscountDraft(current => ({ ...current, reason: event.target.value })) }} />
                </label>
                {calculation?.discountIssue && <p role="alert" className="text-xs text-red-700">{calculation.discountIssue}</p>}
                <p className="text-sm font-semibold text-blue-900">Importe descontado: {calculation?.discountAmount == null ? '—' : fmt.currencyDecimal(calculation.discountAmount)}</p>
              </>}
            </div>

            <QuotePercentageSelector field="vatPercent" label="IVA a seleccionar" options={[8, 16]}
              contractValue={contractVatPercent!}
              contractDescription={`${contractTerms.vatRate === 'reduced_8' ? 'IVA reducido' : 'IVA estándar'} · contrato vigente de ${itinerary.customer.company ?? itinerary.customer.name ?? 'cliente'}`}
              value={draft.vatPercent} disabled={locked || busy} onChange={setField} />
          </div>

          <div className="flex flex-col bg-slate-50 p-5">
            <div className="overflow-hidden rounded-xl border border-slate-200 shadow-sm">
              {foraneos.length ? <>
                {tariffOnly > 0 && <QuoteResultRow operator="" label="Costo tarifario · otros tramos" value={tariffOnly} />}
                <QuoteResultRow operator="+" label="Distancia recorrida" value={distanceTotal} />
                <QuoteResultRow operator="+" label="Conceptos foráneos" value={foraneoExtras} />
              </> : <QuoteResultRow operator="" label="Costo base tarifario" value={baseTariffCost} />}
              <QuoteResultRow operator="+" label="Peaje" value={Number(draft.tolls || 0)} />
              <QuoteResultRow operator="+" label="Derecho de piso" value={Number(draft.floorFee || 0)} />
              <QuoteResultRow operator="+" label="Mascotas" value={Number(draft.pets || 0)} />
              <QuoteResultRow operator="+" label="Compras adicionales" value={Number(draft.additionalPurchases || 0)} />
              <QuoteResultRow operator="=" label="Subtotal sin costo de servicio (base + adicionales)" value={calculation?.additionalCostsSubtotal ?? null} />
              <QuoteResultRow operator="×" label="Porcentaje de servicio" value={null} displayValue={servicePercent == null ? '—' : `${servicePercent}%`} />
              <QuoteResultRow operator="=" label="Costo del servicio" value={calculation?.serviceAmount ?? null} />
              <QuoteResultRow operator="+" label="Subtotal sin costo de servicio (base + adicionales)" value={calculation?.additionalCostsSubtotal ?? null} />
              <QuoteResultRow operator="=" label="Subtotal del servicio" value={calculation?.serviceSubtotal ?? null} />
              <QuoteResultRow operator="+" label="WT · Waiting Time" value={Number(draft.waitingTime || 0)} />
              <QuoteResultRow operator="=" label="Subtotal antes del descuento" value={calculation?.preDiscountSubtotal ?? null} />
              <QuoteResultRow operator="−" label={discountDraft.type === 'percentage' ? `Descuento manual (${discountDraft.value || '0'}%)` : 'Descuento manual'} value={calculation?.discountAmount ?? null} />
              <QuoteResultRow operator="=" label="Subtotal antes de impuestos" value={calculation?.preTaxSubtotal ?? null} />
              <QuoteResultRow operator="×" label="Porcentaje de IVA" value={null} displayValue={vatPercent == null ? '—' : `${vatPercent}%`} />
              <QuoteResultRow operator="=" label="IVA" value={calculation?.vatAmount ?? null} />
              <QuoteResultRow operator="+" label="Subtotal antes de impuestos" value={calculation?.preTaxSubtotal ?? null} />
              <QuoteResultRow operator="=" label="Total neto · Invoice" value={calculation?.invoiceTotal ?? null} strong />
            </div>
            <p className="mt-3 text-[11px] leading-4 text-slate-500">El contrato vigente define la selección inicial; cualquier excepción elegida aquí se guarda y audita para esta cotización. Waiting Time proviene de los cierres financieros de los tramos. Los importes porcentuales se truncan a centavos y el servidor vuelve a calcular todo.</p>
            <div className="mt-auto pt-5">
              {locked && <p className="mb-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600">Estructura bloqueada porque la cotización ya fue aceptada.</p>}
              {itinerary.quotePricing && !locked && <p className="mb-3 text-xs text-slate-500">Último guardado por {itinerary.quotePricing.updatedByName} · {fmt.datetime(itinerary.quotePricing.updatedAt)}</p>}
              <button type="button" onClick={() => void savePricing()} disabled={busy || locked || !calculation || !!calculation.discountIssue}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-divoc-gold px-4 py-3 text-sm font-bold text-divoc-navy transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-40">
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                {saved ? 'Estructura guardada' : itinerary.quotePricing ? 'Guardar cambios de cálculo' : 'Guardar estructura de cotización'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}

function TramosTab({
  itinerary, loading, error, currentReservationId, onChanged, vehicles, drivers,
  isDigitalRequest = false, onGoToAssignment, onOpenSegment, onReviewFinancialClose, onGoToBilling,
}: {
  itinerary: ItineraryView | null
  loading: boolean
  error: string
  currentReservationId: string
  onChanged: () => Promise<void>
  vehicles: VehicleSummary[]
  drivers: DriverSummary[]
  isDigitalRequest?: boolean
  onGoToAssignment: () => void
  onOpenSegment?: (reservationId: string) => void
  onReviewFinancialClose?: () => void
  onGoToBilling?: () => void
}) {
  const fieldId = useId()
  const { user } = useAuth()
  const canFinalizeDesign = user?.role === 'admin' || user?.role === 'ops' || user?.role === 'coordinador'
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState('')
  const [expandedSegments, setExpandedSegments] = useState<Set<string>>(new Set())
  const [editingManifest, setEditingManifest] = useState(false)
  const [draftPassengers, setDraftPassengers] = useState<Array<{
    key: string; passengerId?: string; name: string; phone?: string; email?: string
  }>>([])
  const [draftAssignments, setDraftAssignments] = useState<Record<string, string[]>>({})
  const [newPassengerName, setNewPassengerName] = useState('')
  const [mergeCandidates, setMergeCandidates] = useState<MergeCandidate[]>([])
  const [mergeOpen, setMergeOpen] = useState(false)
  const [mergeTargetSegmentId, setMergeTargetSegmentId] = useState<string | null>(null)
  const [emailModalOpen, setEmailModalOpen] = useState(false)
  const [emailWillPublish, setEmailWillPublish] = useState(false)
  const [emailRecipient, setEmailRecipient] = useState('')
  const [manualModalOpen, setManualModalOpen] = useState(false)
  const [manualChannel, setManualChannel] = useState<'email' | 'phone' | 'whatsapp' | 'in_person' | 'other'>('email')
  const [manualAcceptedAt, setManualAcceptedAt] = useState(localDateTimeInput())
  const [manualNote, setManualNote] = useState('')
  if (loading) return <Spinner className="py-12" />
  if (error) return <p className="text-red-500 text-sm">{error}</p>
  if (!itinerary) return null
  const quote = itinerary.quote
  const pricingReady = Boolean(itinerary.quotePricing)
  const latestDelivery = quote?.deliveries[0] ?? null
  const quoteExpired = quote ? new Date(quote.validUntil).getTime() < Date.now() : false
  const canManageAssignments = canManageOperationalAssignments(user)
  const directPaymentSegments = itinerary.segments.filter(segment => (
    segment.paymentType === 'direct' && !['cancelled', 'no_show', 'merged'].includes(segment.status)
  ))
  const paymentMethodsReady = directPaymentSegments.every(segment => segment.directPaymentMethod)

  function openEmailModal(willPublish: boolean) {
    setEmailWillPublish(willPublish)
    setEmailRecipient(itinerary!.customer.email ?? '')
    setActionError('')
    setEmailModalOpen(true)
  }

  async function publishOrSendQuote() {
    const recipient = emailRecipient.trim()
    if (!recipient) {
      setActionError('Capture el correo al que se enviará la cotización.')
      return
    }
    setBusy(true); setActionError('')
    try {
      const quoteId = emailWillPublish
        ? (await api.reservations.publishQuote(itinerary!.id)).quote.id
        : itinerary!.quote!.id
      await api.reservations.sendQuoteEmail(quoteId, recipient)
      setEmailModalOpen(false)
      await onChanged()
    } catch (e) {
      setActionError((e as Error).message)
      await onChanged()
    } finally {
      setBusy(false)
    }
  }

  async function submitManualAcceptance() {
    if (!itinerary!.quote) return
    if (manualNote.trim().length < 3) {
      setActionError('La nota de evidencia debe tener al menos 3 caracteres.')
      return
    }
    setBusy(true); setActionError('')
    try {
      await api.reservations.acceptQuoteManually(
        itinerary!.quote.id,
        manualChannel,
        manualNote.trim(),
        new Date(manualAcceptedAt).toISOString(),
      )
      setManualModalOpen(false)
      await onChanged()
    } catch (e) { setActionError((e as Error).message) } finally { setBusy(false) }
  }

  async function confirmDesignedItinerary() {
    if (!window.confirm('¿Confirmar todos los tramos y aceptar la cotización para habilitar la asignación y el cobro? Si aún no existe una cotización, se generará con la estructura financiera guardada.')) return
    setBusy(true); setActionError('')
    try {
      await api.reservations.confirmItinerary(itinerary!.id)
      await onChanged()
    } catch (e) { setActionError((e as Error).message) } finally { setBusy(false) }
  }

  function beginManifestEdit() {
    setDraftPassengers(itinerary!.passengerManifest.map(passenger => ({
      key: passenger.id,
      passengerId: passenger.passengerId ?? undefined,
      name: passenger.name,
      phone: passenger.phone ?? undefined,
      email: passenger.email ?? undefined,
    })))
    setDraftAssignments(Object.fromEntries(itinerary!.segments.map(segment => [
      segment.id,
      segment.passengerAllocations.map(allocation => allocation.itineraryPassengerId),
    ])))
    setEditingManifest(true)
    setActionError('')
  }

  function addDraftPassenger() {
    const name = newPassengerName.trim()
    if (name.length < 2) return
    const key = `new-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    setDraftPassengers(current => [...current, { key, name }])
    setNewPassengerName('')
  }

  function removeDraftPassenger(key: string) {
    setDraftPassengers(current => current.filter(passenger => passenger.key !== key))
    setDraftAssignments(current => Object.fromEntries(
      Object.entries(current).map(([reservationId, keys]) => [reservationId, keys.filter(item => item !== key)]),
    ))
  }

  async function saveManifest() {
    if (draftPassengers.length === 0 || itinerary!.segments.some(segment => (draftAssignments[segment.id] ?? []).length === 0)) {
      setActionError('Cada tramo debe conservar al menos un pasajero identificado.')
      return
    }
    setBusy(true)
    setActionError('')
    try {
      await api.reservations.updateManifest(itinerary!.id, {
        passengers: draftPassengers,
        segments: itinerary!.segments.map(segment => ({
          reservationId: segment.id,
          passengerKeys: draftAssignments[segment.id] ?? [],
        })),
      })
      setEditingManifest(false)
      await onChanged()
    } catch (e) {
      setActionError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function openMerge(targetSegmentId: string | null) {
    setBusy(true)
    setActionError('')
    try {
      const result = await api.reservations.mergeCandidates(itinerary!.id)
      setMergeCandidates(result.candidates as MergeCandidate[])
      setMergeTargetSegmentId(targetSegmentId)
      setMergeOpen(true)
    } catch (reason) {
      setActionError((reason as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function reverseActiveMerge() {
    if (!itinerary!.activeMerge || !window.confirm('¿Deshacer el merge más reciente y restaurar ambos servicios?')) return
    setBusy(true); setActionError('')
    try {
      await api.reservations.reverseMerge(itinerary!.activeMerge.id)
      await onChanged()
    } catch (reason) {
      setActionError((reason as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-content-secondary">Servicio</p>
          <p className="font-medium text-divoc-ink">{itinerary.folio}</p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            <span className="rounded-full bg-blue-50 px-2 py-1 text-[11px] font-semibold text-blue-700">
              {itinerary.designStatus === 'in_design' ? 'En diseño' : itinerary.designStatus === 'quote_sent' ? 'Cotización enviada' : itinerary.designStatus === 'quote_approved' ? 'Cotización aprobada' : 'Confirmado'}
            </span>
            {itinerary.customer.rateGroupName && (
              <span className="rounded-full bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-800">
                CORP · {itinerary.customer.rateGroupName}
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {!itinerary.mergedInto && (
            <button type="button" onClick={() => openMerge(null)} disabled={busy}
              className="rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40">
              Fusionar servicio
            </button>
          )}
          {itinerary.activeMerge?.canReverse && (
            <button type="button" onClick={reverseActiveMerge} disabled={busy}
              className="rounded-lg border border-violet-200 px-3 py-1.5 text-xs font-semibold text-violet-700 disabled:opacity-40">
              Deshacer merge
            </button>
          )}
          <button type="button" onClick={beginManifestEdit} disabled={itinerary.manifestLocked}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-divoc-ink disabled:opacity-40">
            Editar pasajeros
          </button>
          <span className="text-xs px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 font-medium">
            {itinerary.closedSegmentCount}/{itinerary.segmentCount} cierres financieros
          </span>
        </div>
      </div>

      {itinerary.mergedInto && (
        <div className="rounded-xl border border-violet-200 bg-violet-50 px-4 py-3 text-sm text-violet-700">
          Este servicio fue fusionado en <span className="font-semibold">{itinerary.mergedInto.folio}</span>.
        </div>
      )}

      {!itinerary.manifestComplete && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700">
          El manifiesto histórico está incompleto. Capture los ocupantes faltantes para obtener un reparto íntegro.
        </div>
      )}

      {editingManifest && (
        <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-[220px] flex-1">
              <label className="mb-1 block text-xs font-medium text-slate-500" htmlFor={`${fieldId}-agregar-pasajero-de-una`}>Agregar pasajero de una sola ocasión</label>
              <input id={`${fieldId}-agregar-pasajero-de-una`} value={newPassengerName} onChange={event => setNewPassengerName(event.target.value)}
                className="w-full rounded-lg border border-line-control px-3 py-2 text-sm" placeholder="Nombre completo" />
            </div>
            <button type="button" onClick={addDraftPassenger}
              className="rounded-lg bg-divoc-navy px-3 py-2 text-xs font-semibold text-white">Agregar</button>
          </div>
          <div className="flex flex-wrap gap-2">
            {draftPassengers.map(passenger => (
              <span key={passenger.key} className="flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-sm">
                {passenger.name}
                <button type="button" onClick={() => removeDraftPassenger(passenger.key)}
                  className="text-content-secondary hover:text-red-500">×</button>
              </span>
            ))}
          </div>
          <div className="space-y-3">
            {itinerary.segments.map(segment => (
              <div key={segment.id} className="rounded-lg border border-slate-200 bg-white p-3">
                <p className="mb-2 text-xs font-semibold text-divoc-ink">Tramo {segment.sequence} · {segment.folio}</p>
                <div className="flex flex-wrap gap-x-4 gap-y-2">
                  {draftPassengers.map(passenger => (
                    <label key={passenger.key} className="flex items-center gap-2 text-sm text-slate-600">
                      <input type="checkbox"
                        checked={(draftAssignments[segment.id] ?? []).includes(passenger.key)}
                        onChange={event => setDraftAssignments(current => {
                          const keys = current[segment.id] ?? []
                          return {
                            ...current,
                            [segment.id]: event.target.checked
                              ? [...keys, passenger.key]
                              : keys.filter(key => key !== passenger.key),
                          }
                        })} />
                      {passenger.name}
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditingManifest(false)}
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs">Cancelar</button>
            <button type="button" onClick={saveManifest} disabled={busy}
              className="rounded-lg bg-divoc-gold px-3 py-2 text-xs font-semibold text-divoc-navy disabled:opacity-40">
              Guardar manifiesto
            </button>
          </div>
        </div>
      )}

      {itinerary.nextPendingSegment && (
        <div className="rounded-xl border border-divoc-gold/30 bg-amber-50 p-3">
          <p className="text-xs font-semibold text-amber-700 uppercase tracking-wide mb-1">Próximo tramo</p>
          <p className="text-sm text-divoc-ink">
            Tramo {itinerary.nextPendingSegment.sequence} · Folio {itinerary.nextPendingSegment.folio} · {fmt.datetime(itinerary.nextPendingSegment.scheduledAt)}
          </p>
        </div>
      )}

      <div className="overflow-x-auto -mx-2">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-content-secondary uppercase tracking-wide">
              <th className="px-2 py-1.5">#</th>
              <th className="w-8 px-1 py-1.5"><span className="sr-only">Desglose</span></th>
              <th className="px-2 py-1.5">Folio</th>
              <th className="px-2 py-1.5">Fecha</th>
              <th className="px-2 py-1.5">Operación</th>
              <th className="px-2 py-1.5">Cierre financiero</th>
              <th className="px-2 py-1.5">Nota</th>
              <th className="px-2 py-1.5">Factura</th>
              <th className="px-2 py-1.5">Pago</th>
              <th className="px-2 py-1.5 text-right">Presupuesto</th>
              <th className="px-2 py-1.5 text-right">WT</th>
              <th className="px-2 py-1.5 text-right">Ajuste</th>
              <th className="px-2 py-1.5 text-right">Tarifa</th>
              <th className="px-2 py-1.5 text-right">Propina</th>
              <th className="px-2 py-1.5 text-right">Total</th>
              <th className="px-2 py-1.5"><span className="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            {itinerary.segments.map(seg => {
              const segmentCharges = itinerary.billingAllocations.filter(row => row.reservationId === seg.id)
              const chargeTotal = segmentCharges.reduce((sum, row) => sum + Number(row.total), 0)
              const notePending = segmentCharges.reduce((sum, row) => sum + Number(row.notePending), 0)
              const invoicePending = segmentCharges.reduce((sum, row) => sum + Number(row.invoicePending), 0)
              const noteCovered = chargeTotal - notePending
              const invoiceCovered = chargeTotal - invoicePending
              const noCharge = seg.isClosed && Math.abs(chargeTotal) < 0.005
              const noteLabel = !seg.isClosed ? 'No disponible' : noCharge ? 'Sin cargo' : notePending < 0.005 ? 'Completa' : noteCovered > 0.005 ? 'Parcial' : 'Pendiente'
              const invoiceLabel = !seg.isClosed ? 'No disponible' : noCharge ? 'Sin cargo' : invoicePending < 0.005 ? 'Facturado' : invoiceCovered > 0.005 ? 'Parcial' : 'Pendiente'
              return (
              <Fragment key={seg.id}>
              <tr className={`border-t border-slate-100 ${seg.id === currentReservationId ? 'bg-divoc-gold/5' : ''}`}>
                <td className="px-2 py-2 text-slate-500">{seg.sequence}</td>
                <td className="px-1 py-2">
                  <button type="button" onClick={() => setExpandedSegments(current => {
                    const next = new Set(current)
                    if (next.has(seg.id)) next.delete(seg.id)
                    else next.add(seg.id)
                    return next
                  })} className="rounded p-1 text-content-secondary hover:bg-slate-100" aria-label="Mostrar desglose por pasajero">
                    {expandedSegments.has(seg.id) ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                  </button>
                </td>
                <td className="px-2 py-2 font-mono text-xs text-divoc-ink">{seg.folio}</td>
                <td className="px-2 py-2 text-slate-600 whitespace-nowrap">{fmt.datetime(seg.scheduledAt)}<span className="block text-xs text-slate-500">Real: {seg.actualServiceAt ? fmt.datetime(seg.actualServiceAt) : 'Sin registrar'}</span></td>
                <td className="px-2 py-2">
                  <BillingStateBadge label={seg.manuallyRegularizedAt ? "Realizado – regularización manual" : seg.operationalStatus ? OPERATIONAL_STATUS_LABELS[seg.operationalStatus] : RESERVATION_STATUS_LABELS[seg.status] ?? seg.status}
                    tone={seg.status === 'completed' ? 'success' : ['cancelled', 'no_show'].includes(seg.status) ? 'neutral' : 'info'} />
                </td>
                <td className="px-2 py-2">
                  <BillingStateBadge
                    label={seg.isClosed ? 'Cerrado' : seg.status === 'completed' ? (itinerary.directCollectionMode === 'at_end' ? 'Cobro al final' : 'Pendiente de revisión') : ['cancelled', 'no_show', 'merged'].includes(seg.status) ? 'No aplica' : 'No disponible'}
                    tone={seg.isClosed ? 'success' : seg.status === 'completed' ? 'warning' : 'neutral'} />
                </td>
                <td className="px-2 py-2"><BillingStateBadge label={noteLabel} tone={noteLabel === 'Completa' ? 'success' : noteLabel === 'Parcial' ? 'info' : noteLabel === 'Pendiente' ? 'warning' : 'neutral'} /></td>
                <td className="px-2 py-2"><BillingStateBadge label={invoiceLabel} tone={invoiceLabel === 'Facturado' ? 'success' : invoiceLabel === 'Parcial' ? 'info' : invoiceLabel === 'Pendiente' ? 'warning' : 'neutral'} /></td>
                <td className="px-2 py-2">
                  <BillingStateBadge
                    label={!seg.isClosed || noCharge ? 'No aplica' : seg.service?.paidAt ? 'Pagado' : 'Pendiente'}
                    tone={seg.service?.paidAt ? 'success' : seg.isClosed && !noCharge ? 'warning' : 'neutral'} />
                </td>
                <td className="px-2 py-2 text-right text-divoc-ink whitespace-nowrap">{seg.budgetAmount ? fmt.currencyDecimal(seg.budgetAmount) : '—'}</td>
                <td className="px-2 py-2 text-right text-divoc-ink whitespace-nowrap">{seg.waitingCost ? fmt.currencyDecimal(seg.waitingCost) : '—'}</td>
                <td className="px-2 py-2 text-right text-divoc-ink whitespace-nowrap">{seg.adjustment ? fmt.currencyDecimal(seg.adjustment) : '—'}</td>
                <td className="px-2 py-2 text-right text-divoc-ink whitespace-nowrap">{seg.service ? fmt.currencyDecimal(seg.service.fare) : '—'}</td>
                <td className="px-2 py-2 text-right text-divoc-ink whitespace-nowrap">{seg.service ? fmt.currencyDecimal(seg.service.tip) : '—'}</td>
                <td className="px-2 py-2 text-right font-semibold text-divoc-ink whitespace-nowrap">{seg.service ? fmt.currencyDecimal(seg.service.total) : '—'}</td>
                <td className="px-2 py-2">
                  {seg.status === 'completed' && !seg.isClosed && itinerary.directCollectionMode !== 'at_end' && (
                    <button type="button" onClick={() => seg.id === currentReservationId ? onReviewFinancialClose?.() : onOpenSegment?.(seg.id)}
                      className="rounded-lg bg-divoc-gold px-2 py-1 text-[11px] font-semibold text-divoc-navy whitespace-nowrap">
                      Revisar cierre
                    </button>
                  )}
                  {seg.isClosed && notePending > 0.005 && (
                    <button type="button" onClick={() => document.getElementById('passenger-billing')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                      className="rounded-lg border border-cyan-200 px-2 py-1 text-[11px] font-semibold text-cyan-700 whitespace-nowrap">
                      Emitir Nota
                    </button>
                  )}
                  {seg.isClosed && invoicePending > 0.005 && onGoToBilling && (
                    <button type="button" onClick={onGoToBilling}
                      className="ml-1 rounded-lg border border-blue-200 px-2 py-1 text-[11px] font-semibold text-blue-700 whitespace-nowrap">
                      Facturar
                    </button>
                  )}
                  {['pending', 'confirmed', 'assigned'].includes(seg.status) && !itinerary.mergedInto && (
                    <button type="button" onClick={() => openMerge(seg.id)}
                      className="rounded-lg border border-violet-200 px-2 py-1 text-[11px] font-semibold text-violet-700 whitespace-nowrap">
                      Fusionar
                    </button>
                  )}
                </td>
              </tr>
              {expandedSegments.has(seg.id) && (
                <tr className="bg-slate-50/70">
                  <td colSpan={16} className="px-10 py-3">
                    <table className="w-full text-xs">
                      <thead><tr className="text-left uppercase tracking-wide text-content-secondary">
                        <th className="py-1">Pasajero</th>
                        <th className="py-1 text-right">Presupuesto asignado</th>
                        <th className="py-1 text-right">Total final asignado</th>
                      </tr></thead>
                      <tbody>
                        {seg.passengerAllocations.map(allocation => (
                          <tr key={allocation.itineraryPassengerId} className="border-t border-slate-200">
                            <td className="py-2 font-medium text-divoc-ink">{allocation.name}</td>
                            <td className="py-2 text-right">{allocation.budgetAmount ? fmt.currencyDecimal(allocation.budgetAmount) : '—'}</td>
                            <td className="py-2 text-right">{allocation.finalAmount ? fmt.currencyDecimal(allocation.finalAmount) : '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </td>
                </tr>
              )}
              </Fragment>
            )})}
          </tbody>
        </table>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200">
        <div className="bg-slate-50 px-4 py-3">
          <p className="text-sm font-semibold text-divoc-ink">Acumulado por pasajero</p>
          <p className="text-xs text-content-secondary">Presupuesto planeado y total final cerrado en todo el servicio.</p>
        </div>
        <table className="w-full text-sm">
          <thead><tr className="border-t border-slate-200 text-left text-xs uppercase tracking-wide text-content-secondary">
            <th className="px-4 py-2">Pasajero</th><th className="px-4 py-2 text-center">Tramos</th>
            <th className="px-4 py-2 text-right">Presupuesto</th><th className="px-4 py-2 text-right">Total final</th>
          </tr></thead>
          <tbody>
            {itinerary.passengerTotals.map(passenger => (
              <tr key={passenger.itineraryPassengerId} className="border-t border-slate-100">
                <td className="px-4 py-2 font-medium text-divoc-ink">{passenger.name}</td>
                <td className="px-4 py-2 text-center text-slate-500">{passenger.segmentCount}</td>
                <td className="px-4 py-2 text-right">{passenger.budgetTotal ? fmt.currencyDecimal(passenger.budgetTotal) : '—'}</td>
                <td className="px-4 py-2 text-right font-semibold">{fmt.currencyDecimal(passenger.finalTotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <FinancialProgressSummary itinerary={itinerary} />

      <PassengerBillingPanel
        itinerary={itinerary}
        busy={busy}
        setBusy={setBusy}
        setError={setActionError}
        onChanged={onChanged}
        onGoToBilling={onGoToBilling}
      />

      {directPaymentSegments.length > 0 && (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-5 py-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-content-secondary">Cobro directo</p>
            <h3 className="mt-1 text-lg font-bold text-divoc-ink">Forma de pago por tramo</h3>
            <p className="mt-1 text-sm text-slate-500">
              Defina la forma de pago antes de publicar la cotización. El importe que cobrará el conductor se calculará automáticamente con la cotización aceptada y el Waiting Time registrado.
            </p>
          </div>
          <div>
            {directPaymentSegments.map(segment => (
              <DirectPaymentMethodEditor
                key={segment.id}
                reservationId={segment.id}
                folio={`Tramo ${segment.sequence} · ${segment.folio}`}
                value={segment.directPaymentMethod}
                disabled={busy || (quote?.status === 'accepted' && Boolean(segment.directPaymentMethod)) || segment.isClosed}
                onSaved={onChanged}
              />
            ))}
          </div>
          {quote?.status === 'accepted' && paymentMethodsReady && (
            <p className="border-t border-slate-100 bg-slate-50 px-4 py-3 text-xs text-slate-600">
              La forma de pago quedó bloqueada con la cotización aceptada.
            </p>
          )}
          {quote?.status === 'accepted' && !paymentMethodsReady && (
            <p className="border-t border-amber-100 bg-amber-50 px-4 py-3 text-xs text-amber-800">
              Esta cotización histórica no conservó la forma de pago. Defínala una vez para habilitar el cobro; quedará auditada y bloqueada.
            </p>
          )}
        </section>
      )}

      <QuotePricingStructure
        itinerary={itinerary}
        busy={busy}
        setBusy={setBusy}
        setError={setActionError}
        onChanged={onChanged}
      />

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 px-5 py-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-content-secondary">Cotización de referencia</p>
            <h3 className="mt-1 text-lg font-bold text-divoc-ink">
              {quote ? `${quote.folio} · v${quote.version}` : 'Sin cotización publicada'}
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Monto de cotización: {fmt.currencyDecimal(quote?.budgetTotal ?? itinerary.quotePricing?.invoiceTotal ?? itinerary.totals.budgetTotal ?? 0)}. Los documentos financieros se administran arriba y no modifican esta versión.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {!quote && (
              <ActionButton onClick={() => openEmailModal(true)} disabled={busy || !pricingReady || !paymentMethodsReady}>
                Publicar y enviar cotización
              </ActionButton>
            )}
            {quote && quote.status !== 'accepted' && (itinerary.quoteHasUnpublishedChanges || quoteExpired) && (
              <ActionButton onClick={() => openEmailModal(true)} disabled={busy || !pricingReady || !paymentMethodsReady}>
                {quoteExpired ? 'Publicar nueva versión y enviar' : 'Publicar cambios como nueva versión y enviar'}
              </ActionButton>
            )}
            {quote && quote.status !== 'accepted' && !itinerary.quoteHasUnpublishedChanges && !quoteExpired && (
              <>
                <button onClick={() => openEmailModal(false)} disabled={busy}
                  className="inline-flex items-center gap-2 rounded-xl border border-blue-200 bg-white px-4 py-2 text-sm font-semibold text-blue-700 disabled:opacity-40">
                  <Mail className="h-4 w-4" /> {latestDelivery?.status === 'failed' ? 'Reintentar envío' : latestDelivery?.status === 'sent' ? 'Reenviar al cliente' : 'Enviar al cliente'}
                </button>
                <PdfButton variant="light" onClick={() => api.reservations.downloadQuotePdf(itinerary.quote!.id, itinerary.quote!.folio)}>
                  Descargar cotización
                </PdfButton>
                {canFinalizeDesign && !quoteExpired && (
                  <ActionButton onClick={() => {
                    setManualAcceptedAt(localDateTimeInput())
                    setManualNote('')
                    setActionError('')
                    setManualModalOpen(true)
                  }} disabled={busy}>Registrar aceptación manual</ActionButton>
                )}
              </>
            )}
            {quote?.status === 'accepted' && (
              <PdfButton variant="light" onClick={() => api.reservations.downloadQuotePdf(quote.id, quote.folio)}>
                Descargar cotización aceptada
              </PdfButton>
            )}
            {canFinalizeDesign && !isDigitalRequest && itinerary.designStatus !== 'confirmed' && (
              <ActionButton onClick={confirmDesignedItinerary} disabled={busy}>Confirmar reservación</ActionButton>
            )}
          </div>
        </div>
        {itinerary.quoteHasUnpublishedChanges && (
          <div className="border-b border-amber-100 bg-amber-50 px-5 py-3 text-xs font-medium text-amber-800">
            Hay cambios posteriores que no están reflejados en la última cotización publicada. Los tramos ya ejecutados conservarán sus importes históricos.
          </div>
        )}
        {!pricingReady && !quote && (
          <div className="border-t border-amber-100 bg-amber-50 px-5 py-3 text-xs font-medium text-amber-800">
            Guarde primero la estructura de cotización para habilitar su publicación y envío.
          </div>
        )}
        {!paymentMethodsReady && quote?.status !== 'accepted' && (
          <div className="border-t border-amber-100 bg-amber-50 px-5 py-3 text-xs font-medium text-amber-800">
            Defina la forma de pago de cada tramo con cobro directo antes de publicar la cotización.
          </div>
        )}
      </section>
      {itinerary.quote?.deliveries?.[0] && (
        <p className="text-xs text-slate-500">
          Última entrega: {itinerary.quote.deliveries[0].channel} · {itinerary.quote.deliveries[0].status}
          {itinerary.quote.deliveries[0].recipient ? ` · ${itinerary.quote.deliveries[0].recipient}` : ''}
        </p>
      )}
      {quote && quote.status !== 'accepted' && !itinerary.quoteHasUnpublishedChanges && (
        <div className={`rounded-xl border px-4 py-3 text-sm ${quoteExpired ? 'border-red-200 bg-red-50 text-red-700' : 'border-amber-200 bg-amber-50 text-amber-800'}`}>
          <p className="font-semibold">{quoteExpired ? 'Cotización vencida' : 'Esperando aceptación del cliente'}</p>
          <p className="mt-1 text-xs">
            {quoteExpired
              ? 'No puede aceptarse. Publique una versión nueva para continuar.'
              : 'La unidad y el chofer se habilitarán después de aceptar esta versión.'}
          </p>
        </div>
      )}
      {quote?.status === 'accepted' && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <p className="font-semibold">Lista para asignación</p>
          <p className="mt-1 text-xs">
            Aceptada {quote.acceptedAt ? fmt.datetime(quote.acceptedAt) : ''}
            {quote.acceptanceChannel ? ` · ${quote.acceptanceChannel}` : ''}
            {quote.acceptanceRecipient ? ` · ${quote.acceptanceRecipient}` : ''}.
          </p>
          {canManageAssignments ? (
            <button type="button" onClick={onGoToAssignment}
              className="mt-3 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white">
              Ir a asignación
            </button>
          ) : (
            <p className="mt-2 text-xs">El servicio espera gestión del Coordinador.</p>
          )}
        </div>
      )}
      {actionError && <p className="text-xs text-red-600">{actionError}</p>}

      {emailModalOpen && (
        <Modal title={emailWillPublish ? (quote ? 'Publicar nueva versión' : 'Publicar cotización') : 'Enviar cotización'} onClose={() => !busy && setEmailModalOpen(false)}>
          <form onSubmit={event => { event.preventDefault(); void publishOrSendQuote() }} className="space-y-4">
            <p className="text-sm text-slate-600">
              {emailWillPublish
                ? 'Se congelará la versión vigente y se enviará un enlace seguro de aceptación de un solo uso.'
                : 'Se generará un enlace seguro nuevo. El enlace anterior se revocará únicamente cuando este correo se entregue correctamente.'}
            </p>
            <div>
              <label htmlFor={`${fieldId}-quote-recipient`} className="mb-1 block text-xs font-semibold text-slate-600">Correo del cliente</label>
              <input id={`${fieldId}-quote-recipient`} type="email" required value={emailRecipient} onChange={event => setEmailRecipient(event.target.value)}
                className="w-full rounded-xl border border-line-control px-3 py-2.5 text-sm" />
            </div>
            {actionError && <p role="alert" className="text-xs text-red-600">{actionError}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEmailModalOpen(false)} disabled={busy} className="rounded-xl border border-slate-200 px-4 py-2 text-sm">Cancelar</button>
              <button type="submit" disabled={busy} className="rounded-xl bg-divoc-navy px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">
                {busy ? 'Enviando…' : emailWillPublish ? 'Publicar y enviar' : 'Enviar'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {manualModalOpen && quote && (
        <Modal title="Registrar aceptación manual" onClose={() => !busy && setManualModalOpen(false)}>
          <form onSubmit={event => { event.preventDefault(); void submitManualAcceptance() }} className="space-y-4">
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              Esta acción es irreversible: confirmará la cotización y convertirá todos los tramos SOL en reservaciones RSV.
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor={`${fieldId}-accept-channel`} className="mb-1 block text-xs font-semibold text-slate-600">Canal</label>
                <select id={`${fieldId}-accept-channel`} value={manualChannel} onChange={event => setManualChannel(event.target.value as typeof manualChannel)}
                  className="w-full rounded-xl border border-line-control px-3 py-2.5 text-sm">
                  <option value="email">Correo electrónico</option>
                  <option value="phone">Teléfono</option>
                  <option value="whatsapp">WhatsApp</option>
                  <option value="in_person">Presencial</option>
                  <option value="other">Otro</option>
                </select>
              </div>
              <div>
                <label htmlFor={`${fieldId}-accepted-at`} className="mb-1 block text-xs font-semibold text-slate-600">Fecha y hora de aceptación</label>
                <input id={`${fieldId}-accepted-at`} type="datetime-local" required value={manualAcceptedAt}
                  min={localDateTimeInput(new Date(quote.publishedAt))} max={localDateTimeInput()}
                  onChange={event => setManualAcceptedAt(event.target.value)}
                  className="w-full rounded-xl border border-line-control px-3 py-2.5 text-sm" />
              </div>
            </div>
            <div>
              <label htmlFor={`${fieldId}-accept-note`} className="mb-1 block text-xs font-semibold text-slate-600">Nota de evidencia</label>
              <textarea id={`${fieldId}-accept-note`} required minLength={3} maxLength={1000} rows={4} value={manualNote}
                onChange={event => setManualNote(event.target.value)} placeholder="Ej. El cliente confirmó por WhatsApp desde su número registrado."
                className="w-full rounded-xl border border-line-control px-3 py-2.5 text-sm" />
            </div>
            {actionError && <p role="alert" className="text-xs text-red-600">{actionError}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setManualModalOpen(false)} disabled={busy} className="rounded-xl border border-slate-200 px-4 py-2 text-sm">Cancelar</button>
              <button type="submit" disabled={busy} className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">
                {busy ? 'Registrando…' : 'Confirmar aceptación'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/*
      <div className={`rounded-xl p-4 border ${itinerary.quote ? 'border-blue-200 bg-blue-50' : 'border-slate-200 bg-white'}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Presupuesto / Cotización</p>
            {itinerary.quote ? (
              <>
                <p className="font-semibold text-divoc-ink">{itinerary.quote.folio} · versión {itinerary.quote.version}</p>
                <p className="text-xs text-slate-500">
                  Publicada {fmt.datetime(itinerary.quote.publishedAt)}
                  {itinerary.quote.acceptedAt ? ` · aceptada ${fmt.datetime(itinerary.quote.acceptedAt)}` : ''}
                </p>
              </>
            ) : (
              <p className="text-sm text-slate-500">Aún no se ha publicado una cotización para el cliente.</p>
            )}
          </div>
          <div className="text-right">
            <p className="text-xs text-content-secondary">Total presupuesto</p>
            <p className="text-lg font-bold text-divoc-ink">
              {itinerary.quote ? fmt.currencyDecimal(itinerary.quote.budgetTotal) : itinerary.totals.budgetTotal ? fmt.currencyDecimal(itinerary.totals.budgetTotal) : '—'}
            </p>
          </div>
        </div>
        {itinerary.quoteHasUnpublishedChanges && (
          <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700">
            Hay cambios en tramos, pasajeros, unidad o presupuesto que no están reflejados en la última cotización publicada.
          </div>
        )}
        {itinerary.quote?.deliveries?.[0] && (
          <p className="mt-3 text-xs text-slate-500">
            Última entrega: {itinerary.quote.deliveries[0].channel} · {itinerary.quote.deliveries[0].status}
            {itinerary.quote.deliveries[0].recipient ? ` · ${itinerary.quote.deliveries[0].recipient}` : ''}
          </p>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <button onClick={publishQuote} disabled={busy}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-40">
            <FileText className="h-3.5 w-3.5" /> {itinerary.quote ? 'Publicar nueva versión' : 'Publicar cotización'}
          </button>
          {itinerary.quote && (
            <>
              <button onClick={sendQuoteEmail} disabled={busy}
                className="inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs font-semibold text-blue-700 disabled:opacity-40">
                <Mail className="h-3.5 w-3.5" /> Enviar email
              </button>
              <button onClick={() => api.reservations.downloadQuotePdf(itinerary.quote!.id, itinerary.quote!.folio)}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-divoc-ink">
                <FileText className="h-3.5 w-3.5" /> Descargar PDF
              </button>
            </>
          )}
        </div>
      </div>

      <div className={`rounded-xl p-4 border ${itinerary.note?.status === 'issued' ? 'border-emerald-200 bg-emerald-50' : 'border-amber-200 bg-amber-50'}`}>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
          {itinerary.note?.status === 'issued'
            ? `Nota emitida · ${itinerary.note.folio} · versión ${itinerary.note.version}`
            : 'Cierre del Servicio'}
        </p>
        <div className="grid grid-cols-2 gap-2 text-sm md:grid-cols-6">
          <div><p className="text-xs text-content-secondary">Presupuesto</p><p className="font-medium">{itinerary.totals.budgetTotal ? fmt.currencyDecimal(itinerary.totals.budgetTotal) : '—'}</p></div>
          <div><p className="text-xs text-content-secondary">WT</p><p className="font-medium">{fmt.currencyDecimal(itinerary.totals.waitingCostTotal)}</p></div>
          <div><p className="text-xs text-content-secondary">Ajuste</p><p className="font-medium">{itinerary.totals.adjustmentTotal ? fmt.currencyDecimal(itinerary.totals.adjustmentTotal) : '—'}</p></div>
          <div><p className="text-xs text-content-secondary">Tarifa cerrada</p><p className="font-medium">{fmt.currencyDecimal(itinerary.totals.fareTotal)}</p></div>
          <div><p className="text-xs text-content-secondary">Propinas</p><p className="font-medium">{fmt.currencyDecimal(itinerary.totals.tipTotal)}</p></div>
          <div><p className="text-xs text-content-secondary">Servicio</p><p className="font-medium">{fmt.currencyDecimal(itinerary.totals.serviceTotal)}</p></div>
          <div><p className="text-xs text-content-secondary">FdH (Fuera de Horario)</p><p className="font-medium">{fmt.currencyDecimal(itinerary.totals.nightTotal)}</p></div>
          <div><p className="text-xs text-content-secondary">IVA</p><p className="font-medium">{fmt.currencyDecimal(itinerary.totals.vatTotal)}</p></div>
          <div><p className="text-xs text-content-secondary">Nota</p><p className="text-lg font-bold">{fmt.currencyDecimal(itinerary.totals.noteTotal)}</p></div>
        </div>
        <p className="mt-2 text-xs text-slate-500">Presupuesto + WT + Ajuste + Propinas = Nota</p>
        {actionError && <p className="mt-2 text-xs text-red-600">{actionError}</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          {itinerary.note?.status === 'issued' ? (
            <>
              <button onClick={() => api.exports.serviceNote(itinerary.note!.id, 'pdf')}
                className="rounded-lg bg-divoc-navy px-3 py-2 text-xs font-semibold text-white">Descargar Nota PDF</button>
              <button onClick={cancelNote} disabled={busy}
                className="rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-600 disabled:opacity-40">Cancelar Nota</button>
            </>
          ) : (
            <button onClick={issueNote} disabled={!itinerary.eligibleForNote || busy}
              className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-40">
              {busy ? 'Emitiendo…' : 'Revisar y emitir Nota'}
            </button>
          )}
        </div>
        {!itinerary.eligibleForNote && itinerary.note?.status !== 'issued' && (
          <p className="mt-2 text-xs text-amber-700">{itinerary.noteBlockReason ?? 'El Servicio aún no está listo para emitir Nota.'}</p>
        )}
      </div>
      */}

      {mergeOpen && (
        <MergeWizard
          itinerary={itinerary}
          candidates={mergeCandidates}
          vehicles={vehicles}
          drivers={drivers}
          targetSegmentId={mergeTargetSegmentId}
          onClose={() => setMergeOpen(false)}
          onMerged={onChanged}
        />
      )}
    </div>
  )
}

// ---------- Detail Drawer ----------

interface ReservationEditFormProps {
  reservation: ReservationDetail
  clients: ClientSummary[]
  rateGroups: RateGroupSummary[]
  rateGroupsLoading: boolean
  rateGroupsError: string
  busy: boolean
  onCancel: () => void
  onSave: (payload: UpdateReservationPayload) => Promise<void>
}

interface ReservationEditValues {
  passengerName: string
  passengerPhone: string
  passengerEmail: string
  clientId: string
  rateGroupId: string
  scheduledAt: string
  scheduledEndAt: string
  isMultiDay: boolean
  pickup: string
  pickupLat: number | null
  pickupLng: number | null
  pickupCountryCode: LocationCountryCode | null
  pickupPlaceId: string | null
  pickupVerificationToken: string | null
  dropoff: string
  dropoffLat: number | null
  dropoffLng: number | null
  dropoffCountryCode: LocationCountryCode | null
  dropoffPlaceId: string | null
  dropoffVerificationToken: string | null
  itineraryPassengerIds: string[]
  passengers: string
  luggage: string
  category: string
  requestedVehicleClass: RateVehicleClass | ''
  dispositionHours: string
  waitingHours: string
  paymentType: PaymentType
  directCollectionMode: 'per_segment' | 'at_end'
  budgetAmount: string
  notes: string
  internalNotes: string
}

function toDateTimeLocal(value: string | null): string {
  if (!value) return ''
  return `${businessDateKey(value)}T${businessTimeValue(value)}`
}

function ReservationEditForm({
  reservation,
  clients,
  rateGroups,
  rateGroupsLoading,
  rateGroupsError,
  busy,
  onCancel,
  onSave,
}: ReservationEditFormProps) {
  const fieldId = useId()
  const passengerManifest = reservation.itinerary.passengerManifest ?? []
  const initialPassengerIds = reservation.passengerAssignments.map(assignment => assignment.itineraryPassenger.id)
  const hasPassengerManifest = passengerManifest.length > 0
  const [values, setValues] = useState<ReservationEditValues>(() => ({
    passengerName: reservation.passengerName,
    passengerPhone: reservation.passengerPhone ?? '',
    passengerEmail: reservation.passengerEmail ?? '',
    clientId: reservation.client?.id ?? '',
    rateGroupId: reservation.itinerary.rateGroupId ?? '',
    scheduledAt: toDateTimeLocal(reservation.scheduledAt),
    scheduledEndAt: toDateTimeLocal(reservation.scheduledEndAt),
    isMultiDay: reservation.isMultiDay,
    pickup: reservation.pickup,
    pickupLat: reservation.pickupLat === null ? null : Number(reservation.pickupLat),
    pickupLng: reservation.pickupLng === null ? null : Number(reservation.pickupLng),
    pickupCountryCode: reservation.pickupCountryCode,
    pickupPlaceId: reservation.pickupPlaceId,
    pickupVerificationToken: null,
    dropoff: reservation.dropoff,
    dropoffLat: reservation.dropoffLat === null ? null : Number(reservation.dropoffLat),
    dropoffLng: reservation.dropoffLng === null ? null : Number(reservation.dropoffLng),
    dropoffCountryCode: reservation.dropoffCountryCode,
    dropoffPlaceId: reservation.dropoffPlaceId,
    dropoffVerificationToken: null,
    itineraryPassengerIds: initialPassengerIds,
    passengers: String(reservation.passengers),
    luggage: String(reservation.luggage),
    category: reservation.category ?? '',
    requestedVehicleClass: reservation.requestedVehicleClass ?? '',
    dispositionHours: reservation.dispositionHours ? String(reservation.dispositionHours) : '',
    waitingHours: reservation.waitingHours ?? '',
    paymentType: reservation.paymentType,
    directCollectionMode: reservation.itinerary.directCollectionMode ?? 'per_segment',
    budgetAmount: reservation.budgetAmount ?? '',
    notes: reservation.notes ?? '',
    internalNotes: reservation.internalNotes ?? '',
  }))
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  function setField<K extends keyof ReservationEditValues>(field: K, value: ReservationEditValues[K]) {
    setValues(current => ({ ...current, [field]: value }))
    setFieldErrors(current => {
      if (!current[field]) return current
      const next = { ...current }
      delete next[field]
      return next
    })
  }

  function setLocation(
    prefix: 'pickup' | 'dropoff',
    location: {
      address: string
      lat: number | null
      lng: number | null
      countryCode: LocationCountryCode | null
      placeId: string | null
      verificationToken: string | null
    },
  ) {
    setValues(current => {
      const nextCategory = current.category === 'foraneo' || current.category === 'disposicion' || current.category === 'cruce_express'
        ? current.category
        : inferGeographicTripCategory(
            prefix === 'pickup' ? location.countryCode : current.pickupCountryCode,
            prefix === 'dropoff' ? location.countryCode : current.dropoffCountryCode,
          ) ?? current.category
      return {
        ...current,
        [prefix]: location.address,
        [`${prefix}Lat`]: location.lat,
        [`${prefix}Lng`]: location.lng,
        [`${prefix}CountryCode`]: location.countryCode,
        [`${prefix}PlaceId`]: location.placeId,
        [`${prefix}VerificationToken`]: location.verificationToken,
        category: nextCategory,
      }
    })
    setFieldErrors(current => {
      if (!current[prefix]) return current
      const next = { ...current }
      delete next[prefix]
      return next
    })
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (hasPassengerManifest && values.itineraryPassengerIds.length === 0) {
      setFieldErrors({ itineraryPassengerIds: 'Seleccione al menos un pasajero para el tramo.' })
      return
    }
    const passengerAssignmentChanged = initialPassengerIds.length !== values.itineraryPassengerIds.length
      || initialPassengerIds.some(id => !values.itineraryPassengerIds.includes(id))
    const payload = {
      ...(hasPassengerManifest
        ? (passengerAssignmentChanged ? { itineraryPassengerIds: values.itineraryPassengerIds } : {})
        : {
            passengerName: values.passengerName.trim(),
            passengerPhone: values.passengerPhone.trim() || null,
            passengerEmail: values.passengerEmail.trim() || null,
            passengers: Number(values.passengers),
          }),
      clientId: values.clientId || null,
      rateGroupId: values.rateGroupId || null,
      pickup: values.pickup.trim(),
      pickupLat: values.pickupLat,
      pickupLng: values.pickupLng,
      pickupCountryCode: values.pickupCountryCode,
      pickupPlaceId: values.pickupPlaceId,
      pickupVerificationToken: values.pickupVerificationToken,
      dropoff: values.dropoff.trim(),
      dropoffLat: values.dropoffLat,
      dropoffLng: values.dropoffLng,
      dropoffCountryCode: values.dropoffCountryCode,
      dropoffPlaceId: values.dropoffPlaceId,
      dropoffVerificationToken: values.dropoffVerificationToken,
      luggage: Number(values.luggage),
      category: values.category || null,
      ...(values.requestedVehicleClass === 'suv_blindada'
        && reservation.requestedVehicleClass === 'suv_blindada'
        ? {}
        : { requestedVehicleClass: values.requestedVehicleClass || null }),
      dispositionHours: values.category === 'disposicion' && values.dispositionHours
        ? Number(values.dispositionHours)
        : null,
      waitingHours: values.waitingHours === '' ? null : Number(values.waitingHours),
      paymentType: values.paymentType,
      ...(values.directCollectionMode !== (reservation.itinerary.directCollectionMode ?? 'per_segment') ? { directCollectionMode: values.directCollectionMode } : {}),
      budgetAmount: values.budgetAmount === '' ? null : Number(values.budgetAmount),
      notes: values.notes.trim() || null,
      internalNotes: values.internalNotes.trim() || null,
    }

    const parsed = updateReservationSchema.safeParse(payload)
    if (!parsed.success) {
      const errors: Record<string, string> = {}
      for (const issue of parsed.error.issues) {
        const field = String(issue.path[0] ?? 'form')
        if (!errors[field]) errors[field] = issue.message
      }
      if (values.isMultiDay && !values.scheduledEndAt) {
        errors.scheduledEndAt = 'La fecha y hora final es requerida para un servicio multidía.'
      }
      if (values.category === 'disposicion' && !values.dispositionHours) {
        errors.dispositionHours = 'Seleccione 8 o 12 horas de disposición.'
      }
      setFieldErrors(errors)
      return
    }

    if (values.isMultiDay && !values.scheduledEndAt) {
      setFieldErrors({ scheduledEndAt: 'La fecha y hora final es requerida para un servicio multidía.' })
      return
    }
    if (values.category === 'disposicion' && !values.dispositionHours) {
      setFieldErrors({ dispositionHours: 'Seleccione 8 o 12 horas de disposición.' })
      return
    }

    setFieldErrors({})
    await onSave(parsed.data)
  }

  const inputClass = 'w-full rounded-lg border border-line-control px-3 py-2 text-sm text-divoc-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2'
  const labelClass = 'mb-1 block text-xs font-semibold uppercase tracking-wide text-content-secondary'
  const errorClass = 'mt-1 text-xs text-red-500'

  return (
    <form onSubmit={submit} className="mb-6 rounded-xl border border-divoc-gold/30 bg-amber-50/40 p-4">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-divoc-ink">Editar reservación</p>
          <p className="text-xs text-slate-500">Los cambios se aplicarán únicamente a este tramo.</p>
        </div>
        <span className="text-xs font-medium text-content-secondary">{reservation.folio}</span>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {hasPassengerManifest ? (
          <div className="md:col-span-2">
            <p className={labelClass}>Pasajeros del tramo *</p>
            <div className="grid grid-cols-1 gap-2 rounded-lg border border-line-control bg-white p-3 md:grid-cols-2">
              {passengerManifest.map(passenger => (
                <label key={passenger.id} className="flex items-start gap-2 rounded-lg px-2 py-1.5 text-sm text-divoc-ink hover:bg-slate-50">
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    checked={values.itineraryPassengerIds.includes(passenger.id)}
                    onChange={event => setField(
                      'itineraryPassengerIds',
                      event.target.checked
                        ? [...values.itineraryPassengerIds, passenger.id]
                        : values.itineraryPassengerIds.filter(id => id !== passenger.id),
                    )}
                  />
                  <span>
                    <span className="block font-medium">{passenger.name}</span>
                    {(passenger.phone || passenger.email) && (
                      <span className="block text-xs text-content-secondary">
                        {[passenger.phone, passenger.email].filter(Boolean).join(' · ')}
                      </span>
                    )}
                  </span>
                </label>
              ))}
            </div>
            {fieldErrors.itineraryPassengerIds && <p className={errorClass}>{fieldErrors.itineraryPassengerIds}</p>}
          </div>
        ) : (
          <>
            <div className="md:col-span-2">
              <label className={labelClass} htmlFor={`${fieldId}-passenger-name`}>Nombre del pasajero *</label>
              <input id={`${fieldId}-passenger-name`} className={inputClass} value={values.passengerName} onChange={e => setField('passengerName', e.target.value)} />
              {fieldErrors.passengerName && <p className={errorClass}>{fieldErrors.passengerName}</p>}
            </div>
            <div>
              <label className={labelClass} htmlFor={`${fieldId}-telefono`}>Teléfono</label>
              <input id={`${fieldId}-telefono`} className={inputClass} value={values.passengerPhone} onChange={e => setField('passengerPhone', e.target.value)} />
              {fieldErrors.passengerPhone && <p className={errorClass}>{fieldErrors.passengerPhone}</p>}
            </div>
            <div>
              <label className={labelClass} htmlFor={`${fieldId}-correo`}>Correo</label>
              <input id={`${fieldId}-correo`} type="email" className={inputClass} value={values.passengerEmail} onChange={e => setField('passengerEmail', e.target.value)} />
              {fieldErrors.passengerEmail && <p className={errorClass}>{fieldErrors.passengerEmail}</p>}
            </div>
          </>
        )}
        <div className="md:col-span-2">
          <label className={labelClass} htmlFor={`${fieldId}-cliente`}>Cliente</label>
          <select id={`${fieldId}-cliente`} className={inputClass} value={values.clientId} onChange={e => setField('clientId', e.target.value)}>
            <option value="">Sin cliente asociado</option>
            {reservation.client && !clients.some(client => client.id === reservation.client?.id) && (
              <option value={reservation.client.id}>{reservation.client.name}</option>
            )}
            {clients.map(client => (
              <option key={client.id} value={client.id}>{client.commercialName ?? client.name}</option>
            ))}
          </select>
          {fieldErrors.clientId && <p className={errorClass}>{fieldErrors.clientId}</p>}
        </div>
        <div className="md:col-span-2">
          <label className={labelClass} htmlFor={`${fieldId}-corp`}>CORP del servicio</label>
          <select
            id={`${fieldId}-corp`}
            className={inputClass}
            value={values.rateGroupId}
            onChange={e => setField('rateGroupId', e.target.value)}
            disabled={rateGroupsLoading}
          >
            <option value="">{rateGroupsLoading ? 'Cargando CORP…' : 'Sin CORP asignado'}</option>
            {reservation.itinerary.rateGroupId
              && !rateGroups.some(group => group.id === reservation.itinerary.rateGroupId) && (
                <option value={reservation.itinerary.rateGroupId}>
                  {reservation.itinerary.rateGroupName ?? 'CORP vigente'}
                </option>
              )}
            {rateGroups.map(group => (
              <option key={group.id} value={group.id}>{group.name}</option>
            ))}
          </select>
          <p className="mt-1 text-xs text-content-secondary">
            El CORP define el tarifario del servicio y el cambio aplica a todos sus tramos.
          </p>
          {rateGroupsError && <p className={errorClass}>{rateGroupsError}</p>}
          {fieldErrors.rateGroupId && <p className={errorClass}>{fieldErrors.rateGroupId}</p>}
        </div>
        <p className="text-xs text-content-secondary md:col-span-2">Para ajustar las fechas, use Cambiar horario programado en el detalle del servicio.</p>
        <div className={values.isMultiDay ? '' : 'md:col-span-2'}>
          <label className={labelClass} htmlFor={`${fieldId}-categoria`}>Categoría</label>
          <select id={`${fieldId}-categoria`} className={inputClass} value={values.category} onChange={e => setField('category', e.target.value)}>
            <option value="">Sin categoría</option>
            {reservation.category && !BOOKABLE_TRIP_CATEGORIES.includes(reservation.category as never) && (
              <option value={reservation.category}>{TRIP_CATEGORY_LABELS[reservation.category]} (histórico)</option>
            )}
            {BOOKABLE_TRIP_CATEGORIES.map(category => <option key={category} value={category}>{TRIP_CATEGORY_LABELS[category]}</option>)}
          </select>
          {fieldErrors.category && <p className={errorClass}>{fieldErrors.category}</p>}
        </div>
        {values.category === 'disposicion' && (
          <div>
            <label className={labelClass} htmlFor={`${fieldId}-horas-de-disposicion`}>Horas de disposición *</label>
            <select id={`${fieldId}-horas-de-disposicion`} className={inputClass} value={values.dispositionHours} onChange={e => setField('dispositionHours', e.target.value)}>
              <option value="">Seleccione una duración</option>
              {DISPOSITION_HOURS_OPTIONS.map(hours => <option key={hours} value={hours}>{hours} horas</option>)}
            </select>
            {fieldErrors.dispositionHours && <p className={errorClass}>{fieldErrors.dispositionHours}</p>}
          </div>
        )}
        <div className="md:col-span-2">
          <label className={labelClass} htmlFor={`${fieldId}-origen`}>Origen *</label>
          <LocationAutocomplete
            id={`${fieldId}-origen`}
            className={inputClass}
            value={values.pickup}
            onChange={address => setLocation('pickup', {
              address, lat: null, lng: null, countryCode: null, placeId: null, verificationToken: null,
            })}
            onSelect={suggestion => setLocation('pickup', {
              address: suggestion.label,
              lat: suggestion.lat,
              lng: suggestion.lon,
              countryCode: suggestion.countryCode,
              placeId: suggestion.placeId,
              verificationToken: suggestion.verificationToken,
            })}
          />
          {fieldErrors.pickup && <p className={errorClass}>{fieldErrors.pickup}</p>}
        </div>
        <div className="md:col-span-2">
          <label className={labelClass} htmlFor={`${fieldId}-destino`}>Destino *</label>
          <LocationAutocomplete
            id={`${fieldId}-destino`}
            className={inputClass}
            value={values.dropoff}
            onChange={address => setLocation('dropoff', {
              address, lat: null, lng: null, countryCode: null, placeId: null, verificationToken: null,
            })}
            onSelect={suggestion => setLocation('dropoff', {
              address: suggestion.label,
              lat: suggestion.lat,
              lng: suggestion.lon,
              countryCode: suggestion.countryCode,
              placeId: suggestion.placeId,
              verificationToken: suggestion.verificationToken,
            })}
          />
          {fieldErrors.dropoff && <p className={errorClass}>{fieldErrors.dropoff}</p>}
        </div>
        {!hasPassengerManifest && (
          <div>
            <label className={labelClass} htmlFor={`${fieldId}-pasajeros`}>Pasajeros *</label>
            <input id={`${fieldId}-pasajeros`} type="number" min="1" max="20" className={inputClass} value={values.passengers} onChange={e => setField('passengers', e.target.value)} />
            {fieldErrors.passengers && <p className={errorClass}>{fieldErrors.passengers}</p>}
          </div>
        )}
        <div>
          <label className={labelClass} htmlFor={`${fieldId}-equipaje`}>Equipaje</label>
          <input id={`${fieldId}-equipaje`} type="number" min="0" max="20" className={inputClass} value={values.luggage} onChange={e => setField('luggage', e.target.value)} />
          {fieldErrors.luggage && <p className={errorClass}>{fieldErrors.luggage}</p>}
        </div>
        <div>
          <label className={labelClass} htmlFor={`${fieldId}-vehiculo-solicitado`}>Vehículo solicitado</label>
          <select
            id={`${fieldId}-vehiculo-solicitado`}
            className={inputClass}
            value={values.requestedVehicleClass}
            onChange={e => setField('requestedVehicleClass', e.target.value as RateVehicleClass | '')}
          >
            <option value="">Sin preferencia</option>
            {reservation.requestedVehicleClass === 'suv_blindada' && (
              <option value="suv_blindada">{RATE_VEHICLE_CLASS_LABELS.suv_blindada}</option>
            )}
            {RATE_VEHICLE_CLASSES.map(vehicleClass => (
              <option key={vehicleClass} value={vehicleClass}>{RATE_VEHICLE_CLASS_LABELS[vehicleClass]}</option>
            ))}
          </select>
          {fieldErrors.requestedVehicleClass && <p className={errorClass}>{fieldErrors.requestedVehicleClass}</p>}
        </div>
        <div>
          <label className={labelClass} htmlFor={`${fieldId}-espera-cotizada-horas`}>Espera cotizada (horas)</label>
          <input id={`${fieldId}-espera-cotizada-horas`} type="number" min="0" max="48" step="0.5" className={inputClass} value={values.waitingHours} onChange={e => setField('waitingHours', e.target.value)} />
          {fieldErrors.waitingHours && <p className={errorClass}>{fieldErrors.waitingHours}</p>}
        </div>
        <div>
          <label className={labelClass} htmlFor={`${fieldId}-tipo-de-pago`}>Tipo de pago *</label>
          <select id={`${fieldId}-tipo-de-pago`} className={inputClass} value={values.paymentType} onChange={e => setField('paymentType', e.target.value as PaymentType)}>
            {PAYMENT_TYPES.map(type => <option key={type} value={type}>{PAYMENT_TYPE_LABELS[type]}</option>)}
          </select>
          {fieldErrors.paymentType && <p className={errorClass}>{fieldErrors.paymentType}</p>}
          {values.paymentType === 'direct' && reservation.itinerary.segmentCount > 1 && (
            <DirectCollectionModeSelector value={values.directCollectionMode} onChange={value => setField('directCollectionMode', value)} />
          )}
        </div>
        <div className="md:col-span-2">
          <label className={labelClass} htmlFor={`${fieldId}-presupuesto-del-tramo-mxn`}>Presupuesto del tramo (MXN)</label>
          <input id={`${fieldId}-presupuesto-del-tramo-mxn`}
            type="number"
            min="0"
            max="999999.99"
            step="0.01"
            className={inputClass}
            value={values.budgetAmount}
            disabled={reservation.category === 'foraneo'}
            onChange={e => setField('budgetAmount', e.target.value)}
            placeholder="Capture la cotización para evaluar el límite de crédito"
          />
          <p className="mt-1 text-xs text-content-secondary">
            En servicios CxC, guardar este importe revisa el crédito del cliente sin bloquear la reservación.
          </p>
          {fieldErrors.budgetAmount && <p className={errorClass}>{fieldErrors.budgetAmount}</p>}
        </div>
        <div className="md:col-span-2">
          <label className={labelClass} htmlFor={`${fieldId}-notas-del-servicio`}>Notas del servicio</label>
          <textarea id={`${fieldId}-notas-del-servicio`} rows={2} className={`${inputClass} resize-none`} value={values.notes} onChange={e => setField('notes', e.target.value)} />
          {fieldErrors.notes && <p className={errorClass}>{fieldErrors.notes}</p>}
        </div>
        <div className="md:col-span-2">
          <label className={labelClass} htmlFor={`${fieldId}-notas-internas`}>Notas internas</label>
          <textarea id={`${fieldId}-notas-internas`} rows={2} className={`${inputClass} resize-none`} value={values.internalNotes} onChange={e => setField('internalNotes', e.target.value)} />
          {fieldErrors.internalNotes && <p className={errorClass}>{fieldErrors.internalNotes}</p>}
        </div>
      </div>

      <div className="mt-5 flex flex-wrap gap-2 border-t border-divoc-gold/20 pt-4">
        <button type="submit" disabled={busy}
          className="flex items-center gap-1.5 rounded-xl bg-divoc-gold px-4 py-2 text-sm font-semibold text-divoc-navy transition hover:opacity-90 disabled:opacity-40">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Guardar cambios
        </button>
        <button type="button" onClick={onCancel} disabled={busy}
          className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm text-slate-600 transition hover:border-slate-300 disabled:opacity-40">
          Cancelar edición
        </button>
      </div>
    </form>
  )
}

function DetailModal({ id, onClose, onUpdated, onOpenSegment }: {
  id: string
  onClose: () => void
  onUpdated: () => void
  onOpenSegment: (reservationId: string) => void
}) {
  const fieldId = useId()
  const navigate = useNavigate()
  const { user } = useAuth()
  const { notifications } = useNotifications()
  const connectionState = useOpsConnectionState()
  const canManageAssignments = canManageOperationalAssignments(user)
  const [res, setRes] = useState<ReservationDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [drivers, setDrivers] = useState<DriverSummary[]>([])
  const [vehicles, setVehicles] = useState<VehicleSummary[]>([])
  const [patrimonialRecords, setPatrimonialRecords] = useState<PatrimonialRecord[]>([])
  const [clients, setClients] = useState<ClientSummary[]>([])
  const [rateGroups, setRateGroups] = useState<RateGroupSummary[]>([])
  const [rateGroupsLoading, setRateGroupsLoading] = useState(true)
  const [rateGroupsError, setRateGroupsError] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [isEditing, setIsEditing] = useState(false)
  const [scheduleEditing, setScheduleEditing] = useState(false)
  const [cancelReason, setCancelReason] = useState('')
  const [showCancel, setShowCancel] = useState(false)
  const [showAssign, setShowAssign] = useState(false)
  const [showComplete, setShowComplete] = useState(false)
  const [assignDriverId, setAssignDriverId] = useState('')
  const [assignVehicleId, setAssignVehicleId] = useState('')
  const [fare, setFare] = useState('')
  const [tip, setTip] = useState('0')
  const [tipPercent, setTipPercent] = useState<0 | 10 | 15 | 20>(0)
  const [paymentMethod, setPaymentMethod] = useState('cash')
  const [paymentRequest, setPaymentRequest] = useState<PaymentRequestView | null>(null)
  const [advanceAmount, setAdvanceAmount] = useState('')
  const [advanceMethod, setAdvanceMethod] = useState<PaymentMethod>('transfer')
  const [advanceReference, setAdvanceReference] = useState('')
  const [overrideReason, setOverrideReason] = useState('')
  const [fiscalUuid, setFiscalUuid] = useState('')
  const [fiscalFolio, setFiscalFolio] = useState('')
  const [fiscalPdfUrl, setFiscalPdfUrl] = useState('')
  const [fiscalXmlUrl, setFiscalXmlUrl] = useState('')
  const [events, setEvents] = useState<ReservationEvent[]>([])
  const [correctionReason, setCorrectionReason] = useState('')
  const [assignWarnings, setAssignWarnings] = useState<string[]>([])
  const [activeTab, setActiveTab] = useState('detalles')
  const [itinerary, setItinerary] = useState<ItineraryView | null>(null)
  const [itineraryLoading, setItineraryLoading] = useState(false)
  const [itineraryError, setItineraryError] = useState('')

  const refreshReservation = useCallback(async () => {
    const [detailResult, eventsResult, paymentRequestResult] = await Promise.allSettled([
      api.reservations.get(id),
      api.reservations.events(id),
      api.reservations.getPaymentRequest(id),
    ])

    if (detailResult.status === 'fulfilled') {
      setRes(detailResult.value.reservation)
      setError('')
    } else {
      setError(detailResult.reason instanceof Error ? detailResult.reason.message : 'No se pudo actualizar la reservación')
    }
    if (eventsResult.status === 'fulfilled') setEvents(eventsResult.value.events)
    if (paymentRequestResult.status === 'fulfilled') setPaymentRequest(paymentRequestResult.value.paymentRequest)
  }, [id])

  const externalUpdate = useRealtimeRefresh(
    ['reservations', 'itineraries', 'payments'],
    refreshReservation,
    {
      connectionState,
      entityId: id,
      dirty: scheduleEditing || isEditing || showCancel || showAssign || showComplete || correctionReason.trim().length > 0,
    },
  )

  useEffect(() => {
    setLoading(true)
    void refreshReservation().finally(() => setLoading(false))

    if (canManageAssignments) {
      api.drivers.list({ status: 'available', limit: 100 }).then(d => setDrivers(d.data)).catch(() => {})
      api.vehicles.list({ status: 'available', limit: 100 }).then(v => setVehicles(v.data)).catch(() => {})
      api.patrimonial.list({ active: true, limit: 100 }).then(result => setPatrimonialRecords(result.data)).catch(() => {})
    } else {
      setDrivers([])
      setVehicles([])
      setPatrimonialRecords([])
    }
    api.clients.list({ limit: 100 }).then(c => setClients(c.data)).catch(() => {})
    setRateGroupsLoading(true)
    api.rateGroups.list()
      .then(({ data }) => {
        setRateGroups(data.filter(group => group.systemKey == null))
        setRateGroupsError('')
      })
      .catch((rateGroupsLoadError: Error) => {
        setRateGroupsError(`No se pudo cargar el catálogo de CORP: ${rateGroupsLoadError.message}`)
      })
      .finally(() => setRateGroupsLoading(false))
  }, [canManageAssignments, id, refreshReservation])

  // Switching between reservations shouldn't leave the previous one's tab/tramos state showing
  useEffect(() => {
    setActiveTab('detalles')
    setScheduleEditing(false)
    setIsEditing(false)
    setItinerary(null)
    setItineraryError('')
  }, [id])

  useEffect(() => {
    if (activeTab !== 'servicio' || itinerary || itineraryLoading || itineraryError) return
    setItineraryLoading(true)
    api.reservations.getItinerary(id)
      .then(r => setItinerary(r.itinerary))
      .catch(e => setItineraryError((e as Error).message))
      .finally(() => setItineraryLoading(false))
  }, [activeTab, id, itinerary, itineraryError, itineraryLoading])

  async function refreshItinerary() {
    setItineraryLoading(true)
    setItineraryError('')
    try {
      const result = await api.reservations.getItinerary(id)
      setItinerary(result.itinerary)
    } catch (e) {
      setItineraryError((e as Error).message)
    } finally {
      setItineraryLoading(false)
    }
  }

  async function action(fn: () => Promise<{ reservation: ReservationDetail }>) {
    setBusy(true); setError('')
    try {
      const r = await fn()
      setRes(r.reservation)
      api.reservations.events(id).then(result => setEvents(result.events)).catch(() => {})
      onUpdated()
      setShowCancel(false); setShowAssign(false); setShowComplete(false)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function saveReservation(payload: UpdateReservationPayload) {
    setBusy(true)
    setError('')
    try {
      const result = await api.reservations.update(id, payload)
      setRes(result.reservation)
      setIsEditing(false)
      api.reservations.events(id).then(response => setEvents(response.events)).catch(() => {})
      onUpdated()
    } catch (saveError) {
      setError((saveError as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function ensurePaymentRequest() {
    setBusy(true)
    setError('')
    try {
      const result = await api.reservations.ensurePaymentRequest(id)
      setPaymentRequest(result.paymentRequest)
    } catch (requestError) {
      setError((requestError as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function changeFiscalTreatment(fiscalTreatment: FiscalTreatment) {
    if (!paymentRequest) return
    setBusy(true)
    setError('')
    try {
      const result = await api.reservations.updatePaymentRequest(paymentRequest.id, { fiscalTreatment })
      setPaymentRequest(result.paymentRequest)
    } catch (requestError) {
      setError((requestError as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function recordAdvancePayment() {
    if (!paymentRequest) return
    const amount = Number(advanceAmount)
    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Captura un monto de anticipo mayor a cero')
      return
    }
    setBusy(true)
    setError('')
    try {
      const result = await api.reservations.recordAdvancePayment(paymentRequest.id, {
        amount,
        method: advanceMethod,
        reference: advanceReference.trim() || undefined,
        receivedAt: new Date().toISOString(),
        idempotencyKey: crypto.randomUUID(),
      })
      setPaymentRequest(result.paymentRequest)
      setAdvanceAmount('')
      setAdvanceReference('')
      api.reservations.events(id).then(response => setEvents(response.events)).catch(() => {})
      onUpdated()
    } catch (requestError) {
      setError((requestError as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function authorizeAdvanceOverride() {
    if (overrideReason.trim().length < 5) {
      setError('Captura un motivo de al menos 5 caracteres')
      return
    }
    setBusy(true)
    setError('')
    try {
      await api.reservations.overrideAdvanceRequirement(id, overrideReason.trim())
      setOverrideReason('')
      await refreshReservation()
      onUpdated()
    } catch (requestError) {
      setError((requestError as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function registerAdvanceFiscalDocument() {
    if (!paymentRequest || !fiscalUuid.trim()) {
      setError('Captura el UUID del documento fiscal')
      return
    }
    setBusy(true)
    setError('')
    try {
      const result = await api.reservations.registerAdvanceFiscalDocument(paymentRequest.id, {
        purpose: paymentRequest.fiscalTreatment === 'tax_advance' ? 'advance' : 'payment_receipt',
        folio: fiscalFolio.trim() || undefined,
        uuid: fiscalUuid.trim(),
        issuedAt: new Date().toISOString(),
        pdfUrl: fiscalPdfUrl.trim() || undefined,
        xmlUrl: fiscalXmlUrl.trim() || undefined,
      })
      setPaymentRequest(result.paymentRequest)
      setFiscalUuid('')
      setFiscalFolio('')
      setFiscalPdfUrl('')
      setFiscalXmlUrl('')
      onUpdated()
    } catch (requestError) {
      setError((requestError as Error).message)
    } finally {
      setBusy(false)
    }
  }

  function reviewFinancialClose() {
    if (res?.category === 'foraneo') { setFare(res.suggestedFare ?? '') }
    else if (!fare) {
      if (res?.suggestedFare) setFare(res.suggestedFare)
      else if (res?.paymentType === 'courtesy') setFare('0')
    }
    setActiveTab('detalles')
    setShowComplete(true)
  }

  if (loading) return <Drawer title="Reservación" onClose={onClose}><Spinner className="py-12" /></Drawer>
  if (!res) return <Drawer title="Error" onClose={onClose}><p className="text-red-500 text-sm">{error}</p></Drawer>

  const s = res.status
  const assignmentStart = new Date(res.scheduledAt).getTime()
  const assignmentEnd = res.scheduledEndAt
    ? new Date(res.scheduledEndAt).getTime()
    : assignmentStart + AVERAGE_SERVICE_DURATION_MIN * 60_000
  const overlapsAssignment = (start: number, end: number) => assignmentStart < end && assignmentEnd > start
  const eligibleAssignmentVehicles = vehicles.filter(vehicle => !patrimonialRecords.some(record => {
    if (record.vehicle.id !== vehicle.id) return false
    const start = new Date(record.startedAt).getTime()
    const end = record.availabilityMode === 'immediate_hold'
      ? Number.POSITIVE_INFINITY
      : record.estimatedEndAt ? new Date(record.estimatedEndAt).getTime() : Number.POSITIVE_INFINITY
    return overlapsAssignment(start, end)
  }))
  const eligibleAssignmentDrivers = drivers.filter(driver => !patrimonialRecords.some(record => {
    const dropoffStart = new Date(record.startedAt).getTime()
    if (record.dropoffDriverId === driver.id && overlapsAssignment(
      dropoffStart, dropoffStart + record.dropoffDurationMinutes * 60_000,
    )) return true
    if (!record.estimatedEndAt || record.pickupDriverId !== driver.id) return false
    const pickupStart = new Date(record.estimatedEndAt).getTime()
    return overlapsAssignment(pickupStart, pickupStart + record.pickupDurationMinutes * 60_000)
  }))
  const reservationNotifications = notifications.filter(notification => (
    notification.reservation?.id === id && notification.status !== 'resolved'
  ))
  const segmentPassengers = res.passengerAssignments.map(assignment => assignment.itineraryPassenger)
  const showTramosTab = res.itinerary.segmentCount > 1
  const tabs = [
    { key: 'detalles', label: 'Detalles y acciones' },
    { key: 'bitacora', label: 'Bitácora' },
    { key: 'servicio', label: 'Cierre y documentos' },
  ]

  return (
    <Drawer
      title={res.requestDraft && res.sourceRequest ? `Solicitud ${res.sourceRequest.folio}` : `Reservación ${res.folio}`}
      subtitle={showTramosTab ? `Servicio ${res.itinerary.folio} · tramo ${res.itinerarySequence}/${res.itinerary.segmentCount}` : undefined}
      onClose={onClose}
      width="xl"
      tabs={tabs}
      activeTab={activeTab}
      onTabChange={setActiveTab}
    >
      {user?.role === 'admin' && (res.manuallyRegularizedAt || ['cancelled','pending','confirmed','assigned'].includes(res.status)) && <button className="mb-4 rounded-xl border border-divoc-gold px-4 py-2 font-medium" onClick={() => navigate(`/reservaciones/${res.id}/regularizar`)}>{res.manuallyRegularizedAt ? 'Ver regularización / registrar cobro' : 'Regularizar servicio realizado'}</button>}
      {res.manuallyRegularizedAt && <p className="mb-4 rounded-xl bg-emerald-50 p-3 font-medium text-emerald-800">Realizado – regularización manual</p>}
      {res.registrationMode === 'historical' && <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"><strong>Servicio extemporáneo</strong><p>{res.historicalReason}</p><p>Capturado: {fmt.datetime(res.createdAt)}. Consulte las fechas y pagos originales en la bitácora.</p></div>}
      {externalUpdate.updateAvailable && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <span>Hay una versión más reciente. Tus cambios locales se conservaron.</span>
          <button
            type="button"
            onClick={() => { void externalUpdate.reload() }}
            className="shrink-0 font-semibold underline underline-offset-2"
          >
            Recargar
          </button>
        </div>
      )}
      {error && (
        <div className="mb-4 flex items-center gap-2 bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-red-600 text-sm">
          <AlertCircle className="w-4 h-4 shrink-0" /> {error}
        </div>
      )}

      {reservationNotifications.length > 0 && (
        <div className="mb-5 space-y-3">
          {reservationNotifications.map(notification => (
            <NotificationCard key={notification.id} notification={notification} />
          ))}
        </div>
      )}

      {/* Non-blocking scheduling-conflict warnings — client wants multi-assignment
          to stay possible, just flagged before ops confirms it */}
      {assignWarnings.length > 0 && (
        <div className="mb-4 space-y-1.5 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
          {assignWarnings.map((w, i) => (
            <div key={i} className="flex items-start gap-2 text-amber-700 text-sm">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" /> {w}
            </div>
          ))}
          <button onClick={() => setAssignWarnings([])} className="text-xs text-amber-600 underline">
            Descartar aviso
          </button>
        </div>
      )}

      {activeTab === 'detalles' && (
      <>
      {/* Status + Channel */}
      <div className="flex items-center gap-3 mb-6">
        <span className="text-xs px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold">
          {res.requestDraft ? 'Solicitud' : res.status === 'confirmed' ? 'Reservación confirmada' : 'Reservación en diseño'}
        </span>
        <StatusBadge status={res.manuallyRegularizedAt ? "manual_completed" : res.status} />
        {res.operationalStatus && (
          <span className={`text-xs px-2.5 py-0.5 rounded-full font-medium ${OPERATIONAL_STATUS_CLASSES[res.operationalStatus]}`}>
            {res.manuallyRegularizedAt ? "Realizado – regularización manual" : OPERATIONAL_STATUS_LABELS[res.operationalStatus]}
          </span>
        )}
        {!res.sourceRequest && (
          <span className="text-xs px-2.5 py-0.5 rounded-full bg-status-neutral-bg text-status-neutral font-medium uppercase">
            {res.channel}
          </span>
        )}
        {res.sourceRequest && (
          <span className="text-xs px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-700 font-bold">
            {res.sourceRequest.origin === 'client_portal' ? 'DIVOC-CLIENT' : 'CDIVOC.COM'}
          </span>
        )}
        <WaitingTimeBadge
          sessionType={res.waitingTimeSessionType}
          sessionStartedAt={res.waitingTimeSessionStartedAt}
          marksCount={res.waitingTimeMarksCount}
        />
        {!res.requestDraft && !isEditing && ['pending', 'confirmed'].includes(res.status) && (
          <button
            onClick={() => {
              setError('')
              setShowAssign(false)
              setShowCancel(false)
              setIsEditing(true)
            }}
            disabled={busy}
            className="ml-auto flex items-center gap-1.5 rounded-xl border border-divoc-gold/40 px-3 py-2 text-sm font-semibold text-divoc-ink transition hover:bg-amber-50 disabled:opacity-40"
          >
            <Pencil className="h-4 w-4 text-divoc-gold" />
            Editar reservación
          </button>
        )}
      </div>

      {isEditing ? (
        <ReservationEditForm
          key={res.id}
          reservation={res}
          clients={clients}
          rateGroups={rateGroups}
          rateGroupsLoading={rateGroupsLoading}
          rateGroupsError={rateGroupsError}
          busy={busy}
          onCancel={() => {
            setError('')
            setIsEditing(false)
          }}
          onSave={saveReservation}
        />
      ) : (
      <>
      {/* Two-column info */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4 text-sm mb-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-content-secondary mb-0.5">Pasajeros del tramo · {res.passengers} pax</p>
          {segmentPassengers.length > 0 ? (
            <div className="space-y-1.5">
              {segmentPassengers.map(passenger => (
                <div key={passenger.id}>
                  <p className="font-medium text-divoc-ink">{passenger.name}</p>
                  {(passenger.phone || passenger.email) && (
                    <p className="text-slate-500">{[passenger.phone, passenger.email].filter(Boolean).join(' · ')}</p>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <>
              <p className="font-medium text-divoc-ink">{res.passengerName}</p>
              {res.passengerPhone && <p className="text-slate-500">{res.passengerPhone}</p>}
              {res.passengerEmail && <p className="text-slate-500">{res.passengerEmail}</p>}
            </>
          )}
        </div>
        <ServiceSchedulePanel key={res.id} reservation={res} events={events}
          canEdit={Boolean(user && ['admin', 'ops', 'coordinador'].includes(user.role))}
          onEditing={setScheduleEditing} onSaved={async () => { await refreshReservation(); setItinerary(null); onUpdated() }} />
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-content-secondary mb-0.5">Origen</p>
          <p className="text-divoc-ink">{res.pickup}</p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-content-secondary mb-0.5">Destino</p>
          <p className="text-divoc-ink">{res.dropoff}</p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-content-secondary mb-0.5">Equipaje</p>
          <p className="text-divoc-ink">{res.luggage} maleta{res.luggage === 1 ? '' : 's'}</p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-content-secondary mb-0.5">Vehículo solicitado</p>
          <p className="text-divoc-ink">
            {res.requestedVehicleClass ? RATE_VEHICLE_CLASS_LABELS[res.requestedVehicleClass] : 'Sin preferencia'}
          </p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-content-secondary mb-0.5">CORP del servicio</p>
          <p className="font-medium text-divoc-ink">{res.itinerary.rateGroupName ?? 'Sin CORP asignado'}</p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-content-secondary mb-0.5">Categoría</p>
          <p className="text-divoc-ink">
            {res.category ? TRIP_CATEGORY_LABELS[res.category] : 'Sin categoría'}
            {res.dispositionHours ? ` · ${res.dispositionHours} horas` : ''}
          </p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-content-secondary mb-0.5">Espera cotizada</p>
          <p className="text-divoc-ink">{Number(res.waitingHours ?? 0)} horas</p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-content-secondary mb-0.5">Tipo de pago</p>
          <span className={`inline-flex text-xs px-2.5 py-0.5 rounded-full font-medium ${PAYMENT_TYPE_CLASSES[res.paymentType]}`}>
            {PAYMENT_TYPE_LABELS[res.paymentType]}{res.paymentType === 'direct' && res.itinerary.directCollectionMode === 'at_end' ? ' · Todo al Final' : ''}
          </span>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-content-secondary mb-0.5">Presupuesto del tramo</p>
          <p className="text-divoc-ink">{res.budgetAmount === null ? 'Sin presupuesto capturado' : fmt.currencyDecimal(res.budgetAmount)}</p>
        </div>
        {res.isMultiDay && (
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-content-secondary mb-0.5">Fin del servicio multidía</p>
            <p className="text-divoc-ink">{res.scheduledEndAt ? fmt.datetime(res.scheduledEndAt) : 'Sin fecha final'}</p>
          </div>
        )}
        {isPrepaidPaymentType(res.paymentType) && (
          <div className="md:col-span-2 rounded-xl border border-amber-200 bg-amber-50/60 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-amber-800">Solicitud comercial de anticipo</p>
                <p className="mt-1 text-xs text-amber-900/75">
                  No es un CFDI. El tratamiento fiscal se registra por separado y el pago se aplicará a la factura final.
                </p>
              </div>
              {!paymentRequest && (
                <button type="button" onClick={() => void ensurePaymentRequest()} disabled={busy || !res.budgetAmount}
                  className="rounded-lg bg-amber-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-40">
                  Generar solicitud
                </button>
              )}
            </div>
            {!res.budgetAmount && !paymentRequest && (
              <p className="mt-3 text-xs font-medium text-red-600">Captura el presupuesto del tramo para calcular el anticipo.</p>
            )}
            {paymentRequest && (
              <div className="mt-4 space-y-4">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div><p className="text-[11px] text-content-secondary">Folio</p><p className="font-semibold text-divoc-ink">{paymentRequest.folio}</p></div>
                  <div><p className="text-[11px] text-content-secondary">Requerido</p><p className="font-semibold text-divoc-ink">{fmt.currency(paymentRequest.requiredAmount)}</p></div>
                  <div><p className="text-[11px] text-content-secondary">Recibido</p><p className="font-semibold text-emerald-700">{fmt.currency(paymentRequest.paidAmount)}</p></div>
                  <div><p className="text-[11px] text-content-secondary">Estado</p><p className="font-semibold text-divoc-ink">{PAYMENT_REQUEST_STATUS_LABELS[paymentRequest.status]}</p></div>
                </div>
                <label className="block text-xs font-medium text-divoc-ink">
                  Tratamiento fiscal
                  <select value={paymentRequest.fiscalTreatment} disabled={busy}
                    onChange={event => void changeFiscalTreatment(event.target.value as FiscalTreatment)}
                    className="mt-1 w-full rounded-lg border border-amber-200 bg-white px-3 py-2 text-sm">
                    {Object.entries(FISCAL_TREATMENT_LABELS).map(([value, label]) => (
                      <option key={value} value={value}>{label}</option>
                    ))}
                  </select>
                </label>
                {paymentRequest.status !== 'paid' && !res.service && (
                  <div className="grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
                    <input type="number" min="0.01" step="0.01" max={paymentRequest.balance} value={advanceAmount}
                      onChange={event => setAdvanceAmount(event.target.value)} placeholder={`Saldo ${fmt.currency(paymentRequest.balance)}`}
                      className="rounded-lg border border-amber-200 bg-white px-3 py-2 text-sm" />
                    <select value={advanceMethod} onChange={event => setAdvanceMethod(event.target.value as PaymentMethod)}
                      className="rounded-lg border border-amber-200 bg-white px-3 py-2 text-sm">
                      {DIRECT_PAYMENT_METHODS.map(method => <option key={method} value={method}>{PAYMENT_METHOD_LABELS[method]}</option>)}
                    </select>
                    <input value={advanceReference} onChange={event => setAdvanceReference(event.target.value)} placeholder="Referencia (opcional)"
                      className="rounded-lg border border-amber-200 bg-white px-3 py-2 text-sm" />
                    <button type="button" onClick={() => void recordAdvancePayment()} disabled={busy}
                      className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-40">
                      Registrar pago
                    </button>
                  </div>
                )}
                {paymentRequest.payments.length > 0 && (
                  <div className="space-y-1 text-xs text-content-secondary">
                    {paymentRequest.payments.map(payment => (
                      <p key={payment.id}>{fmt.date(payment.receivedAt)} · {fmt.currency(payment.amount)} · {PAYMENT_METHOD_LABELS[payment.method]}{payment.reference ? ` · ${payment.reference}` : ''}</p>
                    ))}
                  </div>
                )}
                <div className="rounded-lg border border-amber-200 bg-white p-3">
                  <p className="text-xs font-semibold text-divoc-ink">
                    {paymentRequest.fiscalTreatment === 'tax_advance' ? 'CFDI de anticipo externo' : 'Complemento de pago externo'}
                  </p>
                  <p className="mt-1 text-[11px] text-content-secondary">DIVOC registra la referencia; la emisión ocurre en Advans/PAC.</p>
                  {paymentRequest.fiscalDocuments.length > 0 && (
                    <div className="mt-2 space-y-1 text-xs text-content-secondary">
                      {paymentRequest.fiscalDocuments.map(document => (
                        <p key={document.id}>{document.purpose === 'advance' ? 'CFDI anticipo' : 'Complemento'} · {document.folio ?? 'sin folio'} · <span className="font-mono">{document.uuid}</span></p>
                      ))}
                    </div>
                  )}
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    <input value={fiscalFolio} onChange={event => setFiscalFolio(event.target.value)} placeholder="Folio fiscal (opcional)"
                      className="rounded-lg border border-slate-200 px-3 py-2 text-sm" />
                    <input value={fiscalUuid} onChange={event => setFiscalUuid(event.target.value)} placeholder="UUID CFDI *"
                      className="rounded-lg border border-slate-200 px-3 py-2 text-sm" />
                    <input value={fiscalPdfUrl} onChange={event => setFiscalPdfUrl(event.target.value)} placeholder="URL PDF (opcional)"
                      className="rounded-lg border border-slate-200 px-3 py-2 text-sm" />
                    <input value={fiscalXmlUrl} onChange={event => setFiscalXmlUrl(event.target.value)} placeholder="URL XML (opcional)"
                      className="rounded-lg border border-slate-200 px-3 py-2 text-sm" />
                  </div>
                  <button type="button" onClick={() => void registerAdvanceFiscalDocument()} disabled={busy || !fiscalUuid.trim()}
                    className="mt-2 rounded-lg border border-amber-300 px-3 py-2 text-xs font-semibold text-amber-800 disabled:opacity-40">
                    Registrar documento fiscal
                  </button>
                </div>
                {res.advanceOverrideAt ? (
                  <p className="rounded-lg bg-white px-3 py-2 text-xs text-amber-800">
                    Excepción autorizada por {res.advanceOverrideBy?.name ?? 'operaciones'}: {res.advanceOverrideReason}
                  </p>
                ) : paymentRequest.status !== 'paid' && !res.service ? (
                  <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
                    <input value={overrideReason} onChange={event => setOverrideReason(event.target.value)} placeholder="Motivo para permitir inicio sin anticipo cubierto"
                      className="rounded-lg border border-amber-200 bg-white px-3 py-2 text-sm" />
                    <button type="button" onClick={() => void authorizeAdvanceOverride()} disabled={busy}
                      className="rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs font-semibold text-amber-800 disabled:opacity-40">
                      Autorizar excepción
                    </button>
                  </div>
                ) : null}
              </div>
            )}
          </div>
        )}
        {res.client && (
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-content-secondary mb-0.5">Cliente</p>
            <p className="text-divoc-ink">{res.client.name}</p>
          </div>
        )}
        {res.driver && (
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-content-secondary mb-0.5">Chofer</p>
            <p className="text-divoc-ink">{res.driver.name}</p>
          </div>
        )}
        {res.vehicle && (
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-content-secondary mb-0.5">Unidad</p>
            <p className="text-divoc-ink">{res.vehicle.plate} — {res.vehicle.brand} {res.vehicle.model}</p>
          </div>
        )}
        <div className="md:col-span-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-content-secondary mb-0.5">Notas del tramo</p>
          <p className="whitespace-pre-wrap text-slate-600">{res.notes || 'Sin notas del tramo'}</p>
        </div>
        {res.internalNotes && (
          <div className="md:col-span-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-content-secondary mb-0.5">Notas internas</p>
            <p className="text-slate-600">{res.internalNotes}</p>
          </div>
        )}
        {res.cancellationReason && (
          <div className="md:col-span-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-red-400 mb-0.5">Motivo de cancelación</p>
            <p className="text-red-600">{res.cancellationReason}</p>
          </div>
        )}
      </div>

      {/* Passenger link — shown when assigned or later and token exists */}
      {res.passengerToken && ['assigned','in_progress','completed'].includes(res.status) && (
        <PassengerLinkSection token={res.passengerToken} />
      )}
      </>
      )}
      </>
      )}

      {activeTab === 'bitacora' && (
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold text-divoc-ink">Bitácora del tramo</p>
          <div className="flex flex-wrap items-center gap-2">
            <ExportButtons reservationId={res.id} compact onError={setError} />
            {(res.consolidationId || res.operatedConsolidation) && <button type="button" onClick={() => navigate(`/reservaciones/consolidaciones?id=${res.consolidationId ?? res.operatedConsolidation?.id}`)} className="rounded-lg bg-violet-50 px-3 py-2 text-sm font-semibold text-violet-800">Ver consolidación y cierre conjunto</button>}
            {showTramosTab && <ExportButtons itineraryId={res.itinerary.id} compact onError={setError} />}
          </div>
        </div>
        {showTramosTab && <p className="mb-3 text-[11px] text-content-secondary">El segundo par de botones exporta la bitácora completa del servicio {res.itinerary.folio}.</p>}
        {events.length === 0 ? (
          <p className="text-xs text-content-secondary">Sin eventos registrados.</p>
        ) : (
          <ol className="space-y-3">
            {events.map(event => {
              const waitingTransition = waitingTransitionPresentation(event)
              return (
              <li key={event.id} className="flex items-start gap-3">
                <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-divoc-gold" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-divoc-ink">
                    {waitingTransition?.title ?? (OPERATIONAL_EVENT_LABELS[event.type] ?? event.type)}
                    {!waitingTransition && event.actorName && <span className="font-normal text-content-secondary"> · {event.actorName}</span>}
                  </p>
                  {waitingTransition && <p className="text-xs text-slate-500">{waitingTransition.detail}</p>}
                  {['scheduled_at_changed', 'actual_service_at_changed'].includes(event.type) && <div className="text-xs text-slate-600">
                    <p>{event.previousValue ? fmt.datetime(event.previousValue) : 'Sin registrar'} → {event.newValue ? fmt.datetime(event.newValue) : 'Sin registrar'}</p>
                    {(() => { const meta = event.metadata as { status?: string; operationalStatus?: string; reference?: string; previousScheduledEndAt?: string; newScheduledEndAt?: string } | null
                      return <>{meta?.status && <p>Estado al ajustar: {RESERVATION_STATUS_LABELS[meta.status] ?? meta.status}{meta.operationalStatus ? ` · ${OPERATIONAL_STATUS_LABELS[meta.operationalStatus as OperationalStatus] ?? meta.operationalStatus}` : ''}</p>}{meta?.reference && <p>Referencia: {meta.reference}</p>}{(meta?.previousScheduledEndAt || meta?.newScheduledEndAt) && <p>Fin programado: {meta.previousScheduledEndAt ? fmt.datetime(meta.previousScheduledEndAt) : 'Sin registrar'} → {meta.newScheduledEndAt ? fmt.datetime(meta.newScheduledEndAt) : 'Sin registrar'}</p>}</>
                    })()}
                  </div>}
                  {event.type === 'historical_registered' && (() => {
                    const meta = event.metadata as { startedAt?: string; completedAt?: string; total?: string; paid?: string; payments?: Array<{ kind: string; amount: number; method: keyof typeof PAYMENT_METHOD_LABELS; receivedAt: string; reference?: string }> } | null
                    return <div className="space-y-1 text-xs text-slate-600">
                      {meta?.startedAt && <p>Inicio real: {fmt.datetime(meta.startedAt)}</p>}
                      {meta?.completedAt && <p>Fin real: {fmt.datetime(meta.completedAt)}</p>}
                      <p>Al registrar: total ${meta?.total} · recibido ${meta?.paid}</p>
                      {meta?.payments?.map((p, index) => <p key={index}>{p.kind === 'advance' ? 'Pago previo' : 'Cobro / liquidación'}: {fmt.currency(p.amount)} · {fmt.datetime(p.receivedAt)} · {PAYMENT_METHOD_LABELS[p.method]}{p.reference ? ` · ${p.reference}` : ''}</p>)}
                    </div>
                  })()}
                  {!waitingTransition && event.type === 'operational_status_changed' && event.newValue && (
                    <p className="text-xs text-slate-500">
                      {event.previousValue ? `${OPERATIONAL_STATUS_LABELS[event.previousValue as OperationalStatus]} → ` : ''}
                      {OPERATIONAL_STATUS_LABELS[event.newValue as OperationalStatus]}
                    </p>
                  )}
                  {event.type === 'authorized_amount_set' && event.newValue && (
                    <p className="text-xs text-slate-500">
                      {fmt.currencyDecimal(event.newValue)} · {(() => {
                        const metadata = event.metadata as { paymentMethod?: keyof typeof PAYMENT_METHOD_LABELS } | null
                        return metadata?.paymentMethod
                          ? PAYMENT_METHOD_LABELS[metadata.paymentMethod]
                          : 'Forma de pago no registrada'
                      })()}
                    </p>
                  )}
                  {event.type === 'direct_payment_method_set' && event.newValue && (
                    <p className="text-xs text-slate-500">
                      {event.previousValue ? `${PAYMENT_METHOD_LABELS[event.previousValue as keyof typeof PAYMENT_METHOD_LABELS] ?? event.previousValue} → ` : ''}
                      {PAYMENT_METHOD_LABELS[event.newValue as keyof typeof PAYMENT_METHOD_LABELS] ?? event.newValue}
                      {event.source === 'driver' ? ' · Registrado al cobrar' : ''}
                    </p>
                  )}
                  {event.type === 'waiting_time_registered' && (
                    <p className="text-xs text-slate-500">
                      {(() => {
                        const meta = event.metadata as { markNumber?: number; thresholdMinutes?: number; sessionType?: string } | null
                        const sessionLabel = meta?.sessionType === 'pre_transit' ? 'espera previa al tránsito' : 'parada en tránsito'
                        return `Marca #${meta?.markNumber ?? '?'} · ${meta?.thresholdMinutes ?? '?'} min acumulados · ${sessionLabel}`
                      })()}
                    </p>
                  )}
                  {!waitingTransition && event.reason && <p className="text-xs text-amber-700">Motivo: {event.reason}</p>}
                  <p className="text-xs text-content-secondary">{fmt.datetime(event.createdAt)}</p>
                </div>
              </li>
              )
            })}
          </ol>
        )}
      </div>
      )}

      {activeTab === 'servicio' && (
        <TramosTab
          itinerary={itinerary}
          loading={itineraryLoading}
          error={itineraryError}
          currentReservationId={res.id}
          onChanged={refreshItinerary}
          vehicles={vehicles}
          drivers={drivers}
          isDigitalRequest={Boolean(res.sourceRequest)}
          onGoToAssignment={() => {
            setActiveTab('detalles')
            setShowAssign(true)
          }}
          onOpenSegment={onOpenSegment}
          onReviewFinancialClose={reviewFinancialClose}
          onGoToBilling={canAccessOpsModule(user, '/facturacion') ? () => navigate('/facturacion') : undefined}
        />
      )}

      {activeTab === 'detalles' && !isEditing && (
      <>
      {/* Assign panel */}
      {canManageAssignments && showAssign && (s === 'confirmed' || (s === 'assigned' && canReassignOperationalStatus(res.operationalStatus))) && (
        <div className="bg-slate-50 rounded-xl p-4 mb-4 space-y-3">
          <p className="text-sm font-semibold text-divoc-ink">Asignar chofer y unidad</p>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1" htmlFor={`${fieldId}-chofer-disponible`}>Chofer disponible</label>
              <select id={`${fieldId}-chofer-disponible`} value={assignDriverId} onChange={e => setAssignDriverId(e.target.value)}
                className="w-full text-sm border border-line-control rounded-lg px-3 py-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2">
                <option value="">— Seleccionar —</option>
                {eligibleAssignmentDrivers.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1" htmlFor={`${fieldId}-unidad-disponible`}>Unidad disponible</label>
              <select id={`${fieldId}-unidad-disponible`} value={assignVehicleId} onChange={e => setAssignVehicleId(e.target.value)}
                className="w-full text-sm border border-line-control rounded-lg px-3 py-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2">
                <option value="">— Seleccionar —</option>
                {eligibleAssignmentVehicles.map(v => <option key={v.id} value={v.id}>{v.plate} — {v.brand} {v.model} ({v.capacity} pax)</option>)}
              </select>
            </div>
          </div>
          <div className="flex gap-2">
            <button
              onClick={async () => {
                setBusy(true); setError('')
                try {
                  const r = await api.reservations.assign(res.id, assignDriverId, assignVehicleId)
                  setRes(r.reservation)
                  setAssignWarnings(r.warnings ?? [])
                  api.reservations.events(id).then(result => setEvents(result.events)).catch(() => {})
                  onUpdated()
                  setShowAssign(false)
                } catch (e) {
                  setError((e as Error).message)
                } finally {
                  setBusy(false)
                }
              }}
              disabled={!assignDriverId || !assignVehicleId || busy}
              className="px-4 py-2 rounded-xl bg-divoc-gold text-divoc-navy text-sm font-semibold hover:opacity-90 transition disabled:opacity-40">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Confirmar asignación'}
            </button>
            <button onClick={() => setShowAssign(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-sm text-slate-600 hover:border-slate-300 transition">
              Cancelar
            </button>
          </div>
        </div>
      )}

      {/* Complete panel */}
      {showComplete && s === 'completed' && !res.service && res.itinerary.directCollectionMode !== 'at_end' && (
        <div className="bg-slate-50 rounded-xl p-4 mb-4 space-y-3">
          <p className="text-sm font-semibold text-divoc-ink">Revisar cierre financiero del tramo</p>
          {res.budgetAmount ? (
            <p className="text-xs rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-emerald-700">
              Sugerido: presupuesto {fmt.currencyDecimal(res.budgetAmount)}
              {res.estimatedWaitingCost ? ` + WT ${fmt.currencyDecimal(res.estimatedWaitingCost)}` : ''}
              {res.suggestedFare ? ` = ${fmt.currencyDecimal(res.suggestedFare)}` : ''} MXN — precargado en Tarifa, editable.
            </p>
          ) : res.waitingTimeTotalMarksCount > 0 && (
            <p className="text-xs rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-amber-700">
              Referencia: {res.waitingTimeTotalMarksCount} marca{res.waitingTimeTotalMarksCount !== 1 ? 's' : ''} de tiempo de espera registrada{res.waitingTimeTotalMarksCount !== 1 ? 's' : ''} en bitácora
              {res.estimatedWaitingCost ? ` · costo estimado ${fmt.currencyDecimal(res.estimatedWaitingCost)}` : ' · tarifa de espera no configurada para este cliente/categoría'}.
              Sin presupuesto capturado para este tramo — captúrela manualmente en la tarifa si aplica.
            </p>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1" htmlFor={`${fieldId}-tarifa`}>Tarifa *</label>
              <input id={`${fieldId}-tarifa`} type="number" min="0" step="0.01" value={fare} disabled={res.category === 'foraneo'} onChange={e => setFare(e.target.value)}
                placeholder="0.00"
                className="w-full text-sm border border-line-control rounded-lg px-3 py-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2" />
            </div>
            <div>
              <p className="block text-xs text-slate-500 mb-1">Condición de pago</p>
              {res.paymentType === 'direct' ? (
                <select id={`${fieldId}-forma-de-pago`} value={paymentMethod} onChange={e => setPaymentMethod(e.target.value)}
                  className="w-full text-sm border border-line-control rounded-lg px-3 py-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2">
                  {PAYMENT_METHODS.filter(method => method !== 'credit').map(m => <option key={m} value={m}>{PAYMENT_METHOD_LABELS[m]}</option>)}
                </select>
              ) : (
                <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-divoc-ink">
                  {res.paymentType === 'courtesy'
                    ? 'Cortesía · sin cobro si el total permanece en $0'
                    : isPrepaidPaymentType(res.paymentType)
                      ? `Anticipo recibido: ${fmt.currency(paymentRequest?.paidAmount ?? '0')}; se aplicará al total final`
                      : 'Crédito / cuenta por cobrar'}
                </div>
              )}
            </div>
          </div>
          {res.contractTypeSnapshot === 'service_included' ? (
            <p className="rounded-lg border border-divoc-gold/30 bg-divoc-gold/10 px-3 py-2 text-xs text-divoc-ink">
              Contrato con servicio incluido: se agregará 10% automáticamente y no se capturará propina adicional.
            </p>
          ) : res.paymentType !== 'direct' || !res.tipAllowedSnapshot ? (
            <div>
              <p className="mb-2 text-xs text-slate-500">Propina sobre la tarifa autorizada</p>
              <div className="grid grid-cols-4 gap-2">
                {([0, 10, 15, 20] as const).map(percent => (
                  <button key={percent} type="button" onClick={() => setTipPercent(percent)}
                    className={`rounded-lg border px-3 py-2 text-sm font-semibold ${tipPercent === percent ? 'border-divoc-gold bg-divoc-gold/10 text-divoc-ink' : 'border-slate-200 text-slate-600'}`}>
                    {percent}%
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div>
              <label className="block text-xs text-slate-500 mb-1" htmlFor={`${fieldId}-propina`}>Propina libre</label>
              <input id={`${fieldId}-propina`} type="number" min="0" step="0.01" value={tip} onChange={e => setTip(e.target.value)}
                placeholder="0.00"
                className="w-full text-sm border border-line-control rounded-lg px-3 py-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2" />
            </div>
          )}
          <p className="text-xs text-slate-500">
            {res.paymentType === 'direct'
              ? 'Cobro directo: se registrará como cobrado hoy mismo.'
              : res.paymentType === 'courtesy'
              ? `Cortesía: la tarifa se pre-llenó en $0 (editable). Si queda un monto mayor a $0, se calendarizará para cobro el ${fmt.date(new Date(Date.now() + (res.client?.creditDays ?? 0) * 86_400_000).toISOString())} igual que CxC.`
              : isPrepaidPaymentType(res.paymentType)
              ? 'Pago anticipado: el efectivo ya recibido se conciliará contra los cargos finales. Cualquier diferencia quedará como saldo inmediato o crédito no aplicado.'
              : `CxC: se calendarizará para cobro el ${fmt.date(new Date(Date.now() + (res.client?.creditDays ?? 0) * 86_400_000).toISOString())} (${res.client?.creditDays ?? 0} días de crédito de ${res.client?.name ?? 'este cliente'}).`}
          </p>
          <div className="flex gap-2">
            <button
              onClick={() => action(() => api.reservations.financialClose(res.id, {
                fare: parseFloat(fare),
                tip: res.contractTypeSnapshot === 'without_service' && res.paymentType === 'direct' && res.tipAllowedSnapshot ? (parseFloat(tip) || 0) : 0,
                ...(res.contractTypeSnapshot === 'without_service' && (res.paymentType !== 'direct' || !res.tipAllowedSnapshot) ? { tipPercent } : {}),
                paymentMethod: res.paymentType === 'direct' ? paymentMethod : 'credit',
              }))}
              disabled={!fare || busy}
              className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:opacity-90 transition disabled:opacity-40">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Confirmar cierre financiero'}
            </button>
            <button onClick={() => setShowComplete(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-sm text-slate-600 hover:border-slate-300 transition">
              Cancelar
            </button>
          </div>
        </div>
      )}

      {/* Cancel panel */}
      {showCancel && !['completed','cancelled','no_show'].includes(s) && (
        <div className="bg-red-50 rounded-xl p-4 mb-4 space-y-3">
          <p className="text-sm font-semibold text-red-700">Cancelar reservación</p>
          <textarea rows={2} value={cancelReason} onChange={e => setCancelReason(e.target.value)}
            placeholder="Motivo de cancelación (requerido)"
            className="w-full text-sm border border-status-danger rounded-lg px-3 py-2 resize-none focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2" />
          <div className="flex gap-2">
            <button
              onClick={() => action(() => api.reservations.cancel(res.id, cancelReason))}
              disabled={cancelReason.trim().length < 3 || busy}
              className="px-4 py-2 rounded-xl bg-red-600 text-white text-sm font-semibold hover:opacity-90 transition disabled:opacity-40">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Confirmar cancelación'}
            </button>
            <button onClick={() => setShowCancel(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-sm text-slate-600 hover:border-slate-300 transition">
              Volver
            </button>
          </div>
        </div>
      )}

      {res.service && (
        <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <p className="mb-3 text-sm font-semibold text-divoc-ink">Desglose financiero final</p>
          <div className="grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
            <div><p className="text-xs text-content-secondary">Subtotal cierre</p><p className="font-medium">{fmt.currencyDecimal(res.service.fare)}</p></div>
            <div><p className="text-xs text-content-secondary">Propina</p><p className="font-medium">{fmt.currencyDecimal(res.service.tip)}</p></div>
            <div><p className="text-xs text-content-secondary">Servicio {res.service.servicePercent}%</p><p className="font-medium">{fmt.currencyDecimal(res.service.serviceAmount)}</p></div>
            <div><p className="text-xs text-content-secondary">FdH {res.service.nightPercent}%</p><p className="font-medium">{fmt.currencyDecimal(res.service.nightAmount)}</p></div>
            <div><p className="text-xs text-content-secondary">Base IVA</p><p className="font-medium">{fmt.currencyDecimal(res.service.taxBase)}</p></div>
            <div><p className="text-xs text-content-secondary">IVA {res.service.vatRate === 'reduced_8' ? '8' : '16'}%</p><p className="font-medium">{fmt.currencyDecimal(res.service.vatAmount)}</p></div>
            <div className="col-span-2"><p className="text-xs text-content-secondary">Total neto</p><p className="text-lg font-bold text-divoc-ink">{fmt.currencyDecimal(res.service.total)}</p></div>
          </div>
        </div>
      )}

      {/* Action buttons */}
      <div className="flex flex-wrap gap-2 pt-4 border-t border-slate-100">
        {canManageAssignments && (s === 'confirmed' || (s === 'assigned' && canReassignOperationalStatus(res.operationalStatus))) && (
          <button onClick={() => setShowAssign(v => !v)} disabled={busy}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-medium hover:opacity-90 transition">
            <UserCheck className="w-4 h-4" /> {res.driver ? 'Reasignar' : 'Asignar'}
          </button>
        )}
        {res.operationalStatus && !['completed', 'cancelled'].includes(res.operationalStatus) && (
          OPERATIONAL_FORWARD_TRANSITIONS[res.operationalStatus].map(next => (
            <button key={next}
              onClick={() => action(() => api.reservations.operationalStatus(res.id, next))}
              disabled={busy}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-medium hover:opacity-90 transition disabled:opacity-40">
              <Play className="w-4 h-4" /> {OPERATIONAL_STATUS_LABELS[next]}
            </button>
          ))
        )}
        {s === 'completed' && !res.service && res.itinerary.directCollectionMode !== 'at_end' && (
          <button
            onClick={() => {
              if (showComplete) setShowComplete(false)
              else reviewFinancialClose()
            }}
            disabled={busy}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-divoc-gold text-divoc-navy text-sm font-semibold hover:opacity-90 transition">
            <Flag className="w-4 h-4" /> Revisar cierre financiero
          </button>
        )}
        {s === 'completed' && !res.service && res.itinerary.directCollectionMode === 'at_end' && (
          <p className="text-sm text-content-secondary">Tramo completado · Cobro pendiente al finalizar el último tramo del servicio.</p>
        )}
        {res.service?.paidAt && (
          <span className="inline-flex items-center rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">
            Cobrado · {fmt.date(res.service.paidAt)}
          </span>
        )}
        {res.service && !res.service.paidAt && res.service.scheduledCollectionAt && (
          <span className="inline-flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-700">
            CxC · programado para {fmt.date(res.service.scheduledCollectionAt)}
            {canAccessOpsModule(user, '/facturacion') && <button
              onClick={() => navigate('/facturacion')}
              disabled={busy}
              className="rounded-lg bg-amber-600 px-2 py-1 text-white hover:opacity-90 transition disabled:opacity-40">
              Gestionar en Facturación
            </button>}
          </span>
        )}
        {res.operationalStatus === 'en_route_pickup' && (
          <button onClick={() => action(() => api.reservations.noShow(res.id))} disabled={busy}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-500 text-white text-sm font-medium hover:opacity-90 transition disabled:opacity-40">
            <X className="w-4 h-4" /> No se presentó
          </button>
        )}
        {!res.requestDraft && !['completed','cancelled','no_show'].includes(s) && (
          <button onClick={() => setShowCancel(v => !v)} disabled={busy}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl border border-red-200 text-red-600 text-sm font-medium hover:bg-red-50 transition ml-auto">
            <Ban className="w-4 h-4" /> Cancelar Reservación
          </button>
        )}
      </div>
      {res.operationalStatus && BACKWARD_OPERATIONAL_STATUS[res.operationalStatus] && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3">
          <input
            value={correctionReason}
            onChange={event => setCorrectionReason(event.target.value)}
            placeholder="Motivo de corrección (requerido)"
            className="min-w-64 flex-1 rounded-lg border border-status-warning bg-white px-3 py-2 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
          />
          <button
            onClick={() => action(() => api.reservations.operationalStatus(
              res.id,
              BACKWARD_OPERATIONAL_STATUS[res.operationalStatus!]!,
              correctionReason,
            ))}
            disabled={busy || correctionReason.trim().length < 3}
            className="rounded-lg border border-amber-300 px-3 py-2 text-sm font-semibold text-amber-700 disabled:opacity-40"
          >
            Corregir al estado anterior
          </button>
        </div>
      )}
      </>
      )}
    </Drawer>
  )
}

// ---------- Page ----------

const agendaDateFormatter = new Intl.DateTimeFormat('es-MX', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})

const calendarMonthFormatter = new Intl.DateTimeFormat('es-MX', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})

const CALENDAR_WEEKDAYS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']

function toLocalDateValue(date: Date): string {
  return [
    date.getUTCFullYear(),
    String(date.getUTCMonth() + 1).padStart(2, '0'),
    String(date.getUTCDate()).padStart(2, '0'),
  ].join('-')
}

function fromLocalDateValue(value: string): Date {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1, 12))
}

function addLocalDays(value: string, amount: number): string {
  const date = fromLocalDateValue(value)
  date.setUTCDate(date.getUTCDate() + amount)
  return toLocalDateValue(date)
}

function startOfLocalMonth(value: string): string {
  const date = fromLocalDateValue(value)
  date.setUTCDate(1)
  return toLocalDateValue(date)
}

function addLocalMonths(value: string, amount: number): string {
  const date = fromLocalDateValue(value)
  date.setUTCDate(1)
  date.setUTCMonth(date.getUTCMonth() + amount)
  return toLocalDateValue(date)
}

function calendarMonthDays(value: string): Array<{ date: string; inMonth: boolean }> {
  const month = fromLocalDateValue(value)
  const monthIndex = month.getUTCMonth()
  const gridStart = new Date(Date.UTC(month.getUTCFullYear(), monthIndex, 1, 12))
  gridStart.setUTCDate(gridStart.getUTCDate() - gridStart.getUTCDay())

  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(gridStart)
    date.setUTCDate(gridStart.getUTCDate() + index)
    return { date: toLocalDateValue(date), inMonth: date.getUTCMonth() === monthIndex }
  })
}

function localDayRange(value: string): { from: string; to: string } {
  const range = businessDayRange(value)
  return { from: range.from.toISOString(), to: range.to.toISOString() }
}

function AgendaDateNavigator({ selectedDate, onChange }: {
  selectedDate: string
  onChange: (date: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [visibleMonth, setVisibleMonth] = useState(() => startOfLocalMonth(selectedDate))
  const containerRef = useRef<HTMLDivElement>(null)
  const days = useMemo(() => calendarMonthDays(visibleMonth), [visibleMonth])
  const today = businessDateKey()
  const selectedDateLabel = agendaDateFormatter.format(fromLocalDateValue(selectedDate))
  const visibleMonthLabel = calendarMonthFormatter.format(fromLocalDateValue(visibleMonth))

  useEffect(() => {
    if (!open) return

    function handlePointerDown(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false)
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  function toggleCalendar() {
    if (!open) setVisibleMonth(startOfLocalMonth(selectedDate))
    setOpen(current => !current)
  }

  return (
    <div className="mb-6 flex items-center justify-center gap-3">
      <button
        type="button"
        onClick={() => onChange(addLocalDays(selectedDate, -1))}
        aria-label="Mostrar el día anterior"
        className="rounded-xl border border-black/10 bg-white p-2.5 text-slate-500 transition hover:border-divoc-gold hover:text-divoc-ink"
      >
        <ChevronLeft className="h-4 w-4" />
      </button>

      <div ref={containerRef} className="relative">
        <button
          type="button"
          onClick={toggleCalendar}
          aria-haspopup="dialog"
          aria-expanded={open}
          className="min-w-64 rounded-2xl border border-divoc-gold/40 bg-white px-5 py-2 text-center shadow-sm transition hover:border-divoc-gold focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 sm:min-w-80"
        >
          <span className="flex items-center justify-center gap-1.5 text-xs font-medium text-content-secondary">
            <CalendarDays className="h-3.5 w-3.5" />
            Orden del día
          </span>
          <span className="block text-sm font-semibold capitalize text-divoc-ink">{selectedDateLabel}</span>
        </button>

        {open && (
          <div
            role="dialog"
            aria-label="Seleccionar fecha de la agenda"
            className="absolute left-1/2 top-full z-50 mt-2 w-72 -translate-x-1/2 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl sm:w-80"
          >
            <div className="mb-3 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setVisibleMonth(month => addLocalMonths(month, -1))}
                aria-label="Mostrar mes anterior"
                className="rounded-lg p-2 text-content-secondary transition hover:bg-slate-50 hover:text-content-accent"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <p className="text-sm font-semibold capitalize text-divoc-ink">{visibleMonthLabel}</p>
              <button
                type="button"
                onClick={() => setVisibleMonth(month => addLocalMonths(month, 1))}
                aria-label="Mostrar mes siguiente"
                className="rounded-lg p-2 text-content-secondary transition hover:bg-slate-50 hover:text-content-accent"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-7">
              {CALENDAR_WEEKDAYS.map(weekday => (
                <span key={weekday} className="py-1 text-center text-[11px] font-semibold text-content-secondary">
                  {weekday}
                </span>
              ))}
            </div>

            <div className="mt-1 grid grid-cols-7 gap-1">
              {days.map(day => {
                const isSelected = day.date === selectedDate
                const isToday = day.date === today
                return (
                  <button
                    key={day.date}
                    type="button"
                    onClick={() => {
                      onChange(day.date)
                      setOpen(false)
                    }}
                    aria-label={agendaDateFormatter.format(fromLocalDateValue(day.date))}
                    aria-pressed={isSelected}
                    className={`flex h-9 items-center justify-center rounded-full text-sm transition ${
                      isSelected
                        ? 'bg-divoc-gold font-semibold text-divoc-navy shadow-sm'
                        : isToday
                          ? 'border border-divoc-gold/60 font-semibold text-content-accent hover:bg-divoc-gold/10'
                          : day.inMonth
                            ? 'text-divoc-ink hover:bg-divoc-gold/10 hover:text-content-accent'
                            : 'text-content-secondary hover:bg-slate-50'
                    }`}
                  >
                    {fromLocalDateValue(day.date).getUTCDate()}
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={() => onChange(addLocalDays(selectedDate, 1))}
        aria-label="Mostrar el día siguiente"
        className="rounded-xl border border-black/10 bg-white p-2.5 text-slate-500 transition hover:border-divoc-gold hover:text-divoc-ink"
      >
        <ChevronRight className="h-4 w-4" />
      </button>
    </div>
  )
}

export default function Reservaciones() {
  const { user: historicalUser } = useAuth()
  const connectionState = useOpsConnectionState()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [result, setResult] = useState<Paginated<ReservationSummary> | null>(null)
  const [status, setStatus] = useState('')
  const [operationalStatus, setOperationalStatus] = useState('')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [selectedDate, setSelectedDate] = useState(() => businessDateKey())

  const selectedDayRange = useMemo(() => localDayRange(selectedDate), [selectedDate])
  const orderedReservations = useMemo(
    () => [...(result?.data ?? [])].sort(
      (left, right) => new Date(left.scheduledAt).getTime() - new Date(right.scheduledAt).getTime(),
    ),
    [result],
  )
  const agendaSections = useMemo(() => [
    {
      title: 'Servicios fuera de horario (FdH)',
      reservations: orderedReservations.filter(
        reservation => classifyServicePeriod(reservation.scheduledAt) === 'after_hours',
      ),
    },
    {
      title: 'Servicios Matutinos',
      reservations: orderedReservations.filter(
        reservation => classifyServicePeriod(reservation.scheduledAt) === 'morning',
      ),
    },
    {
      title: 'Servicios Vespertinos',
      reservations: orderedReservations.filter(
        reservation => classifyServicePeriod(reservation.scheduledAt) === 'afternoon',
      ),
    },
  ], [orderedReservations])

  // Deep-link from the global search bar (?open=<id>) — opens the detail
  // drawer directly instead of landing on the plain list.
  useEffect(() => {
    const openId = searchParams.get('open')
    if (!openId) return
    setSelectedId(openId)
    setSearchParams(prev => { prev.delete('open'); return prev }, { replace: true })
  }, [searchParams, setSearchParams])

  const load = useCallback(() => {
    setLoading(true); setError('')
    const range = localDayRange(selectedDate)
    const params: Record<string, string | number> = {
      page,
      limit: 100,
      from: range.from,
      to: range.to,
    }
    if (status) params.status = status
    if (operationalStatus) params.operationalStatus = operationalStatus
    api.reservations.list(params)
      .then(setResult)
      .catch(e => setError(e.message))
      .finally(() => setLoading(false))
  }, [status, operationalStatus, page, selectedDate])

  const changeSelectedDate = useCallback((date: string) => {
    setSelectedDate(date)
    setPage(1)
  }, [])

  useEffect(() => { load() }, [load])
  useRealtimeRefresh(
    ['reservations', 'itineraries', 'quotes', 'service-notes', 'payments'],
    load,
    { connectionState },
  )

  return (
    <>
      <TopBar title="Reservaciones" subtitle="Gestión integral del flujo de servicios">
        {historicalUser?.role !== 'coordinador' && <button type="button" onClick={() => navigate('/reservaciones/consolidaciones')} className="min-h-10 rounded-lg border border-violet-200 px-3 py-2 text-sm font-semibold text-violet-700">Consolidar traslados</button>}
        <ExportButtons
          reportKey="trips"
          params={{
            from: selectedDayRange.from,
            to: selectedDayRange.to,
            ...(status ? { status } : {}),
          }}
          compact
        />
      </TopBar>

      <div className="p-8">

        <div className="flex flex-wrap items-center gap-3 mb-6">
          <select value={status} onChange={e => { setStatus(e.target.value); setPage(1) }}
            className="px-4 py-2 rounded-xl border border-line-control bg-white text-sm text-divoc-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2">
            <option value="">Todos los estados</option>
            {STATUSES.map(s => <option key={s} value={s}>{STATUS_LABELS[s] ?? s}</option>)}
          </select>
          <select value={operationalStatus} onChange={e => { setOperationalStatus(e.target.value); setPage(1) }}
            className="px-4 py-2 rounded-xl border border-line-control bg-white text-sm text-divoc-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2">
            <option value="">Todos los estados operativos</option>
            {Object.entries(OPERATIONAL_STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
          <button onClick={load} className="p-2 rounded-xl border border-black/10 bg-white text-content-secondary hover:text-divoc-ink hover:border-divoc-gold transition">
            <RefreshCw className="w-4 h-4" />
          </button>
          {result && <span className="text-xs text-content-secondary">{result.meta.total} reservaciones</span>}
          {historicalUser && ['admin', 'ops'].includes(historicalUser.role) && <button onClick={() => navigate('/reservaciones/extemporaneo')}
            className="rounded-xl border border-line-control bg-white px-4 py-2 text-sm font-medium text-divoc-ink hover:bg-slate-50">Servicio extemporáneo</button>}
          <button onClick={() => navigate('/reservaciones/nueva')}
            className="ml-auto flex items-center gap-2 px-5 py-2 rounded-xl bg-gradient-to-r from-divoc-gold to-divoc-gold-2 text-divoc-navy font-semibold text-sm hover:opacity-90 transition shadow-gold">
            <Plus className="w-4 h-4" /> Nueva Reservación
          </button>
        </div>

        <AgendaDateNavigator selectedDate={selectedDate} onChange={changeSelectedDate} />

        <div aria-live="polite">
          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, index) => (
                <div key={index} className="h-32 animate-pulse rounded-2xl border border-slate-100 bg-white shadow-sm">
                  <div className="m-5 h-4 w-2/3 rounded bg-slate-200" />
                  <div className="mx-5 mt-3 h-3 w-1/2 rounded bg-slate-100" />
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="rounded-2xl border border-red-100 bg-white p-8 text-center text-sm text-red-500 shadow-sm">
              {error}
            </div>
          ) : orderedReservations.length === 0 ? (
            <div className="rounded-2xl border border-slate-100 bg-white px-6 py-16 text-center shadow-sm">
              <CalendarDays className="mx-auto mb-4 h-12 w-12 text-slate-200" />
              <p className="text-sm font-semibold text-slate-500">Sin reservaciones para este día</p>
              <p className="mt-1 text-xs text-content-secondary">Selecciona otra fecha o ajusta los filtros de búsqueda.</p>
            </div>
          ) : (
            <div className="space-y-8">
              {agendaSections.map(section => (
                <section key={section.title}>
                  <h2 className="mb-3 text-sm font-semibold text-divoc-ink">{section.title}</h2>
                  <div className="space-y-3">
                    {section.reservations.map(reservation => (
                <button
                  key={reservation.id}
                  type="button"
                  onClick={() => setSelectedId(reservation.id)}
                  className="grid w-full gap-4 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-divoc-gold/50 hover:shadow-lux focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 md:grid-cols-[auto_minmax(0,1.15fr)_minmax(0,1.6fr)_minmax(0,1fr)_auto] md:items-center"
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-teal-50 text-teal-700">
                    <Clock className="h-5 w-5" />
                  </span>

                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-divoc-ink">{reservation.client?.name?.trim() || 'Sin cliente asignado'}</span>
                    <span className="mt-0.5 block truncate text-xs text-content-secondary">{reservation.passengerName}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                      <span className="font-medium text-teal-700">{fmt.time(reservation.scheduledAt)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{reservation.folio}</span>
                      {reservation.consolidationId && <span className="rounded bg-violet-100 px-2 py-0.5 text-xs text-violet-900">Consolidada</span>}
                      {reservation.registrationMode === 'historical' && <span className="rounded bg-amber-100 px-2 py-0.5 text-xs text-amber-900">Extemporáneo</span>}
                      {reservation.itinerary.rateGroupName && (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 font-semibold leading-none text-amber-800">
                          {reservation.itinerary.rateGroupName}
                        </span>
                      )}
                      {reservation.sourceRequest && (
                        <span className="rounded bg-blue-100 px-1.5 py-0.5 font-bold leading-none text-blue-700">
                          {reservation.sourceRequest.origin === 'client_portal' ? 'DIVOC-CLIENT' : 'CDIVOC.COM'}
                        </span>
                      )}
                    </span>
                  </span>

                  <span className="min-w-0">
                    <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-content-secondary">
                      <MapPin className="h-3.5 w-3.5" /> Ruta
                    </span>
                    <span className="mt-1 block truncate text-sm text-divoc-ink">{reservation.pickup}</span>
                    <span className="block truncate text-xs text-content-secondary">→ {reservation.dropoff}</span>
                  </span>

                  <span className="min-w-0">
                    <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-content-secondary">
                      <Car className="h-3.5 w-3.5" /> Chofer / Unidad
                    </span>
                    <span className={`mt-1 block truncate text-sm ${reservation.driver ? 'text-divoc-ink' : 'text-slate-500'}`}>
                      {reservation.driver?.name ?? 'Sin asignar'}
                    </span>
                    <span className="block truncate text-xs text-content-secondary">
                      {reservation.vehicle
                        ? `${reservation.vehicle.plate} · ${reservation.vehicle.brand} ${reservation.vehicle.model}`
                        : 'Unidad sin asignar'}
                    </span>
                  </span>

                  <span className="flex min-w-36 flex-col items-start gap-1 md:items-end">
                    <StatusBadge status={reservation.manuallyRegularizedAt ? "manual_completed" : reservation.status} />
                    {reservation.operationalStatus && (
                      <span className={`block w-fit rounded-full px-2 py-0.5 text-[11px] font-medium ${OPERATIONAL_STATUS_CLASSES[reservation.operationalStatus]}`}>
                        {reservation.manuallyRegularizedAt ? "Realizado – regularización manual" : OPERATIONAL_STATUS_LABELS[reservation.operationalStatus]}
                      </span>
                    )}
                    {reservation.status === 'completed' && !reservation.service && reservation.itinerary.directCollectionMode !== 'at_end' && (
                      <span className="block text-[11px] font-medium text-amber-600">Cierre financiero pendiente</span>
                    )}
                    <WaitingTimeBadge
                      sessionType={reservation.waitingTimeSessionType}
                      sessionStartedAt={reservation.waitingTimeSessionStartedAt}
                      marksCount={reservation.waitingTimeMarksCount}
                    />
                  </span>
                </button>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>

        {result && (
          <Pagination page={page} totalPages={result.meta.totalPages} onChange={setPage} />
        )}
      </div>

      {selectedId && (
        <DetailModal id={selectedId} onClose={() => setSelectedId(null)} onUpdated={load} onOpenSegment={setSelectedId} />
      )}
    </>
  )
}
