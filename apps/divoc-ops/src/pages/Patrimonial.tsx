import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  DollarSign,
  Loader2,
  Plus,
  ShieldCheck,
  Wrench,
  X,
} from 'lucide-react'
import TopBar from '@/components/layout/TopBar'
import ExportButtons from '@/components/ui/ExportButtons'
import Modal from '@/components/ui/Modal'
import SkeletonRow from '@/components/ui/SkeletonRow'
import EmptyState from '@/components/ui/EmptyState'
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
    estimatedEndAt: record.completedAt ? localDateTime(record.completedAt) : record.estimatedEndAt ? localDateTime(record.estimatedEndAt) : '',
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
  allVehicles,
  drivers,
  onClose,
  onSaved,
}: {
  record: PatrimonialRecord | null
  vehicles: VehicleSummary[]
  allVehicles: VehicleSummary[]
  drivers: DriverSummary[]
  onClose: () => void
  onSaved: (historical?: boolean) => void
}) {
  const isEdit = record !== null
  const [form, setForm] = useState<FormState>(record ? formFromRecord(record) : emptyForm())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const historical = !isEdit && form.status === 'released'
  const completed = form.status === 'released'
  const selectableVehicles = historical ? allVehicles : vehicles

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm(current => ({ ...current, [key]: value }))
  }

  async function submit() {
    if (!form.vehicleId || !form.startedAt || !form.destination.trim() || (!historical && !form.dropoffDriverId)) {
      setError(historical ? 'Unidad, ingreso y destino son requeridos.' : 'Unidad, ingreso, destino y chofer de entrega son requeridos.')
      return
    }
    if (!historical && form.availabilityMode === 'scheduled_window' && (!form.estimatedEndAt || !form.pickupDriverId)) {
      setError('La salida y el chofer de recogida son requeridos para una intervención programada.')
      return
    }

    setBusy(true)
    setError('')
    try {
      if (historical) {
        if (!form.estimatedEndAt) throw new Error('La salida real es requerida para una intervención realizada.')
        const start = new Date(toIso(form.startedAt)).getTime()
        const end = new Date(toIso(form.estimatedEndAt)).getTime()
        if (end < start) throw new Error('La salida real no puede ser anterior al ingreso.')
        if (start > Date.now() || end > Date.now()) throw new Error('Las fechas reales no pueden estar en el futuro.')
      }
      const payload = {
        ...(!isEdit && { vehicleId: form.vehicleId }),
        type: form.type,
        status: form.status,
        priority: form.priority,
        availabilityMode: historical ? 'scheduled_window' : form.availabilityMode,
        startedAt: !historical && form.availabilityMode === 'immediate_hold' && !isEdit
          ? new Date().toISOString()
          : toIso(form.startedAt),
        estimatedEndAt: form.estimatedEndAt ? toIso(form.estimatedEndAt) : null,
        destination: form.destination.trim(),
        destinationLat: form.destinationLat,
        destinationLng: form.destinationLng,
        destinationPlaceId: form.destinationPlaceId,
        destinationCountryCode: form.destinationCountryCode,
        destinationVerificationToken: form.destinationVerificationToken,
        dropoffDriverId: historical ? undefined : form.dropoffDriverId,
        dropoffDurationMinutes: Number(form.dropoffDurationMinutes),
        pickupDriverId: historical ? null : form.pickupDriverId || null,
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
          ...(historical && {
            completedAt: toIso(form.estimatedEndAt),
            finalCost: form.finalCost ? Number(form.finalCost) : undefined,
          }),
          notes: payload.notes ?? undefined,
        }
        await api.patrimonial.create(createPayload)
      }
      onSaved(historical)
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
            {record && !selectableVehicles.some(vehicle => vehicle.id === record.vehicle.id) && (
              <option value={record.vehicle.id}>
                {record.vehicle.plate} · {record.vehicle.brand} {record.vehicle.model}
              </option>
            )}
            {selectableVehicles.map(vehicle => (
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
            onChange={event => {
              const status = event.target.value as PatrimonialStatus
              setForm(current => ({ ...current, status,
                vehicleId: !isEdit && status !== 'released' && !vehicles.some(vehicle => vehicle.id === current.vehicleId) ? '' : current.vehicleId,
              }))
            }}>
            {(finalized ? [form.status] : isEdit ? ACTIVE_PATRIMONIAL_STATUSES : [...ACTIVE_PATRIMONIAL_STATUSES, 'released' as const]).map(status => (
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
        {!completed && <div className="sm:col-span-2">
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
        </div>}
        {completed && (
          <div className="sm:col-span-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            <p className="font-semibold">Intervención realizada</p>
            <p className="mt-1 text-xs">{historical ? 'Captura las fechas reales del trabajo. Se guardará en el historial sin cambiar la disponibilidad actual de la unidad.' : 'Trabajo concluido. Las fechas de ingreso y salida corresponden a la intervención.'}</p>
          </div>
        )}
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
            {completed ? 'Fecha y hora de ingreso real *' : form.availabilityMode === 'immediate_hold' ? 'Retiro / ingreso *' : 'Fecha y hora de ingreso *'}
          </label>
          <input id="patrimonial-started-at" type="datetime-local" className={input} value={form.startedAt}
            max={historical ? localDateTime() : undefined}
            disabled={finalized || (!historical && form.availabilityMode === 'immediate_hold' && !isEdit)}
            onChange={event => set('startedAt', event.target.value)} />
          {!historical && form.availabilityMode === 'immediate_hold' && !isEdit && (
            <p className="mt-1 text-xs text-red-600">Se registrará la hora exacta al confirmar.</p>
          )}
        </div>
        <div>
          <label className={label} htmlFor="patrimonial-estimated-end">
            {completed ? 'Fecha y hora de salida real *' : `Salida ${form.availabilityMode === 'scheduled_window' ? '*' : 'estimada'}`}
          </label>
          <input id="patrimonial-estimated-end" type="datetime-local" className={input} value={form.estimatedEndAt} disabled={finalized}
            max={historical ? localDateTime() : undefined} min={historical ? form.startedAt : undefined}
            onChange={event => set('estimatedEndAt', event.target.value)} />
          {!completed && form.availabilityMode === 'immediate_hold' && (
            <p className="mt-1 text-xs text-slate-500">Es informativa; la unidad seguirá bloqueada hasta liberarla.</p>
          )}
        </div>
        {!completed && <div className={`sm:col-span-2 rounded-xl border px-4 py-3 text-sm ${form.availabilityMode === 'immediate_hold' ? 'border-red-200 bg-red-50 text-red-800' : 'border-blue-200 bg-blue-50 text-blue-800'}`}>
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
        </div>}
        {!historical && <>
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
        </>}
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
        {(isEdit || historical) && (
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

      {record && (
        <p className="mt-4 text-xs text-content-secondary">Fecha de captura: {fmt.datetime(record.createdAt)}. El usuario responsable queda registrado en la auditoría.</p>
      )}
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
        incurredAt: toIso(incurredAt),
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
    const params: Record<string, string | number> = { page: 1, limit: 10 }
    if (vehicleId) params.vehicleId = vehicleId
    api.vehicleExpenses.list(params)
      .then(setResult)
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [vehicleId, refreshKey])

  if (loading) return <SkeletonRow cols={5} />
  if (!result?.data.length) {
    return <EmptyState title="Sin gastos registrados" subtitle="Estacionamientos, lavados, casetas e insumos aparecerán aquí." />
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-100">
            {['Unidad', 'Categoría', 'Fecha', 'Descripción', 'Monto'].map(header => (
              <th key={header} className="whitespace-nowrap px-5 py-3.5 text-left text-xs font-semibold uppercase tracking-wide text-content-secondary">
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-50">
          {result.data.map(expense => (
            <tr key={expense.id}>
              <td className="px-5 py-4">
                <p className="font-mono font-medium text-divoc-ink">{expense.vehicle.plate}</p>
                <p className="text-xs text-content-secondary">{expense.vehicle.brand} {expense.vehicle.model}</p>
              </td>
              <td className="px-5 py-4 text-divoc-ink">{VEHICLE_EXPENSE_CATEGORY_LABELS[expense.category]}</td>
              <td className="px-5 py-4 text-xs text-slate-500">{fmt.date(expense.incurredAt)}</td>
              <td className="px-5 py-4 text-slate-600">{expense.description || '—'}</td>
              <td className="px-5 py-4 font-semibold text-divoc-ink">{fmt.currencyDecimal(expense.amount)}</td>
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
  const [vehicles, setVehicles] = useState<VehicleSummary[]>([])
  const [allVehicles, setAllVehicles] = useState<VehicleSummary[]>([])
  const [drivers, setDrivers] = useState<DriverSummary[]>([])
  const [view, setView] = useState<ViewFilter>('active')
  const [type, setType] = useState('')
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
    ])
      .then(([records, vehicleResult, driverResult, activeResult]) => {
        const blockedVehicleIds = new Set(activeResult.data.map(record => record.vehicle.id))
        setResult(records)
        setActiveRecords(activeResult.data)
        setAllVehicles(vehicleResult.data)
        setDrivers(driverResult.data.filter(driver => !['inactive', 'vacation'].includes(driver.status)))
        setVehicles(vehicleResult.data.filter(vehicle =>
          !['in_service', 'inactive'].includes(vehicle.status)
          && !blockedVehicleIds.has(vehicle.id)))
      })
      .catch(requestError => setError(requestError.message))
      .finally(() => setLoading(false))
  }, [page, type, vehicleId, view])

  useEffect(() => { load() }, [load])
  useRealtimeRefresh(['patrimonial', 'vehicles'], load, { connectionState })

  const metrics = useMemo(() => {
    return {
      active: activeRecords.length,
      urgent: activeRecords.filter(record => record.priority === 'urgent').length,
      ready: activeRecords.filter(record => record.status === 'ready_for_release').length,
      overdue: activeRecords.filter(record => isPatrimonialOverdue(record)).length,
    }
  }, [activeRecords])

  const overdueRecords = useMemo(
    () => activeRecords.filter(record => isPatrimonialOverdue(record)),
    [activeRecords],
  )
  const readyRecords = useMemo(
    () => activeRecords.filter(record => record.status === 'ready_for_release'),
    [activeRecords],
  )
  const filteredVehicle = useMemo(
    () => activeRecords.find(record => record.vehicle.id === vehicleId)?.vehicle,
    [activeRecords, vehicleId],
  )

  function focusVehicle(targetVehicleId: string) {
    setView('active')
    setPage(1)
    setSearchParams({ vehicleId: targetVehicleId })
  }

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
      </TopBar>
      <div className="p-8">
        <div className="mb-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {[
            { label: 'Intervenciones visibles', value: metrics.active, icon: Wrench, color: 'text-amber-600 bg-amber-50' },
            { label: 'Prioridad urgente', value: metrics.urgent, icon: AlertCircle, color: 'text-red-600 bg-red-50' },
            { label: 'Listas para liberar', value: metrics.ready, icon: ShieldCheck, color: 'text-emerald-600 bg-emerald-50' },
            { label: 'Intervenciones vencidas', value: metrics.overdue, icon: AlertCircle, color: 'text-red-600 bg-red-50' },
          ].map(({ label, value, icon: Icon, color }) => (
            <div key={label} className="flex items-center gap-4 rounded-2xl bg-white p-5 shadow-lux">
              <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${color}`}>
                <Icon className="h-5 w-5" />
              </div>
              <div>
                <p className="text-2xl font-semibold text-divoc-ink">{value}</p>
                <p className="text-xs text-content-secondary">{label}</p>
              </div>
            </div>
          ))}
        </div>

        {(overdueRecords.length > 0 || readyRecords.length > 0) && (
          <div className="mb-6 grid gap-4 lg:grid-cols-2">
            {overdueRecords.length > 0 && (
              <div className="rounded-2xl border border-red-200 bg-red-50 p-5">
                <h2 className="mb-3 flex items-center gap-2 font-semibold text-red-700">
                  <AlertCircle className="h-5 w-5" /> Vencidas
                </h2>
                <div className="flex flex-wrap gap-2">
                  {overdueRecords.map(record => (
                    <button key={record.id} onClick={() => focusVehicle(record.vehicle.id)}
                      className="rounded-xl bg-white px-3 py-2 text-left text-sm shadow-sm hover:ring-2 hover:ring-red-200">
                      <span className="font-mono font-semibold text-divoc-ink">{record.vehicle.plate}</span>
                      <span className="ml-2 text-xs text-red-600">
                        {record.estimatedEndAt ? fmt.date(record.estimatedEndAt) : ''}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            {readyRecords.length > 0 && (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5">
                <h2 className="mb-3 flex items-center gap-2 font-semibold text-emerald-700">
                  <CheckCircle2 className="h-5 w-5" /> Listas para liberar
                </h2>
                <div className="flex flex-wrap gap-2">
                  {readyRecords.map(record => (
                    <button key={record.id} onClick={() => focusVehicle(record.vehicle.id)}
                      className="rounded-xl bg-white px-3 py-2 text-left text-sm shadow-sm hover:ring-2 hover:ring-emerald-200">
                      <span className="font-mono font-semibold text-divoc-ink">{record.vehicle.plate}</span>
                      <span className="ml-2 text-xs text-emerald-600">{PATRIMONIAL_TYPE_LABELS[record.type]}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="mb-6 flex flex-wrap items-center gap-3">
          <div className="flex rounded-xl border border-slate-200 bg-white p-1">
            {([
              ['active', 'Activas'],
              ['history', 'Historial'],
              ['all', 'Todas'],
            ] as const).map(([value, label]) => (
              <button key={value} onClick={() => { setView(value); setPage(1) }}
                className={`rounded-lg px-4 py-1.5 text-sm transition ${
                  view === value ? 'bg-divoc-navy text-white' : 'text-slate-500 hover:bg-slate-50'
                }`}>
                {label}
              </button>
            ))}
          </div>
          <select value={type} onChange={event => { setType(event.target.value); setPage(1) }}
            className="rounded-xl border border-line-control bg-white px-4 py-2 text-sm text-divoc-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2">
            <option value="">Todos los tipos</option>
            {PATRIMONIAL_TYPES.map(item => <option key={item} value={item}>{PATRIMONIAL_TYPE_LABELS[item]}</option>)}
          </select>
          {vehicleId && (
            <button onClick={clearVehicleFilter}
              className="inline-flex items-center gap-2 rounded-xl border border-divoc-gold/40 bg-divoc-sand px-3 py-2 text-sm font-medium text-divoc-navy">
              Unidad: {filteredVehicle?.plate ?? 'seleccionada'}
              <X className="h-4 w-4" />
            </button>
          )}
          {result && <span className="text-xs text-content-secondary">{result.meta.total} registros</span>}
          <button onClick={() => setEditing('new')}
            className="ml-auto flex items-center gap-2 rounded-xl bg-gradient-to-r from-divoc-gold to-divoc-gold-2 px-5 py-2 text-sm font-semibold text-divoc-navy shadow-gold hover:opacity-90">
            <Plus className="h-4 w-4" /> Nueva intervención
          </button>
        </div>

        <div className="overflow-hidden rounded-2xl bg-white shadow-lux">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100">
                  {['Unidad', 'Intervención', 'Destino', 'Ingreso', 'Salida', 'Choferes', 'Prioridad', 'Estado'].map(header => (
                    <th key={header} className="whitespace-nowrap px-5 py-3.5 text-left text-xs font-semibold uppercase tracking-wide text-content-secondary">
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              {loading
                ? <SkeletonRow cols={8} />
                : error
                  ? <tbody><tr><td colSpan={8} className="p-8 text-center text-sm text-red-500">{error}</td></tr></tbody>
                  : !result?.data.length
                    ? <EmptyState title="Sin intervenciones patrimoniales" subtitle="Registra mantenimiento, limpieza o revisión para una unidad existente." />
                    : (
                      <tbody className="divide-y divide-slate-50">
                        {result.data.map(record => (
                          <tr key={record.id} onClick={() => setEditing(record)}
                            className="cursor-pointer transition hover:bg-slate-50">
                            <td className="px-5 py-4">
                              <p className="font-mono font-medium text-divoc-ink">{record.vehicle.plate}</p>
                              <p className="text-xs text-content-secondary">{record.vehicle.brand} {record.vehicle.model}</p>
                            </td>
                            <td className="px-5 py-4 font-medium text-divoc-ink">
                              <span className="block">{PATRIMONIAL_TYPE_LABELS[record.type]}</span>
                              <span className="text-ops-caption font-normal text-content-secondary">
                                {record.status === 'released' ? 'Trabajo concluido' : record.availabilityMode === 'immediate_hold' ? 'Retiro inmediato' : 'Ventana programada'}
                              </span>
                            </td>
                            <td className="max-w-[14rem] truncate px-5 py-4 text-xs text-slate-600" title={record.destination ?? ''}>
                              {record.destination || '—'}
                            </td>
                            <td className="px-5 py-4 text-xs text-slate-500">{fmt.datetime(record.startedAt)}</td>
                            <td className="px-5 py-4 text-xs text-slate-500">
                              {record.completedAt || record.estimatedEndAt ? (
                                <span className="inline-flex items-center gap-1">
                                  <CalendarClock className="h-3.5 w-3.5" /> {fmt.datetime(record.completedAt ?? record.estimatedEndAt!)}
                                </span>
                              ) : record.availabilityMode === 'immediate_hold' ? 'Hasta liberar' : '—'}
                            </td>
                            <td className="px-5 py-4 text-xs text-slate-600">
                              <span className="block">Entrega: {record.dropoffDriver?.name ?? (record.status === 'released' ? 'No registrado' : 'Pendiente')}</span>
                              <span className="block">Recoge: {record.pickupDriver?.name ?? (record.status === 'released' ? 'No registrado' : 'Pendiente')}</span>
                            </td>
                            <td className={`px-5 py-4 text-xs font-semibold ${PATRIMONIAL_PRIORITY_CLASSES[record.priority]}`}>
                              {PATRIMONIAL_PRIORITY_LABELS[record.priority]}
                            </td>
                            <td className="px-5 py-4">
                              <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${PATRIMONIAL_STATUS_CLASSES[record.status]}`}>
                                {PATRIMONIAL_STATUS_LABELS[record.status]}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    )}
            </table>
          </div>
        </div>

        {result && (
          <Pagination page={page} totalPages={result.meta.totalPages} onChange={setPage} />
        )}

        <div className="mt-8 mb-4 flex flex-wrap items-center gap-3">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-divoc-ink">
            <DollarSign className="h-5 w-5 text-divoc-gold" /> Gastos de unidad
          </h2>
          {vehicleId && filteredVehicle && (
            <span className="text-xs text-content-secondary">Filtrado por {filteredVehicle.plate}</span>
          )}
          <button onClick={() => setShowExpenseModal(true)}
            className="ml-auto flex items-center gap-2 rounded-xl bg-gradient-to-r from-divoc-gold to-divoc-gold-2 px-5 py-2 text-sm font-semibold text-divoc-navy shadow-gold hover:opacity-90">
            <Plus className="h-4 w-4" /> Nuevo gasto
          </button>
        </div>
        <div className="overflow-hidden rounded-2xl bg-white shadow-lux">
          <ExpensesSection vehicleId={vehicleId} refreshKey={expensesRefreshKey} />
        </div>
      </div>

      {editing !== null && (
        <InterventionModal
          record={editing === 'new' ? null : editing}
          vehicles={vehicles}
          allVehicles={allVehicles}
          drivers={drivers}
          onClose={() => setEditing(null)}
          onSaved={historical => {
            if (historical && (view !== 'history' || page !== 1 || type || vehicleId)) {
              setView('history')
              setPage(1)
              setType('')
              setSearchParams({})
            } else load()
          }}
        />
      )}

      {showExpenseModal && (
        <ExpenseModal
          vehicles={allVehicles}
          defaultVehicleId={vehicleId}
          onClose={() => setShowExpenseModal(false)}
          onSaved={() => setExpensesRefreshKey(key => key + 1)}
        />
      )}
    </>
  )
}
