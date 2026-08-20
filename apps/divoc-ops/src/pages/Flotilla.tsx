import { useEffect, useState, useCallback, useMemo, type ReactElement, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  Activity,
  AlertCircle,
  BadgeCheck,
  CalendarClock,
  Car,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  Droplets,
  Edit3,
  Gauge,
  Loader2,
  Plus,
  ShieldCheck,
  TrendingUp,
  Wallet,
  Wrench,
} from 'lucide-react'
import { useRealtimeRefresh } from '@divoc/realtime-client'
import { useOpsConnectionState } from '@/contexts/RealtimeContext'
import Modal from '@/components/ui/Modal'
import StatusBadge, { VEHICLE_STATUS_LABELS } from '@/components/ui/StatusBadge'
import { api } from '@/lib/api'
import ExportButtons from '@/components/ui/ExportButtons'
import { fmt } from '@/lib/format'
import {
  isPatrimonialOverdue,
  PATRIMONIAL_STATUS_CLASSES,
  PATRIMONIAL_STATUS_LABELS,
  PATRIMONIAL_TYPE_LABELS,
  patrimonialRecordUrl,
} from '@/lib/patrimonial'
import type {
  FleetSummary,
  FuelLog,
  Paginated,
  PatrimonialRecord,
  VehicleBalance,
  VehicleDetail,
  VehiclePolicy,
  VehicleSentriStatus,
  VehicleSummary,
} from '@/types'

function localDate(value = new Date()): string {
  const offset = value.getTimezoneOffset() * 60_000
  return new Date(value.getTime() - offset).toISOString().slice(0, 10)
}

function toIso(date: string): string {
  return new Date(`${date}T12:00:00`).toISOString()
}

const STATUSES = ['available', 'in_service', 'maintenance', 'cleaning', 'incident', 'inactive'] as const
// Labels come from StatusBadge so select options never drift from the badges.
const STATUS_LABELS = VEHICLE_STATUS_LABELS
const SENTRI_LABELS: Record<VehicleSentriStatus, string> = {
  pending: 'Pendiente',
  registered: 'Registrado',
  not_registered: 'No registrado',
  expired: 'Vencido',
}
const SENTRI_OPTIONS: Array<{ value: VehicleSentriStatus; label: string }> = [
  { value: 'pending', label: 'Pendiente' },
  { value: 'registered', label: 'Registrado' },
  { value: 'not_registered', label: 'No registrado' },
  { value: 'expired', label: 'Vencido' },
]

type FormData = {
  plate: string
  econNumber: string
  ownerName: string
  vehicleType: string
  brand: string
  model: string
  year: string
  color: string
  capacity: string
  vin: string
  oilType: string
  aquacarClubAmount: string
  sentriStatus: VehicleSentriStatus
  status: string
  notes: string
  lastService: string
  nextService: string
  mxProvider: string
  mxPolicyNumber: string
  mxExpiresAt: string
  usProvider: string
  usPolicyNumber: string
  usExpiresAt: string
}

const emptyForm: FormData = {
  plate: '',
  econNumber: '',
  ownerName: '',
  vehicleType: '',
  brand: '',
  model: '',
  year: '',
  color: '',
  capacity: '4',
  vin: '',
  oilType: '',
  aquacarClubAmount: '',
  sentriStatus: 'pending',
  status: 'available',
  notes: '',
  lastService: '',
  nextService: '',
  mxProvider: '',
  mxPolicyNumber: '',
  mxExpiresAt: '',
  usProvider: '',
  usPolicyNumber: '',
  usExpiresAt: '',
}

function VehicleModal({
  vehicle,
  onClose,
  onSaved,
}: {
  vehicle: VehicleDetail | null
  onClose: () => void
  onSaved: () => void
}) {
  const isEdit = !!vehicle
  const [form, setForm] = useState<FormData>(vehicle ? {
    plate: vehicle.plate,
    econNumber: vehicle.econNumber ?? '',
    ownerName: vehicle.ownerName ?? '',
    vehicleType: vehicle.vehicleType ?? '',
    brand: vehicle.brand,
    model: vehicle.model,
    year: String(vehicle.year),
    color: vehicle.color ?? '',
    capacity: String(vehicle.capacity),
    vin: vehicle.vin ?? '',
    oilType: vehicle.oilType ?? '',
    aquacarClubAmount: vehicle.aquacarClubAmount ?? '',
    sentriStatus: vehicle.sentriStatus ?? 'pending',
    status: vehicle.status,
    notes: vehicle.notes ?? '',
    lastService: vehicle.lastService ? vehicle.lastService.slice(0, 10) : '',
    nextService: vehicle.nextService ? vehicle.nextService.slice(0, 10) : '',
    mxProvider: vehicle.insurance?.mx?.provider ?? '',
    mxPolicyNumber: vehicle.insurance?.mx?.policyNumber ?? '',
    mxExpiresAt: vehicle.insurance?.mx?.expiresAt ? vehicle.insurance.mx.expiresAt.slice(0, 10) : '',
    usProvider: vehicle.insurance?.us?.provider ?? '',
    usPolicyNumber: vehicle.insurance?.us?.policyNumber ?? '',
    usExpiresAt: vehicle.insurance?.us?.expiresAt ? vehicle.insurance.us.expiresAt.slice(0, 10) : '',
  } : emptyForm)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  function set(k: keyof FormData, v: string) {
    setForm(f => ({ ...f, [k]: v }))
  }

  async function submit() {
    if (!form.plate || !form.brand || !form.model || !form.year || !form.capacity) {
      setError('Placa, marca, modelo, año y capacidad son requeridos.')
      return
    }
    setBusy(true)
    setError('')
    const mxPolicy = form.mxProvider.trim() || form.mxPolicyNumber.trim() || form.mxExpiresAt
      ? {
          provider: form.mxProvider.trim() || undefined,
          policyNumber: form.mxPolicyNumber.trim() || undefined,
          expiresAt: form.mxExpiresAt ? toIso(form.mxExpiresAt) : undefined,
        }
      : undefined
    const usPolicy = form.usProvider.trim() || form.usPolicyNumber.trim() || form.usExpiresAt
      ? {
          provider: form.usProvider.trim() || undefined,
          policyNumber: form.usPolicyNumber.trim() || undefined,
          expiresAt: form.usExpiresAt ? toIso(form.usExpiresAt) : undefined,
        }
      : undefined
    const payload = {
      plate: form.plate.trim().toUpperCase(),
      econNumber: form.econNumber.trim() || undefined,
      ownerName: form.ownerName.trim() || undefined,
      vehicleType: form.vehicleType.trim() || undefined,
      brand: form.brand.trim(),
      model: form.model.trim(),
      year: parseInt(form.year),
      color: form.color.trim() || undefined,
      capacity: parseInt(form.capacity),
      vin: form.vin.trim() || undefined,
      insurance: mxPolicy || usPolicy ? { mx: mxPolicy, us: usPolicy } : undefined,
      oilType: form.oilType.trim() || undefined,
      aquacarClubAmount: form.aquacarClubAmount ? Number(form.aquacarClubAmount) : undefined,
      sentriStatus: form.sentriStatus,
      status: form.status || undefined,
      notes: form.notes.trim() || undefined,
      lastService: form.lastService ? new Date(form.lastService).toISOString() : undefined,
      nextService: form.nextService ? new Date(form.nextService).toISOString() : undefined,
    }
    try {
      if (isEdit && vehicle) {
        await api.vehicles.update(vehicle.id, payload)
      } else {
        await api.vehicles.create(payload)
      }
      onSaved()
      onClose()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const input = 'w-full rounded-lg border border-line-control px-3 py-2 text-sm text-divoc-ink placeholder-content-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2'
  const label = 'mb-1 block text-xs font-medium text-slate-500'

  return (
    <Modal title={isEdit ? `Editar ${vehicle!.plate}` : 'Nueva unidad'} onClose={onClose} size="xl">
      {error && (
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-3">
        <Field label="Placa *" className={label}>
          <input className={input} value={form.plate} onChange={e => set('plate', e.target.value)} placeholder="ABC123MX" />
        </Field>
        <Field label="No. económico" className={label}>
          <input className={input} value={form.econNumber} onChange={e => set('econNumber', e.target.value)} placeholder="DIV-001" />
        </Field>
        <Field label="Propietario" className={label}>
          <input className={input} value={form.ownerName} onChange={e => set('ownerName', e.target.value)} placeholder="Comercializadora DIVOC" />
        </Field>
        <Field label="Tipo" className={label}>
          <input className={input} value={form.vehicleType} onChange={e => set('vehicleType', e.target.value)} placeholder="Sedan, Van, Vagoneta" />
        </Field>
        <Field label="Marca *" className={label}>
          <input className={input} value={form.brand} onChange={e => set('brand', e.target.value)} placeholder="Chevrolet" />
        </Field>
        <Field label="Modelo *" className={label}>
          <input className={input} value={form.model} onChange={e => set('model', e.target.value)} placeholder="Suburban" />
        </Field>
        <Field label="Serie" className={label}>
          <input className={input} value={form.vin} onChange={e => set('vin', e.target.value)} placeholder="VIN / serie" />
        </Field>
        <Field label="Año *" className={label}>
          <input type="number" min="1990" max="2100" className={input} value={form.year} onChange={e => set('year', e.target.value)} placeholder="2026" />
        </Field>
        <Field label="Color" className={label}>
          <input className={input} value={form.color} onChange={e => set('color', e.target.value)} placeholder="Negro" />
        </Field>
        <Field label="Capacidad *" className={label}>
          <input type="number" min="1" max="50" className={input} value={form.capacity} onChange={e => set('capacity', e.target.value)} />
        </Field>
        <Field label="Tipo de aceite" className={label}>
          <input className={input} value={form.oilType} onChange={e => set('oilType', e.target.value)} placeholder="Sintetico 5W30" />
        </Field>
        <Field label="Aquacar Club" className={label}>
          <input type="number" min="0" step="0.01" className={input} value={form.aquacarClubAmount} onChange={e => set('aquacarClubAmount', e.target.value)} placeholder="449.00" />
        </Field>
        <Field label="Mantenimiento" className={label}>
          <input type="date" className={input} value={form.lastService} onChange={e => set('lastService', e.target.value)} />
        </Field>
        <Field label="Próximo MTTO" className={label}>
          <input type="date" className={input} value={form.nextService} onChange={e => set('nextService', e.target.value)} />
        </Field>
        <Field label="Registro SENTRI" className={label}>
          <select className={input} value={form.sentriStatus} onChange={e => set('sentriStatus', e.target.value)}>
            {SENTRI_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </Field>
        <Field label="Estado" className={label}>
          <select className={input} value={form.status} onChange={e => set('status', e.target.value)}>
            {STATUSES.map(s => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
          </select>
        </Field>
      </div>

      <div className="mt-4 grid gap-4 border-t border-slate-100 pt-4 md:grid-cols-2">
        <div className="space-y-3 rounded-lg border border-slate-100 p-3">
          <p className="text-xs font-semibold uppercase tracking-widest text-content-secondary">Seguro México</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Aseguradora" className={label}>
              <input className={input} value={form.mxProvider} onChange={e => set('mxProvider', e.target.value)} placeholder="GNP" />
            </Field>
            <Field label="Póliza" className={label}>
              <input className={input} value={form.mxPolicyNumber} onChange={e => set('mxPolicyNumber', e.target.value)} placeholder="150205233503" />
            </Field>
            <Field label="Vencimiento" className={label}>
              <input type="date" className={input} value={form.mxExpiresAt} onChange={e => set('mxExpiresAt', e.target.value)} />
            </Field>
          </div>
        </div>
        <div className="space-y-3 rounded-lg border border-slate-100 p-3">
          <p className="text-xs font-semibold uppercase tracking-widest text-content-secondary">Seguro EUA</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Aseguradora" className={label}>
              <input className={input} value={form.usProvider} onChange={e => set('usProvider', e.target.value)} placeholder="National Unity" />
            </Field>
            <Field label="Póliza" className={label}>
              <input className={input} value={form.usPolicyNumber} onChange={e => set('usPolicyNumber', e.target.value)} placeholder="GNP-527467930" />
            </Field>
            <Field label="Vencimiento" className={label}>
              <input type="date" className={input} value={form.usExpiresAt} onChange={e => set('usExpiresAt', e.target.value)} />
            </Field>
          </div>
        </div>
      </div>

      <div className="mt-4">
        <Field label="Notas" className={label}>
          <textarea rows={2} className={`${input} resize-none`} value={form.notes} onChange={e => set('notes', e.target.value)} placeholder="Observaciones" />
        </Field>
      </div>
      <div className="mt-6 flex justify-end gap-3 border-t border-slate-100 pt-4">
        <button onClick={onClose} className="rounded-lg border border-slate-200 px-5 py-2.5 text-sm text-slate-600 transition hover:border-slate-300">
          Cancelar
        </button>
        <button
          onClick={submit}
          disabled={busy}
          className="flex items-center gap-2 rounded-lg bg-gradient-to-r from-divoc-gold to-divoc-gold-2 px-5 py-2.5 text-sm font-semibold text-divoc-navy transition hover:opacity-90 disabled:opacity-50"
        >
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          {isEdit ? 'Guardar cambios' : 'Crear unidad'}
        </button>
      </div>
    </Modal>
  )
}

export default function Flotilla() {
  const connectionState = useOpsConnectionState()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [vehicles, setVehicles] = useState<VehicleSummary[]>([])
  const [summary, setSummary] = useState<FleetSummary | null>(null)
  const [activeRecords, setActiveRecords] = useState<PatrimonialRecord[]>([])
  const [status, setStatus] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [selectedDetail, setSelectedDetail] = useState<VehicleDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [detailLoading, setDetailLoading] = useState(false)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState<VehicleDetail | null | 'new'>(null)

  const load = useCallback(() => {
    setLoading(true)
    setError('')
    const params: Record<string, string | number> = { page: 1, limit: 100 }
    if (status) params.status = status
    Promise.all([
      api.vehicles.list(params),
      api.vehicles.summary(),
      api.patrimonial.list({ active: true, page: 1, limit: 100 }),
    ])
      .then(([vehicleResult, summaryResult, patrimonialResult]) => {
        setVehicles(vehicleResult.data)
        setSummary(summaryResult)
        setActiveRecords(patrimonialResult.data)
        setSelectedId(current => selectInitialVehicle(vehicleResult, patrimonialResult.data, current))
      })
      .catch(e => setError(e.message))
      .finally(() => setLoading(false))
  }, [status])

  useEffect(() => { load() }, [load])
  useRealtimeRefresh(['vehicles', 'vehicle-expenses', 'patrimonial', 'fuel-logs'], load, { connectionState })

  useEffect(() => {
    if (!selectedId) {
      setSelectedDetail(null)
      return
    }
    setDetailLoading(true)
    api.vehicles.get(selectedId)
      .then(({ vehicle }) => setSelectedDetail(vehicle))
      .catch(() => setSelectedDetail(null))
      .finally(() => setDetailLoading(false))
  }, [selectedId])

  const activeByVehicle = useMemo(
    () => new Map(activeRecords.map(record => [record.vehicle.id, record])),
    [activeRecords],
  )
  const overdueRecords = useMemo(
    () => activeRecords.filter(record => isPatrimonialOverdue(record)),
    [activeRecords],
  )
  const readyRecords = useMemo(
    () => activeRecords.filter(record => record.status === 'ready_for_release'),
    [activeRecords],
  )
  const selected = selectedDetail ?? vehicles.find(vehicle => vehicle.id === selectedId) ?? null
  const selectedActiveRecord = selected ? activeByVehicle.get(selected.id) : undefined
  const selectedIndex = selected ? vehicles.findIndex(vehicle => vehicle.id === selected.id) : -1

  function openPatrimonial(vehicleId: string) {
    navigate(patrimonialRecordUrl(vehicleId))
  }

  async function openEdit(vehicleId: string) {
    try {
      const { vehicle } = await api.vehicles.get(vehicleId)
      setEditing(vehicle)
    } catch { /* ignore */ }
  }

  // Deep-link from the global search bar (?open=<id>)
  useEffect(() => {
    const openId = searchParams.get('open')
    if (!openId) return
    setSelectedId(openId)
    openEdit(openId)
    setSearchParams(prev => { prev.delete('open'); return prev }, { replace: true })
  }, [searchParams, setSearchParams])

  function moveSelection(direction: -1 | 1) {
    if (!vehicles.length) return
    const nextIndex = selectedIndex < 0
      ? 0
      : (selectedIndex + direction + vehicles.length) % vehicles.length
    setSelectedId(vehicles[nextIndex].id)
  }

  return (
    <div className="min-h-screen bg-slate-50 text-divoc-ink lg:flex lg:h-full lg:min-h-0 lg:flex-col lg:overflow-hidden">
      <header className="shrink-0 border-b border-slate-200 bg-white px-5 py-3 lg:px-6">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-content-secondary">Operación</p>
            <h1 className="mt-0.5 font-display text-xl font-semibold text-divoc-ink">Flotilla</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <ExportButtons reportKey="vehicles" params={status ? { status } : {}} compact />
            <select
              value={status}
              onChange={e => setStatus(e.target.value)}
              className="rounded-lg border border-line-control bg-white px-3 py-2 text-sm text-divoc-ink outline-none transition focus:border-focus focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
            >
              <option value="">Todos los estados</option>
              {STATUSES.map(s => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
            </select>
            <button
              onClick={() => setEditing('new')}
              className="flex items-center gap-2 rounded-lg bg-divoc-gold px-4 py-2 text-sm font-semibold text-divoc-navy shadow-gold transition hover:bg-divoc-gold-2"
            >
              <Plus className="h-4 w-4" />
              Nueva unidad
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col px-4 py-4 sm:px-6 lg:min-h-0 lg:overflow-hidden lg:px-6 lg:py-3">
        {(overdueRecords.length > 0 || readyRecords.length > 0) && (
          <div className="mb-2 flex shrink-0 flex-col gap-2 lg:flex-row">
            {overdueRecords.length > 0 && (
              <AlertPanel
                tone="red"
                icon={<AlertCircle className="h-5 w-5" />}
                title="Intervenciones vencidas"
                count={overdueRecords.length}
                records={overdueRecords}
                onOpen={openPatrimonial}
              />
            )}
            {readyRecords.length > 0 && (
              <AlertPanel
                tone="emerald"
                icon={<CheckCircle2 className="h-5 w-5" />}
                title="Unidades listas para liberar"
                count={readyRecords.length}
                records={readyRecords}
                onOpen={openPatrimonial}
              />
            )}
          </div>
        )}

        {error && (
          <div className="mb-3 flex shrink-0 items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">
            <AlertCircle className="h-4 w-4" />
            {error}
          </div>
        )}

        {loading ? (
          <div className="flex min-h-[28rem] items-center justify-center rounded-lg border border-slate-200 bg-white shadow-sm lg:min-h-0 lg:flex-1">
            <Loader2 className="h-8 w-8 animate-spin text-content-accent" />
          </div>
        ) : !vehicles.length ? (
          <div className="rounded-lg border border-slate-200 bg-white p-10 text-center shadow-sm lg:flex-1">
            {/* Decorative empty-state illustration: the message below carries the information. */}
            <Car className="mx-auto h-10 w-10 text-slate-300" />
            <p className="mt-3 font-semibold text-divoc-ink">Sin vehículos registrados</p>
            <p className="mt-1 text-sm text-slate-500">Agrega la primera unidad al inventario operativo.</p>
          </div>
        ) : (
          <>
            <section className="mb-3 grid shrink-0 gap-2 md:grid-cols-2 xl:grid-cols-5">
              <KpiTile icon={<Car />} label="Activas" value={summary ? `${summary.fleet.active} / ${summary.fleet.total}` : `${vehicles.length}`} sublabel={`${summary?.fleet.available ?? 0} disponibles`} />
              <KpiTile icon={<Gauge />} label="Disponibilidad" value={`${summary?.fleet.availabilityPct ?? 0}%`} sublabel={`${summary?.fleet.inService ?? 0} en servicio`} />
              <KpiTile icon={<Wrench />} label="Intervenciones" value={`${summary?.interventions.active ?? activeRecords.length}`} sublabel={`${summary?.interventions.overdue ?? overdueRecords.length} vencidas`} accent={summary?.interventions.overdue ? 'red' : 'gold'} />
              <KpiTile icon={<Wallet />} label="Ingreso mensual" value={fmt.currency(summary?.economics.monthlyRevenue ?? 0)} sublabel={`${summary?.economics.completedTripsThisMonth ?? 0} viajes cerrados`} />
              <KpiTile icon={<TrendingUp />} label="Oportunidad" value={fmt.currency(summary?.economics.estimatedIdleOpportunity ?? 0)} sublabel="Estimado por ociosidad" />
            </section>

            <section className="grid gap-3 lg:min-h-0 lg:flex-1 lg:overflow-hidden xl:grid-cols-[minmax(0,4fr)_minmax(0,6fr)]">
              <VehicleHero
                vehicle={selected}
                activeRecord={selectedActiveRecord}
                detailLoading={detailLoading}
                onEdit={() => selected && openEdit(selected.id)}
                onOpenPatrimonial={() => selected && openPatrimonial(selected.id)}
              />
              <VehicleProfile vehicle={selected} activeRecord={selectedActiveRecord} />
            </section>

            <section className="mt-2 shrink-0 rounded-lg border border-slate-200 bg-white p-2 shadow-sm lg:h-[108px]">
              <div className="mb-1 flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold leading-4 text-divoc-ink">Inventario operativo</h2>
                </div>
                <div className="flex gap-1.5">
                  <button
                    onClick={() => moveSelection(-1)}
                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:border-divoc-gold hover:text-content-accent"
                    title="Unidad anterior"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => moveSelection(1)}
                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:border-divoc-gold hover:text-content-accent"
                    title="Unidad siguiente"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {vehicles.map(vehicle => (
                  <VehicleCarouselCard
                    key={vehicle.id}
                    vehicle={vehicle}
                    activeRecord={activeByVehicle.get(vehicle.id)}
                    selected={vehicle.id === selected?.id}
                    onClick={() => setSelectedId(vehicle.id)}
                  />
                ))}
              </div>
            </section>
          </>
        )}
      </main>

      {editing !== null && (
        <VehicleModal
          vehicle={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={load}
        />
      )}
    </div>
  )
}

function selectInitialVehicle(
  vehicleResult: Paginated<VehicleSummary>,
  patrimonialRecords: PatrimonialRecord[],
  current: string | null,
) {
  if (current && vehicleResult.data.some(vehicle => vehicle.id === current)) return current
  const overdue = patrimonialRecords.find(record =>
    isPatrimonialOverdue(record) && vehicleResult.data.some(vehicle => vehicle.id === record.vehicle.id),
  )
  if (overdue) return overdue.vehicle.id
  return vehicleResult.data.find(vehicle => vehicle.status === 'available')?.id
    ?? vehicleResult.data[0]?.id
    ?? null
}

function Field({ label, className, children }: { label: string; className: string; children: ReactNode }) {
  return (
    <label>
      <span className={className}>{label}</span>
      {children}
    </label>
  )
}

function KpiTile({
  icon,
  label,
  value,
  sublabel,
  accent = 'gold',
}: {
  icon: ReactElement
  label: string
  value: string
  sublabel: string
  accent?: 'gold' | 'red'
}) {
  const accentClass = accent === 'red' ? 'text-red-600 bg-red-50' : 'text-divoc-gold bg-divoc-gold/10'
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <div className={`flex h-8 w-8 items-center justify-center rounded-lg [&_svg]:h-4 [&_svg]:w-4 ${accentClass}`}>
          {icon}
        </div>
        <CircleDot className="h-2.5 w-2.5 text-emerald-500" />
      </div>
      <p className="mt-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-content-secondary">{label}</p>
      <p className="mt-0.5 truncate text-xl font-semibold text-divoc-ink">{value}</p>
      <p className="mt-0.5 truncate text-[11px] text-slate-500">{sublabel}</p>
    </div>
  )
}

function VehicleHero({
  vehicle,
  activeRecord,
  detailLoading,
  onEdit,
  onOpenPatrimonial,
}: {
  vehicle: VehicleSummary | VehicleDetail | null
  activeRecord?: PatrimonialRecord
  detailLoading: boolean
  onEdit: () => void
  onOpenPatrimonial: () => void
}) {
  if (!vehicle) return null
  const overdue = activeRecord ? isPatrimonialOverdue(activeRecord) : false
  return (
    <section className="flex min-h-0 flex-col overflow-hidden rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-semibold text-divoc-ink">{vehicle.econNumber ?? vehicle.plate}</h2>
            <StatusBadge status={vehicle.status} variant="vehicle" />
          </div>
          <p className="mt-0.5 text-sm text-slate-500">{vehicle.brand} {vehicle.model} · {vehicle.year}</p>
        </div>
        <button
          onClick={onEdit}
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:border-divoc-gold hover:text-content-accent"
          title="Editar unidad"
        >
          {detailLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Edit3 className="h-4 w-4" />}
        </button>
      </div>

      <div className="my-3 flex h-28 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50">
        <div className="relative flex h-24 w-full max-w-md items-center justify-center">
          <div className="absolute bottom-5 h-2 w-56 rounded-full bg-slate-300/70 blur-md" />
          <Car className="h-20 w-20 text-slate-500" strokeWidth={1.15} />
          <div className="absolute left-1/2 top-2 -translate-x-1/2 rounded-full border border-divoc-gold/30 bg-divoc-gold/10 px-3 py-1 font-mono text-[11px] font-semibold text-content-accent">
            {vehicle.plate}
          </div>
        </div>
      </div>

      <div className="grid shrink-0 grid-cols-3 gap-2">
        <MiniMetric icon={<BadgeCheck />} label="SENTRI" value={SENTRI_LABELS[vehicle.sentriStatus]} />
        <MiniMetric icon={<Droplets />} label="Aceite" value={valueOrPending(vehicle.oilType)} />
        <MiniMetric icon={<Activity />} label="Capacidad" value={`${vehicle.capacity} pax`} />
      </div>

      {activeRecord && (
        <button
          onClick={onOpenPatrimonial}
          className={`mt-3 w-full rounded-lg border px-3 py-2 text-left transition ${
            overdue
              ? 'border-red-200 bg-red-50 hover:bg-red-100/60'
              : 'border-divoc-gold/30 bg-divoc-gold/10 hover:bg-divoc-gold/15'
          }`}
        >
          <span className="flex items-center gap-2 text-sm font-semibold text-divoc-ink">
            <Wrench className={`h-4 w-4 ${overdue ? 'text-red-600' : 'text-divoc-gold'}`} />
            {PATRIMONIAL_TYPE_LABELS[activeRecord.type]}
          </span>
          <span className="mt-2 flex flex-wrap items-center gap-2">
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${PATRIMONIAL_STATUS_CLASSES[activeRecord.status]}`}>
              {PATRIMONIAL_STATUS_LABELS[activeRecord.status]}
            </span>
            {activeRecord.estimatedEndAt && (
              <span className={`inline-flex items-center gap-1 text-xs ${overdue ? 'text-red-700' : 'text-slate-500'}`}>
                <CalendarClock className="h-3 w-3" />
                {fmt.date(activeRecord.estimatedEndAt)}
              </span>
            )}
          </span>
        </button>
      )}
    </section>
  )
}

function MiniMetric({ icon, label, value }: { icon: ReactElement; label: string; value: string }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
      <div className="mb-1 text-divoc-gold [&_svg]:h-4 [&_svg]:w-4">{icon}</div>
      <p className="text-[9px] font-semibold uppercase tracking-[0.12em] text-content-secondary">{label}</p>
      <p className="mt-0.5 truncate text-xs font-semibold text-divoc-ink">{value}</p>
    </div>
  )
}

function VehicleProfile({
  vehicle,
  activeRecord,
}: {
  vehicle: VehicleSummary | VehicleDetail | null
  activeRecord?: PatrimonialRecord
}) {
  if (!vehicle) return null
  const vin = 'vin' in vehicle ? vehicle.vin : null
  const notes = 'notes' in vehicle ? vehicle.notes : null
  const insurance = 'insurance' in vehicle ? vehicle.insurance : null
  const rows = [
    ['PROPIETARIO', vehicle.ownerName],
    ['TIPO', vehicle.vehicleType],
    ['MODELO', `${vehicle.brand} ${vehicle.model}`],
    ['SERIE', vin],
    ['AÑO', String(vehicle.year)],
    ['COLOR', vehicle.color],
    ['PLACAS', vehicle.plate],
    ['TIPO DE ACEITE', vehicle.oilType],
    ['MANTENIMIENTO', vehicle.lastService ? fmt.date(vehicle.lastService) : null],
    ['PROXIMO MTTO', vehicle.nextService ? fmt.date(vehicle.nextService) : null],
    ['AQUACAR CLUB', vehicle.aquacarClubAmount ? fmt.currencyDecimal(vehicle.aquacarClubAmount) : null],
    ['REGISTRO SENTRI', SENTRI_LABELS[vehicle.sentriStatus]],
  ] as const

  return (
    <section className="flex min-h-0 flex-col overflow-hidden rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex shrink-0 items-start justify-between gap-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-content-secondary">Perfil del vehículo</p>
          <h2 className="mt-0.5 text-lg font-semibold text-divoc-ink">Ficha administrativa</h2>
        </div>
        <ShieldCheck className="h-5 w-5 text-divoc-gold" />
      </div>

      <div className="grid shrink-0 gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {rows.map(([label, value]) => (
          <DetailTile key={label} label={label} value={valueOrPending(value)} />
        ))}
      </div>

      <div className="mt-3 grid min-h-0 gap-2 md:grid-cols-2">
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-content-secondary">Estado operativo</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <StatusBadge status={vehicle.status} variant="vehicle" />
            {activeRecord ? (
              <span className="rounded-full bg-divoc-gold/10 px-2.5 py-0.5 text-xs font-medium text-content-accent">
                {PATRIMONIAL_TYPE_LABELS[activeRecord.type]}
              </span>
            ) : (
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                Sin intervención activa
              </span>
            )}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-content-secondary">Notas</p>
          <p className="mt-2 line-clamp-2 min-h-5 text-sm leading-5 text-slate-600">{valueOrPending(notes)}</p>
        </div>
      </div>

      <div className="mt-2 grid gap-2 md:grid-cols-2">
        <InsurancePolicyCard title="Seguro México" policy={insurance?.mx} />
        <InsurancePolicyCard title="Seguro EUA" policy={insurance?.us} />
      </div>

      <VehicleBalanceCard vehicleId={vehicle.id} />
      <FuelLogCard vehicleId={vehicle.id} />
    </section>
  )
}

function VehicleBalanceCard({ vehicleId }: { vehicleId: string }) {
  const [balance, setBalance] = useState<VehicleBalance | null>(null)

  useEffect(() => {
    setBalance(null)
    api.vehicles.balance(vehicleId).then(setBalance).catch(() => {})
  }, [vehicleId])

  if (!balance) return null

  return (
    <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-content-secondary">Balance operativo</p>
      <div className="mt-2 grid grid-cols-3 gap-2 text-xs">
        <div>
          <p className="text-content-secondary">Ingresos</p>
          <p className="font-semibold text-divoc-ink">{fmt.currency(balance.revenue)}</p>
        </div>
        <div>
          <p className="text-content-secondary">Costos</p>
          <p className="font-semibold text-divoc-ink">{fmt.currency(balance.costs)}</p>
        </div>
        <div>
          <p className="text-content-secondary">Utilidad</p>
          <p className={`font-semibold ${balance.utility >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
            {fmt.currency(balance.utility)}
          </p>
        </div>
      </div>
    </div>
  )
}

function FuelLogCard({ vehicleId }: { vehicleId: string }) {
  const connectionState = useOpsConnectionState()
  const [logs, setLogs] = useState<FuelLog[]>([])
  const [liters, setLiters] = useState('')
  const [cost, setCost] = useState('')
  const [odometer, setOdometer] = useState('')
  const [filledAt, setFilledAt] = useState(localDate())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(() => {
    api.fuelLogs.list({ vehicleId, limit: 5 }).then(r => setLogs(r.data)).catch(() => {})
  }, [vehicleId])

  useEffect(() => { load() }, [load])
  useRealtimeRefresh(['fuel-logs', 'vehicles'], load, { connectionState })

  async function submit() {
    if (!liters || !cost) {
      setError('Litros y costo son requeridos.')
      return
    }
    setBusy(true); setError('')
    try {
      await api.fuelLogs.create({
        vehicleId,
        liters: parseFloat(liters),
        cost: parseFloat(cost),
        odometer: odometer ? parseInt(odometer) : undefined,
        filledAt: toIso(filledAt),
      })
      setLiters(''); setCost(''); setOdometer('')
      load()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const input = 'w-full text-xs border border-line-control rounded-lg px-2 py-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 text-divoc-ink'

  return (
    <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-content-secondary">Combustible</p>
      {error && <p className="mt-1.5 text-xs text-red-500">{error}</p>}
      <div className="mt-2 grid grid-cols-4 gap-1.5">
        <input type="number" min="0" step="0.1" className={input} placeholder="Litros" value={liters} onChange={e => setLiters(e.target.value)} />
        <input type="number" min="0" step="0.01" className={input} placeholder="Costo" value={cost} onChange={e => setCost(e.target.value)} />
        <input type="number" min="0" className={input} placeholder="Odómetro" value={odometer} onChange={e => setOdometer(e.target.value)} />
        <input type="date" className={input} value={filledAt} onChange={e => setFilledAt(e.target.value)} />
      </div>
      <button onClick={submit} disabled={busy}
        className="mt-1.5 flex items-center gap-1.5 rounded-lg bg-divoc-gold px-3 py-1.5 text-xs font-semibold text-divoc-navy disabled:opacity-50">
        {busy && <Loader2 className="h-3 w-3 animate-spin" />}
        Registrar carga
      </button>

      {logs.length > 0 && (
        <div className="mt-3 space-y-1 border-t border-slate-200 pt-2">
          {logs.map(l => (
            <div key={l.id} className="flex items-center justify-between text-xs">
              <span className="text-slate-500">{fmt.date(l.filledAt)}</span>
              <span className="text-divoc-ink">{Number(l.liters).toFixed(1)} L · {fmt.currencyDecimal(l.cost)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function InsurancePolicyCard({ title, policy }: { title: string; policy?: VehiclePolicy }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-content-secondary">{title}</p>
      {policy && (policy.provider || policy.policyNumber || policy.expiresAt) ? (
        <div className="mt-2 space-y-0.5 text-xs text-slate-600">
          <p className="font-semibold text-divoc-ink">{valueOrPending(policy.provider)}</p>
          <p>Póliza: {valueOrPending(policy.policyNumber)}</p>
          <p>Vence: {policy.expiresAt ? fmt.date(policy.expiresAt) : 'Pendiente'}</p>
        </div>
      ) : (
        <p className="mt-2 text-xs text-content-secondary">Sin datos</p>
      )}
    </div>
  )
}

function DetailTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-h-[52px] rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
      <p className="text-[9px] font-semibold uppercase tracking-[0.12em] text-content-secondary">{label}</p>
      <p className="mt-0.5 line-clamp-1 break-words text-xs font-semibold text-divoc-ink">{value}</p>
    </div>
  )
}

function VehicleCarouselCard({
  vehicle,
  activeRecord,
  selected,
  onClick,
}: {
  vehicle: VehicleSummary
  activeRecord?: PatrimonialRecord
  selected: boolean
  onClick: () => void
}) {
  const overdue = activeRecord ? isPatrimonialOverdue(activeRecord) : false
  const nextServiceLabel = vehicle.nextService ? fmt.date(vehicle.nextService) : 'Pendiente'
  return (
    <button
      onClick={onClick}
      title={`Próx. MTTO: ${nextServiceLabel}`}
      className={`h-[56px] min-w-[13rem] overflow-hidden rounded-lg border px-2.5 py-2 text-left transition ${
        selected
          ? 'border-divoc-gold bg-divoc-gold/10 shadow-gold'
          : 'border-slate-200 bg-slate-50 hover:border-divoc-gold/60 hover:bg-white'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-mono text-xs font-semibold text-divoc-ink">
            {vehicle.econNumber ?? vehicle.plate}
            {vehicle.econNumber && <span className="font-sans font-medium text-content-secondary"> · {vehicle.plate}</span>}
          </p>
        </div>
        <StatusBadge status={vehicle.status} variant="vehicle" />
      </div>
      <div className="mt-1 flex items-center gap-1.5 overflow-hidden">
        <p className="min-w-0 flex-1 truncate text-[11px] font-semibold text-divoc-ink">{vehicle.brand} {vehicle.model}</p>
        {activeRecord && (
          <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${overdue ? 'bg-red-50 text-red-700' : 'bg-divoc-gold/10 text-content-accent'}`}>
            {overdue ? 'Vencida' : 'Intervención'}
          </span>
        )}
      </div>
    </button>
  )
}

function AlertPanel({
  tone,
  icon,
  title,
  count,
  records,
  onOpen,
}: {
  tone: 'red' | 'emerald'
  icon: ReactElement
  title: string
  count: number
  records: PatrimonialRecord[]
  onOpen: (vehicleId: string) => void
}) {
  const primary = records[0]
  if (!primary) return null
  const extraCount = Math.max(0, records.length - 1)
  const toneClass = tone === 'red'
    ? 'border-red-200 bg-red-50 text-red-700'
    : 'border-emerald-200 bg-emerald-50 text-emerald-700'
  const iconTone = tone === 'red' ? 'text-red-600' : 'text-emerald-600'
  return (
    <button
      onClick={() => onOpen(primary.vehicle.id)}
      className={`flex min-h-[42px] w-full flex-1 items-center gap-3 rounded-lg border px-3 py-2 text-left shadow-sm transition hover:bg-white ${toneClass}`}
    >
      <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white shadow-sm [&_svg]:h-4 [&_svg]:w-4 ${iconTone}`}>
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate text-sm font-semibold">{title}</span>
          <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold shadow-sm">{count}</span>
          {extraCount > 0 && (
            <span className="rounded-full bg-white/70 px-2 py-0.5 text-[11px] font-semibold">+{extraCount}</span>
          )}
        </span>
        <span className="mt-0.5 flex min-w-0 items-center gap-2 text-[11px] text-slate-600">
          <span className="font-mono font-semibold text-divoc-ink">{primary.vehicle.plate}</span>
          <span className="truncate">{PATRIMONIAL_TYPE_LABELS[primary.type]}</span>
          <span className="ml-auto shrink-0">{primary.estimatedEndAt ? fmt.date(primary.estimatedEndAt) : 'Sin fecha'}</span>
        </span>
      </span>
    </button>
  )
}

function valueOrPending(value: string | number | null | undefined) {
  const text = value === null || value === undefined ? '' : String(value).trim()
  return text || 'Pendiente'
}
