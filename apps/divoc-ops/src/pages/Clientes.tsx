import { useEffect, useState, useCallback, useId } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Plus, Loader2, AlertCircle, TrendingDown, FileText, Calendar, Check, Pencil } from 'lucide-react'
import TopBar from '@/components/layout/TopBar'
import ExportButtons from '@/components/ui/ExportButtons'
import Spinner from '@/components/ui/Spinner'
import SkeletonRow from '@/components/ui/SkeletonRow'
import EmptyState from '@/components/ui/EmptyState'
import Modal from '@/components/ui/Modal'
import Pagination from '@/components/ui/Pagination'
import { useAuth } from '@/contexts/AuthContext'
import { api } from '@/lib/api'
import { fmt } from '@/lib/format'
import type {
  ClientSummary, ClientDetail, ClientStatement, Paginated,
  RateGroupDetail, RateVehicleClass, RateServiceType,
} from '@/types'
import { useRealtimeRefresh } from '@divoc/realtime-client'
import { useOpsConnectionState } from '@/contexts/RealtimeContext'
import type { QuoteTermsTemplateView, StandardTariffPreviewCell } from '@divoc/shared-types'

const VEHICLE_CLASS_LABELS: Record<RateVehicleClass, string> = {
  sedan: 'Sedan',
  suv: 'SUV',
  suv_blindada: 'SUV Blindada',
  van_s: 'Van (S)',
  van_m: 'Van (M)',
  van_l: 'Van (L)',
}

const SERVICE_TYPE_LABELS: Record<RateServiceType, string> = {
  local_cd_juarez: 'Local Cd. Juárez',
  local_el_paso: 'Local El Paso, TX',
  cruce_regular: 'Cruce fronterizo regular',
  cruce_express: 'Cruce fronterizo Sentry/Global Entry',
  waiting_hour: 'Tiempo de espera / hora',
  disposicion_8h: 'Disposición 8 hrs',
  disposicion_12h: 'Disposición 12 hrs',
  disposicion_waiting_hour: 'Disposición / espera x hora',
}

type FormData = {
  rfc: string; name: string; commercialName: string; address: string;
  phone: string; email: string; contactName: string; contactRole: string;
  creditDays: string; creditLimit: string; paymentTerms: string; tipAllowed: boolean; active: string;
  vatRate: 'reduced_8' | 'standard_16'; contractType: 'without_service' | 'service_included';
  apContactName: string; apContactPhone: string; apContactEmail: string;
  apContactRole: string; apContactArea: string; apNotes: string;
  invoiceRecipient: string; invoiceAuthorizer: string; invoicePayer: string;
  receptionDays: string;
}

const emptyForm: FormData = {
  rfc: '', name: '', commercialName: '', address: '',
  phone: '', email: '', contactName: '', contactRole: '',
  creditDays: '0', creditLimit: '', paymentTerms: '', tipAllowed: true, active: 'true',
  vatRate: 'standard_16', contractType: 'without_service',
  apContactName: '', apContactPhone: '', apContactEmail: '',
  apContactRole: '', apContactArea: '', apNotes: '',
  invoiceRecipient: '', invoiceAuthorizer: '', invoicePayer: '',
  receptionDays: '',
}

// ---------- Client Modal (form + statement tabs) ----------

function ClientModal({
  client, onClose, onSaved,
}: {
  client: ClientDetail | null
  onClose: () => void
  onSaved: () => void
}) {
  const fieldId = useId()
  const { user } = useAuth()
  const isEdit = !!client
  const canEditTariffs = user?.role === 'admin'
  const [tab, setTab] = useState<'info' | 'billing' | 'tariff' | 'statement'>('info')
  const [form, setForm] = useState<FormData>(client ? {
    rfc: client.rfc,
    name: client.name,
    commercialName: client.commercialName ?? '',
    address: client.address ?? '',
    phone: client.phone ?? '',
    email: client.email ?? '',
    contactName: client.contactName ?? '',
    contactRole: client.contactRole ?? '',
    creditDays: String(client.creditDays),
    creditLimit: client.creditLimit ? parseFloat(client.creditLimit).toString() : '',
    paymentTerms: client.paymentTerms ?? '',
    tipAllowed: client.tipAllowed,
    vatRate: client.vatRate,
    contractType: client.contractType,
    active: String(client.active),
    apContactName: client.apContactName ?? '',
    apContactPhone: client.apContactPhone ?? '',
    apContactEmail: client.apContactEmail ?? '',
    apContactRole: client.apContactRole ?? '',
    apContactArea: client.apContactArea ?? '',
    apNotes: client.apNotes ?? '',
    invoiceRecipient: client.invoiceRecipient ?? '',
    invoiceAuthorizer: client.invoiceAuthorizer ?? '',
    invoicePayer: client.invoicePayer ?? '',
    receptionDays: client.receptionDays !== null ? String(client.receptionDays) : '',
  } : emptyForm)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [statement, setStatement] = useState<ClientStatement | null>(null)
  const [stmtLoading, setStmtLoading] = useState(false)

  function set(k: keyof FormData, v: string) { setForm(f => ({ ...f, [k]: v })) }

  useEffect(() => {
    if (tab === 'statement' && client && !statement) {
      setStmtLoading(true)
      api.clients.statement(client.id)
        .then(setStatement)
        .catch(() => {})
        .finally(() => setStmtLoading(false))
    }
  }, [tab, client, statement])

  async function submit() {
    if (!form.rfc || !form.name) {
      setError('RFC y nombre son requeridos.')
      return
    }
    setBusy(true); setError('')
    const payload = {
      rfc: form.rfc.trim().toUpperCase(),
      name: form.name.trim(),
      commercialName: form.commercialName.trim() || undefined,
      address: form.address.trim() || undefined,
      phone: form.phone.trim() || undefined,
      email: form.email.trim() || undefined,
      contactName: form.contactName.trim() || undefined,
      contactRole: form.contactRole.trim() || undefined,
      creditDays: parseInt(form.creditDays) || 0,
      creditLimit: form.creditLimit ? parseFloat(form.creditLimit) : undefined,
      paymentTerms: form.paymentTerms.trim() || undefined,
      tipAllowed: form.tipAllowed,
      vatRate: form.vatRate,
      contractType: form.contractType,
      apContactName: form.apContactName.trim() || undefined,
      apContactPhone: form.apContactPhone.trim() || undefined,
      apContactEmail: form.apContactEmail.trim() || undefined,
      apContactRole: form.apContactRole.trim() || undefined,
      apContactArea: form.apContactArea.trim() || undefined,
      apNotes: form.apNotes.trim() || undefined,
      invoiceRecipient: form.invoiceRecipient.trim() || undefined,
      invoiceAuthorizer: form.invoiceAuthorizer.trim() || undefined,
      invoicePayer: form.invoicePayer.trim() || undefined,
      receptionDays: form.receptionDays ? parseInt(form.receptionDays) : undefined,
      ...(isEdit ? { active: form.active === 'true' } : {}),
    }
    try {
      if (isEdit && client) {
        await api.clients.update(client.id, payload)
      } else {
        await api.clients.create(payload)
      }
      onSaved(); onClose()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const input = 'w-full text-sm border border-line-control rounded-xl px-3 py-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 text-divoc-ink placeholder-content-secondary'
  const label = 'block text-xs font-medium text-slate-500 mb-1'

  return (
    <Modal title={isEdit ? client!.name : 'Nuevo cliente'} onClose={onClose} size="xl">
      {isEdit && (
        <div className="flex border-b border-slate-100 mb-6 -mt-2">
          {(['info', 'billing', 'tariff', 'statement'] as const).map(t => (
            <button key={t} onClick={() => setTab(t)}
              className={`px-5 py-2.5 text-sm font-medium border-b-2 transition -mb-px ${tab === t ? 'border-divoc-gold text-divoc-ink' : 'border-transparent text-content-secondary hover:text-divoc-ink'}`}>
              {t === 'info' ? 'Información' : t === 'billing' ? 'Datos de cobranza' : t === 'tariff' ? 'Tarifario' : 'Estado de cuenta'}
            </button>
          ))}
        </div>
      )}

      {error && (
        <div className="mb-4 flex items-center gap-2 bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-red-600 text-sm">
          <AlertCircle className="w-4 h-4 shrink-0" /> {error}
        </div>
      )}

      {/* Info tab */}
      {tab === 'info' && (
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className={label} htmlFor={`${fieldId}-rfc`}>RFC *</label>
            <input id={`${fieldId}-rfc`} className={`${input} uppercase`} value={form.rfc} onChange={e => set('rfc', e.target.value.toUpperCase())} placeholder="XAXX010101000" />
          </div>
          <div>
            <label className={label} htmlFor={`${fieldId}-nombre-razon-social`}>Nombre / Razón social *</label>
            <input id={`${fieldId}-nombre-razon-social`} className={input} value={form.name} onChange={e => set('name', e.target.value)} placeholder="Empresa S.A. de C.V." />
          </div>
          <div className="col-span-2">
            <label className={label} htmlFor={`${fieldId}-nombre-comercial`}>Nombre comercial</label>
            <input id={`${fieldId}-nombre-comercial`} className={input} value={form.commercialName} onChange={e => set('commercialName', e.target.value)} placeholder="Como lo conocen" />
          </div>
          <div>
            <label className={label} htmlFor={`${fieldId}-telefono`}>Teléfono</label>
            <input id={`${fieldId}-telefono`} className={input} value={form.phone} onChange={e => set('phone', e.target.value)} placeholder="(656) 000 0000" />
          </div>
          <div>
            <label className={label} htmlFor={`${fieldId}-correo`}>Correo</label>
            <input id={`${fieldId}-correo`} type="email" className={input} value={form.email} onChange={e => set('email', e.target.value)} placeholder="contacto@empresa.com" />
          </div>
          <div>
            <label className={label} htmlFor={`${fieldId}-contacto-principal`}>Contacto principal</label>
            <input id={`${fieldId}-contacto-principal`} className={input} value={form.contactName} onChange={e => set('contactName', e.target.value)} placeholder="Nombre del contacto" />
          </div>
          <div>
            <label className={label} htmlFor={`${fieldId}-cargo`}>Cargo</label>
            <input id={`${fieldId}-cargo`} className={input} value={form.contactRole} onChange={e => set('contactRole', e.target.value)} placeholder="Gerente de operaciones" />
          </div>
          <div>
            <label className={label} htmlFor={`${fieldId}-dias-de-credito`}>Días de crédito</label>
            <input id={`${fieldId}-dias-de-credito`} type="number" min="0" max="365" className={input} value={form.creditDays} onChange={e => set('creditDays', e.target.value)} />
          </div>
          <div>
            <label className={label} htmlFor={`${fieldId}-limite-de-credito-mxn`}>Límite de crédito (MXN)</label>
            <input id={`${fieldId}-limite-de-credito-mxn`} type="number" min="0" step="0.01" className={input} value={form.creditLimit} onChange={e => set('creditLimit', e.target.value)} placeholder="50000" />
          </div>
          <div className="col-span-2">
            <label className={label} htmlFor={`${fieldId}-terminos-de-pago`}>Términos de pago</label>
            <input id={`${fieldId}-terminos-de-pago`} className={input} value={form.paymentTerms} onChange={e => set('paymentTerms', e.target.value)} placeholder="Ej. Transferencia a 30 días" />
          </div>
          <div className="col-span-2 rounded-xl border border-slate-200 p-4">
            <p className="text-sm font-medium text-divoc-ink">IVA aplicable</p>
            <p className="mb-3 text-xs text-content-secondary">La selección se congela al programar cada servicio.</p>
            <div className="grid grid-cols-2 gap-2">
              {([['reduced_8', 'IVA 8%'], ['standard_16', 'IVA 16%']] as const).map(([value, text]) => (
                <button key={value} type="button" onClick={() => setForm(f => ({ ...f, vatRate: value }))}
                  className={`rounded-xl border px-4 py-2.5 text-sm font-semibold ${form.vatRate === value ? 'border-divoc-gold bg-divoc-gold/10 text-divoc-ink' : 'border-slate-200 text-slate-600'}`}>
                  {text}
                </button>
              ))}
            </div>
          </div>
          <div className="col-span-2 rounded-xl border border-slate-200 p-4">
            <p className="text-sm font-medium text-divoc-ink">Tipo de contrato</p>
            <p className="mb-3 text-xs text-content-secondary">Con servicio incluido agrega automáticamente 10%.</p>
            <div className="grid grid-cols-2 gap-2">
              {([['without_service', 'Sin servicio incluido'], ['service_included', 'Con servicio incluido · 10%']] as const).map(([value, text]) => (
                <button key={value} type="button" onClick={() => setForm(f => ({ ...f, contractType: value }))}
                  className={`rounded-xl border px-4 py-2.5 text-sm font-semibold ${form.contractType === value ? 'border-divoc-gold bg-divoc-gold/10 text-divoc-ink' : 'border-slate-200 text-slate-600'}`}>
                  {text}
                </button>
              ))}
            </div>
          </div>
          <div className="col-span-2 flex items-center justify-between rounded-xl border border-slate-200 px-4 py-3">
            <div>
              <p className="text-sm font-medium text-divoc-ink">¿Permite propina?</p>
              <p className="text-xs text-content-secondary">Sin servicio incluido: activado permite importe libre; desactivado muestra botones 0/10/15/20.</p>
            </div>
            <button type="button" disabled={form.contractType === 'service_included'} onClick={() => setForm(f => ({ ...f, tipAllowed: !f.tipAllowed }))}
              className={`relative h-6 w-11 shrink-0 rounded-full transition disabled:cursor-not-allowed disabled:opacity-40 ${form.tipAllowed ? 'bg-divoc-gold' : 'bg-slate-200'}`}>
              <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition ${form.tipAllowed ? 'left-5' : 'left-0.5'}`} />
            </button>
          </div>
          <div className="col-span-2">
            <label className={label} htmlFor={`${fieldId}-direccion`}>Dirección</label>
            <textarea id={`${fieldId}-direccion`} rows={2} className={`${input} resize-none`} value={form.address} onChange={e => set('address', e.target.value)} placeholder="Dirección fiscal completa" />
          </div>
          {isEdit && (
            <div>
              <label className={label} htmlFor={`${fieldId}-estado`}>Estado</label>
              <select id={`${fieldId}-estado`} className={input} value={form.active} onChange={e => set('active', e.target.value)}>
                <option value="true">Activo</option>
                <option value="false">Inactivo</option>
              </select>
            </div>
          )}
          <div className={`${isEdit ? '' : 'col-span-2'} flex justify-end gap-3 col-span-2 pt-4 mt-2 border-t border-slate-100`}>
            <button onClick={onClose} className="px-5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-600 hover:border-slate-300 transition">Cancelar</button>
            <button onClick={submit} disabled={busy}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-divoc-gold to-divoc-gold-2 text-divoc-navy font-semibold text-sm hover:opacity-90 transition disabled:opacity-50">
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              {isEdit ? 'Guardar cambios' : 'Crear cliente'}
            </button>
          </div>
        </div>
      )}

      {/* Billing (accounts payable) tab */}
      {tab === 'billing' && (
        <div className="grid grid-cols-2 gap-4">
          <div className="col-span-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-content-secondary mb-1">Contacto de cuentas por pagar</p>
          </div>
          <div>
            <label className={label} htmlFor={`${fieldId}-nombre`}>Nombre</label>
            <input id={`${fieldId}-nombre`} className={input} value={form.apContactName} onChange={e => set('apContactName', e.target.value)} placeholder="Nombre del responsable de pagos" />
          </div>
          <div>
            <label className={label} htmlFor={`${fieldId}-puesto`}>Puesto</label>
            <input id={`${fieldId}-puesto`} className={input} value={form.apContactRole} onChange={e => set('apContactRole', e.target.value)} placeholder="Ej. Analista de cuentas por pagar" />
          </div>
          <div>
            <label className={label} htmlFor={`${fieldId}-telefono-2`}>Teléfono</label>
            <input id={`${fieldId}-telefono-2`} className={input} value={form.apContactPhone} onChange={e => set('apContactPhone', e.target.value)} placeholder="(656) 000 0000" />
          </div>
          <div>
            <label className={label} htmlFor={`${fieldId}-correo-2`}>Correo</label>
            <input id={`${fieldId}-correo-2`} type="email" className={input} value={form.apContactEmail} onChange={e => set('apContactEmail', e.target.value)} placeholder="cxp@empresa.com" />
          </div>
          <div>
            <label className={label} htmlFor={`${fieldId}-area`}>Área</label>
            <input id={`${fieldId}-area`} className={input} value={form.apContactArea} onChange={e => set('apContactArea', e.target.value)} placeholder="Ej. Finanzas / Contraloría" />
          </div>
          <div>
            <label className={label} htmlFor={`${fieldId}-dias-de-recepcion-de`}>Días de recepción de facturas</label>
            <input id={`${fieldId}-dias-de-recepcion-de`} type="number" min="0" max="365" className={input} value={form.receptionDays} onChange={e => set('receptionDays', e.target.value)} placeholder="Ej. 5" />
          </div>
          <div className="col-span-2">
            <label className={label} htmlFor={`${fieldId}-observaciones-organigrama-de-pagos`}>Observaciones / organigrama de pagos</label>
            <textarea id={`${fieldId}-observaciones-organigrama-de-pagos`} rows={2} className={`${input} resize-none`} value={form.apNotes} onChange={e => set('apNotes', e.target.value)} placeholder="Notas administrativas sobre el proceso de cobranza" />
          </div>

          <div className="col-span-2 pt-2 border-t border-slate-100">
            <p className="text-xs font-semibold uppercase tracking-wide text-content-secondary mb-1 mt-3">Proceso interno de pago del cliente</p>
          </div>
          <div>
            <label className={label} htmlFor={`${fieldId}-a-quien-se-envia`}>A quién se envía la factura</label>
            <input id={`${fieldId}-a-quien-se-envia`} className={input} value={form.invoiceRecipient} onChange={e => set('invoiceRecipient', e.target.value)} />
          </div>
          <div>
            <label className={label} htmlFor={`${fieldId}-quien-la-autoriza`}>Quién la autoriza</label>
            <input id={`${fieldId}-quien-la-autoriza`} className={input} value={form.invoiceAuthorizer} onChange={e => set('invoiceAuthorizer', e.target.value)} />
          </div>
          <div>
            <label className={label} htmlFor={`${fieldId}-quien-la-paga`}>Quién la paga</label>
            <input id={`${fieldId}-quien-la-paga`} className={input} value={form.invoicePayer} onChange={e => set('invoicePayer', e.target.value)} />
          </div>

          <div className="col-span-2 flex justify-end gap-3 pt-4 mt-2 border-t border-slate-100">
            <button onClick={onClose} className="px-5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-600 hover:border-slate-300 transition">Cancelar</button>
            <button onClick={submit} disabled={busy}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-divoc-gold to-divoc-gold-2 text-divoc-navy font-semibold text-sm hover:opacity-90 transition disabled:opacity-50">
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              Guardar cambios
            </button>
          </div>
        </div>
      )}

      {/* Tariff tab */}
      {tab === 'tariff' && client && (
        <TariffTab client={client} canEditTariffs={canEditTariffs} />
      )}

      {/* Statement tab */}
      {tab === 'statement' && (
        <div>
          {stmtLoading ? <Spinner className="py-12" />
          : !statement ? <p className="text-sm text-content-secondary text-center py-8">Sin datos de cuenta</p>
          : (
            <div className="space-y-5">
              <div className="flex justify-end">
                <ExportButtons reportKey="client_statements" params={{ clientId: client!.id }} compact onError={setError} />
              </div>
              {/* KPI row */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[
                  { icon: TrendingDown, label: 'Saldo pendiente', value: fmt.currency(parseFloat(statement.balance)), color: parseFloat(statement.balance) > 0 ? 'text-red-600' : 'text-emerald-600' },
                  { icon: FileText, label: 'Total facturado', value: fmt.currency(parseFloat(statement.totalInvoiced)), color: 'text-divoc-ink' },
                  { icon: FileText, label: 'Total cobrado', value: fmt.currency(parseFloat(statement.totalPaid)), color: 'text-divoc-ink' },
                  { icon: Calendar, label: 'Servicios totales', value: String(statement.reservationCount), color: 'text-divoc-ink' },
                ].map(item => {
                  const Icon = item.icon
                  return (
                    <div key={item.label} className="bg-slate-50 rounded-xl p-4">
                      <div className="flex items-center gap-2 mb-2">
                        {/* Decorative: the icon restates the adjacent label, so no contrast minimum applies. */}
                        <Icon className="w-4 h-4 text-slate-400" />
                        <p className="text-xs text-content-secondary font-medium">{item.label}</p>
                      </div>
                      <p className={`text-lg font-bold font-display ${item.color}`}>{item.value}</p>
                    </div>
                  )
                })}
              </div>

              {statement.overdueCount > 0 && (
                <div className="flex items-center gap-3 bg-red-50 border border-red-200 rounded-xl px-5 py-4">
                  <AlertCircle className="w-5 h-5 text-red-500 shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-red-700">{statement.overdueCount} factura{statement.overdueCount > 1 ? 's' : ''} vencida{statement.overdueCount > 1 ? 's' : ''}</p>
                    <p className="text-xs text-red-500 mt-0.5">Hay facturas con saldo pendiente vencido. Gestionar cobro.</p>
                  </div>
                </div>
              )}

              <div className="bg-slate-50 rounded-xl p-4">
                <div className="flex items-center justify-between text-sm mb-3">
                  <span className="font-medium text-divoc-ink">Términos de crédito</span>
                </div>
                <div className="grid grid-cols-2 gap-y-2 text-sm">
                  <span className="text-slate-500">Días de crédito</span>
                  <span className="font-medium text-divoc-ink">{client!.creditDays} días</span>
                  <span className="text-slate-500">Límite de crédito</span>
                  <span className="font-medium text-divoc-ink">
                    {client!.creditLimit ? fmt.currency(parseFloat(client!.creditLimit)) : 'Sin límite asignado'}
                  </span>
                  {client!.paymentTerms && (
                    <>
                      <span className="text-slate-500">Condiciones</span>
                      <span className="font-medium text-divoc-ink">{client!.paymentTerms}</span>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  )
}

// ---------- Tariff tab (rate group breakdown, editable) ----------

function TariffCell({
  rate, canEdit, onSaved,
}: {
  rate: import('@/types').TariffRate
  canEdit: boolean
  onSaved: (id: string, amount: string) => void
}) {
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(rate.amount)
  const [busy, setBusy] = useState(false)

  async function save() {
    const amount = parseFloat(value)
    if (Number.isNaN(amount) || amount < 0) return
    setBusy(true)
    try {
      await api.rateGroups.updateRate(rate.id, amount)
      onSaved(rate.id, amount.toFixed(2))
      setEditing(false)
    } catch {
      setValue(rate.amount)
    } finally {
      setBusy(false)
    }
  }

  if (editing) {
    return (
      <div className="flex items-center gap-1">
        <input
          type="number" min="0" step="0.01" autoFocus
          value={value} onChange={e => setValue(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') save(); if (e.key === 'Escape') setEditing(false) }}
          className="w-20 rounded-md border border-line-control px-1.5 py-0.5 text-xs text-right focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
        />
        <button onClick={save} disabled={busy} className="text-emerald-600 disabled:opacity-40">
          {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
        </button>
      </div>
    )
  }

  if (!canEdit) {
    return <span className="block px-1.5 py-0.5 text-right text-xs text-divoc-ink">{fmt.currencyDecimal(rate.amount)}</span>
  }

  return (
    <button
      onClick={() => setEditing(true)}
      className="group flex w-full items-center justify-end gap-1 rounded-md px-1.5 py-0.5 text-right text-xs text-divoc-ink hover:bg-divoc-gold/10"
    >
      {fmt.currencyDecimal(rate.amount)}
      <Pencil className="w-3 h-3 text-content-secondary opacity-0 group-hover:opacity-100" />
    </button>
  )
}

function TariffTab({ client, canEditTariffs }: { client: ClientDetail; canEditTariffs: boolean }) {
  const [group, setGroup] = useState<RateGroupDetail | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!client.rateGroup) { setLoading(false); return }
    setLoading(true)
    api.rateGroups.get(client.rateGroup.id)
      .then(({ group }) => setGroup(group))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [client.rateGroup])

  function handleSaved(rateId: string, amount: string) {
    setGroup(g => g ? { ...g, rates: g.rates.map(r => r.id === rateId ? { ...r, amount } : r) } : g)
  }

  if (loading) return <Spinner className="py-12" />
  if (!client.rateGroup) {
    return (
      <div className="py-10 text-center text-sm text-content-secondary">
        Este cliente no tiene un grupo de tarifa asignado.
      </div>
    )
  }
  if (!group) {
    return <p className="py-8 text-center text-sm text-red-500">No se pudo cargar el tarifario.</p>
  }

  const currencies = Array.from(new Set(group.rates.map(r => r.currency))).sort()
  const vehicleClasses = Array.from(new Set(group.rates.map(r => r.vehicleClass))) as RateVehicleClass[]
  const serviceTypes = (Object.keys(SERVICE_TYPE_LABELS) as RateServiceType[])
    .filter(st => group.rates.some(r => r.serviceType === st))

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-semibold text-divoc-ink">{group.name}</p>
        {group.notes && <p className="mt-0.5 text-xs text-content-secondary">{group.notes}</p>}
      </div>

      {currencies.map(currency => (
        <div key={currency} className="overflow-x-auto rounded-xl border border-slate-100">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50">
                <th className="px-3 py-2 text-left font-semibold text-content-secondary uppercase tracking-wide">
                  Unidad · {currency}
                </th>
                {serviceTypes.map(st => (
                  <th key={st} className="px-3 py-2 text-right font-semibold text-content-secondary uppercase tracking-wide whitespace-nowrap">
                    {SERVICE_TYPE_LABELS[st]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {vehicleClasses.map(vc => {
                const rowRates = group.rates.filter(r => r.vehicleClass === vc && r.currency === currency)
                if (rowRates.length === 0) return null
                return (
                  <tr key={vc}>
                    <td className="px-3 py-2 font-medium text-divoc-ink whitespace-nowrap">{VEHICLE_CLASS_LABELS[vc]}</td>
                    {serviceTypes.map(st => {
                      const rate = rowRates.find(r => r.serviceType === st)
                      return (
                        <td key={st} className="px-1 py-1 text-right">
                          {rate ? <TariffCell rate={rate} canEdit={canEditTariffs} onSaved={handleSaved} /> : <span className="text-slate-500">—</span>}
                        </td>
                      )
                    })}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  )
}

// ---------- Page ----------

function CommercialAdministration() {
  const [preview, setPreview] = useState<StandardTariffPreviewCell[]>([])
  const [terms, setTerms] = useState<QuoteTermsTemplateView | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [form, setForm] = useState({ inclusions: '', exclusions: '', additionalCharges: '', cancellationPolicy: '', taxDisclosure: '' })

  useEffect(() => {
    api.quoteTerms.getActive().then(({ template }) => {
      setTerms(template)
      setForm({
        inclusions: template.inclusions.join('\n'),
        exclusions: template.exclusions.join('\n'),
        additionalCharges: template.additionalCharges ?? '',
        cancellationPolicy: template.cancellationPolicy ?? '',
        taxDisclosure: template.taxDisclosure ?? '',
      })
    }).catch(() => {})
  }, [])

  async function loadPreview() {
    setBusy(true); setMessage('')
    try {
      const result = await api.rateGroups.standardPreview()
      setPreview(result.cells)
      setMessage(`Vista previa completa: ${result.cells.length} celdas MXN.`)
    } catch (error) { setMessage((error as Error).message) } finally { setBusy(false) }
  }

  async function recalculate() {
    if (!window.confirm('¿Regenerar las 48 tarifas estándar con los promedios mostrados?')) return
    setBusy(true); setMessage('')
    try {
      const result = await api.rateGroups.recalculateStandard()
      setPreview(result.cells)
      setMessage('Tarifario estándar regenerado y almacenado correctamente.')
    } catch (error) { setMessage((error as Error).message) } finally { setBusy(false) }
  }

  async function saveTerms() {
    setBusy(true); setMessage('')
    try {
      const { template } = await api.quoteTerms.createVersion({
        inclusions: form.inclusions.split('\n').map(value => value.trim()).filter(Boolean),
        exclusions: form.exclusions.split('\n').map(value => value.trim()).filter(Boolean),
        additionalCharges: form.additionalCharges.trim() || null,
        cancellationPolicy: form.cancellationPolicy.trim() || null,
        taxDisclosure: form.taxDisclosure.trim() || null,
      })
      setTerms(template)
      setMessage(`Condiciones generales guardadas como versión ${template.version}.`)
    } catch (error) { setMessage((error as Error).message) } finally { setBusy(false) }
  }

  const textarea = 'w-full rounded-xl border border-line-control px-3 py-2 text-sm'
  return (
    <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 className="font-semibold text-divoc-ink">Configuración comercial</h2><p className="text-xs text-content-secondary">Tarifario público y plantilla congelada en cada cotización.</p></div>
        <div className="flex gap-2">
          <button disabled={busy} onClick={loadPreview} className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold">Vista previa del tarifario</button>
          <button disabled={busy || preview.length !== 48} onClick={recalculate} className="rounded-xl bg-divoc-navy px-3 py-2 text-xs font-semibold text-white disabled:opacity-40">Regenerar tarifario estándar</button>
        </div>
      </div>
      {message && <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700">{message}</p>}
      {preview.length === 48 && (
        <details className="mt-3 text-xs"><summary className="cursor-pointer font-semibold text-divoc-ink">Ver las 48 celdas calculadas</summary>
          <div className="mt-2 max-h-56 overflow-auto rounded-xl border border-slate-200">
            <table className="w-full"><thead><tr><th className="p-2 text-left">Unidad</th><th className="p-2 text-left">Concepto</th><th className="p-2 text-right">Fuentes</th><th className="p-2 text-right">Promedio MXN</th></tr></thead>
              <tbody>{preview.map(cell => <tr key={`${cell.vehicleClass}-${cell.serviceType}`} className="border-t border-slate-100"><td className="p-2">{VEHICLE_CLASS_LABELS[cell.vehicleClass]}</td><td className="p-2">{SERVICE_TYPE_LABELS[cell.serviceType]}</td><td className="p-2 text-right">{cell.sourceCount}</td><td className="p-2 text-right">{fmt.currencyDecimal(cell.calculatedAmount)}</td></tr>)}</tbody>
            </table>
          </div>
        </details>
      )}
      <div className="mt-5 border-t border-slate-100 pt-4">
        <div className="mb-3 flex items-center justify-between"><p className="text-sm font-semibold">Condiciones generales {terms ? `· versión ${terms.version}` : ''}</p><button disabled={busy} onClick={saveTerms} className="rounded-xl bg-divoc-gold px-3 py-2 text-xs font-semibold text-divoc-navy">Guardar nueva versión</button></div>
        <div className="grid grid-cols-2 gap-3">
          <textarea aria-label="Inclusiones generales" rows={3} className={textarea} value={form.inclusions} onChange={event => setForm(current => ({ ...current, inclusions: event.target.value }))} placeholder="Inclusiones, una por línea" />
          <textarea aria-label="Exclusiones generales" rows={3} className={textarea} value={form.exclusions} onChange={event => setForm(current => ({ ...current, exclusions: event.target.value }))} placeholder="Exclusiones, una por línea" />
          <textarea aria-label="Cargos adicionales" rows={3} className={textarea} value={form.additionalCharges} onChange={event => setForm(current => ({ ...current, additionalCharges: event.target.value }))} placeholder="Cargos adicionales" />
          <textarea aria-label="Política de cancelación" rows={3} className={textarea} value={form.cancellationPolicy} onChange={event => setForm(current => ({ ...current, cancellationPolicy: event.target.value }))} placeholder="Política de cancelación" />
          <textarea aria-label="Declaración fiscal" rows={2} className={`${textarea} col-span-2`} value={form.taxDisclosure} onChange={event => setForm(current => ({ ...current, taxDisclosure: event.target.value }))} placeholder="Declaración fiscal" />
        </div>
      </div>
    </section>
  )
}

export default function Clientes() {
  const { user } = useAuth()
  const connectionState = useOpsConnectionState()
  const [searchParams, setSearchParams] = useSearchParams()
  const [result, setResult] = useState<Paginated<ClientSummary> | null>(null)
  const [search, setSearch] = useState('')
  const [active, setActive] = useState<'true' | 'false' | ''>('')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState<ClientDetail | null | 'new'>(null)

  const load = useCallback(() => {
    setLoading(true)
    const params: Record<string, string | number> = { page, limit: 20 }
    if (search) params.search = search
    if (active) params.active = active
    api.clients.list(params)
      .then(setResult)
      .catch(e => setError(e.message))
      .finally(() => setLoading(false))
  }, [search, active, page])

  useEffect(() => { load() }, [load])
  useRealtimeRefresh(['clients', 'invoices', 'rates'], load, { connectionState })

  async function openEdit(id: string) {
    try {
      const { client } = await api.clients.get(id)
      setEditing(client)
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
      <TopBar title="Clientes" subtitle="Cartera de clientes corporativos">
        <ExportButtons reportKey="clients" compact />
      </TopBar>
      <div className="p-8">
        {user?.role === 'admin' && <CommercialAdministration />}
        <div className="flex flex-wrap items-center gap-3 mb-6">
          <input type="search" placeholder="Buscar por nombre o RFC…"
            value={search} onChange={e => { setSearch(e.target.value); setPage(1) }}
            className="px-4 py-2 rounded-xl border border-line-control bg-white text-sm text-divoc-ink placeholder-content-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 w-64" />
          <select value={active} onChange={e => { setActive(e.target.value as '' | 'true' | 'false'); setPage(1) }}
            className="px-4 py-2 rounded-xl border border-line-control bg-white text-sm text-divoc-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2">
            <option value="">Todos</option>
            <option value="true">Activos</option>
            <option value="false">Inactivos</option>
          </select>
          {result && <span className="text-xs text-content-secondary">{result.meta.total} clientes</span>}
          <button onClick={() => setEditing('new')}
            className="ml-auto flex items-center gap-2 px-5 py-2 rounded-xl bg-gradient-to-r from-divoc-gold to-divoc-gold-2 text-divoc-navy font-semibold text-sm hover:opacity-90 transition shadow-gold">
            <Plus className="w-4 h-4" /> Nuevo cliente
          </button>
        </div>

        <div className="bg-white rounded-2xl shadow-lux overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100">
                  {['Cliente','RFC','Contacto','Crédito','Límite','Estado'].map(h => (
                    <th key={h} className="px-5 py-3.5 text-left text-xs font-semibold text-content-secondary uppercase tracking-wide whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              {loading
                ? <SkeletonRow cols={6} />
                : error
                ? <tbody><tr><td colSpan={6} className="p-8 text-center text-red-500 text-sm">{error}</td></tr></tbody>
                : !result?.data.length
                ? <EmptyState title="Sin clientes registrados" subtitle="Agrega el primer cliente corporativo con el botón superior." />
                : <tbody className="divide-y divide-slate-50">
                    {result.data.map(c => (
                      <tr key={c.id} onClick={() => openEdit(c.id)} className="hover:bg-slate-50 transition cursor-pointer">
                        <td className="px-5 py-4">
                          <p className="font-medium text-divoc-ink">{c.name}</p>
                          {c.commercialName && c.commercialName !== c.name && (
                            <p className="text-xs text-content-secondary">{c.commercialName}</p>
                          )}
                        </td>
                        <td className="px-5 py-4 font-mono text-xs text-slate-500">{c.rfc}</td>
                        <td className="px-5 py-4">
                          <p className="text-divoc-ink">{c.contactName ?? '—'}</p>
                          {c.email && <p className="text-xs text-content-secondary">{c.email}</p>}
                        </td>
                        <td className="px-5 py-4 text-slate-600">{c.creditDays} días</td>
                        <td className="px-5 py-4 text-slate-600">{c.creditLimit ? fmt.currency(parseFloat(c.creditLimit)) : '—'}</td>
                        <td className="px-5 py-4">
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${c.active ? 'bg-emerald-100 text-emerald-800' : 'bg-status-neutral-bg text-status-neutral'}`}>
                            {c.active ? 'Activo' : 'Inactivo'}
                          </span>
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

      {editing !== null && (
        <ClientModal
          client={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={load}
        />
      )}
    </>
  )
}
