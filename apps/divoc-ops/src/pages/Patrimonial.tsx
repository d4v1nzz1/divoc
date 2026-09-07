import { useCallback, useEffect, useMemo, useState, type ReactElement, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  AlertCircle,
  Activity,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  CircleDot,
  ClipboardList,
  DollarSign,
  Edit3,
  Gauge,
  History,
  Loader2,
  MapPin,
  Plus,
  Search,
  ShieldCheck,
  TrendingUp,
  UserRound,
  Wallet,
  Wrench,
  X,
} from 'lucide-react'
import TopBar from '@/components/layout/TopBar'
import ExportButtons from '@/components/ui/ExportButtons'
import Modal from '@/components/ui/Modal'
import { useRealtimeRefresh } from '@divoc/realtime-client'
import { useOpsConnectionState } from '@/contexts/RealtimeContext'
import Pagination from '@/components/ui/Pagination'
import { api } from '@/lib/api'
import { fmt } from '@/lib/format'
import { VEHICLE_EXPENSE_CATEGORIES, VEHICLE_EXPENSE_CATEGORY_LABELS } from '@divoc/shared-types'
import {
  businessDateKey,
  businessDateTimeToInstant,
  businessTimeValue,
} from '@divoc/shared-types'
import { LocationAutocomplete, type GeocodingSuggestion } from '@divoc/ui'
import {
  ACTIVE_PATRIMONIAL_STATUSES,
  isPatrimonialOverdue,
  PATRIMONIAL_PRIORITY_CLASSES,
  PATRIMONIAL_PRIORITY_LABELS,
  PATRIMONIAL_STATUS_CLASSES,
  PATRIMONIAL_STATUS_LABELS,
  PATRIMONIAL_TYPES,
  PATRIMONIAL_TYPE_LABELS,
} from '@/lib/patrimonial'
import type {
  Paginated,
  DriverSummary,
  PatrimonialAvailabilityMode,
  PatrimonialPriority,
  PatrimonialRecord,
  PatrimonialStatus,
  PatrimonialType,
  VehicleExpense,
  VehicleSummary,
} from '@/types'

type ViewFilter = 'active' | 'history' | 'all'

interface FormState {
  vehicleId: string
  type: PatrimonialType
  status: PatrimonialStatus
  priority: PatrimonialPriority
  availabilityMode: PatrimonialAvailabilityMode
  startedAt: string
  estimatedEndAt: string
  destination: string
  destinationLat: number | null
  destinationLng: number | null
  destinationPlaceId: string | null
  destinationCountryCode: 'MX' | 'US' | null
  destinationVerificationToken: string | null
  dropoffDriverId: string
  dropoffDurationMinutes: string
  pickupDriverId: string
  pickupDurationMinutes: string
  provider: string
  responsible: string
  estimatedCost: string
  finalCost: string
  notes: string
}

function localDate(value = new Date()): string {
  return businessDateKey(value)
}

function localDateTime(value: Date | string = new Date()): string {
  return `${businessDateKey(value)}T${businessTimeValue(value)}`
}

function toIso(value: string): string {
  const [date, time] = value.split('T')
  if (!date || !time) throw new RangeError('Fecha y hora incompletas')
  return businessDateTimeToInstant(date, time).toISOString()
}

function dateToIso(value: string): string {
  if (!value) throw new RangeError('Fecha incompleta')
  return businessDateTimeToInstant(value, '12:00').toISOString()
}

function displayLocalDateTime(value: string): string {
  if (!value) return 'pendiente'
  try {
    return fmt.datetime(toIso(value))
  } catch {
    return value
  }
}

function emptyForm(): FormState {
  return {
    vehicleId: '',
    type: 'mechanical_review',
    status: 'scheduled',
    priority: 'medium',
    availabilityMode: 'scheduled_window',
    startedAt: localDateTime(),
    estimatedEndAt: '',
    destination: '',
    destinationLat: null,
    destinationLng: null,
    destinationPlaceId: null,
    destinationCountryCode: null,
    destinationVerificationToken: null,
    dropoffDriverId: '',
    dropoffDurationMinutes: '75',
    pickupDriverId: '',
    pickupDurationMinutes: '75',
    provider: '',
    responsible: '',
    estimatedCost: '',
    finalCost: '',
    notes: '',
  }
}

function formFromRecord(record: PatrimonialRecord): FormState {
  return {
    vehicleId: record.vehicle.id,
    type: record.type,
    status: record.status,
    priority: record.priority,
    availabilityMode: record.availabilityMode,
    startedAt: localDateTime(record.startedAt),
    estimatedEndAt: record.estimatedEndAt ? localDateTime(record.estimatedEndAt) : '',
    destination: record.destination ?? '',
    destinationLat: record.destinationLat === null ? null : Number(record.destinationLat),
    destinationLng: record.destinationLng === null ? null : Number(record.destinationLng),
    destinationPlaceId: record.destinationPlaceId,
    destinationCountryCode: record.destinationCountryCode,
    destinationVerificationToken: null,
    dropoffDriverId: record.dropoffDriverId ?? '',
    dropoffDurationMinutes: String(record.dropoffDurationMinutes),
    pickupDriverId: record.pickupDriverId ?? '',
    pickupDurationMinutes: String(record.pickupDurationMinutes),
    provider: record.provider ?? '',
    responsible: record.responsible ?? '',
    estimatedCost: record.estimatedCost ?? '',
    finalCost: record.finalCost ?? '',
    notes: record.notes ?? '',
  }
}

function InterventionModal({
  record,
  vehicles,
  drivers,
  onClose,
  onSaved,
}: {
  record: PatrimonialRecord | null
  vehicles: VehicleSummary[]
  drivers: DriverSummary[]
  onClose: () => void
  onSaved: () => void
}) {
  const isEdit = record !== null
  const [form, setForm] = useState<FormState>(record ? formFromRecord(record) : emptyForm())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm(current => ({ ...current, [key]: value }))
  }

  async function submit() {
    if (!form.vehicleId || !form.startedAt || !form.destination.trim() || !form.dropoffDriverId) {
      setError('Unidad, ingreso, destino y chofer de entrega son requeridos.')
      return
    }
    if (form.availabilityMode === 'scheduled_window' && (!form.estimatedEndAt || !form.pickupDriverId)) {
      setError('La salida y el chofer de recogida son requeridos para una intervención programada.')
      return
    }

    setBusy(true)
    setError('')
    try {
      const payload = {
        ...(!isEdit && { vehicleId: form.vehicleId }),
        type: form.type,
        status: form.status,
        priority: form.priority,
        availabilityMode: form.availabilityMode,
        startedAt: form.availabilityMode === 'immediate_hold' && !isEdit
          ? new Date().toISOString()
          : toIso(form.startedAt),
        estimatedEndAt: form.estimatedEndAt ? toIso(form.estimatedEndAt) : null,
        destination: form.destination.trim(),
        destinationLat: form.destinationLat,
        destinationLng: form.destinationLng,
        destinationPlaceId: form.destinationPlaceId,
        destinationCountryCode: form.destinationCountryCode,
        destinationVerificationToken: form.destinationVerificationToken,
        dropoffDriverId: form.dropoffDriverId,
        dropoffDurationMinutes: Number(form.dropoffDurationMinutes),
        pickupDriverId: form.pickupDriverId || null,
        pickupDurationMinutes: Number(form.pickupDurationMinutes),
        provider: form.provider.trim() || null,
        responsible: form.responsible.trim() || null,
        estimatedCost: form.estimatedCost ? Number(form.estimatedCost) : null,
        ...(isEdit && { finalCost: form.finalCost ? Number(form.finalCost) : null }),
        notes: form.notes.trim() || null,
      }
      if (record) await api.patrimonial.update(record.id, payload)
      else {
        const createPayload = {
          ...payload,
          estimatedEndAt: payload.estimatedEndAt ?? undefined,
          provider: payload.provider ?? undefined,
          responsible: payload.responsible ?? undefined,
          estimatedCost: payload.estimatedCost ?? undefined,
          notes: payload.notes ?? undefined,
        }
        await api.patrimonial.create(createPayload)
      }
      onSaved()
      onClose()
    } catch (requestError) {
      setError((requestError as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function release() {
    if (!record) return
    if (!form.pickupDriverId) {
      setError('Asigna el chofer que recoge la unidad antes de liberarla.')
      return
    }
    setBusy(true)
    setError('')
    try {
      await api.patrimonial.release(record.id, {
        finalCost: form.finalCost ? Number(form.finalCost) : undefined,
        notes: form.notes.trim() || undefined,
        pickupDriverId: form.pickupDriverId,
        pickupDurationMinutes: Number(form.pickupDurationMinutes),
      })
      onSaved()
      onClose()
    } catch (requestError) {
      setError((requestError as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function cancel() {
    if (!record) return
    setBusy(true)
    setError('')
    try {
      await api.patrimonial.update(record.id, {
        status: 'cancelled',
        notes: form.notes.trim() || undefined,
      })
      onSaved()
      onClose()
    } catch (requestError) {
      setError((requestError as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const input = 'w-full text-sm border border-line-control rounded-xl px-3 py-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 text-divoc-ink'
  const label = 'block text-xs font-medium text-slate-500 mb-1'
  const finalized = record?.status === 'released' || record?.status === 'cancelled'

  function setDestination(value: string) {
    setForm(current => ({
      ...current,
      destination: value,
      destinationLat: null,
      destinationLng: null,
      destinationPlaceId: null,
      destinationCountryCode: null,
      destinationVerificationToken: null,
    }))
  }

  function selectDestination(suggestion: GeocodingSuggestion) {
    setForm(current => ({
      ...current,
      destination: suggestion.label,
      destinationLat: suggestion.lat,
      destinationLng: suggestion.lon,
      destinationPlaceId: suggestion.placeId,
      destinationCountryCode: suggestion.countryCode,
      destinationVerificationToken: suggestion.verificationToken,
    }))
  }

  return (
    <Modal
      title={record ? `${record.vehicle.plate} · ${PATRIMONIAL_TYPE_LABELS[record.type]}` : 'Nueva intervención patrimonial'}
      onClose={onClose}
      size="lg"
    >
      {error && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
          <AlertCircle className="h-4 w-4 shrink-0" /> {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className={label} htmlFor="patrimonial-vehicle">Unidad *</label>
          <select
            id="patrimonial-vehicle"
            className={input}
            value={form.vehicleId}
            disabled={isEdit}
            onChange={event => set('vehicleId', event.target.value)}
          >
            <option value="">Selecciona una unidad</option>
            {record && !vehicles.some(vehicle => vehicle.id === record.vehicle.id) && (
              <option value={record.vehicle.id}>
                {record.vehicle.plate} · {record.vehicle.brand} {record.vehicle.model}
              </option>
            )}
            {vehicles.map(vehicle => (
              <option key={vehicle.id} value={vehicle.id}>
                {vehicle.plate} · {vehicle.brand} {vehicle.model}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={label} htmlFor="patrimonial-type">Tipo *</label>
          <select id="patrimonial-type" className={input} value={form.type} disabled={finalized}
            onChange={event => set('type', event.target.value as PatrimonialType)}>
            {PATRIMONIAL_TYPES.map(type => <option key={type} value={type}>{PATRIMONIAL_TYPE_LABELS[type]}</option>)}
          </select>
        </div>
        <div>
          <label className={label} htmlFor="patrimonial-status">Estado</label>
          <select id="patrimonial-status" className={input} value={form.status} disabled={finalized}
            onChange={event => set('status', event.target.value as PatrimonialStatus)}>
            {(finalized ? [form.status] : ACTIVE_PATRIMONIAL_STATUSES).map(status => (
              <option key={status} value={status}>{PATRIMONIAL_STATUS_LABELS[status]}</option>
            ))}
          </select>
        </div>
        <div>
          <label className={label} htmlFor="patrimonial-priority">Prioridad</label>
          <select id="patrimonial-priority" className={input} value={form.priority} disabled={finalized}
            onChange={event => set('priority', event.target.value as PatrimonialPriority)}>
            {(Object.keys(PATRIMONIAL_PRIORITY_LABELS) as PatrimonialPriority[]).map(priority => (
              <option key={priority} value={priority}>{PATRIMONIAL_PRIORITY_LABELS[priority]}</option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-2">
          <span className={label}>Disponibilidad operativa *</span>
          <div className="grid gap-2 sm:grid-cols-2">
            <button type="button" disabled={finalized}
              onClick={() => set('availabilityMode', 'scheduled_window')}
              className={`rounded-xl border px-4 py-3 text-left text-sm ${form.availabilityMode === 'scheduled_window' ? 'border-divoc-gold bg-divoc-sand text-divoc-navy' : 'border-slate-200 text-slate-600'}`}>
              <span className="block font-semibold">Intervención programada</span>
              <span className="mt-1 block text-xs opacity-75">Se bloquea sólo entre ingreso y salida.</span>
            </button>
            <button type="button" disabled={finalized}
              onClick={() => set('availabilityMode', 'immediate_hold')}
              className={`rounded-xl border px-4 py-3 text-left text-sm ${form.availabilityMode === 'immediate_hold' ? 'border-red-300 bg-red-50 text-red-800' : 'border-slate-200 text-slate-600'}`}>
              <span className="block font-semibold">Retirar unidad ahora</span>
              <span className="mt-1 block text-xs opacity-75">Queda bloqueada hasta liberarla manualmente.</span>
            </button>
          </div>
        </div>
        <div className="sm:col-span-2">
          <label className={label} htmlFor="patrimonial-destination">Destino de la intervención *</label>
          <LocationAutocomplete id="patrimonial-destination" className={input}
            value={form.destination} onChange={setDestination} onSelect={selectDestination}
            placeholder="Busca taller, agencia o dirección" />
          {form.destinationPlaceId && (
            <p className="mt-1 text-xs text-emerald-600">Ubicación identificada</p>
          )}
        </div>
        <div>
          <label className={label} htmlFor="patrimonial-started-at">
            {form.availabilityMode === 'immediate_hold' ? 'Retiro / ingreso *' : 'Fecha y hora de ingreso *'}
          </label>
          <input id="patrimonial-started-at" type="datetime-local" className={input} value={form.startedAt}
            disabled={finalized || (form.availabilityMode === 'immediate_hold' && !isEdit)}
            onChange={event => set('startedAt', event.target.value)} />
          {form.availabilityMode === 'immediate_hold' && !isEdit && (
            <p className="mt-1 text-xs text-red-600">Se registrará la hora exacta al confirmar.</p>
          )}
        </div>
        <div>
          <label className={label} htmlFor="patrimonial-estimated-end">
            Salida {form.availabilityMode === 'scheduled_window' ? '*' : 'estimada'}
          </label>
          <input id="patrimonial-estimated-end" type="datetime-local" className={input} value={form.estimatedEndAt} disabled={finalized}
            onChange={event => set('estimatedEndAt', event.target.value)} />
          {form.availabilityMode === 'immediate_hold' && (
            <p className="mt-1 text-xs text-slate-500">Es informativa; la unidad seguirá bloqueada hasta liberarla.</p>
          )}
        </div>
        <div className={`sm:col-span-2 rounded-xl border px-4 py-3 text-sm ${form.availabilityMode === 'immediate_hold' ? 'border-red-200 bg-red-50 text-red-800' : 'border-blue-200 bg-blue-50 text-blue-800'}`}>
          {form.availabilityMode === 'immediate_hold' ? (
            <>
              <p className="font-semibold">La unidad saldrá de operación al confirmar.</p>
              <p className="mt-1 text-xs">Permanecerá bloqueada hasta usar “Liberar unidad”, aunque exista una salida estimada.</p>
            </>
          ) : (
            <>
              <p className="font-semibold">Ventana de indisponibilidad</p>
              <p className="mt-1 text-xs">
                Del {displayLocalDateTime(form.startedAt)} al {displayLocalDateTime(form.estimatedEndAt)}. Disponible nuevamente al terminar.
              </p>
            </>
          )}
        </div>
        <div>
          <label className={label} htmlFor="patrimonial-dropoff-driver">Chofer de entrega *</label>
          <select id="patrimonial-dropoff-driver" className={input} value={form.dropoffDriverId} disabled={finalized}
            onChange={event => set('dropoffDriverId', event.target.value)}>
            <option value="">Selecciona un chofer</option>
            {record?.dropoffDriver && !drivers.some(driver => driver.id === record.dropoffDriver?.id) && (
              <option value={record.dropoffDriver.id}>{record.dropoffDriver.name}</option>
            )}
            {drivers.map(driver => <option key={driver.id} value={driver.id}>{driver.name}</option>)}
          </select>
        </div>
        <div>
          <label className={label} htmlFor="patrimonial-dropoff-duration">Duración estimada de entrega</label>
          <div className="flex items-center gap-2">
            <input id="patrimonial-dropoff-duration" type="number" min="1" max="1440" className={input}
              value={form.dropoffDurationMinutes} disabled={finalized}
              onChange={event => set('dropoffDurationMinutes', event.target.value)} />
            <span className="text-xs text-slate-500">min</span>
          </div>
        </div>
        <div>
          <label className={label} htmlFor="patrimonial-pickup-driver">
            Chofer de recogida {form.availabilityMode === 'scheduled_window' ? '*' : ''}
          </label>
          <select id="patrimonial-pickup-driver" className={input} value={form.pickupDriverId} disabled={finalized}
            onChange={event => set('pickupDriverId', event.target.value)}>
            <option value="">Pendiente</option>
            {record?.pickupDriver && !drivers.some(driver => driver.id === record.pickupDriver?.id) && (
              <option value={record.pickupDriver.id}>{record.pickupDriver.name}</option>
            )}
            {drivers.map(driver => <option key={driver.id} value={driver.id}>{driver.name}</option>)}
          </select>
        </div>
        <div>
          <label className={label} htmlFor="patrimonial-pickup-duration">Duración estimada de recogida</label>
          <div className="flex items-center gap-2">
            <input id="patrimonial-pickup-duration" type="number" min="1" max="1440" className={input}
              value={form.pickupDurationMinutes} disabled={finalized}
              onChange={event => set('pickupDurationMinutes', event.target.value)} />
            <span className="text-xs text-slate-500">min</span>
          </div>
        </div>
        <div>
          <label className={label} htmlFor="patrimonial-provider">Proveedor</label>
          <input id="patrimonial-provider" className={input} value={form.provider} disabled={finalized}
            onChange={event => set('provider', event.target.value)} placeholder="Taller o proveedor" />
        </div>
        <div>
          <label className={label} htmlFor="patrimonial-responsible">Responsable</label>
          <input id="patrimonial-responsible" className={input} value={form.responsible} disabled={finalized}
            onChange={event => set('responsible', event.target.value)} placeholder="Persona responsable" />
        </div>
        <div>
          <label className={label} htmlFor="patrimonial-estimated-cost">Costo estimado</label>
          <input id="patrimonial-estimated-cost" type="number" min="0" step="0.01" className={input} value={form.estimatedCost}
            disabled={finalized} onChange={event => set('estimatedCost', event.target.value)} />
        </div>
        {isEdit && (
          <div>
            <label className={label} htmlFor="patrimonial-final-cost">Costo final</label>
            <input id="patrimonial-final-cost" type="number" min="0" step="0.01" className={input} value={form.finalCost}
              disabled={finalized} onChange={event => set('finalCost', event.target.value)} />
          </div>
        )}
        <div className="sm:col-span-2">
          <label className={label} htmlFor="patrimonial-notes">Observaciones</label>
          <textarea id="patrimonial-notes" rows={3} className={`${input} resize-none`} value={form.notes}
            disabled={finalized} onChange={event => set('notes', event.target.value)}
            placeholder="Trabajo requerido, hallazgos o indicaciones…" />
        </div>
      </div>

      <div className="mt-6 flex flex-wrap justify-end gap-3 border-t border-slate-100 pt-4">
        <button onClick={onClose}
          className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm text-slate-600 hover:border-slate-300">
          Cerrar
        </button>
        {!finalized && isEdit && (
          <button onClick={cancel} disabled={busy}
            className="rounded-xl border border-red-200 px-5 py-2.5 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50">
            Cancelar intervención
          </button>
        )}
        {!finalized && isEdit && (
          <button onClick={release} disabled={busy}
            className="flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">
            <CheckCircle2 className="h-4 w-4" /> Liberar unidad
          </button>
        )}
        {!finalized && (
          <button onClick={submit} disabled={busy}
            className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-divoc-gold to-divoc-gold-2 px-5 py-2.5 text-sm font-semibold text-divoc-navy disabled:opacity-50">
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {isEdit ? 'Guardar cambios' : 'Registrar intervención'}
          </button>
        )}
      </div>
    </Modal>
  )
}

// ---------- Vehicle expenses ----------

function ExpenseModal({
  vehicles,
  defaultVehicleId,
  onClose,
  onSaved,
}: {
  vehicles: VehicleSummary[]
  defaultVehicleId: string
  onClose: () => void
  onSaved: () => void
}) {
  const [vehicleId, setVehicleId] = useState(defaultVehicleId)
  const [category, setCategory] = useState<typeof VEHICLE_EXPENSE_CATEGORIES[number]>('parking')
  const [amount, setAmount] = useState('')
  const [incurredAt, setIncurredAt] = useState(localDate())
  const [description, setDescription] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit() {
    if (!vehicleId || !amount) {
      setError('Unidad y monto son requeridos.')
      return
    }
    setBusy(true); setError('')
    try {
      await api.vehicleExpenses.create({
        vehicleId,
        category,
        amount: parseFloat(amount),
        incurredAt: dateToIso(incurredAt),
        description: description.trim() || undefined,
      })
      onSaved(); onClose()
    } catch (requestError) {
      setError((requestError as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const input = 'w-full text-sm border border-line-control rounded-xl px-3 py-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 text-divoc-ink'
  const label = 'block text-xs font-medium text-slate-500 mb-1'

  return (
    <Modal title="Nuevo gasto de unidad" onClose={onClose} size="lg">
      {error && <p className="mb-4 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-500">{error}</p>}
      <div className="grid grid-cols-2 gap-4">
        <div className="col-span-2">
          <label className={label} htmlFor="expense-vehicle">Unidad *</label>
          <select id="expense-vehicle" className={input} value={vehicleId} onChange={event => setVehicleId(event.target.value)}>
            <option value="">— Seleccionar —</option>
            {vehicles.map(v => <option key={v.id} value={v.id}>{v.plate} — {v.brand} {v.model}</option>)}
          </select>
        </div>
        <div>
          <label className={label} htmlFor="expense-category">Categoría *</label>
          <select id="expense-category" className={input} value={category} onChange={event => setCategory(event.target.value as typeof category)}>
            {VEHICLE_EXPENSE_CATEGORIES.map(c => <option key={c} value={c}>{VEHICLE_EXPENSE_CATEGORY_LABELS[c]}</option>)}
          </select>
        </div>
        <div>
          <label className={label} htmlFor="expense-amount">Monto (MXN) *</label>
          <input id="expense-amount" type="number" min="0" step="0.01" className={input} value={amount} onChange={event => setAmount(event.target.value)} placeholder="0.00" />
        </div>
        <div>
          <label className={label} htmlFor="expense-incurred-at">Fecha *</label>
          <input id="expense-incurred-at" type="date" className={input} value={incurredAt} onChange={event => setIncurredAt(event.target.value)} />
        </div>
        <div className="col-span-2">
          <label className={label} htmlFor="expense-description">Descripción</label>
          <input id="expense-description" className={input} value={description} onChange={event => setDescription(event.target.value)} placeholder="Detalle del gasto" />
        </div>
      </div>
      <div className="mt-6 flex justify-end gap-3 border-t border-slate-100 pt-4">
        <button onClick={onClose} className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm text-slate-600 hover:border-slate-300">
          Cancelar
        </button>
        <button onClick={submit} disabled={busy}
          className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-divoc-gold to-divoc-gold-2 px-5 py-2.5 text-sm font-semibold text-divoc-navy disabled:opacity-50">
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          Registrar gasto
        </button>
      </div>
    </Modal>
  )
}

function ExpensesSection({ vehicleId, refreshKey }: { vehicleId: string; refreshKey: number }) {
  const [result, setResult] = useState<Paginated<VehicleExpense> | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    const params: Record<string, string | number> = { page: 1, limit: 5 }
    if (vehicleId) params.vehicleId = vehicleId
    api.vehicleExpenses.list(params)
      .then(setResult)
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [vehicleId, refreshKey])

  if (loading) {
    return (
      <div className="space-y-2">
        {Array.from({ length: 3 }).map((_, index) => <div key={index} className="h-8 animate-pulse rounded-lg bg-slate-100" />)}
      </div>
    )
  }
  if (!result?.data.length) {
    return (
      <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-5 text-center">
        <p className="text-xs font-semibold text-slate-600">Sin gastos registrados</p>
        <p className="mt-1 text-[11px] text-slate-500">Estacionamientos, lavados, casetas e insumos aparecerán aquí.</p>
      </div>
    )
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-100">
            {['Categoría', 'Fecha', 'Descripción', 'Monto'].map(header => (
              <th key={header} className="whitespace-nowrap px-3 py-2 text-left text-[9px] font-semibold uppercase tracking-wide text-content-secondary">
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-50">
          {result.data.map(expense => (
            <tr key={expense.id}>
              <td className="px-3 py-2.5 text-xs font-medium text-divoc-ink">{VEHICLE_EXPENSE_CATEGORY_LABELS[expense.category]}</td>
              <td className="whitespace-nowrap px-3 py-2.5 text-[11px] text-slate-500">{fmt.date(expense.incurredAt)}</td>
              <td className="max-w-[20rem] truncate px-3 py-2.5 text-xs text-slate-600">{expense.description || '—'}</td>
              <td className="whitespace-nowrap px-3 py-2.5 text-xs font-semibold text-divoc-ink">{fmt.currencyDecimal(expense.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function Patrimonial() {
  const connectionState = useOpsConnectionState()
  const [searchParams, setSearchParams] = useSearchParams()
  const vehicleId = searchParams.get('vehicleId') ?? ''
  const [result, setResult] = useState<Paginated<PatrimonialRecord> | null>(null)
  const [activeRecords, setActiveRecords] = useState<PatrimonialRecord[]>([])
  const [summaryRecords, setSummaryRecords] = useState<PatrimonialRecord[]>([])
  const [vehicles, setVehicles] = useState<VehicleSummary[]>([])
  const [allVehicles, setAllVehicles] = useState<VehicleSummary[]>([])
  const [drivers, setDrivers] = useState<DriverSummary[]>([])
  const [view, setView] = useState<ViewFilter>('active')
  const [type, setType] = useState('')
  const [search, setSearch] = useState('')
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState<PatrimonialRecord | null | 'new'>(null)
  const [showExpenseModal, setShowExpenseModal] = useState(false)
  const [expensesRefreshKey, setExpensesRefreshKey] = useState(0)

  const load = useCallback(() => {
    setLoading(true)
    setError('')
    const params: Record<string, string | number | boolean> = { page, limit: 20 }
    if (view === 'active') params.active = true
    if (view === 'history') params.active = false
    if (type) params.type = type
    if (vehicleId) params.vehicleId = vehicleId

    Promise.all([
      api.patrimonial.list(params),
      api.vehicles.list({ page: 1, limit: 100 }),
      api.drivers.list({ page: 1, limit: 100 }),
      api.patrimonial.list({ active: true, page: 1, limit: 100 }),
      api.patrimonial.list({ page: 1, limit: 100 }),
    ])
      .then(([records, vehicleResult, driverResult, activeResult, summaryResult]) => {
        const blockedVehicleIds = new Set(activeResult.data.map(record => record.vehicle.id))
        setResult(records)
        setActiveRecords(activeResult.data)
        setSummaryRecords(summaryResult.data)
        setAllVehicles(vehicleResult.data)
        setDrivers(driverResult.data.filter(driver => !['inactive', 'vacation'].includes(driver.status)))
        setVehicles(vehicleResult.data.filter(vehicle =>
          !['in_service', 'inactive'].includes(vehicle.status)
          && !blockedVehicleIds.has(vehicle.id)))
        setSelectedRecordId(current => {
          if (current && records.data.some(record => record.id === current)) return current
          const deepLinked = vehicleId
            ? records.data.find(record => record.vehicle.id === vehicleId)
            : null
          return deepLinked?.id ?? records.data[0]?.id ?? null
        })
      })
      .catch(requestError => setError(requestError.message))
      .finally(() => setLoading(false))
  }, [page, type, vehicleId, view])

  useEffect(() => { load() }, [load])
  useRealtimeRefresh(['patrimonial', 'vehicles'], load, { connectionState })

  const metrics = useMemo(() => {
    const inAttention = activeRecords.filter(record => (
      record.status === 'in_maintenance'
      || record.status === 'in_cleaning'
      || record.status === 'in_review'
    )).length
    const scheduled = activeRecords.filter(record => record.status === 'scheduled').length
    const committedCost = activeRecords.reduce((sum, record) => (
      sum + Number(record.estimatedCost ?? record.finalCost ?? 0)
    ), 0)
    const operationalFleet = allVehicles.filter(vehicle => vehicle.status !== 'inactive')
    const availableVehicles = operationalFleet.filter(vehicle => vehicle.status === 'available').length
    return {
      active: activeRecords.length,
      urgent: activeRecords.filter(record => record.priority === 'urgent').length,
      ready: activeRecords.filter(record => record.status === 'ready_for_release').length,
      overdue: activeRecords.filter(record => isPatrimonialOverdue(record)).length,
      scheduled,
      inAttention,
      committedCost,
      operationalFleet: operationalFleet.length,
      availableVehicles,
      availabilityPct: operationalFleet.length
        ? Math.round((availableVehicles / operationalFleet.length) * 100)
        : 0,
    }
  }, [activeRecords, allVehicles])

  const selectedRecord = useMemo(
    () => result?.data.find(record => record.id === selectedRecordId)
      ?? activeRecords.find(record => record.id === selectedRecordId)
      ?? summaryRecords.find(record => record.id === selectedRecordId)
      ?? null,
    [activeRecords, result, selectedRecordId, summaryRecords],
  )
  const visibleRecords = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('es-MX')
    if (!query) return result?.data ?? []
    return (result?.data ?? []).filter(record => [
      record.vehicle.plate,
      record.vehicle.econNumber,
      record.vehicle.brand,
      record.vehicle.model,
      record.destination,
      record.provider,
      record.responsible,
      PATRIMONIAL_TYPE_LABELS[record.type],
      PATRIMONIAL_STATUS_LABELS[record.status],
    ].some(value => value?.toLocaleLowerCase('es-MX').includes(query)))
  }, [result, search])
  const filteredVehicle = useMemo(
    () => allVehicles.find(vehicle => vehicle.id === vehicleId),
    [allVehicles, vehicleId],
  )

  function clearVehicleFilter() {
    setPage(1)
    setSearchParams({})
  }

  return (
    <>
      <TopBar title="DIVOC Patrimonial" subtitle="Mantenimiento, limpieza y estado físico de las unidades">
        <ExportButtons reportKey="patrimonial" params={{
          ...(vehicleId ? { vehicleId } : {}),
          ...(type ? { category: type } : {}),
        }} compact />
        <button onClick={() => setEditing('new')}
          className="flex items-center gap-2 rounded-lg bg-divoc-gold px-4 py-2 text-sm font-semibold text-divoc-navy shadow-gold transition hover:bg-divoc-gold-2">
          <Plus className="h-4 w-4" /> Nueva intervención
        </button>
      </TopBar>
      <div className="min-h-full bg-slate-50 px-4 py-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-[1600px]">
          {error && (
            <div className="mb-3 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0" /> {error}
            </div>
          )}

          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <PatrimonialKpi icon={<Gauge />} label="Disponibilidad" value={`${metrics.availabilityPct}%`}
              sublabel={`${metrics.availableVehicles} de ${metrics.operationalFleet} unidades operables`} progress={metrics.availabilityPct} />
            <PatrimonialKpi icon={<Wrench />} label="Intervenciones" value={String(metrics.active)}
              sublabel={`${metrics.overdue} vencida${metrics.overdue === 1 ? '' : 's'}`} progress={ratio(metrics.active, metrics.operationalFleet)} accent={metrics.overdue ? 'red' : 'gold'} />
            <PatrimonialKpi icon={<CalendarClock />} label="Programadas" value={String(metrics.scheduled)}
              sublabel="Con ventana de ingreso" progress={ratio(metrics.scheduled, metrics.active)} accent="blue" />
            <PatrimonialKpi icon={<Activity />} label="En atención" value={String(metrics.inAttention)}
              sublabel={`${metrics.urgent} de prioridad urgente`} progress={ratio(metrics.inAttention, metrics.active)} accent={metrics.urgent ? 'red' : 'gold'} />
            <PatrimonialKpi icon={<Wallet />} label="Comprometido" value={fmt.currency(metrics.committedCost)}
              sublabel={`${metrics.ready} lista${metrics.ready === 1 ? '' : 's'} para liberar`} progress={ratio(metrics.ready, metrics.active)} accent="emerald" />
          </section>

          <section className="mt-3 grid gap-3 xl:grid-cols-3">
            <StatusOverview records={activeRecords} />
            <PlanningOverview records={activeRecords} onSelect={record => setSelectedRecordId(record.id)} />
            <EconomicOverview records={summaryRecords} activeRecords={activeRecords} />
          </section>

          <section className="mt-3 grid min-h-[34rem] gap-3 xl:grid-cols-[320px_minmax(0,1fr)]">
            <RecordInventory
              records={visibleRecords}
              selectedId={selectedRecordId}
              loading={loading}
              search={search}
              view={view}
              type={type}
              total={result?.meta.total ?? 0}
              vehicleFilter={vehicleId ? filteredVehicle?.plate ?? 'Unidad seleccionada' : null}
              onSearch={setSearch}
              onView={value => { setView(value); setPage(1); setSelectedRecordId(null) }}
              onType={value => { setType(value); setPage(1); setSelectedRecordId(null) }}
              onClearVehicle={clearVehicleFilter}
              onSelect={record => setSelectedRecordId(record.id)}
              pagination={result ? <Pagination page={page} totalPages={result.meta.totalPages} onChange={setPage} /> : null}
            />
            <RecordProfile
              record={selectedRecord}
              onEdit={() => selectedRecord && setEditing(selectedRecord)}
              onNew={() => setEditing('new')}
              onExpense={() => setShowExpenseModal(true)}
              expensesRefreshKey={expensesRefreshKey}
            />
          </section>
        </div>
      </div>

      {editing !== null && (
        <InterventionModal
          record={editing === 'new' ? null : editing}
          vehicles={vehicles}
          drivers={drivers}
          onClose={() => setEditing(null)}
          onSaved={load}
        />
      )}

      {showExpenseModal && (
        <ExpenseModal
          vehicles={allVehicles}
          defaultVehicleId={selectedRecord?.vehicle.id ?? vehicleId}
          onClose={() => setShowExpenseModal(false)}
          onSaved={() => setExpensesRefreshKey(key => key + 1)}
        />
      )}
    </>
  )
}

function ratio(value: number, total: number): number {
  if (total <= 0) return 0
  return Math.min(100, Math.round((value / total) * 100))
}

function vehicleStatusLabel(status: VehicleSummary['status']): string {
  return {
    available: 'Disponible',
    in_service: 'En servicio',
    maintenance: 'Fuera de operación',
    cleaning: 'En limpieza',
    incident: 'Con incidencia',
    inactive: 'Inactiva',
  }[status]
}

function PatrimonialKpi({
  icon,
  label,
  value,
  sublabel,
  progress,
  accent = 'gold',
}: {
  icon: ReactElement
  label: string
  value: string
  sublabel: string
  progress: number
  accent?: 'gold' | 'red' | 'blue' | 'emerald'
}) {
  const accentClasses = {
    gold: 'bg-divoc-gold/10 text-content-accent',
    red: 'bg-red-50 text-red-600',
    blue: 'bg-blue-50 text-blue-600',
    emerald: 'bg-emerald-50 text-emerald-600',
  }[accent]
  const barClasses = {
    gold: 'bg-divoc-gold',
    red: 'bg-red-500',
    blue: 'bg-blue-500',
    emerald: 'bg-emerald-500',
  }[accent]

  return (
    <article className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
      <div className="flex items-start gap-3">
        <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg [&_svg]:h-[18px] [&_svg]:w-[18px] ${accentClasses}`}>
          {icon}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-content-secondary">{label}</p>
          <p className="mt-0.5 truncate text-xl font-semibold leading-6 text-divoc-ink">{value}</p>
          <p className="mt-0.5 truncate text-[11px] text-slate-500">{sublabel}</p>
        </div>
      </div>
      <div className="mt-3 flex items-center gap-2">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200">
          <div className={`h-full rounded-full transition-all ${barClasses}`} style={{ width: `${progress}%` }} />
        </div>
        <span className="w-8 text-right text-[10px] font-semibold text-slate-500">{progress}%</span>
      </div>
    </article>
  )
}

function PanelTitle({ icon, children }: { icon: ReactElement; children: ReactNode }) {
  return (
    <h2 className="flex items-center gap-2 border-b border-slate-100 pb-2 text-sm font-semibold text-divoc-ink">
      <span className="text-divoc-gold [&_svg]:h-4 [&_svg]:w-4">{icon}</span>
      {children}
    </h2>
  )
}

function StatusOverview({ records }: { records: PatrimonialRecord[] }) {
  const scheduled = records.filter(record => record.status === 'scheduled').length
  const attention = records.filter(record => ['in_maintenance', 'in_cleaning', 'in_review'].includes(record.status)).length
  const ready = records.filter(record => record.status === 'ready_for_release').length
  const total = records.length
  const scheduledEnd = ratio(scheduled, total)
  const attentionEnd = scheduledEnd + ratio(attention, total)
  const ring = total
    ? `conic-gradient(#3b82f6 0 ${scheduledEnd}%, #c9a961 ${scheduledEnd}% ${attentionEnd}%, #22c55e ${attentionEnd}% 100%)`
    : 'conic-gradient(#e2e8f0 0 100%)'

  return (
    <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <PanelTitle icon={<CircleDot />}>Estado patrimonial</PanelTitle>
      <div className="mt-3 flex items-center justify-center gap-6">
        <div className="relative h-28 w-28 shrink-0 rounded-full" style={{ background: ring }}>
          <div className="absolute inset-[14px] flex flex-col items-center justify-center rounded-full bg-white shadow-inner">
            <span className="text-2xl font-semibold text-divoc-ink">{total}</span>
            <span className="text-[10px] text-slate-500">activas</span>
          </div>
        </div>
        <div className="min-w-[9rem] space-y-3">
          <StatusLegend color="bg-blue-500" label="Programadas" value={scheduled} />
          <StatusLegend color="bg-divoc-gold" label="En atención" value={attention} />
          <StatusLegend color="bg-emerald-500" label="Por liberar" value={ready} />
        </div>
      </div>
    </article>
  )
}

function StatusLegend({ color, label, value }: { color: string; label: string; value: number }) {
  return (
    <div className="flex items-center gap-2 text-xs">
      <span className={`h-2.5 w-2.5 rounded-full ${color}`} />
      <span className="flex-1 text-slate-600">{label}</span>
      <span className="font-semibold text-divoc-ink">{value}</span>
    </div>
  )
}

function PlanningOverview({
  records,
  onSelect,
}: {
  records: PatrimonialRecord[]
  onSelect: (record: PatrimonialRecord) => void
}) {
  const now = Date.now()
  const byStart = [...records].sort((a, b) => new Date(a.startedAt).getTime() - new Date(b.startedAt).getTime())
  const byEnd = records
    .filter(record => record.estimatedEndAt)
    .sort((a, b) => new Date(a.estimatedEndAt!).getTime() - new Date(b.estimatedEndAt!).getTime())
  const nextEntry = byStart.find(record => new Date(record.startedAt).getTime() >= now) ?? byStart[0]
  const nextExit = byEnd.find(record => new Date(record.estimatedEndAt!).getTime() >= now) ?? byEnd[0]
  const overdue = records.filter(record => isPatrimonialOverdue(record))
  const missingDriver = records.filter(record => (
    !record.dropoffDriver || (record.availabilityMode === 'scheduled_window' && !record.pickupDriver)
  ))

  return (
    <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <PanelTitle icon={<CalendarClock />}>Planeación y cumplimiento</PanelTitle>
      <div className="mt-2 divide-y divide-slate-100">
        <PlanningRow icon={<ArrowRight />} label="Próximo ingreso"
          value={nextEntry ? `${nextEntry.vehicle.plate} · ${fmt.datetime(nextEntry.startedAt)}` : 'Sin programación'}
          onClick={nextEntry ? () => onSelect(nextEntry) : undefined} />
        <PlanningRow icon={<CalendarClock />} label="Próxima salida"
          value={nextExit?.estimatedEndAt ? `${nextExit.vehicle.plate} · ${fmt.datetime(nextExit.estimatedEndAt)}` : 'Sin fecha'}
          onClick={nextExit ? () => onSelect(nextExit) : undefined} />
        <PlanningRow icon={<AlertCircle />} label="Intervenciones vencidas"
          value={overdue.length ? `${overdue.length} requieren atención` : 'Al corriente'}
          tone={overdue.length ? 'red' : 'emerald'}
          onClick={overdue[0] ? () => onSelect(overdue[0]) : undefined} />
        <PlanningRow icon={<UserRound />} label="Coordinación de chofer"
          value={missingDriver.length ? `${missingDriver.length} asignaciones pendientes` : 'Cobertura completa'}
          tone={missingDriver.length ? 'amber' : 'emerald'}
          onClick={missingDriver[0] ? () => onSelect(missingDriver[0]) : undefined} />
      </div>
    </article>
  )
}

function PlanningRow({
  icon,
  label,
  value,
  tone = 'slate',
  onClick,
}: {
  icon: ReactElement
  label: string
  value: string
  tone?: 'slate' | 'red' | 'amber' | 'emerald'
  onClick?: () => void
}) {
  const toneClass = {
    slate: 'text-slate-600',
    red: 'text-red-600',
    amber: 'text-amber-700',
    emerald: 'text-emerald-700',
  }[tone]
  const content = (
    <>
      <span className="text-slate-400 [&_svg]:h-3.5 [&_svg]:w-3.5">{icon}</span>
      <span className="text-[11px] text-slate-500">{label}</span>
      <span className={`ml-auto max-w-[58%] truncate text-right text-[11px] font-semibold ${toneClass}`}>{value}</span>
    </>
  )
  return onClick ? (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-2 py-2 text-left transition hover:bg-slate-50">{content}</button>
  ) : (
    <div className="flex items-center gap-2 py-2">{content}</div>
  )
}

function EconomicOverview({
  records,
  activeRecords,
}: {
  records: PatrimonialRecord[]
  activeRecords: PatrimonialRecord[]
}) {
  const closed = records.filter(record => record.finalCost !== null)
  const plannedClosed = closed.reduce((sum, record) => sum + Number(record.estimatedCost ?? 0), 0)
  const finalCost = closed.reduce((sum, record) => sum + Number(record.finalCost ?? 0), 0)
  const commitment = activeRecords.reduce((sum, record) => sum + Number(record.estimatedCost ?? record.finalCost ?? 0), 0)
  const variance = finalCost - plannedClosed
  const maximum = Math.max(plannedClosed, finalCost, commitment, 1)

  return (
    <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <PanelTitle icon={<TrendingUp />}>Desempeño económico</PanelTitle>
      <div className="mt-3 grid grid-cols-3 divide-x divide-slate-200 text-center">
        <EconomicStat label="Estimado cerrado" value={fmt.currency(plannedClosed)} />
        <EconomicStat label="Costo real" value={fmt.currency(finalCost)} />
        <EconomicStat label="Variación" value={fmt.currency(variance)} tone={variance > 0 ? 'red' : 'emerald'} />
      </div>
      <div className="mt-3 flex h-[76px] items-end justify-center gap-8 px-4">
        <EconomicBar label="Estimado" value={plannedClosed} maximum={maximum} color="bg-slate-400" />
        <EconomicBar label="Real" value={finalCost} maximum={maximum} color="bg-emerald-500" />
        <EconomicBar label="Abierto" value={commitment} maximum={maximum} color="bg-divoc-gold" />
      </div>
    </article>
  )
}

function EconomicStat({ label, value, tone = 'slate' }: { label: string; value: string; tone?: 'slate' | 'red' | 'emerald' }) {
  const toneClass = tone === 'red' ? 'text-red-600' : tone === 'emerald' ? 'text-emerald-700' : 'text-divoc-ink'
  return (
    <div className="px-2">
      <p className="truncate text-[9px] uppercase tracking-wide text-slate-500">{label}</p>
      <p className={`mt-1 truncate text-sm font-semibold ${toneClass}`}>{value}</p>
    </div>
  )
}

function EconomicBar({ label, value, maximum, color }: { label: string; value: number; maximum: number; color: string }) {
  const height = value <= 0 ? 2 : Math.max(8, Math.round((value / maximum) * 44))
  return (
    <div className="flex h-full w-14 flex-col items-center justify-end">
      <span className="mb-1 text-[9px] font-semibold text-slate-600">{fmt.currency(value)}</span>
      <span className={`w-9 rounded-t ${color}`} style={{ height }} />
      <span className="w-full border-t border-slate-200 pt-1 text-center text-[9px] text-slate-500">{label}</span>
    </div>
  )
}

function RecordInventory({
  records,
  selectedId,
  loading,
  search,
  view,
  type,
  total,
  vehicleFilter,
  onSearch,
  onView,
  onType,
  onClearVehicle,
  onSelect,
  pagination,
}: {
  records: PatrimonialRecord[]
  selectedId: string | null
  loading: boolean
  search: string
  view: ViewFilter
  type: string
  total: number
  vehicleFilter: string | null
  onSearch: (value: string) => void
  onView: (value: ViewFilter) => void
  onType: (value: string) => void
  onClearVehicle: () => void
  onSelect: (record: PatrimonialRecord) => void
  pagination: ReactNode
}) {
  return (
    <aside className="flex min-h-0 flex-col rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-divoc-ink">
          <ClipboardList className="h-4 w-4 text-divoc-gold" /> Inventario patrimonial
        </h2>
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">{total}</span>
      </div>
      <label className="relative mt-3 block">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input value={search} onChange={event => onSearch(event.target.value)}
          className="w-full rounded-lg border border-line-control py-2 pl-9 pr-3 text-xs text-divoc-ink outline-none focus:border-focus focus-visible:ring-2 focus-visible:ring-focus"
          placeholder="Buscar unidad, destino o proveedor" />
      </label>
      <div className="mt-2 grid grid-cols-3 rounded-lg border border-slate-200 bg-slate-50 p-1">
        {([['active', 'Activas'], ['history', 'Historial'], ['all', 'Todas']] as const).map(([value, label]) => (
          <button key={value} type="button" onClick={() => onView(value)}
            className={`rounded-md px-2 py-1.5 text-[11px] font-medium transition ${view === value ? 'bg-divoc-navy text-white shadow-sm' : 'text-slate-500 hover:bg-white'}`}>
            {label}
          </button>
        ))}
      </div>
      <select value={type} onChange={event => onType(event.target.value)}
        className="mt-2 w-full rounded-lg border border-line-control bg-white px-3 py-2 text-xs text-divoc-ink outline-none focus:border-focus focus-visible:ring-2 focus-visible:ring-focus">
        <option value="">Todos los tipos</option>
        {PATRIMONIAL_TYPES.map(item => <option key={item} value={item}>{PATRIMONIAL_TYPE_LABELS[item]}</option>)}
      </select>
      {vehicleFilter && (
        <button type="button" onClick={onClearVehicle}
          className="mt-2 flex items-center justify-between rounded-lg border border-divoc-gold/30 bg-divoc-gold/10 px-3 py-2 text-xs font-semibold text-divoc-navy">
          Unidad: {vehicleFilter}<X className="h-3.5 w-3.5" />
        </button>
      )}

      <div className="mt-3 max-h-[42rem] min-h-[20rem] flex-1 space-y-1.5 overflow-y-auto pr-1">
        {loading ? (
          Array.from({ length: 6 }).map((_, index) => <div key={index} className="h-[76px] animate-pulse rounded-lg bg-slate-100" />)
        ) : records.length ? records.map(record => {
          const selected = record.id === selectedId
          const overdue = isPatrimonialOverdue(record)
          return (
            <button key={record.id} type="button" onClick={() => onSelect(record)} aria-pressed={selected}
              className={`w-full rounded-lg border p-2.5 text-left transition ${
                selected
                  ? 'border-divoc-gold bg-divoc-gold/10 shadow-gold'
                  : overdue
                    ? 'border-red-200 bg-red-50/50 hover:bg-red-50'
                    : 'border-slate-200 bg-slate-50 hover:border-divoc-gold/50 hover:bg-white'
              }`}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-mono text-xs font-semibold text-divoc-ink">
                    {record.vehicle.econNumber ?? record.vehicle.plate}
                    {record.vehicle.econNumber && <span className="font-sans font-normal text-slate-500"> · {record.vehicle.plate}</span>}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-slate-500">{record.vehicle.brand} {record.vehicle.model}</p>
                </div>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-semibold ${PATRIMONIAL_STATUS_CLASSES[record.status]}`}>
                  {overdue ? 'Vencida' : PATRIMONIAL_STATUS_LABELS[record.status]}
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between gap-2 text-[10px]">
                <span className="truncate font-medium text-slate-700">{PATRIMONIAL_TYPE_LABELS[record.type]}</span>
                <span className="shrink-0 text-slate-500">{fmt.date(record.startedAt)}</span>
              </div>
            </button>
          )
        }) : (
          <div className="flex min-h-[18rem] flex-col items-center justify-center px-4 text-center">
            <History className="h-8 w-8 text-slate-300" />
            <p className="mt-3 text-sm font-semibold text-divoc-ink">Sin intervenciones</p>
            <p className="mt-1 text-xs leading-5 text-slate-500">Ajusta los filtros o registra una nueva intervención.</p>
          </div>
        )}
      </div>
      <div className="mt-2 border-t border-slate-100 pt-1">{pagination}</div>
    </aside>
  )
}

function RecordProfile({
  record,
  onEdit,
  onNew,
  onExpense,
  expensesRefreshKey,
}: {
  record: PatrimonialRecord | null
  onEdit: () => void
  onNew: () => void
  onExpense: () => void
  expensesRefreshKey: number
}) {
  if (!record) {
    return (
      <div className="flex min-h-[34rem] flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-6 text-center shadow-sm">
        <Wrench className="h-10 w-10 text-slate-300" />
        <h2 className="mt-3 font-semibold text-divoc-ink">Sin intervención seleccionada</h2>
        <p className="mt-1 max-w-sm text-sm leading-6 text-slate-500">Selecciona un registro del inventario o crea una nueva intervención patrimonial.</p>
        <button type="button" onClick={onNew} className="mt-4 flex items-center gap-2 rounded-lg bg-divoc-gold px-4 py-2 text-sm font-semibold text-divoc-navy">
          <Plus className="h-4 w-4" /> Nueva intervención
        </button>
      </div>
    )
  }

  const overdue = isPatrimonialOverdue(record)
  const estimated = Number(record.estimatedCost ?? 0)
  const final = Number(record.finalCost ?? 0)
  const variance = record.finalCost === null ? null : final - estimated
  const active = ACTIVE_PATRIMONIAL_STATUSES.includes(record.status)

  return (
    <article className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <header className="flex flex-col gap-3 border-b border-slate-100 pb-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-xl font-semibold text-divoc-ink">{record.vehicle.econNumber ?? record.vehicle.plate}</h2>
            <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${PATRIMONIAL_STATUS_CLASSES[record.status]}`}>
              {PATRIMONIAL_STATUS_LABELS[record.status]}
            </span>
            {overdue && <span className="rounded-full bg-red-100 px-2.5 py-1 text-[10px] font-semibold text-red-700">Vencida</span>}
          </div>
          <p className="mt-1 text-sm text-slate-500">{record.vehicle.brand} {record.vehicle.model} · {record.vehicle.year} · {record.vehicle.plate}</p>
        </div>
        <button type="button" onClick={onEdit}
          className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-divoc-gold hover:text-content-accent">
          <Edit3 className="h-4 w-4" /> {active ? 'Gestionar' : 'Consultar'}
        </button>
      </header>

      <div className="mt-3 grid gap-3 lg:grid-cols-[1.05fr_.95fr]">
        <ProfileSection icon={<Wrench />} title="Identidad de la intervención">
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            <InfoTile label="Tipo" value={PATRIMONIAL_TYPE_LABELS[record.type]} />
            <InfoTile label="Modalidad" value={record.availabilityMode === 'immediate_hold' ? 'Retiro inmediato' : 'Ventana programada'} />
            <InfoTile label="Prioridad" value={PATRIMONIAL_PRIORITY_LABELS[record.priority]} valueClass={PATRIMONIAL_PRIORITY_CLASSES[record.priority]} />
            <InfoTile label="Proveedor" value={record.provider || 'Pendiente'} />
            <InfoTile label="Responsable" value={record.responsible || 'Pendiente'} />
            <InfoTile label="Unidad" value={record.vehicle.plate} />
          </div>
        </ProfileSection>

        <ProfileSection icon={<ShieldCheck />} title="Estado operativo">
          <div className="grid gap-2 sm:grid-cols-2">
            <InfoTile label="Estado patrimonial" value={PATRIMONIAL_STATUS_LABELS[record.status]} />
            <InfoTile label="Estado de unidad" value={vehicleStatusLabel(record.vehicle.status)} />
          </div>
          <div className={`mt-2 rounded-lg border px-3 py-2.5 text-xs ${
            record.availabilityMode === 'immediate_hold'
              ? 'border-red-200 bg-red-50 text-red-700'
              : overdue
                ? 'border-amber-200 bg-amber-50 text-amber-800'
                : 'border-blue-200 bg-blue-50 text-blue-700'
          }`}>
            <p className="font-semibold">
              {record.availabilityMode === 'immediate_hold' ? 'Unidad retenida hasta liberación manual' : overdue ? 'Ventana de salida vencida' : 'Bloqueo limitado a la ventana programada'}
            </p>
          </div>
        </ProfileSection>

        <ProfileSection icon={<MapPin />} title="Logística y agenda" className="lg:col-span-2">
          <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-4">
            <InfoTile label="Destino" value={record.destination || 'Pendiente'} className="md:col-span-2 xl:col-span-2" />
            <InfoTile label="Ingreso" value={fmt.datetime(record.startedAt)} />
            <InfoTile label="Salida" value={record.estimatedEndAt ? fmt.datetime(record.estimatedEndAt) : 'Hasta liberar'} />
            <DriverTile label="Chofer de entrega" name={record.dropoffDriver?.name} duration={record.dropoffDurationMinutes} />
            <DriverTile label="Chofer de recogida" name={record.pickupDriver?.name} duration={record.pickupDurationMinutes} />
            <InfoTile label="País" value={record.destinationCountryCode === 'US' ? 'Estados Unidos' : record.destinationCountryCode === 'MX' ? 'México' : 'Por confirmar'} />
            <InfoTile label="Ubicación" value={record.destinationPlaceId ? 'Verificada' : 'Captura manual'} />
          </div>
        </ProfileSection>

        <ProfileSection icon={<DollarSign />} title="Balance de la intervención">
          <div className="grid grid-cols-3 gap-2">
            <InfoTile label="Estimado" value={fmt.currencyDecimal(estimated)} />
            <InfoTile label="Final" value={record.finalCost === null ? 'Pendiente' : fmt.currencyDecimal(final)} />
            <InfoTile label="Variación" value={variance === null ? 'Pendiente' : fmt.currencyDecimal(variance)} valueClass={variance !== null && variance > 0 ? 'text-red-600' : 'text-emerald-700'} />
          </div>
        </ProfileSection>

        <ProfileSection icon={<ClipboardList />} title="Observaciones">
          <p className="min-h-[58px] rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs leading-5 text-slate-600">
            {record.notes || 'Sin observaciones registradas.'}
          </p>
        </ProfileSection>

        <ProfileSection icon={<Wallet />} title="Gastos de la unidad" className="lg:col-span-2"
          action={(
            <button type="button" onClick={onExpense} className="flex items-center gap-1.5 rounded-lg bg-divoc-gold px-3 py-1.5 text-[11px] font-semibold text-divoc-navy">
              <Plus className="h-3.5 w-3.5" /> Registrar gasto
            </button>
          )}>
          <ExpensesSection vehicleId={record.vehicle.id} refreshKey={expensesRefreshKey} />
        </ProfileSection>
      </div>
    </article>
  )
}

function ProfileSection({
  icon,
  title,
  children,
  className = '',
  action,
}: {
  icon: ReactElement
  title: string
  children: ReactNode
  className?: string
  action?: ReactNode
}) {
  return (
    <section className={`rounded-lg border border-slate-200 bg-white p-3 ${className}`}>
      <div className="mb-2 flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 text-xs font-semibold text-divoc-ink">
          <span className="text-divoc-gold [&_svg]:h-4 [&_svg]:w-4">{icon}</span>{title}
        </h3>
        {action}
      </div>
      {children}
    </section>
  )
}

function InfoTile({
  label,
  value,
  className = '',
  valueClass = '',
}: {
  label: string
  value: string
  className?: string
  valueClass?: string
}) {
  return (
    <div className={`min-h-[52px] rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 ${className}`}>
      <p className="text-[9px] font-semibold uppercase tracking-[0.1em] text-content-secondary">{label}</p>
      <p className={`mt-0.5 line-clamp-2 break-words text-xs font-semibold leading-4 text-divoc-ink ${valueClass}`}>{value}</p>
    </div>
  )
}

function DriverTile({ label, name, duration }: { label: string; name?: string; duration: number }) {
  return (
    <div className="min-h-[52px] rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
      <p className="text-[9px] font-semibold uppercase tracking-[0.1em] text-content-secondary">{label}</p>
      <p className="mt-0.5 truncate text-xs font-semibold text-divoc-ink">{name || 'Pendiente'}</p>
      <p className="mt-0.5 text-[10px] text-slate-500">Ventana estimada: {duration} min</p>
    </div>
  )
}
