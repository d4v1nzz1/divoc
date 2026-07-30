import { useEffect, useState, useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Plus, Loader2, AlertCircle, Star } from 'lucide-react'
import TopBar from '@/components/layout/TopBar'
import ExportButtons from '@/components/ui/ExportButtons'
import Spinner from '@/components/ui/Spinner'
import SkeletonRow from '@/components/ui/SkeletonRow'
import EmptyState from '@/components/ui/EmptyState'
import Modal from '@/components/ui/Modal'
import StatusBadge from '@/components/ui/StatusBadge'
import { api } from '@/lib/api'
import { fmt } from '@/lib/format'
import type { PassengerSummary, PassengerDetail, PassengerTrip, ClientSummary, Paginated } from '@/types'

type FormData = {
  name: string; phone: string; email: string; clientId: string; frequent: boolean; active: boolean
  position: string; department: string
  documentType: string; documentNumber: string; nationality: string
  costCenter: string
  emergencyContactName: string; emergencyContactPhone: string
  notes: string
}

const emptyForm: FormData = {
  name: '', phone: '', email: '', clientId: '', frequent: false, active: true,
  position: '', department: '',
  documentType: '', documentNumber: '', nationality: '',
  costCenter: '',
  emergencyContactName: '', emergencyContactPhone: '',
  notes: '',
}

const DOCUMENT_TYPE_LABELS: Record<string, string> = {
  ine: 'INE',
  passport: 'Pasaporte',
  drivers_license: 'Licencia de conducir',
  visa: 'Visa',
  other: 'Otro',
}

// ---------- Passenger Modal (form + trip history tabs) ----------

function PassengerModal({
  passenger, onClose, onSaved,
}: {
  passenger: PassengerDetail | null
  onClose: () => void
  onSaved: () => void
}) {
  const isEdit = !!passenger
  const [tab, setTab] = useState<'info' | 'history'>('info')
  const [clients, setClients] = useState<ClientSummary[]>([])
  const [form, setForm] = useState<FormData>(passenger ? {
    name: passenger.name,
    phone: passenger.phone ?? '',
    email: passenger.email ?? '',
    clientId: passenger.clientId ?? '',
    frequent: passenger.frequent,
    active: passenger.active,
    position: passenger.position ?? '',
    department: passenger.department ?? '',
    documentType: passenger.documentType ?? '',
    documentNumber: passenger.documentNumber ?? '',
    nationality: passenger.nationality ?? '',
    costCenter: passenger.costCenter ?? '',
    emergencyContactName: passenger.emergencyContactName ?? '',
    emergencyContactPhone: passenger.emergencyContactPhone ?? '',
    notes: passenger.notes ?? '',
  } : emptyForm)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [trips, setTrips] = useState<PassengerTrip[] | null>(null)
  const [tripsLoading, setTripsLoading] = useState(false)

  function set<K extends keyof FormData>(k: K, v: FormData[K]) { setForm(f => ({ ...f, [k]: v })) }

  useEffect(() => {
    api.clients.list({ active: 'true', limit: 100 }).then(r => setClients(r.data)).catch(() => {})
  }, [])

  useEffect(() => {
    if (tab === 'history' && passenger && !trips) {
      setTripsLoading(true)
      api.passengers.trips(passenger.id)
        .then(r => setTrips(r.trips))
        .catch(() => {})
        .finally(() => setTripsLoading(false))
    }
  }, [tab, passenger, trips])

  async function submit() {
    if (!form.name.trim()) {
      setError('El nombre es requerido.')
      return
    }
    setBusy(true); setError('')
    const payload = {
      name: form.name.trim(),
      phone: form.phone.trim() || undefined,
      email: form.email.trim() || undefined,
      clientId: form.clientId || undefined,
      frequent: form.frequent,
      active: form.active,
      position: form.position.trim() || undefined,
      department: form.department.trim() || undefined,
      documentType: form.documentType || undefined,
      documentNumber: form.documentNumber.trim() || undefined,
      nationality: form.nationality.trim() || undefined,
      costCenter: form.costCenter.trim() || undefined,
      emergencyContactName: form.emergencyContactName.trim() || undefined,
      emergencyContactPhone: form.emergencyContactPhone.trim() || undefined,
      notes: form.notes.trim() || undefined,
    }
    try {
      if (isEdit && passenger) {
        await api.passengers.update(passenger.id, payload)
      } else {
        await api.passengers.create(payload)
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

  const totalSpent = trips?.reduce((sum, t) => sum + (t.service ? parseFloat(t.service.total) : 0), 0) ?? 0

  return (
    <Modal title={isEdit ? passenger!.name : 'Nuevo pasajero'} onClose={onClose} size="xl">
      {isEdit && (
        <div className="flex border-b border-slate-100 mb-6 -mt-2">
          {(['info', 'history'] as const).map(t => (
            <button key={t} onClick={() => setTab(t)}
              className={`px-5 py-2.5 text-sm font-medium border-b-2 transition -mb-px ${tab === t ? 'border-divoc-gold text-divoc-ink' : 'border-transparent text-slate-400 hover:text-divoc-ink'}`}>
              {t === 'info' ? 'Información' : 'Historial de viajes'}
            </button>
          ))}
        </div>
      )}

      {error && (
        <div className="mb-4 flex items-center gap-2 bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-red-600 text-sm">
          <AlertCircle className="w-4 h-4 shrink-0" /> {error}
        </div>
      )}

      {tab === 'info' && (
        <div className="grid grid-cols-2 gap-4">
          <div className="col-span-2">
            <label className={label} htmlFor="passenger-name">Nombre completo *</label>
            <input id="passenger-name" className={input} value={form.name} onChange={e => set('name', e.target.value)} placeholder="Nombre del pasajero" />
          </div>
          <div>
            <label className={label} htmlFor="passenger-phone">Teléfono</label>
            <input id="passenger-phone" className={input} value={form.phone} onChange={e => set('phone', e.target.value)} placeholder="(656) 000 0000" />
          </div>
          <div>
            <label className={label} htmlFor="passenger-email">Correo</label>
            <input id="passenger-email" type="email" className={input} value={form.email} onChange={e => set('email', e.target.value)} placeholder="correo@empresa.com" />
          </div>
          <div>
            <label className={label} htmlFor="passenger-client">Cliente / empresa</label>
            <select id="passenger-client" className={input} value={form.clientId} onChange={e => set('clientId', e.target.value)}>
              <option value="">— Sin relacionar —</option>
              {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className={label} htmlFor="passenger-position">Puesto / cargo</label>
            <input id="passenger-position" className={input} value={form.position} onChange={e => set('position', e.target.value)} placeholder="Ej. Gerente de operaciones" />
          </div>
          <div>
            <label className={label} htmlFor="passenger-department">Departamento / área</label>
            <input id="passenger-department" className={input} value={form.department} onChange={e => set('department', e.target.value)} placeholder="Ej. Logística" />
          </div>
          <div className="flex items-end gap-5 pb-2">
            <label className="flex items-center gap-2 text-sm text-slate-600">
              <input type="checkbox" checked={form.frequent} onChange={e => set('frequent', e.target.checked)} />
              Pasajero frecuente
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-600">
              <input type="checkbox" checked={form.active} onChange={e => set('active', e.target.checked)} />
              Activo
            </label>
          </div>

          <div className="col-span-2 border-t border-slate-100 pt-4 mt-1">
            <p className="text-xs font-semibold uppercase tracking-widest text-slate-400 mb-3">Identificación</p>
          </div>
          <div>
            <label className={label} htmlFor="passenger-doctype">Tipo de documento</label>
            <select id="passenger-doctype" className={input} value={form.documentType} onChange={e => set('documentType', e.target.value)}>
              <option value="">— Sin especificar —</option>
              {Object.entries(DOCUMENT_TYPE_LABELS).map(([value, docLabel]) => (
                <option key={value} value={value}>{docLabel}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={label} htmlFor="passenger-docnum">Número de documento</label>
            <input id="passenger-docnum" className={input} value={form.documentNumber} onChange={e => set('documentNumber', e.target.value)} placeholder="Número de identificación" />
          </div>
          <div>
            <label className={label} htmlFor="passenger-nationality">Nacionalidad</label>
            <input id="passenger-nationality" className={input} value={form.nationality} onChange={e => set('nationality', e.target.value)} placeholder="Ej. Mexicana" />
          </div>

          <div className="col-span-2 border-t border-slate-100 pt-4 mt-1">
            <p className="text-xs font-semibold uppercase tracking-widest text-slate-400 mb-3">Administración y emergencia</p>
          </div>
          <div>
            <label className={label} htmlFor="passenger-cc">Centro de costos / código interno</label>
            <input id="passenger-cc" className={input} value={form.costCenter} onChange={e => set('costCenter', e.target.value)} placeholder="Ej. CC-1042" />
          </div>
          <div>
            <label className={label} htmlFor="passenger-emg-name">Contacto de emergencia</label>
            <input id="passenger-emg-name" className={input} value={form.emergencyContactName} onChange={e => set('emergencyContactName', e.target.value)} placeholder="Nombre y apellidos" />
          </div>
          <div>
            <label className={label} htmlFor="passenger-emg-phone">Teléfono de emergencia</label>
            <input id="passenger-emg-phone" className={input} value={form.emergencyContactPhone} onChange={e => set('emergencyContactPhone', e.target.value)} placeholder="+52 656 000 0000" />
          </div>
          <div className="col-span-2">
            <label className={label} htmlFor="passenger-notes">Notas / preferencias</label>
            <textarea id="passenger-notes" rows={2} className={`${input} resize-none`} value={form.notes} onChange={e => set('notes', e.target.value)} placeholder="Accesibilidad, silla infantil, idioma, alergias…" />
          </div>
          <div className="col-span-2 flex justify-end gap-3 pt-4 mt-2 border-t border-slate-100">
            <button onClick={onClose} className="px-5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-600 hover:border-slate-300 transition">Cancelar</button>
            <button onClick={submit} disabled={busy}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-divoc-gold to-divoc-gold-2 text-divoc-navy font-semibold text-sm hover:opacity-90 transition disabled:opacity-50">
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              {isEdit ? 'Guardar cambios' : 'Crear pasajero'}
            </button>
          </div>
        </div>
      )}

      {tab === 'history' && (
        <div>
          {tripsLoading ? <Spinner className="py-12" />
          : !trips?.length ? <p className="text-sm text-slate-400 text-center py-8">Sin viajes registrados</p>
          : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-slate-50 rounded-xl p-4">
                  <p className="text-xs text-slate-400 font-medium mb-1">Viajes realizados</p>
                  <p className="text-lg font-bold font-display text-divoc-ink">{trips.length}</p>
                </div>
                <div className="bg-slate-50 rounded-xl p-4">
                  <p className="text-xs text-slate-400 font-medium mb-1">Inversión total</p>
                  <p className="text-lg font-bold font-display text-divoc-ink">{fmt.currency(totalSpent)}</p>
                </div>
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-50">
                {trips.map(t => (
                  <div key={t.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-mono text-slate-400">{t.folio}</p>
                      <p className="text-sm text-divoc-ink truncate">{t.pickup} → {t.dropoff}</p>
                      <p className="text-xs text-slate-400">{fmt.datetime(t.scheduledAt)}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <StatusBadge status={t.status} />
                      {t.service && <p className="text-xs text-slate-500 mt-1">{fmt.currency(parseFloat(t.service.total))}</p>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  )
}

// ---------- Page ----------

export default function Pasajeros() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [result, setResult] = useState<Paginated<PassengerSummary> | null>(null)
  const [search, setSearch] = useState('')
  const [frequent, setFrequent] = useState<'true' | 'false' | ''>('')
  const [active, setActive] = useState<'true' | 'false' | ''>('')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState<PassengerDetail | null | 'new'>(null)

  const load = useCallback(() => {
    setLoading(true)
    const params: Record<string, string | number> = { page, limit: 20 }
    if (search) params.search = search
    if (frequent) params.frequent = frequent
    if (active) params.active = active
    api.passengers.list(params)
      .then(setResult)
      .catch(e => setError(e.message))
      .finally(() => setLoading(false))
  }, [search, frequent, active, page])

  useEffect(() => { load() }, [load])

  async function openEdit(id: string) {
    try {
      const { passenger } = await api.passengers.get(id)
      setEditing(passenger)
    } catch { /* ignore */ }
  }

  // Deep-link from the global search bar (?open=<id>)
  useEffect(() => {
    const openId = searchParams.get('open')
    if (!openId) return
    openEdit(openId)
    setSearchParams(prev => { prev.delete('open'); return prev }, { replace: true })
  }, [searchParams, setSearchParams])

  return (
    <>
      <TopBar title="Pasajeros" subtitle="Pasajeros frecuentes y únicos">
        <ExportButtons reportKey="passengers" compact />
      </TopBar>
      <div className="p-8">
        <div className="flex flex-wrap items-center gap-3 mb-6">
          <input type="search" placeholder="Buscar por nombre, teléfono o correo…" aria-label="Buscar pasajeros"
            value={search} onChange={e => { setSearch(e.target.value); setPage(1) }}
            className="px-4 py-2 rounded-xl border border-black/10 bg-white text-sm text-divoc-ink placeholder-slate-300 focus:outline-none focus:ring-2 focus:ring-divoc-gold/40 w-72" />
          <select value={frequent} onChange={e => { setFrequent(e.target.value as '' | 'true' | 'false'); setPage(1) }}
            className="px-4 py-2 rounded-xl border border-black/10 bg-white text-sm text-divoc-ink focus:outline-none focus:ring-2 focus:ring-divoc-gold/40">
            <option value="">Todos</option>
            <option value="true">Frecuentes</option>
            <option value="false">Únicos</option>
          </select>
          <select value={active} onChange={e => { setActive(e.target.value as '' | 'true' | 'false'); setPage(1) }}
            className="px-4 py-2 rounded-xl border border-black/10 bg-white text-sm text-divoc-ink focus:outline-none focus:ring-2 focus:ring-divoc-gold/40">
            <option value="">Todos los estados</option>
            <option value="true">Activos</option>
            <option value="false">Inactivos</option>
          </select>
          {result && <span className="text-xs text-slate-400">{result.meta.total} pasajeros</span>}
          <button onClick={() => setEditing('new')}
            className="ml-auto flex items-center gap-2 px-5 py-2 rounded-xl bg-gradient-to-r from-divoc-gold to-divoc-gold-2 text-divoc-navy font-semibold text-sm hover:opacity-90 transition shadow-gold">
            <Plus className="w-4 h-4" /> Nuevo pasajero
          </button>
        </div>

        <div className="bg-white rounded-2xl shadow-lux overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100">
                  {['Pasajero','Teléfono / Correo','Puesto · Área','Cliente','Tipo','Estado'].map(h => (
                    <th key={h} className="px-5 py-3.5 text-left text-xs font-semibold text-slate-400 uppercase tracking-wide whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              {loading
                ? <SkeletonRow cols={6} />
                : error
                ? <tbody><tr><td colSpan={6} className="p-8 text-center text-red-500 text-sm">{error}</td></tr></tbody>
                : !result?.data.length
                ? <EmptyState title="Sin pasajeros registrados" subtitle="Agrega el primer pasajero con el botón superior." />
                : <tbody className="divide-y divide-slate-50">
                    {result.data.map(p => (
                      <tr key={p.id} onClick={() => openEdit(p.id)} className="hover:bg-slate-50 transition cursor-pointer">
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-1.5">
                            <p className="font-medium text-divoc-ink">{p.name}</p>
                            {p.frequent && <Star className="w-3.5 h-3.5 text-divoc-gold fill-divoc-gold" />}
                          </div>
                        </td>
                        <td className="px-5 py-4">
                          <p className="text-divoc-ink">{p.phone ?? '—'}</p>
                          {p.email && <p className="text-xs text-slate-400">{p.email}</p>}
                        </td>
                        <td className="px-5 py-4">
                          <p className="text-divoc-ink">{p.position ?? '—'}</p>
                          {p.department && <p className="text-xs text-slate-400">{p.department}</p>}
                        </td>
                        <td className="px-5 py-4 text-slate-600">{p.client?.name ?? '—'}</td>
                        <td className="px-5 py-4">
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${p.frequent ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-500'}`}>
                            {p.frequent ? 'Frecuente' : 'Único'}
                          </span>
                        </td>
                        <td className="px-5 py-4">
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${p.active ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-500'}`}>
                            {p.active ? 'Activo' : 'Inactivo'}
                          </span>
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
        <PassengerModal
          passenger={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={load}
        />
      )}
    </>
  )
}
