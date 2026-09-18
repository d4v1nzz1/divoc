import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react'
import { Plus, Loader2, AlertCircle, Search, Pencil, Trash2, FolderKanban, List, Layers3, X } from 'lucide-react'
import { api } from '@/lib/api'
import type { CostCenterSummary, PassengerDetail, PassengerDocumentType, PassengerSummary, Paginated } from '@/types'
import { useRealtimeRefresh } from '@divoc/realtime-client'
import { useClientConnectionState } from '@/contexts/RealtimeContext'

/** Deliberately permissive: the backend Zod schema is authoritative. This only
 * catches the malformed values the browser can reject before a round trip. */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const PHONE_PATTERN = /^\+?[\d\s()-]{10,20}$/

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/** Maps a validated form key to the DOM id of its control, so a failed submit
 * can move focus to the first field that needs attention. */
const FIELD_IDS: Record<string, string> = {
  name: 'p-name',
  phone: 'p-phone',
  email: 'p-email',
  emergencyContactPhone: 'p-emg-phone',
}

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
  costCenterId: string
  emergencyContactName: string; emergencyContactPhone: string
  notes: string
}

const emptyForm: FormData = {
  name: '', phone: '', email: '',
  position: '', department: '',
  documentType: '', documentNumber: '', nationality: '',
  costCenterId: '',
  emergencyContactName: '', emergencyContactPhone: '',
  notes: '',
}

function toFormData(p: PassengerDetail): FormData {
  return {
    name: p.name, phone: p.phone ?? '', email: p.email ?? '',
    position: p.position ?? '', department: p.department ?? '',
    documentType: p.documentType ?? '', documentNumber: p.documentNumber ?? '', nationality: p.nationality ?? '',
    costCenterId: p.costCenterId ?? '',
    emergencyContactName: p.emergencyContactName ?? '', emergencyContactPhone: p.emergencyContactPhone ?? '',
    notes: p.notes ?? '',
  }
}

const Field = ({ id, label, required, error, children }: { id: string; label: string; required?: boolean; error?: string; children: React.ReactNode }) => (
  <div>
    <label htmlFor={id} className="block text-sm font-medium text-gray-700 mb-1.5">
      {label}{required && <span className="text-divoc-navy ml-1" aria-hidden="true">*</span>}
    </label>
    {children}
    {error && (
      <p id={`${id}-error`} className="text-xs text-red-600 mt-1 flex items-start gap-1">
        <AlertCircle className="w-3 h-3 mt-0.5 shrink-0" aria-hidden="true" />{error}
      </p>
    )}
  </div>
)

/** Wires a control to its own error message so assistive tech announces it. */
const fieldAria = (id: string, error?: string, required?: boolean) => ({
  'aria-invalid': error ? true : undefined,
  'aria-describedby': error ? `${id}-error` : undefined,
  'aria-required': required || undefined,
})

/**
 * `line-control` (4.76:1) and `status-danger` (6.47:1) both clear the 3:1 that
 * SC 1.4.11 asks of a control boundary; `gray-200` (1.24:1) and `red-400`
 * (2.77:1) did not. The focus indicator is the opaque navy `focus` token
 * (17.42:1 on white) on `:focus-visible`, with an offset so the ring reads
 * against the field itself — `ring-divoc-gold/40` rendered 1.36:1 (UX-114).
 */
const inputCls = (err?: string) =>
  `w-full border rounded-xl px-4 py-2.5 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 transition
   ${err ? 'border-status-danger' : 'border-line-control'}`

function PassengerModal({
  passenger, costCenters, onClose, onSaved,
}: {
  passenger: PassengerDetail | null
  costCenters: CostCenterSummary[]
  onClose: () => void
  onSaved: () => void
}) {
  const isEdit = !!passenger
  const [form, setForm] = useState<FormData>(passenger ? toFormData(passenger) : emptyForm)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const dialogRef = useRef<HTMLDivElement>(null)
  const nameRef = useRef<HTMLInputElement>(null)

  // Move focus into the dialog on open and hand it back to whatever opened it.
  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null
    nameRef.current?.focus()
    return () => previouslyFocused?.focus?.()
  }, [])

  // Escape to dismiss + focus trap, matching the behaviour of the invoice dialog.
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') { onClose(); return }
      if (event.key !== 'Tab') return
      const root = dialogRef.current
      if (!root) return
      const focusables = [...root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)]
      if (focusables.length === 0) return
      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  function set<K extends keyof FormData>(k: K, v: FormData[K]) {
    setForm(f => ({ ...f, [k]: v }))
    setErrors(e => { const n = { ...e }; delete n[k]; return n })
  }

  function validate(): Record<string, string> {
    const errs: Record<string, string> = {}
    const name = form.name.trim()
    const phone = form.phone.trim()
    const email = form.email.trim()

    if (!name) errs.name = 'Ingrese el nombre completo del pasajero.'
    else if (name.length < 2) errs.name = 'El nombre debe tener al menos dos caracteres.'

    if (!phone) errs.phone = 'Ingrese un teléfono de contacto, por ejemplo +52 656 000 0000.'
    else if (!PHONE_PATTERN.test(phone)) errs.phone = 'Ingrese un teléfono válido a 10 dígitos, por ejemplo +52 656 000 0000.'

    if (!email) errs.email = 'Ingrese un correo electrónico, por ejemplo nombre@empresa.com.'
    else if (!EMAIL_PATTERN.test(email)) errs.email = 'Ingrese un correo válido, por ejemplo nombre@empresa.com.'

    if (form.emergencyContactPhone.trim() && !PHONE_PATTERN.test(form.emergencyContactPhone.trim())) {
      errs.emergencyContactPhone = 'Ingrese un teléfono válido a 10 dígitos, por ejemplo +52 656 000 0000.'
    }

    return errs
  }

  async function submit(event?: FormEvent) {
    event?.preventDefault()
    const errs = validate()
    if (Object.keys(errs).length > 0) {
      setErrors(errs)
      const firstInvalid = ['name', 'phone', 'email', 'emergencyContactPhone'].find(key => errs[key])
      if (firstInvalid) {
        dialogRef.current?.querySelector<HTMLElement>(`#${FIELD_IDS[firstInvalid]}`)?.focus()
      }
      return
    }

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
      costCenterId: form.costCenterId || null,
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
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 backdrop-blur-sm p-5 overflow-y-auto" onMouseDown={onClose}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="passenger-modal-title"
        className="bg-white rounded-2xl w-full max-w-2xl shadow-2xl my-10"
        onMouseDown={e => e.stopPropagation()}
      >
        <div className="px-7 py-6 border-b border-gray-100">
          <h3 id="passenger-modal-title" className="text-lg font-bold text-divoc-navy">{isEdit ? 'Editar pasajero' : 'Nuevo pasajero'}</h3>
          <p className="text-sm text-gray-500 mt-1">Los campos marcados con <span className="text-divoc-navy font-semibold">*</span> son obligatorios.</p>
        </div>

        <form onSubmit={submit} noValidate>
        <div className="px-7 py-5 space-y-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-content-secondary mb-4">Datos del pasajero</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field id="p-name" label="Nombre completo" required error={errors.name}>
                <input ref={nameRef} id="p-name" {...fieldAria('p-name', errors.name, true)} value={form.name} onChange={e => set('name', e.target.value)} className={inputCls(errors.name)} placeholder="Nombre y apellidos" />
              </Field>
              <Field id="p-phone" label="Teléfono" required error={errors.phone}>
                <input id="p-phone" type="tel" {...fieldAria('p-phone', errors.phone, true)} value={form.phone} onChange={e => set('phone', e.target.value)} className={inputCls(errors.phone)} placeholder="+52 656 000 0000" />
              </Field>
              <Field id="p-email" label="Correo" required error={errors.email}>
                <input id="p-email" type="email" {...fieldAria('p-email', errors.email, true)} value={form.email} onChange={e => set('email', e.target.value)} className={inputCls(errors.email)} placeholder="nombre@empresa.com" />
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
            <p className="text-xs font-semibold uppercase tracking-widest text-content-secondary mb-4">Identificación</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Field id="p-doctype" label="Tipo de documento">
                <select id="p-doctype" value={form.documentType} onChange={e => set('documentType', e.target.value as FormData['documentType'])} className={inputCls()}>
                  <option value="">Seleccione…</option>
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
            <p className="text-xs font-semibold uppercase tracking-widest text-content-secondary mb-4">Administración</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field id="p-cc" label="Centro de costos / código interno">
                <select id="p-cc" value={form.costCenterId} onChange={e => set('costCenterId', e.target.value)} className={inputCls()}>
                  <option value="">Sin centro de costos</option>
                  {costCenters.filter(center => center.active || center.id === form.costCenterId).map(center => (
                    <option key={center.id} value={center.id}>{center.code} · {center.name}{center.active ? '' : ' (inactivo)'}</option>
                  ))}
                </select>
              </Field>
            </div>
          </div>

          <div className="border-t border-gray-50 pt-5">
            <p className="text-xs font-semibold uppercase tracking-widest text-content-secondary mb-4">Contacto de emergencia</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field id="p-emg-name" label="Nombre del contacto">
                <input id="p-emg-name" value={form.emergencyContactName} onChange={e => set('emergencyContactName', e.target.value)} className={inputCls()} placeholder="Nombre y apellidos" />
              </Field>
              <Field id="p-emg-phone" label="Teléfono del contacto" error={errors.emergencyContactPhone}>
                <input id="p-emg-phone" type="tel" {...fieldAria('p-emg-phone', errors.emergencyContactPhone)} value={form.emergencyContactPhone} onChange={e => set('emergencyContactPhone', e.target.value)} className={inputCls(errors.emergencyContactPhone)} placeholder="+52 656 000 0000" />
              </Field>
            </div>
          </div>

          <div className="border-t border-gray-50 pt-5">
            <p className="text-xs font-semibold uppercase tracking-widest text-content-secondary mb-4">Preferencias</p>
            <Field id="p-notes" label="Notas / preferencias del pasajero">
              <textarea id="p-notes" rows={3} value={form.notes} onChange={e => set('notes', e.target.value)} className={`${inputCls()} resize-none`} placeholder="Accesibilidad, silla infantil, idioma, alergias, asiento preferido…" />
            </Field>
          </div>

          {errors.form && (
            <div role="alert" className="flex items-center gap-2 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />
              <p className="text-sm text-red-600">{errors.form}</p>
            </div>
          )}
        </div>

        <div className="px-7 py-5 border-t border-gray-100 flex justify-end gap-3">
          <button type="button" onClick={onClose} className="min-h-11 px-5 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-600 hover:bg-gray-50 transition">Cancelar</button>
          <button type="submit" disabled={busy}
            className="flex min-h-11 items-center gap-2 px-5 py-2.5 rounded-xl bg-divoc-navy text-white font-semibold text-sm hover:bg-divoc-navy-2 transition disabled:opacity-50">
            {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
            Guardar pasajero
          </button>
        </div>
        </form>
      </div>
    </div>
  )
}

const COST_CENTER_COLORS = ['#17324D', '#1D4ED8', '#047857', '#B45309', '#7C3AED', '#BE123C']

function CostCenterModal({
  costCenters, onClose, onChanged,
}: {
  costCenters: CostCenterSummary[]
  onClose: () => void
  onChanged: () => Promise<void>
}) {
  const [editing, setEditing] = useState<CostCenterSummary | null>(null)
  const [form, setForm] = useState({ code: '', name: '', description: '', color: COST_CENTER_COLORS[0] })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  function reset() {
    setEditing(null)
    setForm({ code: '', name: '', description: '', color: COST_CENTER_COLORS[0] })
    setError('')
  }

  function edit(center: CostCenterSummary) {
    setEditing(center)
    setForm({ code: center.code, name: center.name, description: center.description ?? '', color: center.color })
    setError('')
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!form.code.trim() || !form.name.trim()) {
      setError('Capture el código y el nombre del centro de costos.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const payload = {
        code: form.code.trim(), name: form.name.trim(),
        description: editing ? form.description.trim() : form.description.trim() || undefined,
        color: form.color,
      }
      if (editing) await api.updateMyCostCenter(editing.id, payload)
      else await api.createMyCostCenter(payload)
      await onChanged()
      reset()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo guardar el centro de costos.')
    } finally {
      setBusy(false)
    }
  }

  async function toggle(center: CostCenterSummary) {
    setBusy(true)
    setError('')
    try {
      await api.updateMyCostCenter(center.id, { active: !center.active })
      await onChanged()
      if (editing?.id === center.id) reset()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo cambiar el estado.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-5 backdrop-blur-sm" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="cost-center-title" className="my-8 w-full max-w-3xl rounded-2xl bg-white shadow-2xl" onMouseDown={event => event.stopPropagation()}>
        <div className="flex items-start justify-between border-b border-gray-100 px-7 py-6">
          <div>
            <h3 id="cost-center-title" className="text-lg font-bold text-divoc-navy">Centros de costos</h3>
            <p className="mt-1 text-sm text-gray-500">Organice pasajeros con códigos consistentes para filtros y reportes.</p>
          </div>
          <button type="button" aria-label="Cerrar" onClick={onClose} className="grid h-11 w-11 place-items-center rounded-xl text-gray-500 hover:bg-gray-100"><X className="h-5 w-5" /></button>
        </div>

        <div className="grid gap-6 p-7 md:grid-cols-[minmax(0,1fr)_minmax(280px,0.8fr)]">
          <div className="space-y-3">
            {costCenters.length === 0 ? <p className="rounded-xl bg-gray-50 p-5 text-sm text-gray-500">Todavía no hay centros de costos.</p> : costCenters.map(center => (
              <div key={center.id} className={`rounded-xl border p-4 ${center.active ? 'border-gray-200' : 'border-gray-100 bg-gray-50 opacity-75'}`}>
                <div className="flex items-start gap-3">
                  <span className="mt-1 h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: center.color }} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <strong className="text-sm text-divoc-navy">{center.code}</strong>
                      <span className="text-sm text-gray-700">{center.name}</span>
                      {!center.active && <span className="rounded-full bg-gray-200 px-2 py-0.5 text-xs text-gray-600">Inactivo</span>}
                    </div>
                    <p className="mt-1 text-xs text-content-secondary">{center._count.passengers} pasajero{center._count.passengers === 1 ? '' : 's'}{center.description ? ` · ${center.description}` : ''}</p>
                  </div>
                  <button type="button" onClick={() => edit(center)} className="grid h-10 w-10 place-items-center rounded-lg border border-line-control text-gray-500 hover:bg-gray-100" aria-label={`Editar ${center.code}`}><Pencil className="h-4 w-4" /></button>
                </div>
                <button type="button" disabled={busy} onClick={() => void toggle(center)} className="mt-3 text-xs font-semibold text-divoc-navy underline disabled:opacity-50">{center.active ? 'Desactivar' : 'Reactivar'}</button>
              </div>
            ))}
          </div>

          <form onSubmit={save} className="h-fit space-y-4 rounded-xl border border-gray-200 bg-gray-50/60 p-5">
            <div className="flex items-center justify-between gap-3">
              <h4 className="font-semibold text-divoc-navy">{editing ? 'Editar centro' : 'Nuevo centro'}</h4>
              {editing && <button type="button" onClick={reset} className="text-xs font-semibold text-gray-500 underline">Crear nuevo</button>}
            </div>
            <Field id="cc-code" label="Código" required>
              <input id="cc-code" value={form.code} onChange={event => setForm(current => ({ ...current, code: event.target.value.toUpperCase() }))} className={inputCls()} placeholder="CC-100" maxLength={30} />
            </Field>
            <Field id="cc-name" label="Nombre" required>
              <input id="cc-name" value={form.name} onChange={event => setForm(current => ({ ...current, name: event.target.value }))} className={inputCls()} placeholder="Dirección" maxLength={100} />
            </Field>
            <Field id="cc-description" label="Descripción">
              <textarea id="cc-description" rows={2} value={form.description} onChange={event => setForm(current => ({ ...current, description: event.target.value }))} className={`${inputCls()} resize-none`} maxLength={300} />
            </Field>
            <div>
              <p className="mb-2 text-sm font-medium text-gray-700">Color de identificación</p>
              <div className="flex flex-wrap gap-2">
                {COST_CENTER_COLORS.map(color => <button key={color} type="button" onClick={() => setForm(current => ({ ...current, color }))} aria-label={`Color ${color}`} className={`h-8 w-8 rounded-full border-2 ${form.color === color ? 'border-divoc-navy ring-2 ring-divoc-gold' : 'border-white'}`} style={{ backgroundColor: color }} />)}
              </div>
            </div>
            {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
            <button type="submit" disabled={busy} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-divoc-navy px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}{editing ? 'Guardar cambios' : 'Agregar centro'}
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}

export default function Pasajeros() {
  const connectionState = useClientConnectionState()
  const [result, setResult] = useState<Paginated<PassengerSummary> | null>(null)
  const [costCenters, setCostCenters] = useState<CostCenterSummary[]>([])
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<'all' | 'true' | 'false'>('all')
  const [costCenterFilter, setCostCenterFilter] = useState('all')
  const [view, setView] = useState<'list' | 'grouped'>('list')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [editing, setEditing] = useState<PassengerDetail | null | 'new'>(null)
  const [catalogOpen, setCatalogOpen] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    const params: Record<string, string | number> = { page: 1, limit: 100 }
    if (search) params.search = search
    if (status !== 'all') params.active = status
    if (costCenterFilter !== 'all') params.costCenterId = costCenterFilter
    try {
      const [passengers, centers] = await Promise.all([api.getMyPassengers(params), api.getMyCostCenters()])
      setResult(passengers)
      setCostCenters(centers.costCenters)
    } catch {
      setError('No se pudo cargar el directorio de pasajeros. Verifique su conexión e intente de nuevo.')
    } finally {
      setLoading(false)
    }
  }, [costCenterFilter, search, status])

  useEffect(() => { load() }, [load])
  const externalUpdate = useRealtimeRefresh(
    ['passengers'],
    load,
    { connectionState, dirty: editing !== null },
  )

  async function openEdit(id: string) {
    setActionError('')
    try {
      const { passenger } = await api.getMyPassenger(id)
      setEditing(passenger)
    } catch {
      setActionError('No se pudo abrir la ficha del pasajero. Intente de nuevo.')
    }
  }

  async function archive(p: PassengerSummary) {
    if (!confirm(`¿Archivar a ${p.name} del directorio? Podrá reactivarlo más adelante.`)) return
    setActionError('')
    try {
      await api.updateMyPassenger(p.id, { active: false })
      load()
    } catch {
      setActionError(`No se pudo archivar a ${p.name}. El pasajero sigue activo en el directorio.`)
    }
  }

  const groupedPassengers = Object.entries(
    (result?.data ?? []).reduce<Record<string, PassengerSummary[]>>((groups, passenger) => {
      const key = passenger.costCenterId ?? 'unassigned'
      ;(groups[key] ??= []).push(passenger)
      return groups
    }, {}),
  ).sort(([left], [right]) => {
    if (left === 'unassigned') return 1
    if (right === 'unassigned') return -1
    const leftCode = costCenters.find(center => center.id === left)?.code ?? left
    const rightCode = costCenters.find(center => center.id === right)?.code ?? right
    return leftCode.localeCompare(rightCode)
  })

  function passengerRow(p: PassengerSummary) {
    return (
      <tr key={p.id} className="hover:bg-gray-50/60 transition">
        <td className="px-5 py-4">
          <p className="font-medium text-divoc-navy">{p.name}</p>
          {p.email && <p className="text-xs text-content-secondary">{p.email}</p>}
        </td>
        <td className="px-5 py-4 text-gray-600">{p.phone ?? '—'}</td>
        <td className="px-5 py-4">
          <p className="text-gray-600">{p.position ?? '—'}</p>
          {p.department && <p className="text-xs text-content-secondary">{p.department}</p>}
        </td>
        <td className="px-5 py-4 text-gray-600">
          {p.costCenterRecord ? <span className="inline-flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: p.costCenterRecord.color }} />{p.costCenterRecord.code}<span className="text-xs text-content-secondary">{p.costCenterRecord.name}</span></span> : '—'}
        </td>
        <td className="px-5 py-4">
          <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium ${p.active ? 'bg-green-50 text-green-700' : 'bg-status-neutral-bg text-status-neutral'}`}>
            <span className="w-1.5 h-1.5 rounded-full bg-current" />
            {p.active ? 'Activo' : 'Inactivo'}
          </span>
        </td>
        <td className="px-5 py-4">
          <div className="flex gap-1.5 justify-end">
            <button type="button" title={`Editar a ${p.name}`} aria-label={`Editar a ${p.name}`} onClick={() => openEdit(p.id)} className="h-11 w-11 grid place-items-center rounded-lg border border-line-control text-gray-500 hover:bg-gray-100 hover:text-divoc-navy transition"><Pencil className="w-4 h-4" aria-hidden="true" /></button>
            <button type="button" title={`Archivar a ${p.name}`} aria-label={`Archivar a ${p.name}`} onClick={() => archive(p)} className="h-11 w-11 grid place-items-center rounded-lg border border-line-control text-gray-500 hover:bg-red-50 hover:text-red-600 transition"><Trash2 className="w-4 h-4" aria-hidden="true" /></button>
          </div>
        </td>
      </tr>
    )
  }

  return (
    <div className="space-y-6">
      {externalUpdate.updateAvailable && (
        <div role="status" className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <span>Hay una versión más reciente. Sus cambios sin guardar se conservarán hasta que decida recargar.</span>
          <button type="button" onClick={externalUpdate.reload} className="shrink-0 font-semibold underline">Recargar</button>
        </div>
      )}
      <div>
        <h1 className="text-2xl font-bold text-divoc-navy">Pasajeros</h1>
        <p className="text-gray-500 text-sm mt-1">Administre el directorio de pasajeros de su empresa para agilizar cada solicitud de servicio.</p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          {/* Decorative: the placeholder states the field's purpose, so this glyph
              carries no information and has no contrast minimum (1.4.11 exception). */}
          <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="text" value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Buscar por nombre, correo, teléfono o área…"
            className="w-full border border-line-control rounded-xl pl-10 pr-4 py-2.5 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 transition"
          />
        </div>
        <select value={status} onChange={e => setStatus(e.target.value as 'all' | 'true' | 'false')}
          className="border border-line-control rounded-xl px-4 py-2.5 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2">
          <option value="all">Todos los estados</option>
          <option value="true">Activos</option>
          <option value="false">Inactivos</option>
        </select>
        <select value={costCenterFilter} onChange={event => setCostCenterFilter(event.target.value)} aria-label="Filtrar por centro de costos"
          className="border border-line-control rounded-xl px-4 py-2.5 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2">
          <option value="all">Todos los centros</option>
          {costCenters.map(center => <option key={center.id} value={center.id}>{center.code} · {center.name}</option>)}
        </select>
        <div className="flex rounded-xl border border-line-control p-1" aria-label="Presentación del directorio">
          <button type="button" onClick={() => setView('list')} aria-pressed={view === 'list'} title="Vista de lista" className={`grid h-9 w-9 place-items-center rounded-lg ${view === 'list' ? 'bg-divoc-navy text-white' : 'text-gray-500 hover:bg-gray-100'}`}><List className="h-4 w-4" /></button>
          <button type="button" onClick={() => setView('grouped')} aria-pressed={view === 'grouped'} title="Agrupar por centro de costos" className={`grid h-9 w-9 place-items-center rounded-lg ${view === 'grouped' ? 'bg-divoc-navy text-white' : 'text-gray-500 hover:bg-gray-100'}`}><Layers3 className="h-4 w-4" /></button>
        </div>
        <button type="button" onClick={() => setCatalogOpen(true)} className="flex min-h-11 items-center gap-2 rounded-xl border border-line-control px-4 py-2.5 text-sm font-semibold text-divoc-navy transition hover:bg-gray-50">
          <FolderKanban className="h-4 w-4" /> Administrar centros
        </button>
        <button type="button" onClick={() => setEditing('new')}
          className="ml-auto flex min-h-11 items-center gap-2 px-5 py-2.5 rounded-xl bg-divoc-navy text-white font-semibold text-sm hover:bg-divoc-navy-2 transition">
          <Plus className="w-4 h-4" /> Agregar pasajero
        </button>
      </div>

      {actionError && (
        <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
          <p className="text-sm text-red-600">{actionError}</p>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50/60">
                {['Pasajero', 'Teléfono', 'Puesto · Área', 'Centro de costos', 'Estado', 'Acciones'].map(h => (
                  <th key={h} className="px-5 py-3.5 text-left text-xs font-semibold text-content-secondary uppercase tracking-wide whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {loading ? (
                <tr><td colSpan={6} className="p-10 text-center text-gray-500 text-sm" aria-live="polite" aria-busy="true"><Loader2 className="w-5 h-5 animate-spin inline-block" /><span className="sr-only">Cargando el directorio de pasajeros…</span></td></tr>
              ) : error ? (
                <tr><td colSpan={6} className="p-10 text-center text-sm" role="alert">
                  <p className="text-red-600">{error}</p>
                  <button type="button" onClick={load} className="mt-3 inline-flex min-h-11 items-center rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-divoc-navy transition hover:bg-gray-50">Reintentar</button>
                </td></tr>
              ) : !result?.data.length ? (
                <tr><td colSpan={6} className="p-10 text-center text-gray-500 text-sm">Sin resultados. Agregue un pasajero nuevo.</td></tr>
              ) : view === 'list' ? result.data.map(passengerRow) : groupedPassengers.flatMap(([centerId, passengers]) => {
                const center = costCenters.find(item => item.id === centerId)
                return [
                  <tr key={`group-${centerId}`} className="border-y border-gray-100 bg-slate-50">
                    <td colSpan={6} className="px-5 py-3">
                      <div className="flex items-center gap-2 font-semibold text-divoc-navy">
                        <span className="h-3 w-3 rounded-full" style={{ backgroundColor: center?.color ?? '#94A3B8' }} />
                        {center ? `${center.code} · ${center.name}` : 'Sin centro de costos'}
                        <span className="rounded-full bg-white px-2 py-0.5 text-xs text-content-secondary">{passengers.length}</span>
                      </div>
                    </td>
                  </tr>,
                  ...passengers.map(passengerRow),
                ]
              })}
            </tbody>
          </table>
        </div>
      </div>
      {result && <p className="text-xs text-content-secondary">{result.meta.total} pasajero{result.meta.total !== 1 ? 's' : ''}</p>}

      {editing !== null && (
        <PassengerModal
          passenger={editing === 'new' ? null : editing}
          costCenters={costCenters}
          onClose={() => setEditing(null)}
          onSaved={load}
        />
      )}
      {catalogOpen && <CostCenterModal costCenters={costCenters} onClose={() => setCatalogOpen(false)} onChanged={load} />}
    </div>
  )
}
