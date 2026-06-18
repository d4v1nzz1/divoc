import { useEffect, useState, useCallback, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Loader2, AlertCircle, CalendarClock, CheckCircle2, Wrench } from 'lucide-react'
import TopBar from '@/components/layout/TopBar'
import StatusBadge from '@/components/ui/StatusBadge'
import SkeletonRow from '@/components/ui/SkeletonRow'
import EmptyState from '@/components/ui/EmptyState'
import Modal from '@/components/ui/Modal'
import { api } from '@/lib/api'
import { fmt } from '@/lib/format'
import {
  isPatrimonialOverdue,
  PATRIMONIAL_STATUS_CLASSES,
  PATRIMONIAL_STATUS_LABELS,
  PATRIMONIAL_TYPE_LABELS,
  patrimonialRecordUrl,
} from '@/lib/patrimonial'
import type { VehicleSummary, VehicleDetail, Paginated, PatrimonialRecord } from '@/types'

const STATUSES = ['available','in_service','maintenance','inactive']
const STATUS_LABELS: Record<string, string> = {
  available: 'Disponible', in_service: 'En servicio', maintenance: 'Mantenimiento', inactive: 'Inactivo',
}
type FormData = {
  plate: string; econNumber: string; brand: string; model: string; year: string;
  color: string; capacity: string; vin: string; status: string;
  notes: string; lastService: string; nextService: string;
}

const emptyForm: FormData = {
  plate: '', econNumber: '', brand: '', model: '', year: '', color: '',
  capacity: '4', vin: '', status: 'available', notes: '', lastService: '', nextService: '',
}

function VehicleModal({
  vehicle, onClose, onSaved,
}: {
  vehicle: VehicleDetail | null
  onClose: () => void
  onSaved: () => void
}) {
  const isEdit = !!vehicle
  const [form, setForm] = useState<FormData>(vehicle ? {
    plate: vehicle.plate,
    econNumber: vehicle.econNumber ?? '',
    brand: vehicle.brand,
    model: vehicle.model,
    year: String(vehicle.year),
    color: vehicle.color ?? '',
    capacity: String(vehicle.capacity),
    vin: vehicle.vin ?? '',
    status: vehicle.status,
    notes: vehicle.notes ?? '',
    lastService: vehicle.lastService ? vehicle.lastService.slice(0, 10) : '',
    nextService: vehicle.nextService ? vehicle.nextService.slice(0, 10) : '',
  } : emptyForm)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  function set(k: keyof FormData, v: string) { setForm(f => ({ ...f, [k]: v })) }

  async function submit() {
    if (!form.plate || !form.brand || !form.model || !form.year || !form.capacity) {
      setError('Placa, marca, modelo, año y capacidad son requeridos.')
      return
    }
    setBusy(true); setError('')
    const payload = {
      plate: form.plate.trim().toUpperCase(),
      econNumber: form.econNumber.trim() || undefined,
      brand: form.brand.trim(),
      model: form.model.trim(),
      year: parseInt(form.year),
      color: form.color.trim() || undefined,
      capacity: parseInt(form.capacity),
      vin: form.vin.trim() || undefined,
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
      onSaved(); onClose()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const input = 'w-full text-sm border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-divoc-gold/40 text-divoc-ink placeholder-slate-300'
  const label = 'block text-xs font-medium text-slate-500 mb-1'

  return (
    <Modal title={isEdit ? `Editar ${vehicle!.plate}` : 'Nueva unidad'} onClose={onClose} size="lg">
      {error && (
        <div className="mb-4 flex items-center gap-2 bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-red-600 text-sm">
          <AlertCircle className="w-4 h-4 shrink-0" /> {error}
        </div>
      )}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className={label}>Placa *</label>
          <input className={input} value={form.plate} onChange={e => set('plate', e.target.value)} placeholder="ABC-1234" />
        </div>
        <div>
          <label className={label}>No. económico</label>
          <input className={input} value={form.econNumber} onChange={e => set('econNumber', e.target.value)} placeholder="Ej. 01" />
        </div>
        <div>
          <label className={label}>Marca *</label>
          <input className={input} value={form.brand} onChange={e => set('brand', e.target.value)} placeholder="Chevrolet" />
        </div>
        <div>
          <label className={label}>Modelo *</label>
          <input className={input} value={form.model} onChange={e => set('model', e.target.value)} placeholder="Tahoe" />
        </div>
        <div>
          <label className={label}>Año *</label>
          <input type="number" min="1990" max="2100" className={input} value={form.year} onChange={e => set('year', e.target.value)} placeholder="2023" />
        </div>
        <div>
          <label className={label}>Capacidad (pax) *</label>
          <input type="number" min="1" max="50" className={input} value={form.capacity} onChange={e => set('capacity', e.target.value)} />
        </div>
        <div>
          <label className={label}>Color</label>
          <input className={input} value={form.color} onChange={e => set('color', e.target.value)} placeholder="Negro" />
        </div>
        <div>
          <label className={label}>VIN</label>
          <input className={input} value={form.vin} onChange={e => set('vin', e.target.value)} placeholder="17 caracteres" />
        </div>
        <div>
          <label className={label}>Último servicio</label>
          <input type="date" className={input} value={form.lastService} onChange={e => set('lastService', e.target.value)} />
        </div>
        <div>
          <label className={label}>Próximo servicio</label>
          <input type="date" className={input} value={form.nextService} onChange={e => set('nextService', e.target.value)} />
        </div>
        {isEdit && (
          <div>
            <label className={label}>Estado</label>
            <select className={input} value={form.status} onChange={e => set('status', e.target.value)}>
              {STATUSES.map(s => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
            </select>
          </div>
        )}
        <div className={isEdit ? '' : 'col-span-2'}>
          <label className={label}>Notas</label>
          <textarea rows={2} className={`${input} resize-none`} value={form.notes} onChange={e => set('notes', e.target.value)} placeholder="Observaciones…" />
        </div>
      </div>
      <div className="flex justify-end gap-3 pt-4 mt-2 border-t border-slate-100">
        <button onClick={onClose} className="px-5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-600 hover:border-slate-300 transition">Cancelar</button>
        <button onClick={submit} disabled={busy}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-divoc-gold to-divoc-gold-2 text-divoc-navy font-semibold text-sm hover:opacity-90 transition disabled:opacity-50">
          {busy && <Loader2 className="w-4 h-4 animate-spin" />}
          {isEdit ? 'Guardar cambios' : 'Crear unidad'}
        </button>
      </div>
    </Modal>
  )
}

export default function Flotilla() {
  const navigate = useNavigate()
  const [result, setResult] = useState<Paginated<VehicleSummary> | null>(null)
  const [activeRecords, setActiveRecords] = useState<PatrimonialRecord[]>([])
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState<VehicleDetail | null | 'new'>(null)

  const load = useCallback(() => {
    setLoading(true)
    setError('')
    const params: Record<string, string | number> = { page, limit: 20 }
    if (status) params.status = status
    Promise.all([
      api.vehicles.list(params),
      api.patrimonial.list({ active: true, page: 1, limit: 100 }),
    ])
      .then(([vehicleResult, patrimonialResult]) => {
        setResult(vehicleResult)
        setActiveRecords(patrimonialResult.data)
      })
      .catch(e => setError(e.message))
      .finally(() => setLoading(false))
  }, [status, page])

  useEffect(() => { load() }, [load])

  async function openEdit(id: string) {
    try {
      const { vehicle } = await api.vehicles.get(id)
      setEditing(vehicle)
    } catch { /* ignore */ }
  }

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

  function openPatrimonial(vehicleId: string) {
    navigate(patrimonialRecordUrl(vehicleId))
  }

  return (
    <>
      <TopBar title="Flotilla" subtitle="Gestión de vehículos" />
      <div className="p-8">
        {(overdueRecords.length > 0 || readyRecords.length > 0) && (
          <div className="mb-6 grid gap-4 lg:grid-cols-2">
            {overdueRecords.length > 0 && (
              <div className="rounded-2xl border border-red-200 bg-red-50 p-5">
                <div className="mb-3 flex items-center gap-2 text-red-700">
                  <AlertCircle className="h-5 w-5" />
                  <h2 className="font-semibold">Intervenciones vencidas</h2>
                  <span className="ml-auto rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-bold">
                    {overdueRecords.length}
                  </span>
                </div>
                <div className="space-y-2">
                  {overdueRecords.map(record => (
                    <button key={record.id} onClick={() => openPatrimonial(record.vehicle.id)}
                      className="flex w-full items-center justify-between gap-3 rounded-xl bg-white/80 px-3 py-2 text-left hover:bg-white">
                      <span>
                        <span className="block font-mono text-sm font-semibold text-divoc-ink">{record.vehicle.plate}</span>
                        <span className="block text-xs text-red-600">{PATRIMONIAL_TYPE_LABELS[record.type]}</span>
                      </span>
                      <span className="text-xs font-medium text-red-600">
                        {record.estimatedEndAt ? fmt.date(record.estimatedEndAt) : 'Sin fecha'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            {readyRecords.length > 0 && (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5">
                <div className="mb-3 flex items-center gap-2 text-emerald-700">
                  <CheckCircle2 className="h-5 w-5" />
                  <h2 className="font-semibold">Unidades listas para liberar</h2>
                  <span className="ml-auto rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold">
                    {readyRecords.length}
                  </span>
                </div>
                <div className="space-y-2">
                  {readyRecords.map(record => (
                    <button key={record.id} onClick={() => openPatrimonial(record.vehicle.id)}
                      className="flex w-full items-center justify-between gap-3 rounded-xl bg-white/80 px-3 py-2 text-left hover:bg-white">
                      <span>
                        <span className="block font-mono text-sm font-semibold text-divoc-ink">{record.vehicle.plate}</span>
                        <span className="block text-xs text-emerald-600">{PATRIMONIAL_TYPE_LABELS[record.type]}</span>
                      </span>
                      <span className="text-xs font-semibold text-emerald-700">Revisar y liberar</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3 mb-6">
          <select value={status} onChange={e => { setStatus(e.target.value); setPage(1) }}
            className="px-4 py-2 rounded-xl border border-black/10 bg-white text-sm text-divoc-ink focus:outline-none focus:ring-2 focus:ring-divoc-gold/40">
            <option value="">Todos los estados</option>
            {STATUSES.map(s => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
          </select>
          {result && <span className="text-xs text-slate-400">{result.meta.total} unidades</span>}
          <button onClick={() => setEditing('new')}
            className="ml-auto flex items-center gap-2 px-5 py-2 rounded-xl bg-gradient-to-r from-divoc-gold to-divoc-gold-2 text-divoc-navy font-semibold text-sm hover:opacity-90 transition shadow-gold">
            <Plus className="w-4 h-4" /> Nueva unidad
          </button>
        </div>

        <div className="bg-white rounded-2xl shadow-lux overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100">
                  {['Placa','Unidad','Año','Capacidad','Último serv.','Próx. serv.','Estado'].map(h => (
                    <th key={h} className="px-5 py-3.5 text-left text-xs font-semibold text-slate-400 uppercase tracking-wide whitespace-nowrap">{h}</th>
                  ))}
                  <th className="px-5 py-3.5 text-left text-xs font-semibold text-slate-400 uppercase tracking-wide whitespace-nowrap">
                    Intervención activa
                  </th>
                </tr>
              </thead>
              {loading
                ? <SkeletonRow cols={8} />
                : error
                ? <tbody><tr><td colSpan={8} className="p-8 text-center text-red-500 text-sm">{error}</td></tr></tbody>
                : !result?.data.length
                ? <EmptyState title="Sin vehículos registrados" subtitle="Agrega la primera unidad con el botón superior." />
                : <tbody className="divide-y divide-slate-50">
                    {result.data.map(v => {
                      const activeRecord = activeByVehicle.get(v.id)
                      const overdue = activeRecord ? isPatrimonialOverdue(activeRecord) : false
                      return (
                      <tr key={v.id} onClick={() => openEdit(v.id)} className="hover:bg-slate-50 transition cursor-pointer">
                        <td className="px-5 py-4 font-mono font-medium text-divoc-ink">{v.plate}</td>
                        <td className="px-5 py-4">
                          <p className="font-medium text-divoc-ink">{v.brand} {v.model}</p>
                          {v.color && <p className="text-xs text-slate-400">{v.color}</p>}
                        </td>
                        <td className="px-5 py-4 text-slate-600">{v.year}</td>
                        <td className="px-5 py-4 text-slate-600">{v.capacity} pax</td>
                        <td className="px-5 py-4 text-slate-400 text-xs">{v.lastService ? fmt.date(v.lastService) : '—'}</td>
                        <td className="px-5 py-4 text-slate-400 text-xs">{v.nextService ? fmt.date(v.nextService) : '—'}</td>
                        <td className="px-5 py-4"><StatusBadge status={v.status} variant="vehicle" /></td>
                        <td className="px-5 py-4 min-w-56">
                          {activeRecord ? (
                            <button
                              onClick={event => {
                                event.stopPropagation()
                                openPatrimonial(v.id)
                              }}
                              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left hover:border-divoc-gold/50 hover:bg-divoc-sand/40"
                            >
                              <span className="flex items-center gap-2 text-xs font-semibold text-divoc-ink">
                                <Wrench className="h-3.5 w-3.5 text-divoc-gold" />
                                {PATRIMONIAL_TYPE_LABELS[activeRecord.type]}
                              </span>
                              <span className="mt-1 flex flex-wrap items-center gap-2">
                                <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${PATRIMONIAL_STATUS_CLASSES[activeRecord.status]}`}>
                                  {PATRIMONIAL_STATUS_LABELS[activeRecord.status]}
                                </span>
                                {activeRecord.estimatedEndAt && (
                                  <span className={`inline-flex items-center gap-1 text-[11px] ${overdue ? 'font-semibold text-red-600' : 'text-slate-500'}`}>
                                    <CalendarClock className="h-3 w-3" />
                                    {fmt.date(activeRecord.estimatedEndAt)}
                                  </span>
                                )}
                              </span>
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400">Sin intervención activa</span>
                          )}
                        </td>
                      </tr>
                    )})}
                  </tbody>
              }
            </table>
          </div>
        </div>

        {result && result.meta.totalPages > 1 && (
          <div className="flex items-center justify-center gap-3 mt-6">
            <button disabled={page === 1} onClick={() => setPage(p => p - 1)}
              className="px-4 py-2 rounded-xl border border-black/10 bg-white text-sm disabled:opacity-40 hover:border-divoc-gold transition">Anterior</button>
            <span className="text-sm text-slate-400">Página {page} de {result.meta.totalPages}</span>
            <button disabled={page === result.meta.totalPages} onClick={() => setPage(p => p + 1)}
              className="px-4 py-2 rounded-xl border border-black/10 bg-white text-sm disabled:opacity-40 hover:border-divoc-gold transition">Siguiente</button>
          </div>
        )}
      </div>

      {editing !== null && (
        <VehicleModal
          vehicle={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={load}
        />
      )}
    </>
  )
}
