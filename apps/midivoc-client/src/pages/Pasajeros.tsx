import { useCallback, useEffect, useState } from 'react'
import { Plus, Loader2, AlertCircle, Search, Pencil, Trash2 } from 'lucide-react'
import { api } from '@/lib/api'
import type { PassengerDetail, PassengerDocumentType, PassengerSummary, Paginated } from '@/types'

const DOCUMENT_TYPE_LABELS: Record<PassengerDocumentType, string> = {
  ine: 'INE',
  passport: 'Pasaporte',
  drivers_license: 'Licencia de conducir',
  visa: 'Visa',
  other: 'Otro',
}

type FormData = {
  name: string; phone: string; email: string
  position: string; department: string
  documentType: '' | PassengerDocumentType; documentNumber: string; nationality: string
  costCenter: string
  emergencyContactName: string; emergencyContactPhone: string
  notes: string
}

const emptyForm: FormData = {
  name: '', phone: '', email: '',
  position: '', department: '',
  documentType: '', documentNumber: '', nationality: '',
  costCenter: '',
  emergencyContactName: '', emergencyContactPhone: '',
  notes: '',
}

function toFormData(p: PassengerDetail): FormData {
  return {
    name: p.name, phone: p.phone ?? '', email: p.email ?? '',
    position: p.position ?? '', department: p.department ?? '',
    documentType: p.documentType ?? '', documentNumber: p.documentNumber ?? '', nationality: p.nationality ?? '',
    costCenter: p.costCenter ?? '',
    emergencyContactName: p.emergencyContactName ?? '', emergencyContactPhone: p.emergencyContactPhone ?? '',
    notes: p.notes ?? '',
  }
}

const Field = ({ id, label, required, error, children }: { id: string; label: string; required?: boolean; error?: string; children: React.ReactNode }) => (
  <div>
    <label htmlFor={id} className="block text-sm font-medium text-gray-700 mb-1.5">
      {label}{required && <span className="text-divoc-gold ml-1">*</span>}
    </label>
    {children}
    {error && <p className="text-xs text-red-500 mt-1 flex items-center gap-1"><AlertCircle className="w-3 h-3" />{error}</p>}
  </div>
)

const inputCls = (err?: string) =>
  `w-full border rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-divoc-gold/40 focus:border-divoc-gold transition
   ${err ? 'border-red-300' : 'border-gray-200'}`

function PassengerModal({
  passenger, onClose, onSaved,
}: {
  passenger: PassengerDetail | null
  onClose: () => void
  onSaved: () => void
}) {
  const isEdit = !!passenger
  const [form, setForm] = useState<FormData>(passenger ? toFormData(passenger) : emptyForm)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)

  function set<K extends keyof FormData>(k: K, v: FormData[K]) {
    setForm(f => ({ ...f, [k]: v }))
    setErrors(e => { const n = { ...e }; delete n[k]; return n })
  }

  async function submit() {
    const errs: Record<string, string> = {}
    if (!form.name.trim()) errs.name = 'Requerido'
    if (!form.phone.trim()) errs.phone = 'Requerido'
    if (!form.email.trim()) errs.email = 'Requerido'
    if (Object.keys(errs).length > 0) { setErrors(errs); return }

    setBusy(true)
    const payload = {
      name: form.name.trim(),
      phone: form.phone.trim(),
      email: form.email.trim(),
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
        await api.updateMyPassenger(passenger.id, payload)
      } else {
        await api.createMyPassenger(payload)
      }
      onSaved(); onClose()
    } catch (e) {
      setErrors({ form: e instanceof Error ? e.message : 'Error al guardar' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 backdrop-blur-sm p-5 overflow-y-auto" onClick={onClose}>
      <div className="bg-white rounded-2xl w-full max-w-2xl shadow-2xl my-10" onClick={e => e.stopPropagation()}>
        <div className="px-7 py-6 border-b border-gray-100">
          <h3 className="text-lg font-bold text-divoc-navy">{isEdit ? 'Editar pasajero' : 'Nuevo pasajero'}</h3>
          <p className="text-sm text-gray-500 mt-1">Los campos marcados con <span className="text-divoc-gold">*</span> son obligatorios.</p>
        </div>

        <div className="px-7 py-5 space-y-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-gray-400 mb-4">Datos del pasajero</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field id="p-name" label="Nombre completo" required error={errors.name}>
                <input id="p-name" value={form.name} onChange={e => set('name', e.target.value)} className={inputCls(errors.name)} placeholder="Nombre y apellidos" />
              </Field>
              <Field id="p-phone" label="Teléfono" required error={errors.phone}>
                <input id="p-phone" type="tel" value={form.phone} onChange={e => set('phone', e.target.value)} className={inputCls(errors.phone)} placeholder="+52 656 000 0000" />
              </Field>
              <Field id="p-email" label="Correo" required error={errors.email}>
                <input id="p-email" type="email" value={form.email} onChange={e => set('email', e.target.value)} className={inputCls(errors.email)} placeholder="nombre@empresa.com" />
              </Field>
              <Field id="p-position" label="Puesto / cargo">
                <input id="p-position" value={form.position} onChange={e => set('position', e.target.value)} className={inputCls()} placeholder="Ej. Gerente de operaciones" />
              </Field>
              <Field id="p-department" label="Departamento / área">
                <input id="p-department" value={form.department} onChange={e => set('department', e.target.value)} className={inputCls()} placeholder="Ej. Logística" />
              </Field>
            </div>
          </div>

          <div className="border-t border-gray-50 pt-5">
            <p className="text-xs font-semibold uppercase tracking-widest text-gray-400 mb-4">Identificación</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Field id="p-doctype" label="Tipo de documento">
                <select id="p-doctype" value={form.documentType} onChange={e => set('documentType', e.target.value as FormData['documentType'])} className={inputCls()}>
                  <option value="">Seleccioná…</option>
                  {Object.entries(DOCUMENT_TYPE_LABELS).map(([value, docLabel]) => (
                    <option key={value} value={value}>{docLabel}</option>
                  ))}
                </select>
              </Field>
              <Field id="p-docnum" label="Número de documento">
                <input id="p-docnum" value={form.documentNumber} onChange={e => set('documentNumber', e.target.value)} className={inputCls()} placeholder="Número de identificación" />
              </Field>
              <Field id="p-nationality" label="Nacionalidad">
                <input id="p-nationality" value={form.nationality} onChange={e => set('nationality', e.target.value)} className={inputCls()} placeholder="Ej. Mexicana" />
              </Field>
            </div>
          </div>

          <div className="border-t border-gray-50 pt-5">
            <p className="text-xs font-semibold uppercase tracking-widest text-gray-400 mb-4">Administración</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field id="p-cc" label="Centro de costos / código interno">
                <input id="p-cc" value={form.costCenter} onChange={e => set('costCenter', e.target.value)} className={inputCls()} placeholder="Ej. CC-1042" />
              </Field>
            </div>
          </div>

          <div className="border-t border-gray-50 pt-5">
            <p className="text-xs font-semibold uppercase tracking-widest text-gray-400 mb-4">Contacto de emergencia</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field id="p-emg-name" label="Nombre del contacto">
                <input id="p-emg-name" value={form.emergencyContactName} onChange={e => set('emergencyContactName', e.target.value)} className={inputCls()} placeholder="Nombre y apellidos" />
              </Field>
              <Field id="p-emg-phone" label="Teléfono del contacto">
                <input id="p-emg-phone" type="tel" value={form.emergencyContactPhone} onChange={e => set('emergencyContactPhone', e.target.value)} className={inputCls()} placeholder="+52 656 000 0000" />
              </Field>
            </div>
          </div>

          <div className="border-t border-gray-50 pt-5">
            <p className="text-xs font-semibold uppercase tracking-widest text-gray-400 mb-4">Preferencias</p>
            <Field id="p-notes" label="Notas / preferencias del pasajero">
              <textarea id="p-notes" rows={3} value={form.notes} onChange={e => set('notes', e.target.value)} className={`${inputCls()} resize-none`} placeholder="Accesibilidad, silla infantil, idioma, alergias, asiento preferido…" />
            </Field>
          </div>

          {errors.form && (
            <div className="flex items-center gap-2 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
              <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
              <p className="text-sm text-red-600">{errors.form}</p>
            </div>
          )}
        </div>

        <div className="px-7 py-5 border-t border-gray-100 flex justify-end gap-3">
          <button onClick={onClose} className="px-5 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-600 hover:bg-gray-50 transition">Cancelar</button>
          <button onClick={submit} disabled={busy}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-divoc-navy text-white font-semibold text-sm hover:bg-divoc-navy-2 transition disabled:opacity-50">
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}
            Guardar pasajero
          </button>
        </div>
      </div>
    </div>
  )
}

export default function Pasajeros() {
  const [result, setResult] = useState<Paginated<PassengerSummary> | null>(null)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<'all' | 'true' | 'false'>('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState<PassengerDetail | null | 'new'>(null)

  const load = useCallback(() => {
    setLoading(true)
    const params: Record<string, string | number> = { page: 1, limit: 100 }
    if (search) params.search = search
    if (status !== 'all') params.active = status
    api.getMyPassengers(params)
      .then(setResult)
      .catch(e => setError(e instanceof Error ? e.message : 'Error al cargar'))
      .finally(() => setLoading(false))
  }, [search, status])

  useEffect(() => { load() }, [load])

  async function openEdit(id: string) {
    try {
      const { passenger } = await api.getMyPassenger(id)
      setEditing(passenger)
    } catch { /* ignore */ }
  }

  async function archive(p: PassengerSummary) {
    if (!confirm(`¿Archivar a ${p.name} del directorio?`)) return
    await api.updateMyPassenger(p.id, { active: false })
    load()
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-divoc-navy">Pasajeros</h1>
        <p className="text-gray-500 text-sm mt-1">Administre el directorio de pasajeros de su empresa para agilizar cada solicitud de servicio.</p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text" value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Buscar por nombre, correo, teléfono o área…"
            className="w-full border border-gray-200 rounded-xl pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-divoc-gold/40 focus:border-divoc-gold transition"
          />
        </div>
        <select value={status} onChange={e => setStatus(e.target.value as 'all' | 'true' | 'false')}
          className="border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-divoc-gold/40">
          <option value="all">Todos los estados</option>
          <option value="true">Activos</option>
          <option value="false">Inactivos</option>
        </select>
        <button onClick={() => setEditing('new')}
          className="ml-auto flex items-center gap-2 px-5 py-2.5 rounded-xl bg-divoc-navy text-white font-semibold text-sm hover:bg-divoc-navy-2 transition">
          <Plus className="w-4 h-4" /> Agregar pasajero
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50/60">
                {['Pasajero', 'Teléfono', 'Puesto · Área', 'Centro de costos', 'Estado', 'Acciones'].map(h => (
                  <th key={h} className="px-5 py-3.5 text-left text-xs font-semibold text-gray-400 uppercase tracking-wide whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {loading ? (
                <tr><td colSpan={6} className="p-10 text-center text-gray-400 text-sm"><Loader2 className="w-5 h-5 animate-spin inline-block" /></td></tr>
              ) : error ? (
                <tr><td colSpan={6} className="p-10 text-center text-red-500 text-sm">{error}</td></tr>
              ) : !result?.data.length ? (
                <tr><td colSpan={6} className="p-10 text-center text-gray-400 text-sm">Sin resultados. Agregue un pasajero nuevo.</td></tr>
              ) : result.data.map(p => (
                <tr key={p.id} className="hover:bg-gray-50/60 transition">
                  <td className="px-5 py-4">
                    <p className="font-medium text-divoc-navy">{p.name}</p>
                    {p.email && <p className="text-xs text-gray-400">{p.email}</p>}
                  </td>
                  <td className="px-5 py-4 text-gray-600">{p.phone ?? '—'}</td>
                  <td className="px-5 py-4">
                    <p className="text-gray-600">{p.position ?? '—'}</p>
                    {p.department && <p className="text-xs text-gray-400">{p.department}</p>}
                  </td>
                  <td className="px-5 py-4 text-gray-600">{p.costCenter ?? '—'}</td>
                  <td className="px-5 py-4">
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium ${p.active ? 'bg-green-50 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                      <span className="w-1.5 h-1.5 rounded-full bg-current" />
                      {p.active ? 'Activo' : 'Inactivo'}
                    </span>
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex gap-1.5 justify-end">
                      <button title="Editar" onClick={() => openEdit(p.id)}
                        className="w-8 h-8 grid place-items-center rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-100 hover:text-divoc-navy transition">
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button title="Archivar" onClick={() => archive(p)}
                        className="w-8 h-8 grid place-items-center rounded-lg border border-gray-200 text-gray-500 hover:bg-red-50 hover:text-red-600 transition">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {result && <p className="text-xs text-gray-400">{result.meta.total} pasajero{result.meta.total !== 1 ? 's' : ''}</p>}

      {editing !== null && (
        <PassengerModal
          passenger={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={load}
        />
      )}
    </div>
  )
}
