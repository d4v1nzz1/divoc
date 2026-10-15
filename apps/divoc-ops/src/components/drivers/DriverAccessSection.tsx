import { useEffect, useId, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { AlertCircle, KeyRound, Link2, Loader2, ShieldCheck, UserPlus } from 'lucide-react'
import { createInternalUserSchema, updateInternalUserSchema } from '@divoc/shared-types'
import { api } from '@/lib/api'
import type { DriverDetail, InternalUser } from '@/types'

interface AccessForm {
  email: string
  password: string
  active: boolean
  accountId: string
}

const EMPTY_ACCOUNTS: InternalUser[] = []
const inputClass = 'w-full rounded-xl border border-line-control px-3 py-2 text-sm text-divoc-ink placeholder-content-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2'
const labelClass = 'mb-1 block text-xs font-medium text-slate-500'

export default function DriverAccessSection({ driver }: { driver: DriverDetail | null }) {
  const fieldId = useId()
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState('')
  const [success, setSuccess] = useState('')
  const [action, setAction] = useState<'create' | 'link'>('create')
  const [form, setForm] = useState<AccessForm>({
    email: driver?.email ?? '',
    password: '',
    active: true,
    accountId: '',
  })
  const accountsQuery = useQuery({
    queryKey: ['internal-users', 'driver-access'],
    queryFn: () => api.internalUsers.list({ role: 'driver', limit: 100 }),
    enabled: Boolean(driver),
  })
  const accounts = accountsQuery.data?.data ?? EMPTY_ACCOUNTS
  const linkedAccount = driver ? (accounts.find((account) => account.driverId === driver.id) ?? null) : null
  const unlinkedAccounts = accounts.filter((account) => account.role === 'driver' && !account.driverId)

  useEffect(() => {
    if (!driver || !accountsQuery.data) return
    const linked = accountsQuery.data.data.find((account) => account.driverId === driver.id)
    setForm((current) => ({
      ...current,
      email: linked?.email ?? driver.email ?? '',
      active: linked?.active ?? true,
      password: '',
    }))
    if (!linked && accountsQuery.data.data.some((account) => account.role === 'driver' && !account.driverId)) {
      setAction('link')
    }
  }, [accountsQuery.data, driver])

  function setField<K extends keyof AccessForm>(key: K, value: AccessForm[K]) {
    setForm((current) => ({ ...current, [key]: value }))
    setActionError('')
    setSuccess('')
  }

  async function save() {
    if (!driver) return
    setActionError('')
    setSuccess('')

    if (!linkedAccount && action === 'link') {
      const account = unlinkedAccounts.find((candidate) => candidate.id === form.accountId)
      if (!account) {
        setActionError('Seleccione la cuenta de conductor que desea vincular.')
        return
      }
      const parsed = updateInternalUserSchema.safeParse({
        name: driver.name,
        email: account.email,
        role: 'driver',
        driverId: driver.id,
      })
      if (!parsed.success) {
        setActionError(parsed.error.issues[0]?.message ?? 'Los datos de acceso no son válidos.')
        return
      }
      setBusy(true)
      try {
        await api.internalUsers.update(account.id, parsed.data)
        setSuccess('Cuenta vinculada correctamente.')
        await accountsQuery.refetch()
      } catch (cause) {
        setActionError(cause instanceof Error ? cause.message : 'No se pudo vincular la cuenta')
      } finally {
        setBusy(false)
      }
      return
    }

    const payload = linkedAccount
      ? {
          email: form.email,
          active: form.active,
          ...(form.password ? { password: form.password } : {}),
        }
      : {
          name: driver.name,
          email: form.email,
          role: 'driver' as const,
          driverId: driver.id,
          password: form.password,
        }
    const parsed = linkedAccount ? updateInternalUserSchema.safeParse(payload) : createInternalUserSchema.safeParse(payload)
    if (!parsed.success) {
      setActionError(parsed.error.issues[0]?.message ?? 'Los datos de acceso no son válidos.')
      return
    }

    setBusy(true)
    try {
      if (linkedAccount) {
        await api.internalUsers.update(linkedAccount.id, parsed.data)
        setSuccess('Acceso actualizado correctamente.')
      } else {
        await api.internalUsers.create(parsed.data)
        setSuccess('Acceso creado correctamente.')
      }
      await accountsQuery.refetch()
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'No se pudo guardar el acceso')
    } finally {
      setBusy(false)
    }
  }

  const queryError = accountsQuery.error instanceof Error ? accountsQuery.error.message : ''

  return (
    <section className="mt-5 border-t border-slate-200 pt-5" aria-labelledby={`${fieldId}-title`}>
      <div className="mb-4 flex items-start gap-3">
        <span className="rounded-xl bg-divoc-sand p-2 text-divoc-navy">
          <KeyRound className="h-4 w-4" />
        </span>
        <div>
          <h3 id={`${fieldId}-title`} className="text-sm font-semibold text-divoc-navy">
            Acceso al sistema
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">Las credenciales se administran aquí; el nombre siempre proviene de este expediente.</p>
        </div>
      </div>

      {!driver ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-xs text-slate-600">Guarde primero el expediente para habilitar la cuenta de acceso del conductor.</div>
      ) : accountsQuery.isLoading ? (
        <div className="flex items-center gap-2 py-4 text-sm text-slate-500" role="status">
          <Loader2 className="h-4 w-4 animate-spin" /> Consultando acceso…
        </div>
      ) : (
        <>
          {(actionError || queryError) && (
            <div className="mb-3 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700" role="alert">
              <AlertCircle className="h-4 w-4 shrink-0" /> {actionError || queryError}
            </div>
          )}
          {success && (
            <div className="mb-3 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700" role="status">
              <ShieldCheck className="h-4 w-4 shrink-0" /> {success}
            </div>
          )}

          {linkedAccount ? (
            <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <p className="flex items-center gap-2 text-xs font-semibold text-divoc-navy">
                    <ShieldCheck className="h-4 w-4 text-emerald-600" /> Cuenta vinculada
                  </p>
                  <p className="text-ops-caption text-slate-500">Último acceso: {linkedAccount.lastLogin ? new Date(linkedAccount.lastLogin).toLocaleString('es-MX') : 'Nunca'}</p>
                </div>
                <label className={labelClass} htmlFor={`${fieldId}-email`}>
                  Correo de acceso
                </label>
                <input id={`${fieldId}-email`} type="email" className={inputClass} value={form.email} onChange={(event) => setField('email', event.target.value)} />
              </div>
              <div>
                <label className={labelClass} htmlFor={`${fieldId}-password`}>
                  Nueva contraseña (opcional)
                </label>
                <input id={`${fieldId}-password`} type="password" autoComplete="new-password" className={inputClass} value={form.password} onChange={(event) => setField('password', event.target.value)} placeholder="Mínimo 10 caracteres" />
              </div>
              <label className="flex items-center gap-2 self-end pb-2 text-sm text-slate-700">
                <input type="checkbox" checked={form.active} onChange={(event) => setField('active', event.target.checked)} className="h-4 w-4 rounded border-slate-300 text-divoc-navy focus:ring-divoc-navy" />
                Acceso activo
              </label>
              <div className="flex justify-end sm:col-span-2">
                <button type="button" onClick={() => void save()} disabled={busy} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-divoc-navy px-4 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-50">
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />} Guardar acceso
                </button>
              </div>
            </div>
          ) : driver.status === 'inactive' ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">Reactive el expediente antes de crear o vincular una cuenta de acceso.</div>
          ) : (
            <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4">
              <p className="text-xs font-semibold text-amber-900">Este expediente todavía no tiene cuenta de acceso.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setAction('create')
                    setActionError('')
                    setSuccess('')
                  }}
                  className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold ${action === 'create' ? 'bg-divoc-navy text-white' : 'border border-slate-300 bg-white text-slate-600'}`}
                >
                  <UserPlus className="h-4 w-4" /> Crear cuenta
                </button>
                {unlinkedAccounts.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setAction('link')
                      setActionError('')
                      setSuccess('')
                    }}
                    className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold ${action === 'link' ? 'bg-divoc-navy text-white' : 'border border-slate-300 bg-white text-slate-600'}`}
                  >
                    <Link2 className="h-4 w-4" /> Vincular existente
                  </button>
                )}
              </div>

              {action === 'link' && unlinkedAccounts.length > 0 ? (
                <div className="mt-4">
                  <label className={labelClass} htmlFor={`${fieldId}-unlinked-account`}>
                    Cuenta de conductor sin expediente
                  </label>
                  <select id={`${fieldId}-unlinked-account`} className={inputClass} value={form.accountId} onChange={(event) => setField('accountId', event.target.value)}>
                    <option value="">Seleccione una cuenta</option>
                    {unlinkedAccounts.map((account) => (
                      <option key={account.id} value={account.id}>
                        {account.name} · {account.email}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className={labelClass} htmlFor={`${fieldId}-new-email`}>
                      Correo de acceso
                    </label>
                    <input id={`${fieldId}-new-email`} type="email" className={inputClass} value={form.email} onChange={(event) => setField('email', event.target.value)} placeholder="chofer@drivers.cdivoc.mx" />
                  </div>
                  <div>
                    <label className={labelClass} htmlFor={`${fieldId}-new-password`}>
                      Contraseña temporal
                    </label>
                    <input id={`${fieldId}-new-password`} type="password" autoComplete="new-password" className={inputClass} value={form.password} onChange={(event) => setField('password', event.target.value)} placeholder="Mínimo 10 caracteres" />
                  </div>
                </div>
              )}
              <div className="mt-4 flex justify-end">
                <button type="button" onClick={() => void save()} disabled={busy} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-divoc-navy px-4 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-50">
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                  {action === 'link' && unlinkedAccounts.length > 0 ? 'Vincular cuenta' : 'Crear acceso'}
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  )
}
