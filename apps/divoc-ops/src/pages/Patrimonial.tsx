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
import { api } from '@/lib/api'
import { fmt } from '@/lib/format'
import { VEHICLE_EXPENSE_CATEGORIES, VEHICLE_EXPENSE_CATEGORY_LABELS } from '@divoc/shared-types'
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
  startedAt: string
  estimatedEndAt: string
  provider: string
  responsible: string
  estimatedCost: string
  finalCost: string
  notes: string
}

function localDate(value = new Date()): string {
  const offset = value.getTimezoneOffset() * 60_000
  return new Date(value.getTime() - offset).toISOString().slice(0, 10)
}

function toIso(date: string): string {
  return new Date(`${date}T12:00:00`).toISOString()
}

function emptyForm(): FormState {
  return {
    vehicleId: '',
    type: 'mechanical_review',
    status: 'scheduled',
    priority: 'medium',
    startedAt: localDate(),
    estimatedEndAt: '',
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
    startedAt: record.startedAt.slice(0, 10),
    estimatedEndAt: record.estimatedEndAt?.slice(0, 10) ?? '',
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
  onClose,
  onSaved,
}: {
  record: PatrimonialRecord | null
  vehicles: VehicleSummary[]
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
    if (!form.vehicleId || !form.startedAt) {
      setError('La unidad y la fecha de ingreso son requeridas.')
      return
    }

    setBusy(true)
    setError('')
    const payload = {
      ...(!isEdit && { vehicleId: form.vehicleId }),
      type: form.type,
      status: form.status,
      priority: form.priority,
      startedAt: toIso(form.startedAt),
      estimatedEndAt: form.estimatedEndAt ? toIso(form.estimatedEndAt) : null,
      provider: form.provider.trim() || null,
      responsible: form.responsible.trim() || null,
      estimatedCost: form.estimatedCost ? Number(form.estimatedCost) : null,
      ...(isEdit && { finalCost: form.finalCost ? Number(form.finalCost) : null }),
      notes: form.notes.trim() || null,
    }

    try {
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
    setBusy(true)
    setError('')
    try {
      await api.patrimonial.release(record.id, {
        finalCost: form.finalCost ? Number(form.finalCost) : undefined,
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

  const input = 'w-full text-sm border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-divoc-gold/40 text-divoc-ink'
  const label = 'block text-xs font-medium text-slate-500 mb-1'
  const finalized = record?.status === 'released' || record?.status === 'cancelled'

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
        <div>
          <label className={label} htmlFor="patrimonial-started-at">Fecha de ingreso *</label>
          <input id="patrimonial-started-at" type="date" className={input} value={form.startedAt} disabled={finalized}
            onChange={event => set('startedAt', event.target.value)} />
        </div>
        <div>
          <label className={label} htmlFor="patrimonial-estimated-end">Salida estimada</label>
          <input id="patrimonial-estimated-end" type="date" className={input} value={form.estimatedEndAt} disabled={finalized}
            onChange={event => set('estimatedEndAt', event.target.value)} />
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

  const input = 'w-full text-sm border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-divoc-gold/40 text-divoc-ink'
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
              <th key={header} className="whitespace-nowrap px-5 py-3.5 text-left text-xs font-semibold uppercase tracking-wide text-slate-400">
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
                <p className="text-xs text-slate-400">{expense.vehicle.brand} {expense.vehicle.model}</p>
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
  const [searchParams, setSearchParams] = useSearchParams()
  const vehicleId = searchParams.get('vehicleId') ?? ''
  const [result, setResult] = useState<Paginated<PatrimonialRecord> | null>(null)
  const [activeRecords, setActiveRecords] = useState<PatrimonialRecord[]>([])
  const [vehicles, setVehicles] = useState<VehicleSummary[]>([])
  const [allVehicles, setAllVehicles] = useState<VehicleSummary[]>([])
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
      api.patrimonial.list({ active: true, page: 1, limit: 100 }),
    ])
      .then(([records, vehicleResult, activeResult]) => {
        const blockedVehicleIds = new Set(activeResult.data.map(record => record.vehicle.id))
        setResult(records)
        setActiveRecords(activeResult.data)
        setAllVehicles(vehicleResult.data)
        setVehicles(vehicleResult.data.filter(vehicle =>
          !['in_service', 'inactive'].includes(vehicle.status)
          && !blockedVehicleIds.has(vehicle.id)))
      })
      .catch(requestError => setError(requestError.message))
      .finally(() => setLoading(false))
  }, [page, type, vehicleId, view])

  useEffect(() => { load() }, [load])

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
                <p className="text-xs text-slate-400">{label}</p>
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
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm text-divoc-ink focus:outline-none focus:ring-2 focus:ring-divoc-gold/40">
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
          {result && <span className="text-xs text-slate-400">{result.meta.total} registros</span>}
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
                  {['Unidad', 'Intervención', 'Ingreso', 'Salida estimada', 'Responsable', 'Prioridad', 'Estado'].map(header => (
                    <th key={header} className="whitespace-nowrap px-5 py-3.5 text-left text-xs font-semibold uppercase tracking-wide text-slate-400">
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              {loading
                ? <SkeletonRow cols={7} />
                : error
                  ? <tbody><tr><td colSpan={7} className="p-8 text-center text-sm text-red-500">{error}</td></tr></tbody>
                  : !result?.data.length
                    ? <EmptyState title="Sin intervenciones patrimoniales" subtitle="Registra mantenimiento, limpieza o revisión para una unidad existente." />
                    : (
                      <tbody className="divide-y divide-slate-50">
                        {result.data.map(record => (
                          <tr key={record.id} onClick={() => setEditing(record)}
                            className="cursor-pointer transition hover:bg-slate-50">
                            <td className="px-5 py-4">
                              <p className="font-mono font-medium text-divoc-ink">{record.vehicle.plate}</p>
                              <p className="text-xs text-slate-400">{record.vehicle.brand} {record.vehicle.model}</p>
                            </td>
                            <td className="px-5 py-4 font-medium text-divoc-ink">{PATRIMONIAL_TYPE_LABELS[record.type]}</td>
                            <td className="px-5 py-4 text-xs text-slate-500">{fmt.date(record.startedAt)}</td>
                            <td className="px-5 py-4 text-xs text-slate-500">
                              {record.estimatedEndAt ? (
                                <span className="inline-flex items-center gap-1">
                                  <CalendarClock className="h-3.5 w-3.5" /> {fmt.date(record.estimatedEndAt)}
                                </span>
                              ) : '—'}
                            </td>
                            <td className="px-5 py-4 text-slate-600">
                              {record.responsible || record.provider || '—'}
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

        {result && result.meta.totalPages > 1 && (
          <div className="mt-6 flex items-center justify-center gap-3">
            <button disabled={page === 1} onClick={() => setPage(current => current - 1)}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm disabled:opacity-40">
              Anterior
            </button>
            <span className="text-sm text-slate-400">Página {page} de {result.meta.totalPages}</span>
            <button disabled={page === result.meta.totalPages} onClick={() => setPage(current => current + 1)}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm disabled:opacity-40">
              Siguiente
            </button>
          </div>
        )}

        <div className="mt-8 mb-4 flex flex-wrap items-center gap-3">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-divoc-ink">
            <DollarSign className="h-5 w-5 text-divoc-gold" /> Gastos de unidad
          </h2>
          {vehicleId && filteredVehicle && (
            <span className="text-xs text-slate-400">Filtrado por {filteredVehicle.plate}</span>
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
          onClose={() => setEditing(null)}
          onSaved={load}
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
