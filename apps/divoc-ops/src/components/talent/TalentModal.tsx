import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type MouseEvent } from 'react'
import { useRealtimeRefresh } from '@divoc/realtime-client'
import { useOpsConnectionState } from '@/contexts/RealtimeContext'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import {
  CheckCircle2,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserRoundCog,
  UsersRound,
  X,
} from 'lucide-react'
import {
  createInternalUserSchema,
  updateInternalUserSchema,
  type InternalUserRole,
} from '@divoc/shared-types'
import { api } from '@/lib/api'
import type { DriverSummary, InternalUser } from '@/types'
import ProfilePhotoInput from './ProfilePhotoInput'
import DriverAvatar from '@/components/drivers/DriverAvatar'

type Props = {
  open: boolean
  currentUserId: string
  onClose: () => void
  initialRole?: InternalUserRole
}

type FormState = {
  name: string
  email: string
  role: InternalUserRole
  driverId: string
  password: string
  active: boolean
  profilePhoto: string | null
}

const EMPTY_FORM: FormState = {
  name: '',
  email: '',
  role: 'ops',
  driverId: '',
  password: '',
  active: true,
  profilePhoto: null,
}

const ROLE_LABELS: Record<InternalUserRole, string> = {
  admin: 'Administración',
  ops: 'Operaciones',
  coordinador: 'Coordinador',
  driver: 'Conductor',
}

const fieldClass = 'mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-divoc-ink outline-none transition focus:border-divoc-navy focus:ring-2 focus:ring-divoc-navy/20'

function dateLabel(value: string | null): string {
  if (!value) return 'Nunca'
  return new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}

export default function TalentModal({ open, currentUserId, onClose, initialRole = 'ops' }: Props) {
  const navigate = useNavigate()
  const connectionState = useOpsConnectionState()
  const [users, setUsers] = useState<InternalUser[]>([])
  const [drivers, setDrivers] = useState<DriverSummary[]>([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [photoBusy, setPhotoBusy] = useState(false)
  const [photoDirty, setPhotoDirty] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState<'all' | InternalUserRole>('all')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<FormState>({ ...EMPTY_FORM, role: initialRole })
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [deletingUser, setDeletingUser] = useState<InternalUser | null>(null)
  const [confirmationEmail, setConfirmationEmail] = useState('')
  const [deleteError, setDeleteError] = useState('')
  const loadGeneration = useRef(0)

  const loadData = useCallback(async () => {
    if (!open) return
    const generation = ++loadGeneration.current
    setLoading(true)
    setError('')
    try {
      const [userResult, driverResult] = await Promise.all([
        api.internalUsers.list({ limit: 100 }),
        api.drivers.list({ limit: 100 }),
      ])
      const allUsers = [...userResult.data]
      const allDrivers = [...driverResult.data]
      // Include all pages when determining which legacy files are unlinked.
      for (let page = 2; page <= userResult.meta.totalPages; page++) {
        const next = await api.internalUsers.list({ limit: 100, page })
        allUsers.push(...next.data)
      }
      for (let page = 2; page <= driverResult.meta.totalPages; page++) {
        const next = await api.drivers.list({ limit: 100, page })
        allDrivers.push(...next.data)
      }
      if (generation !== loadGeneration.current) return
      setUsers(allUsers)
      setDrivers(allDrivers)
    } catch (err) {
      if (generation === loadGeneration.current) setError(err instanceof Error ? err.message : 'No se pudo cargar Talento')
    } finally {
      if (generation === loadGeneration.current) setLoading(false)
    }
  }, [open])

  useRealtimeRefresh(['drivers'], loadData, { connectionState })

  useEffect(() => {
    if (!open) return
    void loadData()
    return () => { loadGeneration.current++ }
  }, [open, loadData])

  useEffect(() => {
    if (open) { setEditingId(null); setForm({ ...EMPTY_FORM, role: initialRole }); setFieldErrors({}); setPhotoDirty(false); setError(''); setSuccess('') }
  }, [open, initialRole])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || saving) return
      if (deletingUser) setDeletingUser(null)
      else onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose, deletingUser, saving])

  const filteredUsers = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('es-MX')
    return users.filter(user => {
      if (roleFilter !== 'all' && user.role !== roleFilter) return false
      if (!term) return true
      return [user.name, user.email, user.driver?.name ?? '']
        .some(value => value.toLocaleLowerCase('es-MX').includes(term))
    })
  }, [users, search, roleFilter])

  const availableDrivers = useMemo(() => {
    const assigned = new Set(users.filter(user => user.id !== editingId).map(user => user.driverId).filter(Boolean))
    return drivers.filter(driver => (driver.status !== 'inactive' || driver.id === form.driverId) && !assigned.has(driver.id))
  }, [drivers, users, editingId, form.driverId])

  const editingUser = users.find(user => user.id === editingId) ?? null

  function startCreate() {
    if (saving || photoBusy) return
    setPhotoDirty(false)
    setEditingId(null)
    setForm({ ...EMPTY_FORM, role: initialRole })
    setFieldErrors({})
    setError('')
    setSuccess('')
  }

  function startEdit(user: InternalUser) {
    if (saving || photoBusy) return
    setPhotoDirty(false)
    setEditingId(user.id)
    setForm({
      name: user.name,
      email: user.email,
      role: user.role,
      driverId: user.driverId ?? '',
      password: '',
      active: user.active,
      profilePhoto: user.profilePhoto,
    })
    setFieldErrors({})
    setError('')
    setSuccess('')
  }

  function setField<K extends keyof FormState>(field: K, value: FormState[K]) {
    setForm(current => ({
      ...current,
      [field]: value,
      ...(field === 'role' && value !== 'driver' ? { driverId: '' } : {}),
    }))
    setFieldErrors(current => ({ ...current, [field]: '' }))
  }

  function selectDriver(driverId: string) {
    setPhotoDirty(false)
    const driver = drivers.find(candidate => candidate.id === driverId)
    setForm(current => ({
      ...current,
      driverId,
      profilePhoto: driverId === editingUser?.driverId ? editingUser.profilePhoto : current.profilePhoto ?? driver?.profilePhoto ?? null,
      ...(driver && !current.name ? { name: driver.name } : {}),
    }))
    setFieldErrors(current => ({ ...current, driverId: '', name: '' }))
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (saving || photoBusy) return
    setError('')
    setSuccess('')

    const payload = {
      name: form.name,
      email: form.email,
      ...(!editingId || form.role !== editingUser?.role ? { role: form.role } : {}),
      ...(!editingId || (form.role === 'driver' ? form.driverId || null : null) !== editingUser?.driverId
        ? { driverId: form.role === 'driver' ? form.driverId || null : null }
        : {}),
      ...(!editingId || photoDirty ? { profilePhoto: form.profilePhoto } : {}),
      ...(editingId ? { active: form.active } : { password: form.password }),
      ...(editingId && form.password ? { password: form.password } : {}),
    }
    const parsed = editingId
      ? updateInternalUserSchema.safeParse(payload)
      : createInternalUserSchema.safeParse(payload)
    if (!parsed.success) {
      const errors = parsed.error.flatten().fieldErrors
      setFieldErrors(Object.fromEntries(
        Object.entries(errors).map(([field, messages]) => [field, messages?.[0] ?? 'Dato inválido']),
      ))
      return
    }

    setSaving(true)
    try {
      if (editingId) {
        const { user } = await api.internalUsers.update(editingId, parsed.data)
        setForm(current => ({ ...current, profilePhoto: user.profilePhoto }))
        setSuccess('Cuenta actualizada. Si cambió el acceso, deberá iniciar sesión nuevamente.')
      } else {
        const { user } = await api.internalUsers.create(parsed.data)
        setSuccess(user.role === 'driver' && !user.driverId ? 'Cuenta creada. Complete el expediente en Choferes para habilitar la operación.' : 'Cuenta creada correctamente.')
        setForm({ ...EMPTY_FORM, role: initialRole })
      }
      setPhotoDirty(false)
      window.dispatchEvent(new Event('talent:updated'))
      await loadData()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la cuenta')
    } finally {
      setSaving(false)
    }
  }

  async function toggleActive(user: InternalUser) {
    if (saving || photoBusy) return
    setError('')
    setSuccess('')
    setSaving(true)
    try {
      await api.internalUsers.update(user.id, { active: !user.active })
      setSuccess(user.active ? 'Cuenta desactivada y renovación de sesiones revocada.' : 'Cuenta reactivada.')
      if (editingId === user.id) setForm(current => ({ ...current, active: !user.active }))
      await loadData()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cambiar el acceso')
    } finally {
      setSaving(false)
    }
  }

  async function confirmDelete(event: FormEvent) {
    event.preventDefault()
    if (!deletingUser || saving || photoBusy) return
    setSaving(true)
    setDeleteError('')
    try {
      await api.internalUsers.delete(deletingUser.id, confirmationEmail.trim())
      setUsers(current => current.filter(user => user.id !== deletingUser.id))
      if (editingId === deletingUser.id) {
        setEditingId(null)
        setForm(EMPTY_FORM)
        setPhotoDirty(false)
        setFieldErrors({})
      }
      setDeletingUser(null)
      setError('')
      setSuccess(`Cuenta ${deletingUser.email} eliminada. Su historial operativo se conserva.`)
      window.dispatchEvent(new Event('talent:updated'))
      await loadData()
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'No se pudo eliminar la cuenta')
    } finally {
      setSaving(false)
    }
  }

  function backdropClick(event: MouseEvent<HTMLDivElement>) {
    if (event.target === event.currentTarget && !saving && !deletingUser) onClose()
  }

  if (!open) return null

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-divoc-navy/55 p-3 backdrop-blur-sm sm:p-6"
      onMouseDown={backdropClick}
    >
      <section
        ref={element => { if (element) element.inert = Boolean(deletingUser) }}
        role="dialog"
        aria-modal={!deletingUser}
        aria-hidden={deletingUser ? true : undefined}
        aria-labelledby="talent-title"
        className="flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-slate-50 shadow-2xl"
      >
        <header className="flex items-start gap-4 border-b border-slate-200 bg-white px-5 py-4 sm:px-6">
          <span className="rounded-xl bg-divoc-sand p-2.5 text-divoc-navy">
            <UsersRound className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="talent-title" className="font-display text-xl font-bold text-divoc-navy">Talento</h2>
            <p className="mt-0.5 text-sm text-slate-500">Asigne cuentas y gestione la rotación del personal administrativo, operativo y conductor.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Cerrar Talento"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-divoc-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-divoc-navy"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:grid lg:grid-cols-[1.35fr_0.9fr] lg:overflow-hidden">
          <div className="shrink-0 border-b border-slate-200 p-5 lg:min-h-0 lg:overflow-y-auto lg:border-b-0 lg:border-r sm:p-6">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row">
              <label className="relative flex-1">
                <span className="sr-only">Buscar personal</span>
                <Search className="absolute left-3 top-3.5 h-4 w-4 text-slate-600" />
                <input
                  value={search}
                  onChange={event => setSearch(event.target.value)}
                  placeholder="Buscar por nombre o correo"
                  className="min-h-11 w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-divoc-navy focus:ring-2 focus:ring-divoc-navy/20"
                />
              </label>
              <select
                aria-label="Filtrar por rol"
                value={roleFilter}
                onChange={event => setRoleFilter(event.target.value as typeof roleFilter)}
                className="min-h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm outline-none focus:border-divoc-navy focus:ring-2 focus:ring-divoc-navy/20"
              >
                <option value="all">Todos los roles</option>
                <option value="admin">Administración</option>
                <option value="ops">Operaciones</option>
                <option value="coordinador">Coordinador</option>
                <option value="driver">Conductores</option>
              </select>
              <button
                type="button"
                onClick={startCreate}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-divoc-gold px-4 text-sm font-semibold text-divoc-navy transition hover:opacity-90"
              >
                <Plus className="h-4 w-4" /> Nueva cuenta
              </button>
            </div>

            {loading && users.length === 0 ? (
              <div className="flex min-h-56 items-center justify-center gap-2 text-sm text-slate-500" role="status">
                <Loader2 className="h-5 w-5 animate-spin" /> Cargando personal…
              </div>
            ) : filteredUsers.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
                <UserRoundCog className="mx-auto h-8 w-8 text-slate-600" />
                <p className="mt-3 text-sm font-semibold text-divoc-navy">No hay cuentas que coincidan</p>
                <p className="mt-1 text-xs text-slate-500">Cambie los filtros o registre una nueva cuenta.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {filteredUsers.map(user => (
                  <article key={user.id} className={`rounded-2xl border bg-white p-4 transition ${editingId === user.id ? 'border-divoc-gold shadow-sm' : 'border-slate-200'}`}>
                    <div className="flex flex-wrap items-start gap-3">
                      <DriverAvatar name={user.name} photo={user.profilePhoto} />
                      <span className={`mt-0.5 h-2.5 w-2.5 rounded-full ${user.active ? 'bg-emerald-500' : 'bg-slate-300'}`} aria-hidden="true" />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="truncate text-sm font-semibold text-divoc-navy">{user.name}</h3>
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-ops-caption font-semibold text-slate-600">{ROLE_LABELS[user.role]}</span>
                          {!user.active && <span className="rounded-full bg-red-50 px-2 py-0.5 text-ops-caption font-semibold text-red-700">Sin acceso</span>}
                        </div>
                        <p className="mt-1 truncate text-xs text-slate-500">{user.email}</p>
                        {user.driver && <p className="mt-1 text-xs text-slate-500">Expediente: {user.driver.name} · Lic. {user.driver.license}</p>}
                        {user.role === 'driver' && !user.driverId && <div className="mt-2 flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-800">Expediente pendiente</span>
                          <button type="button" disabled={saving || photoBusy} onClick={() => { onClose(); navigate(`/choferes?complete=${user.id}`) }}
                            className="text-xs font-semibold text-divoc-navy underline underline-offset-2">Completar expediente</button>
                        </div>}
                        <p className="mt-1 text-ops-caption text-slate-600">Último acceso: {dateLabel(user.lastLogin)}</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1">
                        <button
                          type="button"
                          onClick={() => startEdit(user)}
                          className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-divoc-navy"
                          aria-label={`Editar cuenta de ${user.driver?.name ?? user.name}`}
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => { setDeletingUser(user); setConfirmationEmail(''); setDeleteError('') }}
                          disabled={user.id === currentUserId || saving || photoBusy}
                          className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
                          aria-label={`Eliminar cuenta de ${user.driver?.name ?? user.name}`}
                          title={user.id === currentUserId ? 'No puede eliminar su propia cuenta' : 'Eliminar cuenta permanentemente'}
                        >
                          <Trash2 className="h-4 w-4" /> Eliminar
                        </button>
                        <button
                          type="button"
                          onClick={() => void toggleActive(user)}
                          disabled={user.id === currentUserId || saving || photoBusy}
                          className={`min-h-9 rounded-lg px-3 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${user.active ? 'border border-red-200 text-red-700 hover:bg-red-50' : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'}`}
                          title={user.id === currentUserId ? 'No puede desactivar su propia cuenta' : undefined}
                        >
                          {user.active ? 'Desactivar' : 'Reactivar'}
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>

          <aside className="min-w-0 shrink-0 bg-white p-5 lg:overflow-y-auto sm:p-6">
            <div className="mb-5">
              <p className="text-xs font-bold uppercase tracking-widest text-divoc-gold">{editingId ? 'Asignación vigente' : 'Alta de acceso'}</p>
              <h3 className="mt-1 font-display text-lg font-bold text-divoc-navy">{editingId ? 'Editar cuenta' : 'Nueva cuenta'}</h3>
              <p className="mt-1 text-xs text-slate-500">{editingId ? 'Puede reasignar el rol, renovar la contraseña o retirar el acceso.' : 'La contraseña temporal debe entregarse por un canal seguro.'}</p>
            </div>

            {(error || success) && (
              <div role={error ? 'alert' : 'status'} className={`mb-4 rounded-xl border px-3 py-2.5 text-sm ${error ? 'border-red-200 bg-red-50 text-red-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>
                {error || <span className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4" />{success}</span>}
              </div>
            )}

            <form onSubmit={submit} noValidate className="space-y-4">
              <ProfilePhotoInput
                value={form.profilePhoto}
                onChange={photo => { setField('profilePhoto', photo); setPhotoDirty(true) }}
                onBusyChange={setPhotoBusy}
                disabled={saving}
              />
              {fieldErrors.profilePhoto && <p role="alert" className="text-xs text-red-600">{fieldErrors.profilePhoto}</p>}
              <fieldset disabled={saving || photoBusy} className="min-w-0 space-y-4">
              <label className="block text-xs font-semibold text-slate-600">
                Nombre completo
                <input
                  value={form.name}
                  onChange={event => setField('name', event.target.value)}
                  className={fieldClass}
                  autoComplete="name"
                />
                {fieldErrors.name && <span className="mt-1 block text-xs text-red-600">{fieldErrors.name}</span>}
              </label>
              <label className="block text-xs font-semibold text-slate-600">
                Correo de acceso
                <input type="email" value={form.email} onChange={event => setField('email', event.target.value)} className={fieldClass} autoComplete="email" />
                {fieldErrors.email && <span className="mt-1 block text-xs text-red-600">{fieldErrors.email}</span>}
              </label>
              <label className="block text-xs font-semibold text-slate-600">
                Rol
                <select value={form.role} onChange={event => setField('role', event.target.value as InternalUserRole)} className={fieldClass}>
                  <option value="admin">Administración</option>
                  <option value="ops">Operaciones</option>
                  <option value="coordinador">Coordinador</option>
                  <option value="driver">Conductor</option>
                </select>
                {fieldErrors.role && <span className="mt-1 block text-xs text-red-600">{fieldErrors.role}</span>}
                {form.role === 'driver' && <span className="mt-1 block text-ops-caption font-normal text-slate-500">Cree primero su cuenta. Después complete el expediente en Choferes.</span>}
              </label>
              {form.role === 'driver' && (
                <details open={form.driverId ? true : undefined} className="rounded-xl border border-slate-200 p-3">
                <summary className="cursor-pointer text-xs font-semibold text-slate-600">Vincular expediente existente (opcional)</summary>
                <label className="mt-2 block text-xs font-semibold text-slate-600">
                  Expediente de chofer
                  <select value={form.driverId} onChange={event => selectDriver(event.target.value)} className={fieldClass}>
                    <option value="">Sin expediente · completar después</option>
                    {availableDrivers.map(driver => <option key={driver.id} value={driver.id}>{driver.name} · {driver.license}</option>)}
                  </select>
                  <span className="mt-1 block text-ops-caption font-normal text-slate-500">Seleccione solo el expediente de esta persona. Su nombre y correo se administrarán desde Talento.</span>
                  {availableDrivers.length === 0 && !form.driverId && (
                    <span className="mt-2 block rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-normal text-amber-800">
                      No hay expedientes disponibles. Puede guardar la cuenta y completar el expediente después.
                    </span>
                  )}
                  {fieldErrors.driverId && <span className="mt-1 block text-xs text-red-600">{fieldErrors.driverId}</span>}
                </label>
                </details>
              )}
              <label className="block text-xs font-semibold text-slate-600">
                {editingId ? 'Nueva contraseña (opcional)' : 'Contraseña temporal'}
                <input
                  type="password"
                  value={form.password}
                  onChange={event => setField('password', event.target.value)}
                  className={fieldClass}
                  autoComplete="new-password"
                  placeholder={editingId ? 'Dejar en blanco para conservarla' : 'Mínimo 10 caracteres'}
                />
                {fieldErrors.password && <span className="mt-1 block text-xs text-red-600">{fieldErrors.password}</span>}
              </label>
              {editingId && (
                <label className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.active}
                    disabled={editingId === currentUserId}
                    onChange={event => setField('active', event.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-divoc-navy focus:ring-divoc-navy"
                  />
                  <span><strong className="block text-divoc-navy">Acceso activo</strong><span className="text-xs text-slate-500">Al desactivar se revocará la renovación de sus sesiones.</span></span>
                </label>
              )}
              <div className="flex gap-2 pt-2">
                {editingId && (
                  <button type="button" onClick={startCreate} className="min-h-11 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-600 hover:bg-slate-50">Cancelar</button>
                )}
                <button
                  type="submit"
                  disabled={saving || photoBusy}
                  className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-divoc-navy px-4 text-sm font-semibold text-white transition hover:bg-divoc-navy-3 disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  {editingId ? 'Guardar cambios' : 'Crear cuenta'}
                </button>
              </div>
              </fieldset>
            </form>
          </aside>
        </div>
      </section>
      {deletingUser && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-divoc-navy/60 p-4"
          onKeyDown={event => {
            if (event.key !== 'Tab') return
            const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('input:not(:disabled), button:not(:disabled)'))
            const first = controls[0], last = controls[controls.length - 1]
            if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
            else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
          }}
        >
          <form onSubmit={confirmDelete} role="alertdialog" aria-modal="true" aria-labelledby="delete-account-title" aria-describedby="delete-account-description"
            className="max-h-full w-full max-w-md overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <h3 id="delete-account-title" className="text-lg font-bold text-divoc-navy">Eliminar cuenta permanentemente</h3>
            <p className="mt-3 text-sm font-semibold text-divoc-navy">{deletingUser.driver?.name ?? deletingUser.name} · {ROLE_LABELS[deletingUser.role]}</p>
            <p className="mt-1 break-all text-sm text-slate-600">{deletingUser.email}</p>
            <p id="delete-account-description" className="mt-3 text-sm text-slate-600">Esta acción no se puede deshacer. Se eliminará el acceso y se cerrarán sus sesiones. Los viajes, documentos y el expediente de chofer se conservan. Si hay documentos que requieren su autoría, deberá desactivar la cuenta.</p>
            <label className="mt-4 block text-sm font-semibold text-slate-700">
              Escriba el correo de la cuenta para confirmar
              <input autoFocus type="email" value={confirmationEmail} disabled={saving} autoComplete="off"
                onChange={event => setConfirmationEmail(event.target.value)} className={fieldClass} />
            </label>
            {deleteError && <p role="alert" className="mt-3 text-sm text-red-700">{deleteError}</p>}
            <div className="mt-5 flex flex-wrap gap-2">
              <button type="button" disabled={saving} onClick={() => setDeletingUser(null)} className="min-h-11 flex-1 rounded-xl border border-slate-300 px-4 text-sm font-semibold">Cancelar</button>
              <button type="submit" disabled={saving || confirmationEmail.trim().toLowerCase() !== deletingUser.email.toLowerCase()}
                className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-red-700 px-4 text-sm font-semibold text-white disabled:opacity-40">
                {saving && <Loader2 className="h-4 w-4 animate-spin" />} Eliminar definitivamente
              </button>
            </div>
          </form>
        </div>
      )}
    </div>,
    document.body,
  )
}
