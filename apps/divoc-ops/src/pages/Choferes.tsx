import { useEffect, useState, useCallback, useId } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Plus, Loader2, AlertCircle, Star } from 'lucide-react'
import TopBar from '@/components/layout/TopBar'
import ExportButtons from '@/components/ui/ExportButtons'
import StatusBadge, { DRIVER_STATUS_LABELS, DRIVER_STATUS_CLASSES } from '@/components/ui/StatusBadge'
import SkeletonRow from '@/components/ui/SkeletonRow'
import EmptyState from '@/components/ui/EmptyState'
import Modal from '@/components/ui/Modal'
import Pagination from '@/components/ui/Pagination'
import type { PendingDriverAccount } from '@divoc/shared-types'
import DriverAvatar from '@/components/drivers/DriverAvatar'
import { api } from '@/lib/api'
import type { DriverSummary, DriverDetail, DriverStatus, Paginated } from '@/types'
import { useRealtimeRefresh } from '@divoc/realtime-client'
import { useOpsConnectionState } from '@/contexts/RealtimeContext'
import { useAuth } from '@/contexts/AuthContext'

const STATUSES: DriverStatus[] = ['available','busy','off_duty','vacation','inactive']
const MODALITIES = ['commission','salary','mixed']

// Labels and colours come from StatusBadge so the quick-change picker matches the badges.
const STATUS_LABELS = DRIVER_STATUS_LABELS
const STATUS_COLORS = DRIVER_STATUS_CLASSES

type FormData = {
  name: string; phone: string; email: string; license: string; licenseExpiry: string;
  modality: string; commissionPct: string; baseSalary: string; status: string; notes: string;
}

const emptyForm: FormData = {
  name: '', phone: '', email: '', license: '', licenseExpiry: '',
  modality: 'commission', commissionPct: '', baseSalary: '', status: 'available', notes: '',
}

function DriverModal({
  driver, pending, onClose, onSaved,
}: {
  driver: DriverDetail | null
  pending: PendingDriverAccount | null
  onClose: () => void
  onSaved: () => void
}) {
  const fieldId = useId()
  const isEdit = !!driver
  const managedIdentity = !!pending || !!driver?.identityManagedByTalent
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
  } : { ...emptyForm, name: pending?.name ?? '', email: pending?.email ?? '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  function set(k: keyof FormData, v: string) { setForm(f => ({ ...f, [k]: v })) }

  async function submit() {
    if (busy) return
    if (!form.name || !form.license || !form.modality) {
      setError('Nombre, licencia y modalidad son requeridos.')
      return
    }
    setBusy(true); setError('')
    const payload = {
      ...(!managedIdentity && { name: form.name.trim(), email: form.email.trim() || undefined }),
      phone: form.phone.trim() || undefined,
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
        onSaved(); onClose()
      } else if (pending) {
        await api.drivers.complete(pending.id, payload)
        onSaved(); onClose()
      }
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const input = 'w-full text-sm border border-line-control rounded-xl px-3 py-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 text-divoc-ink placeholder-content-secondary'
  const label = 'block text-xs font-medium text-slate-500 mb-1'

  return (
    <Modal title={isEdit ? `Editar ${driver!.name}` : `Completar expediente de ${pending?.name}`} onClose={() => { if (!busy) onClose() }} size="lg">
      {error && (
        <div className="mb-4 flex items-center gap-2 bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-red-600 text-sm">
          <AlertCircle className="w-4 h-4 shrink-0" /> {error}
        </div>
      )}
      <div className="grid grid-cols-2 gap-4">
        <div className="col-span-2">
          <div className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <DriverAvatar name={driver?.name ?? form.name} photo={driver?.profilePhoto ?? pending?.profilePhoto ?? null} />
            <div>
              <p className="text-sm font-semibold text-divoc-ink">Identidad y acceso</p>
              <p className="mt-1 text-xs text-slate-500">Nombre, correo, foto y acceso se administran desde Talento al vincular una cuenta. Aquí se completa el expediente operativo.</p>
              {pending && <p className="mt-1 text-xs font-semibold text-amber-800">Expediente pendiente · Cuenta {pending.active ? 'activa' : 'sin acceso'}</p>}
            </div>
          </div>
        </div>
        <div className="col-span-2">
          <label className={label} htmlFor={`${fieldId}-nombre-completo`}>Nombre completo *</label>
          <input id={`${fieldId}-nombre-completo`} readOnly={managedIdentity} className={input} value={form.name} onChange={e => set('name', e.target.value)} placeholder="Nombre del chofer" />
        </div>
        <div>
          <label className={label} htmlFor={`${fieldId}-telefono`}>Teléfono</label>
          <input id={`${fieldId}-telefono`} className={input} value={form.phone} onChange={e => set('phone', e.target.value)} placeholder="(656) 000 0000" />
        </div>
        <div>
          <label className={label} htmlFor={`${fieldId}-correo`}>Correo</label>
          <input id={`${fieldId}-correo`} readOnly={managedIdentity} type="email" className={input} value={form.email} onChange={e => set('email', e.target.value)} placeholder="chofer@divoc.com" />
        </div>
        <div>
          <label className={label} htmlFor={`${fieldId}-licencia`}>Licencia *</label>
          <input id={`${fieldId}-licencia`} className={input} value={form.license} onChange={e => set('license', e.target.value)} placeholder="No. de licencia" />
        </div>
        <div>
          <label className={label} htmlFor={`${fieldId}-vencimiento-licencia`}>Vencimiento licencia</label>
          <input id={`${fieldId}-vencimiento-licencia`} type="date" className={input} value={form.licenseExpiry} onChange={e => set('licenseExpiry', e.target.value)} />
        </div>
        <div>
          <label className={label} htmlFor={`${fieldId}-modalidad`}>Modalidad *</label>
          <select id={`${fieldId}-modalidad`} className={input} value={form.modality} onChange={e => set('modality', e.target.value)}>
            {MODALITIES.map(m => <option key={m} value={m}>{m}</option>)}
          </select>
        </div>
        {form.modality === 'commission' || form.modality === 'mixed' ? (
          <div>
            <label className={label} htmlFor={`${fieldId}-comision`}>% Comisión</label>
            <input id={`${fieldId}-comision`} type="number" min="0" max="100" step="0.01" className={input} value={form.commissionPct} onChange={e => set('commissionPct', e.target.value)} placeholder="30" />
          </div>
        ) : null}
        {form.modality === 'salary' || form.modality === 'mixed' ? (
          <div>
            <label className={label} htmlFor={`${fieldId}-salario-base-mxn`}>Salario base (MXN)</label>
            <input id={`${fieldId}-salario-base-mxn`} type="number" min="0" step="0.01" className={input} value={form.baseSalary} onChange={e => set('baseSalary', e.target.value)} placeholder="5000" />
          </div>
        ) : null}
        {isEdit && (
          <div>
            <label className={label} htmlFor={`${fieldId}-estado`}>Estado</label>
            <select id={`${fieldId}-estado`} className={input} value={form.status} onChange={e => set('status', e.target.value)}>
              {STATUSES.map(s => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
            </select>
          </div>
        )}
        <div className="col-span-2">
          <label className={label} htmlFor={`${fieldId}-notas`}>Notas</label>
          <textarea id={`${fieldId}-notas`} rows={2} className={`${input} resize-none`} value={form.notes} onChange={e => set('notes', e.target.value)} placeholder="Observaciones…" />
        </div>
      </div>
      <div className="flex justify-end gap-3 pt-4 mt-2 border-t border-slate-100">
        <button onClick={onClose} disabled={busy} className="px-5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-600 hover:border-slate-300 transition">Cancelar</button>
        <button onClick={submit} disabled={busy}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-divoc-gold to-divoc-gold-2 text-divoc-navy font-semibold text-sm hover:opacity-90 transition disabled:opacity-50">
          {busy && <Loader2 className="w-4 h-4 animate-spin" />}
          {isEdit ? 'Guardar cambios' : 'Completar expediente'}
        </button>
      </div>
    </Modal>
  )
}

export default function Choferes() {
  const { user } = useAuth()
  const connectionState = useOpsConnectionState()
  const [searchParams, setSearchParams] = useSearchParams()
  const [result, setResult] = useState<Paginated<DriverSummary> | null>(null)
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState<DriverDetail | null>(null)
  const [completing, setCompleting] = useState<PendingDriverAccount | null>(null)
  const [pendingResult, setPendingResult] = useState<Paginated<PendingDriverAccount> | null>(null)
  const [pendingPage, setPendingPage] = useState(1)
  const [statusBusy, setStatusBusy] = useState<string | null>(null)

  const load = useCallback(() => {
    setLoading(true)
    setError('')
    const params: Record<string, string | number> = { page, limit: 20 }
    if (status) params.status = status
    Promise.all([api.drivers.list(params), api.drivers.pending({ page: pendingPage, limit: 20 })])
      .then(([drivers, pending]) => {
        setResult(drivers); setPendingResult(pending)
        if (pendingPage > 1 && pendingPage > pending.meta.totalPages) setPendingPage(Math.max(1, pending.meta.totalPages))
      })
      .catch(e => setError(e.message))
      .finally(() => setLoading(false))
  }, [status, page, pendingPage])

  useEffect(() => { load() }, [load])
  useEffect(() => {
    const refresh = () => {
      load()
      if (editing) {
        void api.drivers.get(editing.id).then(({ driver }) => setEditing(driver)).catch(() => undefined)
      }
    }
    window.addEventListener('talent:updated', refresh)
    return () => window.removeEventListener('talent:updated', refresh)
  }, [load, editing])
  useRealtimeRefresh(['drivers', 'reservations'], load, { connectionState })

  async function openEdit(id: string) {
    try {
      const { driver } = await api.drivers.get(id)
      setEditing(driver)
    } catch (e) { setError((e as Error).message) }
  }

  // Deep-link from the global search bar (?open=<id>)
  useEffect(() => {
    const openId = searchParams.get('open')
    if (!openId) return
    openEdit(openId)
    setSearchParams(prev => { prev.delete('open'); return prev }, { replace: true })
  }, [searchParams, setSearchParams])

  useEffect(() => {
    const accountId = searchParams.get('complete')
    if (!accountId) return
    void api.drivers.pendingAccount(accountId).then(({ account }) => { setEditing(null); setCompleting(account) })
      .catch(e => setError(e.message))
    setSearchParams(prev => { prev.delete('complete'); return prev }, { replace: true })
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
            className="px-4 py-2 rounded-xl border border-line-control bg-white text-sm text-divoc-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2">
            <option value="">Todos los estados</option>
            {STATUSES.map(s => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
          </select>
          {result && <span className="text-xs text-content-secondary">{result.meta.total} choferes</span>}
          {user?.role === 'admin' ? <button onClick={() => window.dispatchEvent(new Event('talent:create-driver'))}
            className="ml-auto flex items-center gap-2 px-5 py-2 rounded-xl bg-gradient-to-r from-divoc-gold to-divoc-gold-2 text-divoc-navy font-semibold text-sm hover:opacity-90 transition shadow-gold">
            <Plus className="w-4 h-4" /> Dar de alta en Talento
          </button> : <p className="ml-auto text-xs text-slate-500">Solicite a Administración el alta en Talento; aquí puede completar el expediente.</p>}
        </div>

        {pendingResult && pendingResult.meta.total > 0 && <section aria-label="Expedientes pendientes" className="mb-6 rounded-2xl border border-amber-200 bg-amber-50 p-5">
          <h2 className="font-semibold text-divoc-navy">Expedientes pendientes ({pendingResult.meta.total})</h2>
          <p className="mt-1 text-sm text-slate-600">Cuentas registradas en Talento que aún no pueden operar.</p>
          <div className="mt-4 space-y-3">{pendingResult.data.map(account => <div key={account.id} className="flex flex-wrap items-center gap-3 rounded-xl bg-white p-3">
            <DriverAvatar name={account.name} photo={account.profilePhoto} />
            <div className="min-w-0 flex-1"><p className="font-semibold text-sm">{account.name}</p><p className="break-all text-xs text-slate-500">{account.email}</p>
              <p className="mt-1 text-xs text-amber-800">Expediente pendiente · Cuenta {account.active ? 'activa' : 'sin acceso'}</p></div>
            <button className="rounded-xl bg-divoc-gold px-4 py-2 text-sm font-semibold text-divoc-navy" onClick={() => { setEditing(null); setCompleting(account) }}>Completar expediente</button>
          </div>)}</div>
          <Pagination page={pendingPage} totalPages={pendingResult.meta.totalPages} onChange={setPendingPage} />
        </section>}

        <div className="bg-white rounded-2xl shadow-lux overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100">
                  {['Chofer','Teléfono','Licencia','Modalidad','Rating','Estado','Cambio rápido'].map(h => (
                    <th key={h} className="px-5 py-3.5 text-left text-xs font-semibold text-content-secondary uppercase tracking-wide whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              {loading
                ? <SkeletonRow cols={7} />
                : error
                ? <tbody><tr><td colSpan={7} className="p-8 text-center text-red-500 text-sm">{error}</td></tr></tbody>
                : !result?.data.length
                ? <EmptyState title="Sin expedientes de chofer" subtitle="Registre la cuenta en Talento y complete su expediente aquí." />
                : <tbody className="divide-y divide-slate-50">
                  {result.data.map(d => (
                    <tr key={d.id} onClick={() => openEdit(d.id)} className="hover:bg-slate-50 transition cursor-pointer">
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <DriverAvatar name={d.name} photo={d.profilePhoto} />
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
                        ) : <span className="text-slate-500 text-xs">—</span>}
                      </td>
                      <td className="px-5 py-4"><StatusBadge status={d.status} variant="driver" /></td>
                      <td className="px-5 py-4">
                        <div className="flex flex-wrap gap-1" onClick={e => e.stopPropagation()}>
                          {STATUSES.filter(s => s !== d.status && s !== 'inactive').map(s => (
                            <button key={s}
                              disabled={statusBusy === d.id}
                              onClick={e => quickStatus(d.id, s, e)}
                              className={`text-xs px-2 py-0.5 rounded-full font-medium transition hover:brightness-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-1 ${STATUS_COLORS[s]}`}>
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

        {result && (
          <Pagination page={page} totalPages={result.meta.totalPages} onChange={setPage} />
        )}
      </div>

      {(editing !== null || completing !== null) && (
        <DriverModal
          key={editing?.id ?? completing?.id}
          driver={editing}
          pending={completing}
          onClose={() => { setEditing(null); setCompleting(null) }}
          onSaved={() => { load(); window.dispatchEvent(new Event('talent:updated')) }}
        />
      )}
    </>
  )
}
