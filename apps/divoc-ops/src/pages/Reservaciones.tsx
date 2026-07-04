import { useEffect, useState, useCallback, useRef } from 'react'
import { Plus, RefreshCw, X, Loader2, CheckCircle, UserCheck, Play, Flag, Ban, AlertCircle, Link2, Copy, Bell } from 'lucide-react'
import { io as socketIO } from 'socket.io-client'
import TopBar from '@/components/layout/TopBar'
import StatusBadge from '@/components/ui/StatusBadge'
import Spinner from '@/components/ui/Spinner'
import SkeletonRow from '@/components/ui/SkeletonRow'
import EmptyState from '@/components/ui/EmptyState'
import Modal from '@/components/ui/Modal'
import LocationAutocomplete from '@/components/ui/LocationAutocomplete'
import { TRIP_CATEGORIES, TRIP_CATEGORY_LABELS } from '@divoc/shared-types'
import { api } from '@/lib/api'
import { fmt } from '@/lib/format'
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
  Paginated,
  OperationalStatus,
  PassengerSummary,
} from '@/types'

const STATUSES = ['pending','confirmed','assigned','in_progress','completed','cancelled','no_show']
const CHANNELS = ['web','whatsapp','phone','email','in_person']
const PAYMENT_METHODS = ['cash','card_zettle','transfer','check','credit']

const STATUS_LABELS: Record<string, string> = {
  pending: 'Pendiente', confirmed: 'Confirmada', assigned: 'Asignada',
  in_progress: 'En curso', completed: 'Completada', cancelled: 'Cancelada', no_show: 'No presentó',
}

const OPERATIONAL_EVENT_LABELS: Record<string, string> = {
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

// ---------- Detail Modal ----------

function DetailModal({ id, onClose, onUpdated }: { id: string; onClose: () => void; onUpdated: () => void }) {
  const [res, setRes] = useState<ReservationDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [drivers, setDrivers] = useState<DriverSummary[]>([])
  const [vehicles, setVehicles] = useState<VehicleSummary[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [cancelReason, setCancelReason] = useState('')
  const [showCancel, setShowCancel] = useState(false)
  const [showAssign, setShowAssign] = useState(false)
  const [showComplete, setShowComplete] = useState(false)
  const [assignDriverId, setAssignDriverId] = useState('')
  const [assignVehicleId, setAssignVehicleId] = useState('')
  const [fare, setFare] = useState('')
  const [tip, setTip] = useState('0')
  const [paymentMethod, setPaymentMethod] = useState('cash')
  const [events, setEvents] = useState<ReservationEvent[]>([])
  const [correctionReason, setCorrectionReason] = useState('')
  const [assignWarnings, setAssignWarnings] = useState<string[]>([])

  useEffect(() => {
    api.reservations.get(id).then(r => {
      setRes(r.reservation)
      setLoading(false)
    }).catch(e => { setError(e.message); setLoading(false) })
    api.reservations.events(id).then(r => setEvents(r.events)).catch(() => {})

    api.drivers.list({ status: 'available', limit: 100 }).then(d => setDrivers(d.data)).catch(() => {})
    api.vehicles.list({ status: 'available', limit: 100 }).then(v => setVehicles(v.data)).catch(() => {})
  }, [id])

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

  if (loading) return <Modal title="Reservación" onClose={onClose}><Spinner className="py-12" /></Modal>
  if (!res) return <Modal title="Error" onClose={onClose}><p className="text-red-500 text-sm">{error}</p></Modal>

  const s = res.status

  return (
    <Modal title={`Reservación ${res.folio}`} onClose={onClose} size="xl">
      {error && (
        <div className="mb-4 flex items-center gap-2 bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-red-600 text-sm">
          <AlertCircle className="w-4 h-4 shrink-0" /> {error}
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

      {/* Status + Channel */}
      <div className="flex items-center gap-3 mb-6">
        <StatusBadge status={res.status} />
        {res.operationalStatus && (
          <span className={`text-xs px-2.5 py-0.5 rounded-full font-medium ${OPERATIONAL_STATUS_CLASSES[res.operationalStatus]}`}>
            {OPERATIONAL_STATUS_LABELS[res.operationalStatus]}
          </span>
        )}
        <span className="text-xs px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-500 font-medium uppercase">
          {res.channel}
        </span>
        {res.channel === 'web' && (
          <span className="text-xs px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-700 font-bold">WEB</span>
        )}
      </div>

      {/* Two-column info */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4 text-sm mb-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400 mb-0.5">Pasajero</p>
          <p className="font-medium text-divoc-ink">{res.passengerName}</p>
          {res.passengerPhone && <p className="text-slate-500">{res.passengerPhone}</p>}
          {res.passengerEmail && <p className="text-slate-500">{res.passengerEmail}</p>}
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400 mb-0.5">Fecha y hora</p>
          <p className="font-medium text-divoc-ink">{fmt.datetime(res.scheduledAt)}</p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400 mb-0.5">Origen</p>
          <p className="text-divoc-ink">{res.pickup}</p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400 mb-0.5">Destino</p>
          <p className="text-divoc-ink">{res.dropoff}</p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400 mb-0.5">Pasajeros / Equipaje</p>
          <p className="text-divoc-ink">{res.passengers} pax · {res.luggage} maletas</p>
        </div>
        {(res.category || res.directPayment || res.isMultiDay) && (
          <div className="md:col-span-2 flex flex-wrap gap-2">
            {res.category && (
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-medium">
                {TRIP_CATEGORY_LABELS[res.category]}
              </span>
            )}
            {res.directPayment && (
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-medium">
                Cobro directo
              </span>
            )}
            {res.isMultiDay && (
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 font-medium">
                Multi-día{res.scheduledEndAt ? ` · hasta ${fmt.date(res.scheduledEndAt)}` : ''}
              </span>
            )}
          </div>
        )}
        {res.client && (
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400 mb-0.5">Cliente</p>
            <p className="text-divoc-ink">{res.client.name}</p>
          </div>
        )}
        {res.driver && (
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400 mb-0.5">Chofer</p>
            <p className="text-divoc-ink">{res.driver.name}</p>
          </div>
        )}
        {res.vehicle && (
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400 mb-0.5">Unidad</p>
            <p className="text-divoc-ink">{res.vehicle.plate} — {res.vehicle.brand} {res.vehicle.model}</p>
          </div>
        )}
        {res.notes && (
          <div className="md:col-span-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400 mb-0.5">Notas</p>
            <p className="text-slate-600">{res.notes}</p>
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

      <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
        <p className="mb-3 text-sm font-semibold text-divoc-ink">Bitácora del servicio</p>
        {events.length === 0 ? (
          <p className="text-xs text-slate-400">Sin eventos registrados.</p>
        ) : (
          <ol className="max-h-48 space-y-3 overflow-y-auto">
            {events.map(event => (
              <li key={event.id} className="flex items-start gap-3">
                <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-divoc-gold" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-divoc-ink">
                    {OPERATIONAL_EVENT_LABELS[event.type] ?? event.type}
                    {event.actorName && <span className="font-normal text-slate-400"> · {event.actorName}</span>}
                  </p>
                  {event.type === 'operational_status_changed' && event.newValue && (
                    <p className="text-xs text-slate-500">
                      {event.previousValue ? `${OPERATIONAL_STATUS_LABELS[event.previousValue as OperationalStatus]} → ` : ''}
                      {OPERATIONAL_STATUS_LABELS[event.newValue as OperationalStatus]}
                    </p>
                  )}
                  {event.reason && <p className="text-xs text-amber-700">Motivo: {event.reason}</p>}
                  <p className="text-xs text-slate-400">{fmt.datetime(event.createdAt)}</p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>

      {/* Assign panel */}
      {showAssign && (s === 'confirmed' || canReassignOperationalStatus(res.operationalStatus)) && (
        <div className="bg-slate-50 rounded-xl p-4 mb-4 space-y-3">
          <p className="text-sm font-semibold text-divoc-ink">Asignar chofer y unidad</p>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Chofer disponible</label>
              <select value={assignDriverId} onChange={e => setAssignDriverId(e.target.value)}
                className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-divoc-gold/40">
                <option value="">— Seleccionar —</option>
                {drivers.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Unidad disponible</label>
              <select value={assignVehicleId} onChange={e => setAssignVehicleId(e.target.value)}
                className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-divoc-gold/40">
                <option value="">— Seleccionar —</option>
                {vehicles.map(v => <option key={v.id} value={v.id}>{v.plate} — {v.brand} {v.model} ({v.capacity} pax)</option>)}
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
      {showComplete && s === 'completed' && !res.service && (
        <div className="bg-slate-50 rounded-xl p-4 mb-4 space-y-3">
          <p className="text-sm font-semibold text-divoc-ink">Registrar cierre financiero</p>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Tarifa *</label>
              <input type="number" min="0" step="0.01" value={fare} onChange={e => setFare(e.target.value)}
                placeholder="0.00"
                className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-divoc-gold/40" />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Propina</label>
              <input type="number" min="0" step="0.01" value={tip} onChange={e => setTip(e.target.value)}
                placeholder="0.00"
                className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-divoc-gold/40" />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Forma de pago *</label>
              <select value={paymentMethod} onChange={e => setPaymentMethod(e.target.value)}
                className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-divoc-gold/40">
                {PAYMENT_METHODS.map(m => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => action(() => api.reservations.complete(res.id, { fare: parseFloat(fare), tip: parseFloat(tip) || 0, paymentMethod }))}
              disabled={!fare || busy}
              className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:opacity-90 transition disabled:opacity-40">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Registrar cobro'}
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
            className="w-full text-sm border border-red-200 rounded-lg px-3 py-2 resize-none focus:outline-none focus:ring-2 focus:ring-red-300" />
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

      {/* Action buttons */}
      <div className="flex flex-wrap gap-2 pt-4 border-t border-slate-100">
        {s === 'pending' && (
          <button onClick={() => action(() => api.reservations.confirm(res.id))} disabled={busy}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-medium hover:opacity-90 transition disabled:opacity-40">
            <CheckCircle className="w-4 h-4" /> Confirmar
          </button>
        )}
        {(s === 'confirmed' || canReassignOperationalStatus(res.operationalStatus)) && (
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
        {s === 'completed' && !res.service && (
          <button onClick={() => setShowComplete(v => !v)} disabled={busy}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-divoc-gold text-divoc-navy text-sm font-semibold hover:opacity-90 transition">
            <Flag className="w-4 h-4" /> Registrar cobro
          </button>
        )}
        {res.service && (
          <span className="inline-flex items-center rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">
            Cobro registrado
          </span>
        )}
        {res.operationalStatus === 'en_route_pickup' && (
          <button onClick={() => action(() => api.reservations.noShow(res.id))} disabled={busy}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-500 text-white text-sm font-medium hover:opacity-90 transition disabled:opacity-40">
            <X className="w-4 h-4" /> No se presentó
          </button>
        )}
        {!['completed','cancelled','no_show'].includes(s) && (
          <button onClick={() => setShowCancel(v => !v)} disabled={busy}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl border border-red-200 text-red-600 text-sm font-medium hover:bg-red-50 transition ml-auto">
            <Ban className="w-4 h-4" /> Cancelar
          </button>
        )}
      </div>
      {res.operationalStatus && BACKWARD_OPERATIONAL_STATUS[res.operationalStatus] && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3">
          <input
            value={correctionReason}
            onChange={event => setCorrectionReason(event.target.value)}
            placeholder="Motivo de corrección (requerido)"
            className="min-w-64 flex-1 rounded-lg border border-amber-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-300"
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
    </Modal>
  )
}

// ---------- New Reservation Modal ----------

function NewReservationModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [form, setForm] = useState({
    passengerName: '', passengerPhone: '', passengerEmail: '', passengerId: '',
    pickup: '', dropoff: '', fecha: '', hora: '',
    passengers: '1', luggage: '0', channel: 'phone',
    notes: '', internalNotes: '',
    category: '', directPayment: false, isMultiDay: false, fechaFin: '',
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [passengerSuggestions, setPassengerSuggestions] = useState<PassengerSummary[]>([])
  const [showSuggestions, setShowSuggestions] = useState(false)

  function set(k: string, v: string | boolean) { setForm(f => ({ ...f, [k]: v })) }

  // Passenger autocomplete — select an existing passenger or keep typing to create a one-off
  useEffect(() => {
    if (form.passengerId || form.passengerName.trim().length < 2) {
      setPassengerSuggestions([])
      return
    }
    const timer = setTimeout(() => {
      api.passengers.list({ search: form.passengerName.trim(), limit: 5 })
        .then(r => { setPassengerSuggestions(r.data); setShowSuggestions(true) })
        .catch(() => {})
    }, 300)
    return () => clearTimeout(timer)
  }, [form.passengerName, form.passengerId])

  function selectPassenger(p: PassengerSummary) {
    setForm(f => ({
      ...f,
      passengerId: p.id,
      passengerName: p.name,
      passengerPhone: p.phone ?? f.passengerPhone,
      passengerEmail: p.email ?? f.passengerEmail,
    }))
    setShowSuggestions(false)
  }

  async function submit() {
    if (!form.passengerName || !form.pickup || !form.dropoff || !form.fecha || !form.hora) {
      setError('Nombre, origen, destino, fecha y hora son requeridos.')
      return
    }
    if (form.isMultiDay && !form.fechaFin) {
      setError('La fecha de término es requerida para viajes multi-día.')
      return
    }
    setBusy(true); setError('')
    try {
      await api.reservations.create({
        passengerId: form.passengerId || undefined,
        passengerName: form.passengerName.trim(),
        passengerPhone: form.passengerPhone.trim() || undefined,
        passengerEmail: form.passengerEmail.trim() || undefined,
        pickup: form.pickup.trim(),
        dropoff: form.dropoff.trim(),
        scheduledAt: new Date(`${form.fecha}T${form.hora}:00`).toISOString(),
        scheduledEndAt: form.isMultiDay ? new Date(`${form.fechaFin}T23:59:59`).toISOString() : undefined,
        isMultiDay: form.isMultiDay,
        category: form.category || undefined,
        directPayment: form.directPayment,
        passengers: parseInt(form.passengers) || 1,
        luggage: parseInt(form.luggage) || 0,
        channel: form.channel,
        notes: form.notes.trim() || undefined,
        internalNotes: form.internalNotes.trim() || undefined,
      })
      onCreated()
      onClose()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const inputClass = 'w-full text-sm border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-divoc-gold/40 text-divoc-ink placeholder-slate-300'
  const labelClass = 'block text-xs font-medium text-slate-500 mb-1'

  return (
    <Modal title="Nueva Reservación" onClose={onClose} size="lg">
      {error && <p className="mb-4 text-sm text-red-500 bg-red-50 border border-red-100 rounded-xl px-4 py-3">{error}</p>}
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div className="col-span-2 relative">
            <label className={labelClass}>Nombre del pasajero *</label>
            <input
              className={inputClass}
              value={form.passengerName}
              onChange={e => {
                set('passengerName', e.target.value)
                if (form.passengerId) set('passengerId', '')
              }}
              onFocus={() => passengerSuggestions.length > 0 && setShowSuggestions(true)}
              onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
              placeholder="Nombre completo — escribe para buscar pasajeros existentes"
            />
            {form.passengerId && (
              <span className="absolute right-3 top-8 text-[11px] font-medium text-emerald-600">Pasajero vinculado</span>
            )}
            {showSuggestions && passengerSuggestions.length > 0 && (
              <div className="absolute z-10 mt-1 w-full bg-white border border-slate-200 rounded-xl shadow-lux overflow-hidden">
                {passengerSuggestions.map(p => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => selectPassenger(p)}
                    className="w-full text-left px-3 py-2 text-sm hover:bg-slate-50 transition flex items-center justify-between gap-2"
                  >
                    <span className="text-divoc-ink">{p.name}</span>
                    <span className="text-xs text-slate-400">{p.phone ?? p.email ?? ''}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <div>
            <label className={labelClass}>Teléfono</label>
            <input className={inputClass} value={form.passengerPhone} onChange={e => set('passengerPhone', e.target.value)} placeholder="(656) 000 0000" />
          </div>
          <div>
            <label className={labelClass}>Correo</label>
            <input type="email" className={inputClass} value={form.passengerEmail} onChange={e => set('passengerEmail', e.target.value)} placeholder="correo@empresa.com" />
          </div>
          <div className="col-span-2">
            <label className={labelClass} htmlFor="pickup">Origen *</label>
            <LocationAutocomplete
              id="pickup"
              value={form.pickup}
              onChange={v => set('pickup', v)}
              placeholder="Punto de recogida"
              className={inputClass}
            />
          </div>
          <div className="col-span-2">
            <label className={labelClass} htmlFor="dropoff">Destino *</label>
            <LocationAutocomplete
              id="dropoff"
              value={form.dropoff}
              onChange={v => set('dropoff', v)}
              placeholder="Punto de llegada"
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Fecha *</label>
            <input type="date" className={inputClass} value={form.fecha} onChange={e => set('fecha', e.target.value)} />
          </div>
          <div>
            <label className={labelClass}>Hora *</label>
            <input type="time" className={inputClass} value={form.hora} onChange={e => set('hora', e.target.value)} />
          </div>
          <div>
            <label className={labelClass}>Pasajeros</label>
            <input type="number" min="1" max="20" className={inputClass} value={form.passengers} onChange={e => set('passengers', e.target.value)} />
          </div>
          <div>
            <label className={labelClass}>Canal</label>
            <select className={inputClass} value={form.channel} onChange={e => set('channel', e.target.value)}>
              {CHANNELS.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label className={labelClass}>Categoría de viaje</label>
            <select className={inputClass} value={form.category} onChange={e => set('category', e.target.value)}>
              <option value="">— Sin categoría —</option>
              {TRIP_CATEGORIES.map(c => <option key={c} value={c}>{TRIP_CATEGORY_LABELS[c]}</option>)}
            </select>
          </div>
          <div className="flex items-end pb-2 gap-4">
            <label className="flex items-center gap-2 text-sm text-slate-600">
              <input type="checkbox" checked={form.directPayment} onChange={e => set('directPayment', e.target.checked)} />
              Cobro directo
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-600">
              <input type="checkbox" checked={form.isMultiDay} onChange={e => set('isMultiDay', e.target.checked)} />
              Viaje multi-día
            </label>
          </div>
          {form.isMultiDay && (
            <div>
              <label className={labelClass}>Fecha de término *</label>
              <input type="date" className={inputClass} value={form.fechaFin} onChange={e => set('fechaFin', e.target.value)} min={form.fecha || undefined} />
            </div>
          )}
          <div className="col-span-2">
            <label className={labelClass}>Notas del pasajero</label>
            <textarea rows={2} className={`${inputClass} resize-none`} value={form.notes} onChange={e => set('notes', e.target.value)} placeholder="Instrucciones, preferencias…" />
          </div>
          <div className="col-span-2">
            <label className={labelClass}>Notas internas (no visibles al cliente)</label>
            <textarea rows={2} className={`${inputClass} resize-none`} value={form.internalNotes} onChange={e => set('internalNotes', e.target.value)} placeholder="Observaciones internas…" />
          </div>
        </div>
        <div className="flex justify-end gap-3 pt-2">
          <button onClick={onClose} className="px-5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-600 hover:border-slate-300 transition">Cancelar</button>
          <button onClick={submit} disabled={busy}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-divoc-gold to-divoc-gold-2 text-divoc-navy font-semibold text-sm hover:opacity-90 transition disabled:opacity-50">
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            Crear reservación
          </button>
        </div>
      </div>
    </Modal>
  )
}

// ---------- Page ----------

export default function Reservaciones() {
  const [result, setResult] = useState<Paginated<ReservationSummary> | null>(null)
  const [status, setStatus] = useState('')
  const [operationalStatus, setOperationalStatus] = useState('')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [showNew, setShowNew] = useState(false)
  const [changeAlert, setChangeAlert] = useState<{ folio: string; name: string; message: string } | null>(null)
  const alertTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Listen for passenger change requests
  useEffect(() => {
    const token = localStorage.getItem('divoc_token')
    if (!token) return
    const socket = socketIO('/ops', { auth: { token }, transports: ['websocket', 'polling'] })
    socket.on('reservation:change_request', (data: { folio: string; passengerName: string; message: string }) => {
      if (alertTimer.current) clearTimeout(alertTimer.current)
      setChangeAlert({ folio: data.folio, name: data.passengerName, message: data.message })
      alertTimer.current = setTimeout(() => setChangeAlert(null), 8000)
    })
    return () => { socket.disconnect() }
  }, [])

  const load = useCallback(() => {
    setLoading(true); setError('')
    const params: Record<string, string | number> = { page, limit: 20 }
    if (status) params.status = status
    if (operationalStatus) params.operationalStatus = operationalStatus
    api.reservations.list(params)
      .then(setResult)
      .catch(e => setError(e.message))
      .finally(() => setLoading(false))
  }, [status, operationalStatus, page])

  useEffect(() => { load() }, [load])

  useEffect(() => {
    const token = localStorage.getItem('divoc_token')
    if (!token) return
    const socket = socketIO('/ops', { auth: { token }, transports: ['websocket', 'polling'] })
    socket.on('reservation:operational_status_changed', load)
    socket.on('reservation:financial_closed', load)
    socket.on('reservation:updated', load)
    return () => { socket.disconnect() }
  }, [load])

  return (
    <>
      <TopBar title="Reservaciones" subtitle="Gestión integral del flujo de servicios" />

      {/* Passenger change-request toast */}
      {changeAlert && (
        <div className="fixed top-4 right-4 z-50 max-w-sm bg-white border border-divoc-gold/40 rounded-2xl shadow-lux p-4 flex items-start gap-3 animate-fade-in-up">
          <Bell className="w-5 h-5 text-divoc-gold mt-0.5 shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-divoc-ink">Solicitud de cambio de ruta</p>
            <p className="text-xs text-slate-500 mt-0.5"><span className="font-medium">{changeAlert.name}</span> · {changeAlert.folio}</p>
            <p className="text-xs text-slate-600 mt-1 line-clamp-2">{changeAlert.message}</p>
          </div>
          <button onClick={() => setChangeAlert(null)} className="text-slate-300 hover:text-slate-500 transition shrink-0">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="p-8">

        <div className="flex flex-wrap items-center gap-3 mb-6">
          <select value={status} onChange={e => { setStatus(e.target.value); setPage(1) }}
            className="px-4 py-2 rounded-xl border border-black/10 bg-white text-sm text-divoc-ink focus:outline-none focus:ring-2 focus:ring-divoc-gold/40">
            <option value="">Todos los estados</option>
            {STATUSES.map(s => <option key={s} value={s}>{STATUS_LABELS[s] ?? s}</option>)}
          </select>
          <select value={operationalStatus} onChange={e => { setOperationalStatus(e.target.value); setPage(1) }}
            className="px-4 py-2 rounded-xl border border-black/10 bg-white text-sm text-divoc-ink focus:outline-none focus:ring-2 focus:ring-divoc-gold/40">
            <option value="">Todos los estados operativos</option>
            {Object.entries(OPERATIONAL_STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
          <button onClick={load} className="p-2 rounded-xl border border-black/10 bg-white text-slate-400 hover:text-divoc-ink hover:border-divoc-gold transition">
            <RefreshCw className="w-4 h-4" />
          </button>
          {result && <span className="text-xs text-slate-400">{result.meta.total} reservaciones</span>}
          <button onClick={() => setShowNew(true)}
            className="ml-auto flex items-center gap-2 px-5 py-2 rounded-xl bg-gradient-to-r from-divoc-gold to-divoc-gold-2 text-divoc-navy font-semibold text-sm hover:opacity-90 transition shadow-gold">
            <Plus className="w-4 h-4" /> Nueva Reservación
          </button>
        </div>

        <div className="bg-white rounded-2xl shadow-lux overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left">
                  {['Folio','Pasajero','Origen → Destino','Fecha','Chofer / Unidad','Estado'].map(h => (
                    <th key={h} className="px-5 py-3.5 text-xs font-semibold text-slate-400 uppercase tracking-wide whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              {loading
                ? <SkeletonRow cols={6} />
                : error
                ? <tbody><tr><td colSpan={6} className="p-8 text-center text-red-500 text-sm">{error}</td></tr></tbody>
                : !result?.data.length
                ? <EmptyState title="Sin reservaciones" subtitle="Las reservaciones nuevas aparecerán aquí." />
                : <tbody className="divide-y divide-slate-50">
                    {result.data.map(r => (
                      <tr key={r.id} onClick={() => setSelectedId(r.id)}
                        className="hover:bg-slate-50 transition cursor-pointer">
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-xs text-slate-500">{r.folio}</span>
                            {r.channel === 'web' && <span className="text-xs px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 font-bold leading-none">WEB</span>}
                          </div>
                        </td>
                        <td className="px-5 py-4">
                          <p className="font-medium text-divoc-ink">{r.passengerName}</p>
                          {r.passengerPhone && <p className="text-xs text-slate-400">{r.passengerPhone}</p>}
                        </td>
                        <td className="px-5 py-4 max-w-xs">
                          <p className="truncate text-divoc-ink">{r.pickup}</p>
                          <p className="truncate text-slate-400 text-xs">→ {r.dropoff}</p>
                        </td>
                        <td className="px-5 py-4 whitespace-nowrap">
                          <p className="text-divoc-ink">{fmt.date(r.scheduledAt)}</p>
                          <p className="text-xs text-slate-400">{fmt.time(r.scheduledAt)}</p>
                        </td>
                        <td className="px-5 py-4">
                          {r.driver ? <p className="text-divoc-ink">{r.driver.name}</p> : <p className="text-slate-300 text-xs">Sin asignar</p>}
                          {r.vehicle && <p className="text-xs text-slate-400">{r.vehicle.plate} · {r.vehicle.brand}</p>}
                        </td>
                        <td className="px-5 py-4">
                          <StatusBadge status={r.status} />
                          {r.operationalStatus && (
                            <span className={`mt-1 block w-fit rounded-full px-2 py-0.5 text-[11px] font-medium ${OPERATIONAL_STATUS_CLASSES[r.operationalStatus]}`}>
                              {OPERATIONAL_STATUS_LABELS[r.operationalStatus]}
                            </span>
                          )}
                          {r.status === 'completed' && !r.service && (
                            <span className="mt-1 block text-[11px] font-medium text-amber-600">Cobro por revisar</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
              }
            </table>
          </div>
        </div>

        {result && result.meta.totalPages > 1 && (
          <div className="flex items-center justify-center gap-3 mt-6">
            <button disabled={page === 1} onClick={() => setPage(p => p - 1)}
              className="px-4 py-2 rounded-xl border border-black/10 bg-white text-sm text-divoc-ink disabled:opacity-40 hover:border-divoc-gold transition">Anterior</button>
            <span className="text-sm text-slate-400">Página {page} de {result.meta.totalPages}</span>
            <button disabled={page === result.meta.totalPages} onClick={() => setPage(p => p + 1)}
              className="px-4 py-2 rounded-xl border border-black/10 bg-white text-sm text-divoc-ink disabled:opacity-40 hover:border-divoc-gold transition">Siguiente</button>
          </div>
        )}
      </div>

      {selectedId && (
        <DetailModal id={selectedId} onClose={() => setSelectedId(null)} onUpdated={load} />
      )}
      {showNew && (
        <NewReservationModal onClose={() => setShowNew(false)} onCreated={load} />
      )}
    </>
  )
}
