import { useEffect, useState, useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Plus, Loader2, AlertCircle, Star } from 'lucide-react'
import TopBar from '@/components/layout/TopBar'
import ExportButtons from '@/components/ui/ExportButtons'
import StatusBadge from '@/components/ui/StatusBadge'
import SkeletonRow from '@/components/ui/SkeletonRow'
import EmptyState from '@/components/ui/EmptyState'
import Modal from '@/components/ui/Modal'
import { api } from '@/lib/api'
import type { DriverSummary, DriverDetail, DriverStatus, Paginated } from '@/types'

const STATUSES: DriverStatus[] = ['available','busy','off_duty','vacation','inactive']
const MODALITIES = ['commission','salary','mixed']

const STATUS_LABELS: Record<DriverStatus, string> = {
  available: 'Disponible', busy: 'Ocupado', off_duty: 'Fuera de turno', vacation: 'Vacaciones', inactive: 'Inactivo',
}
const STATUS_COLORS: Record<DriverStatus, string> = {
  available: 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200',
  busy: 'bg-amber-100 text-amber-700 hover:bg-amber-200',
  off_duty: 'bg-slate-100 text-slate-600 hover:bg-slate-200',
  vacation: 'bg-blue-100 text-blue-700 hover:bg-blue-200',
  inactive: 'bg-red-100 text-red-600 hover:bg-red-200',
}

type FormData = {
  name: string; phone: string; email: string; license: string; licenseExpiry: string;
  modality: string; commissionPct: string; baseSalary: string; status: string; notes: string;
}

const emptyForm: FormData = {
  name: '', phone: '', email: '', license: '', licenseExpiry: '',
  modality: 'commission', commissionPct: '', baseSalary: '', status: 'available', notes: '',
}

function DriverModal({
  driver, onClose, onSaved,
}: {
  driver: DriverDetail | null
  onClose: () => void
  onSaved: () => void
}) {
  const isEdit = !!driver
  const [form, setForm] = useState<FormData>(driver ? {
    name: driver.name,
    phone: driver.phone ?? '',
    email: driver.email ?? '',
    license: driver.license,
    licenseExpiry: driver.licenseExpiry ? driver.licenseExpiry.slice(0, 10) : '',
    modality: driver.modality,
    commissionPct: driver.commissionPct ? parseFloat(driver.commissionPct).toString() : '',
    baseSalary: driver.baseSalary ? parseFloat(driver.baseSalary).toString() : '',
    status: driver.status,
    notes: driver.notes ?? '',
  } : emptyForm)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  function set(k: keyof FormData, v: string) { setForm(f => ({ ...f, [k]: v })) }

  async function submit() {
    if (!form.name || !form.license || !form.modality) {
      setError('Nombre, licencia y modalidad son requeridos.')
      return
    }
    setBusy(true); setError('')
    const payload = {
      name: form.name.trim(),
      phone: form.phone.trim() || undefined,
      email: form.email.trim() || undefined,
      license: form.license.trim(),
      licenseExpiry: form.licenseExpiry ? new Date(form.licenseExpiry).toISOString() : undefined,
      modality: form.modality,
      commissionPct: form.commissionPct ? parseFloat(form.commissionPct) : undefined,
      baseSalary: form.baseSalary ? parseFloat(form.baseSalary) : undefined,
      ...(isEdit ? { status: form.status } : {}),
      notes: form.notes.trim() || undefined,
    }
    try {
      if (isEdit && driver) {
        await api.drivers.update(driver.id, payload)
      } else {
        await api.drivers.create(payload)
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
    <Modal title={isEdit ? `Editar ${driver!.name}` : 'Nuevo chofer'} onClose={onClose} size="lg">
      {error && (
        <div className="mb-4 flex items-center gap-2 bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-red-600 text-sm">
          <AlertCircle className="w-4 h-4 shrink-0" /> {error}
        </div>
      )}
      <div className="grid grid-cols-2 gap-4">
        <div className="col-span-2">
          <label className={label}>Nombre completo *</label>
          <input className={input} value={form.name} onChange={e => set('name', e.target.value)} placeholder="Nombre del chofer" />
        </div>
        <div>
          <label className={label}>Teléfono</label>
          <input className={input} value={form.phone} onChange={e => set('phone', e.target.value)} placeholder="(656) 000 0000" />
        </div>
        <div>
          <label className={label}>Correo</label>
          <input type="email" className={input} value={form.email} onChange={e => set('email', e.target.value)} placeholder="chofer@divoc.com" />
        </div>
        <div>
          <label className={label}>Licencia *</label>
          <input className={input} value={form.license} onChange={e => set('license', e.target.value)} placeholder="No. de licencia" />
        </div>
        <div>
          <label className={label}>Vencimiento licencia</label>
          <input type="date" className={input} value={form.licenseExpiry} onChange={e => set('licenseExpiry', e.target.value)} />
        </div>
        <div>
          <label className={label}>Modalidad *</label>
          <select className={input} value={form.modality} onChange={e => set('modality', e.target.value)}>
            {MODALITIES.map(m => <option key={m} value={m}>{m}</option>)}
          </select>
        </div>
        {form.modality === 'commission' || form.modality === 'mixed' ? (
          <div>
            <label className={label}>% Comisión</label>
            <input type="number" min="0" max="100" step="0.01" className={input} value={form.commissionPct} onChange={e => set('commissionPct', e.target.value)} placeholder="30" />
          </div>
        ) : null}
        {form.modality === 'salary' || form.modality === 'mixed' ? (
          <div>
            <label className={label}>Salario base (MXN)</label>
            <input type="number" min="0" step="0.01" className={input} value={form.baseSalary} onChange={e => set('baseSalary', e.target.value)} placeholder="5000" />
          </div>
        ) : null}
        {isEdit && (
          <div>
            <label className={label}>Estado</label>
            <select className={input} value={form.status} onChange={e => set('status', e.target.value)}>
              {STATUSES.map(s => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
            </select>
          </div>
        )}
        <div className="col-span-2">
          <label className={label}>Notas</label>
          <textarea rows={2} className={`${input} resize-none`} value={form.notes} onChange={e => set('notes', e.target.value)} placeholder="Observaciones…" />
        </div>
      </div>
      <div className="flex justify-end gap-3 pt-4 mt-2 border-t border-slate-100">
        <button onClick={onClose} className="px-5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-600 hover:border-slate-300 transition">Cancelar</button>
        <button onClick={submit} disabled={busy}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-divoc-gold to-divoc-gold-2 text-divoc-navy font-semibold text-sm hover:opacity-90 transition disabled:opacity-50">
          {busy && <Loader2 className="w-4 h-4 animate-spin" />}
          {isEdit ? 'Guardar cambios' : 'Crear chofer'}
        </button>
      </div>
    </Modal>
  )
}

export default function Choferes() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [result, setResult] = useState<Paginated<DriverSummary> | null>(null)
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState<DriverDetail | null | 'new'>(null)
  const [statusBusy, setStatusBusy] = useState<string | null>(null)

  const load = useCallback(() => {
    setLoading(true)
    const params: Record<string, string | number> = { page, limit: 20 }
    if (status) params.status = status
    api.drivers.list(params)
      .then(setResult)
      .catch(e => setError(e.message))
      .finally(() => setLoading(false))
  }, [status, page])

  useEffect(() => { load() }, [load])

  async function openEdit(id: string) {
    try {
      const { driver } = await api.drivers.get(id)
      setEditing(driver)
    } catch { /* ignore */ }
  }

  // Deep-link from the global search bar (?open=<id>)
  useEffect(() => {
    const openId = searchParams.get('open')
    if (!openId) return
    openEdit(openId)
    setSearchParams(prev => { prev.delete('open'); return prev }, { replace: true })
  }, [searchParams, setSearchParams])

  async function quickStatus(id: string, newStatus: DriverStatus, e: React.MouseEvent) {
    e.stopPropagation()
    setStatusBusy(id)
    try {
      await api.drivers.update(id, { status: newStatus })
      load()
    } catch { /* ignore */ }
    finally { setStatusBusy(null) }
  }

  return (
    <>
      <TopBar title="Choferes" subtitle="Plantilla de operadores">
        <ExportButtons reportKey="drivers" compact />
      </TopBar>
      <div className="p-8">
        <div className="flex flex-wrap items-center gap-3 mb-6">
          <select value={status} onChange={e => { setStatus(e.target.value); setPage(1) }}
            className="px-4 py-2 rounded-xl border border-black/10 bg-white text-sm text-divoc-ink focus:outline-none focus:ring-2 focus:ring-divoc-gold/40">
            <option value="">Todos los estados</option>
            {STATUSES.map(s => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
          </select>
          {result && <span className="text-xs text-slate-400">{result.meta.total} choferes</span>}
          <button onClick={() => setEditing('new')}
            className="ml-auto flex items-center gap-2 px-5 py-2 rounded-xl bg-gradient-to-r from-divoc-gold to-divoc-gold-2 text-divoc-navy font-semibold text-sm hover:opacity-90 transition shadow-gold">
            <Plus className="w-4 h-4" /> Nuevo chofer
          </button>
        </div>

        <div className="bg-white rounded-2xl shadow-lux overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100">
                  {['Chofer','Teléfono','Licencia','Modalidad','Rating','Estado','Cambio rápido'].map(h => (
                    <th key={h} className="px-5 py-3.5 text-left text-xs font-semibold text-slate-400 uppercase tracking-wide whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              {loading
                ? <SkeletonRow cols={7} />
                : error
                ? <tbody><tr><td colSpan={7} className="p-8 text-center text-red-500 text-sm">{error}</td></tr></tbody>
                : !result?.data.length
                ? <EmptyState title="Sin choferes registrados" subtitle="Agrega el primer chofer con el botón superior." />
                : <tbody className="divide-y divide-slate-50">
                  {result.data.map(d => (
                    <tr key={d.id} onClick={() => openEdit(d.id)} className="hover:bg-slate-50 transition cursor-pointer">
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-divoc-sand flex items-center justify-center text-divoc-navy text-xs font-bold shrink-0">
                            {d.name.split(' ').slice(0, 2).map((w: string) => w[0]).join('')}
                          </div>
                          <p className="font-medium text-divoc-ink">{d.name}</p>
                        </div>
                      </td>
                      <td className="px-5 py-4 text-slate-500">{d.phone ?? '—'}</td>
                      <td className="px-5 py-4 font-mono text-xs text-slate-500">{d.license}</td>
                      <td className="px-5 py-4"><StatusBadge status={d.modality} variant="modality" /></td>
                      <td className="px-5 py-4">
                        {d.rating ? (
                          <span className="flex items-center gap-1 text-amber-500 font-medium text-xs">
                            <Star className="w-3 h-3 fill-amber-400" />{parseFloat(d.rating).toFixed(1)}
                          </span>
                        ) : <span className="text-slate-300 text-xs">—</span>}
                      </td>
                      <td className="px-5 py-4"><StatusBadge status={d.status} variant="driver" /></td>
                      <td className="px-5 py-4">
                        <div className="flex flex-wrap gap-1" onClick={e => e.stopPropagation()}>
                          {STATUSES.filter(s => s !== d.status && s !== 'inactive').map(s => (
                            <button key={s}
                              disabled={statusBusy === d.id}
                              onClick={e => quickStatus(d.id, s, e)}
                              className={`text-xs px-2 py-0.5 rounded-full font-medium transition ${STATUS_COLORS[s]}`}>
                              {STATUS_LABELS[s]}
                            </button>
                          ))}
                        </div>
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
              className="px-4 py-2 rounded-xl border border-black/10 bg-white text-sm disabled:opacity-40 hover:border-divoc-gold transition">Anterior</button>
            <span className="text-sm text-slate-400">Página {page} de {result.meta.totalPages}</span>
            <button disabled={page === result.meta.totalPages} onClick={() => setPage(p => p + 1)}
              className="px-4 py-2 rounded-xl border border-black/10 bg-white text-sm disabled:opacity-40 hover:border-divoc-gold transition">Siguiente</button>
          </div>
        )}
      </div>

      {editing !== null && (
        <DriverModal
          driver={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={load}
        />
      )}
    </>
  )
}
