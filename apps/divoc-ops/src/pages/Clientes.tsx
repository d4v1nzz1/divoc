import { useEffect, useState, useCallback, useId } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Plus, Loader2, AlertCircle, TrendingDown, FileText, Calendar, Check, Pencil, ChevronDown } from 'lucide-react'
import TopBar from '@/components/layout/TopBar'
import ExportButtons from '@/components/ui/ExportButtons'
import Spinner from '@/components/ui/Spinner'
import SkeletonRow from '@/components/ui/SkeletonRow'
import EmptyState from '@/components/ui/EmptyState'
import Modal from '@/components/ui/Modal'
import Pagination from '@/components/ui/Pagination'
import ClientLogo from '@/components/clients/ClientLogo'
import ClientLogoInput from '@/components/clients/ClientLogoInput'
import { useAuth } from '@/contexts/AuthContext'
import { api } from '@/lib/api'
import { fmt } from '@/lib/format'
import type {
  ClientSummary, ClientDetail, ClientStatement, Paginated,
  RateGroupSummary, RateGroupDetail, RateVehicleClass, RateServiceType, TariffRate,
} from '@/types'
import { useRealtimeRefresh, type RealtimeConnectionState } from '@divoc/realtime-client'
import { useOpsConnectionState } from '@/contexts/RealtimeContext'
import {
  RATE_VEHICLE_CLASSES,
  RATE_VEHICLE_CLASS_LABELS as VEHICLE_CLASS_LABELS,
  type QuoteTermsTemplateView,
  type StandardTariffPreviewCell,
} from '@divoc/shared-types'

const SERVICE_TYPE_LABELS: Record<RateServiceType, string> = {
  local_cd_juarez: 'Local Transportation (Cd. Juárez)',
  local_el_paso: 'Local Transportation (El Paso, TX.)',
  cruce_regular: 'International Border Crossing (Regular)',
  cruce_express: 'International Border Crossing (Sentry-Global Entry) (Express)',
  waiting_hour: 'Waiting Time x Hrs',
  disposicion_8h: 'Disposición 8 hrs',
  disposicion_12h: 'Disposición 12 hrs',
  disposicion_waiting_hour: 'Disposición Waiting Time x Hrs',
}

const TARIFF_VEHICLE_ROWS: Array<{
  vehicleClass: Exclude<RateVehicleClass, 'suv_blindada'>
  unit: string
  passengers: string
}> = [
  { vehicleClass: 'sedan', unit: 'Sedan', passengers: '1 a 3' },
  { vehicleClass: 'suv', unit: 'SUV', passengers: '3 a 6' },
  { vehicleClass: 'van_s', unit: 'Van(S)', passengers: '1 a 11' },
  { vehicleClass: 'van_m', unit: 'Van(M)', passengers: '14' },
  { vehicleClass: 'van_l', unit: 'Van(L)', passengers: '14 & 20' },
]

type FormData = {
  rfc: string; name: string; commercialName: string; address: string;
  phone: string; email: string; contactName: string; contactRole: string;
  creditDays: string; creditLimit: string; paymentTerms: string; tipAllowed: boolean; active: string;
  vatRate: 'reduced_8' | 'standard_16'; contractType: 'without_service' | 'service_included';
  apContactName: string; apContactPhone: string; apContactEmail: string;
  apContactRole: string; apContactArea: string; apNotes: string;
  invoiceRecipient: string; invoiceAuthorizer: string; invoicePayer: string;
  receptionDays: string; rateGroupId: string;
}

const emptyForm: FormData = {
  rfc: '', name: '', commercialName: '', address: '',
  phone: '', email: '', contactName: '', contactRole: '',
  creditDays: '0', creditLimit: '', paymentTerms: '', tipAllowed: true, active: 'true',
  vatRate: 'standard_16', contractType: 'without_service',
  apContactName: '', apContactPhone: '', apContactEmail: '',
  apContactRole: '', apContactArea: '', apNotes: '',
  invoiceRecipient: '', invoiceAuthorizer: '', invoicePayer: '',
  receptionDays: '', rateGroupId: '',
}

function CorporateRateGroupSelect({
  id,
  value,
  groups,
  error,
  onChange,
  onRetry,
}: {
  id: string
  value: string
  groups: RateGroupSummary[] | null
  error: string
  onChange: (value: string) => void
  onRetry: () => void
}) {
  const selectedGroup = groups?.find(group => group.id === value)
  const loading = groups === null && !error

  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-slate-500" htmlFor={id}>Tarifario CORP *</label>
      <select
        id={id}
        required
        disabled={loading}
        value={value}
        onChange={event => onChange(event.target.value)}
        className="w-full rounded-xl border border-line-control bg-white px-3 py-2 text-sm text-divoc-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-60"
      >
        <option value="">{loading ? 'Cargando tarifarios…' : 'Selecciona un tarifario CORP'}</option>
        {groups?.map(group => <option key={group.id} value={group.id}>{group.name}</option>)}
      </select>
      {selectedGroup?.notes && <p className="mt-2 text-xs leading-relaxed text-content-secondary">{selectedGroup.notes}</p>}
      {error && (
        <div className="mt-2 flex items-center gap-2 text-xs text-red-600">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
          <button type="button" onClick={onRetry} className="font-semibold underline">Reintentar</button>
        </div>
      )}
    </div>
  )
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
  const isEdit = !!client
  const [logo, setLogo] = useState(client?.logo ?? null)
  const [logoBusy, setLogoBusy] = useState(false)
  const [logoDirty, setLogoDirty] = useState(false)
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
    rateGroupId: client.rateGroupId ?? '',
  } : emptyForm)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [statement, setStatement] = useState<ClientStatement | null>(null)
  const [stmtLoading, setStmtLoading] = useState(false)
  const [rateGroups, setRateGroups] = useState<RateGroupSummary[] | null>(null)
  const [rateGroupsError, setRateGroupsError] = useState('')
  const [assignedRateGroupId, setAssignedRateGroupId] = useState(client?.rateGroupId ?? '')
  const [assignmentMessage, setAssignmentMessage] = useState('')

  function set(k: keyof FormData, v: string) { setForm(f => ({ ...f, [k]: v })) }

  const loadRateGroups = useCallback(async () => {
    setRateGroupsError('')
    try {
      const result = await api.rateGroups.list()
      setRateGroups(result.data
        .filter(group => group.systemKey === null)
        .sort(compareCorporateRateGroups))
    } catch (caught) {
      setRateGroupsError((caught as Error).message || 'No se pudieron cargar los tarifarios.')
    }
  }, [])

  useEffect(() => { void loadRateGroups() }, [loadRateGroups])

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
    if (busy || logoBusy) return
    if (!form.rfc || !form.name) {
      setError('RFC y nombre son requeridos.')
      return
    }
    if (!form.rateGroupId) {
      setError('Selecciona un tarifario CORP para el cliente.')
      return
    }
    setBusy(true); setError('')
    const payload = {
      ...(logoDirty ? { logo } : {}),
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
      rateGroupId: form.rateGroupId,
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

  async function saveTariffAssignment() {
    if (!client || !form.rateGroupId) {
      setError('Selecciona un tarifario CORP para el cliente.')
      return
    }
    setBusy(true)
    setError('')
    setAssignmentMessage('')
    try {
      const result = await api.clients.update(client.id, { rateGroupId: form.rateGroupId })
      const savedId = result.client.rateGroupId ?? ''
      set('rateGroupId', savedId)
      setAssignedRateGroupId(savedId)
      setAssignmentMessage(`Asignación guardada: ${result.client.rateGroup?.name ?? 'tarifario corporativo'}.`)
      onSaved()
    } catch (caught) {
      setError((caught as Error).message)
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
            <button key={t} disabled={busy || logoBusy} onClick={() => setTab(t)}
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
          <div className="col-span-2">
            <ClientLogoInput
              name={form.commercialName || form.name}
              value={logo}
              onChange={value => { setLogo(value); setLogoDirty(true) }}
              onBusyChange={setLogoBusy}
              disabled={busy}
            />
          </div>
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
          {!isEdit && (
            <div className="col-span-2 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
              <CorporateRateGroupSelect
                id={`${fieldId}-tarifario-corp-alta`}
                value={form.rateGroupId}
                groups={rateGroups}
                error={rateGroupsError}
                onChange={value => { set('rateGroupId', value); setError('') }}
                onRetry={() => void loadRateGroups()}
              />
            </div>
          )}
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
            <button onClick={submit} disabled={busy || logoBusy}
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
            <button onClick={submit} disabled={busy || logoBusy}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-divoc-gold to-divoc-gold-2 text-divoc-navy font-semibold text-sm hover:opacity-90 transition disabled:opacity-50">
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              Guardar cambios
            </button>
          </div>
        </div>
      )}

      {/* Tariff tab */}
      {tab === 'tariff' && client && (
        <div className="space-y-5">
          <div>
            <h3 className="text-sm font-semibold text-divoc-ink">Tarifario asignado al cliente</h3>
            <p className="mt-1 text-xs text-content-secondary">
              El cliente utiliza el catálogo central del CORP seleccionado; aquí no se almacenan importes individuales.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
            <CorporateRateGroupSelect
              id={`${fieldId}-tarifario-corp`}
              value={form.rateGroupId}
              groups={rateGroups}
              error={rateGroupsError}
              onChange={value => {
                set('rateGroupId', value)
                setError('')
                setAssignmentMessage('')
              }}
              onRetry={() => void loadRateGroups()}
            />
          </div>

          {assignmentMessage && (
            <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
              {assignmentMessage}
            </p>
          )}

          <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
            <button type="button" onClick={onClose} className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm text-slate-600 transition hover:border-slate-300">Cerrar</button>
            <button
              type="button"
              onClick={() => void saveTariffAssignment()}
              disabled={busy || !form.rateGroupId || form.rateGroupId === assignedRateGroupId || rateGroups === null}
              className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-divoc-gold to-divoc-gold-2 px-5 py-2.5 text-sm font-semibold text-divoc-navy transition hover:opacity-90 disabled:opacity-50"
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              Guardar asignación
            </button>
          </div>
        </div>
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
                        <Icon className="w-4 h-4 text-slate-600" />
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

function CreateCorpModal({
  suggestedName,
  onClose,
  onCreated,
}: {
  suggestedName: string
  onClose: () => void
  onCreated: (group: RateGroupDetail) => void
}) {
  const [name, setName] = useState(suggestedName)
  const [notes, setNotes] = useState('')
  const [values, setValues] = useState<Record<string, string>>({})
  const [captureUsd, setCaptureUsd] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const serviceTypes = Object.keys(SERVICE_TYPE_LABELS) as RateServiceType[]

  function setCell(currency: 'MXN' | 'USD', vehicleClass: RateVehicleClass, serviceType: RateServiceType, value: string) {
    setValues(current => ({ ...current, [`${currency}:${vehicleClass}:${serviceType}`]: value }))
    setError('')
  }

  async function save() {
    if (!name.trim()) {
      setError('Escribe el nombre del tarifario.')
      return
    }

    const rates: Array<{
      vehicleClass: Exclude<RateVehicleClass, 'suv_blindada'>
      serviceType: RateServiceType
      currency: 'MXN' | 'USD'
      amount: number
    }> = []
    const currencies: Array<'MXN' | 'USD'> = captureUsd ? ['MXN', 'USD'] : ['MXN']
    for (const currency of currencies) {
      for (const row of TARIFF_VEHICLE_ROWS) {
        for (const serviceType of serviceTypes) {
          const raw = values[`${currency}:${row.vehicleClass}:${serviceType}`]?.trim() ?? ''
          if (!raw) continue
          const amount = Number(raw)
          if (!Number.isFinite(amount) || amount < 0) {
            setError(`Revisa el importe en ${currency} de ${row.unit} / ${SERVICE_TYPE_LABELS[serviceType]}.`)
            return
          }
          rates.push({ vehicleClass: row.vehicleClass, serviceType, currency, amount })
        }
      }
    }

    if (rates.length === 0) {
      setError('Captura al menos un importe para crear el CORP.')
      return
    }

    setBusy(true)
    setError('')
    try {
      const result = await api.rateGroups.create({
        name: name.trim(),
        notes: notes.trim() || undefined,
        rates,
      })
      onCreated(result.group)
      onClose()
    } catch (caught) {
      setError((caught as Error).message || 'No se pudo crear el tarifario.')
    } finally {
      setBusy(false)
    }
  }

  function renderTariffTable(currency: 'MXN' | 'USD') {
    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-divoc-ink">Importes en {currency}</h3>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-content-secondary">{currency}</span>
        </div>
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full min-w-[1800px] border-collapse text-xs">
            <thead>
              <tr className="bg-divoc-navy text-white">
                <th className="border-r border-white/20 px-3 py-3 text-left uppercase">Tarifa</th>
                <th className="border-r border-white/20 px-3 py-3 text-left uppercase">Unidad</th>
                <th className="border-r border-white/20 px-3 py-3 text-left uppercase">Pasajeros</th>
                {serviceTypes.map(serviceType => (
                  <th key={serviceType} className="min-w-40 border-r border-white/20 px-3 py-3 text-center uppercase last:border-r-0">
                    {SERVICE_TYPE_LABELS[serviceType]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {TARIFF_VEHICLE_ROWS.map((row, rowIndex) => (
                <tr key={row.vehicleClass} className="border-t border-slate-200 odd:bg-white even:bg-slate-50/70">
                  {rowIndex === 0 && (
                    <td rowSpan={TARIFF_VEHICLE_ROWS.length} className="w-36 border-r border-slate-200 p-3 align-middle">
                      <input
                        aria-label={`Nombre del tarifario ${currency}`}
                        value={name}
                        onChange={event => { setName(event.target.value.toUpperCase()); setError('') }}
                        maxLength={100}
                        className="w-32 rounded-lg border border-line-control px-2 py-2 text-sm font-semibold uppercase focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                      />
                    </td>
                  )}
                  <td className="whitespace-nowrap border-r border-slate-200 px-3 py-3 font-semibold text-divoc-ink">{row.unit}</td>
                  <td className="whitespace-nowrap border-r border-slate-200 px-3 py-3 text-content-secondary">{row.passengers}</td>
                  {serviceTypes.map(serviceType => (
                    <td key={serviceType} className="border-r border-slate-200 p-2 last:border-r-0">
                      <div className="flex items-center rounded-lg border border-line-control bg-white px-2 focus-within:ring-2 focus-within:ring-focus">
                        <span className="text-slate-500">$</span>
                        <input
                          aria-label={`${row.unit} · ${SERVICE_TYPE_LABELS[serviceType]} · ${currency}`}
                          type="number"
                          min="0"
                          max="9999999999.99"
                          step="0.01"
                          value={values[`${currency}:${row.vehicleClass}:${serviceType}`] ?? ''}
                          onChange={event => setCell(currency, row.vehicleClass, serviceType, event.target.value)}
                          placeholder="N/A"
                          className="w-full bg-transparent px-2 py-2 text-right tabular-nums text-divoc-ink outline-none"
                        />
                      </div>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    )
  }

  return (
    <Modal title="Crear CORP" onClose={onClose} size="full">
      <div className="space-y-4">
        <div>
          <p className="text-sm text-content-secondary">
            Captura los importes en MXN y, si aplica, habilita la tabla USD. Las celdas vacías se guardarán como servicios no disponibles y aparecerán como N/A.
          </p>
          <label className="mt-3 block text-xs font-medium text-slate-500" htmlFor="corp-notes">Notas del tarifario (opcional)</label>
          <input
            id="corp-notes"
            value={notes}
            onChange={event => setNotes(event.target.value)}
            maxLength={1000}
            placeholder="Clientes, vigencia o condiciones especiales"
            className="mt-1 w-full rounded-xl border border-line-control px-3 py-2 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
          />
        </div>

        {renderTariffTable('MXN')}

        {!captureUsd ? (
          <button
            type="button"
            onClick={() => { setCaptureUsd(true); setError('') }}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-divoc-gold bg-divoc-gold/5 px-4 py-3 text-sm font-semibold text-divoc-ink transition-colors hover:bg-divoc-gold/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
          >
            <Plus className="h-4 w-4" />
            Capturar importes en USD
          </button>
        ) : renderTariffTable('USD')}

        {error && (
          <p role="alert" className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0" /> {error}
          </p>
        )}

        <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
          <button type="button" onClick={onClose} disabled={busy} className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm text-slate-600">Cancelar</button>
          <button type="button" onClick={() => void save()} disabled={busy} className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-divoc-gold to-divoc-gold-2 px-5 py-2.5 text-sm font-semibold text-divoc-navy disabled:opacity-50">
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            Guardar CORP
          </button>
        </div>
      </div>
    </Modal>
  )
}

function TariffCell({
  rate, canEdit, onSaved,
}: {
  rate: TariffRate
  canEdit: boolean
  onSaved: (rate: TariffRate) => void
}) {
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(rate.amount)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!editing) setValue(rate.amount)
  }, [editing, rate.amount])

  function cancel() {
    setValue(rate.amount)
    setError('')
    setEditing(false)
  }

  async function save() {
    const amount = Number(value)
    if (!Number.isFinite(amount) || amount < 0) {
      setError('Ingresa un importe válido.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const result = await api.rateGroups.updateRate(rate.id, amount)
      onSaved(result.rate)
      setEditing(false)
    } catch (caught) {
      setError((caught as Error).message || 'No se pudo guardar.')
    } finally {
      setBusy(false)
    }
  }

  if (editing) {
    return (
      <div className="flex flex-col items-end gap-0.5">
        <div className="flex items-center gap-1">
          <input
            aria-label={`Importe ${VEHICLE_CLASS_LABELS[rate.vehicleClass]} ${SERVICE_TYPE_LABELS[rate.serviceType]} ${rate.currency}`}
            type="number" min="0" step="0.01" autoFocus
            value={value} onChange={e => { setValue(e.target.value); setError('') }}
            onKeyDown={e => { if (e.key === 'Enter') void save(); if (e.key === 'Escape') cancel() }}
            className={`w-20 rounded-md border px-1.5 py-0.5 text-xs text-right focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 ${error ? 'border-red-400' : 'border-line-control'}`}
          />
          <button type="button" title="Guardar importe" onClick={() => void save()} disabled={busy} className="text-emerald-600 disabled:opacity-40">
            {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
          </button>
        </div>
        {error && <p role="alert" className="max-w-28 text-right text-ops-caption leading-tight text-red-600">{error}</p>}
      </div>
    )
  }

  if (!canEdit) {
    return <span className="block px-1.5 py-0.5 text-right text-xs text-divoc-ink">{fmt.currencyDecimal(rate.amount)}</span>
  }

  return (
    <button
      type="button"
      title="Editar importe"
      onClick={() => { setError(''); setEditing(true) }}
      className="group flex w-full items-center justify-end gap-1 rounded-md px-1.5 py-0.5 text-right text-xs text-divoc-ink hover:bg-divoc-gold/10"
    >
      {fmt.currencyDecimal(rate.amount)}
      <Pencil className="w-3 h-3 text-content-secondary opacity-0 group-hover:opacity-100" />
    </button>
  )
}

function EditableNaTariffCell({
  groupId,
  vehicleClass,
  serviceType,
  currency,
  canEdit,
  onSaved,
}: {
  groupId: string
  vehicleClass: Exclude<RateVehicleClass, 'suv_blindada'>
  serviceType: RateServiceType
  currency: string
  canEdit: boolean
  onSaved: (rate: TariffRate) => void
}) {
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  function cancel() {
    setValue('')
    setError('')
    setEditing(false)
  }

  async function save() {
    const amount = Number(value)
    if (!value.trim() || !Number.isFinite(amount) || amount < 0) {
      setError('Ingresa un importe válido.')
      return
    }
    if (currency !== 'MXN' && currency !== 'USD') {
      setError('Moneda no compatible.')
      return
    }

    setBusy(true)
    setError('')
    try {
      const result = await api.rateGroups.setRate(groupId, {
        vehicleClass,
        serviceType,
        currency,
        amount,
      })
      onSaved(result.rate)
      setEditing(false)
    } catch (caught) {
      setError((caught as Error).message || 'No se pudo habilitar la tarifa.')
    } finally {
      setBusy(false)
    }
  }

  if (!canEdit) {
    return <span className="block px-1.5 py-0.5 text-right text-xs text-slate-500">N/A</span>
  }

  if (!editing) {
    return (
      <button
        type="button"
        title="Asignar importe a esta celda N/A"
        onClick={() => setEditing(true)}
        className="group flex w-full items-center justify-end gap-1 rounded-md px-1.5 py-0.5 text-xs text-slate-500 hover:bg-divoc-gold/10 hover:text-divoc-ink"
      >
        N/A
        <Pencil className="h-3 w-3 opacity-0 group-hover:opacity-100" />
      </button>
    )
  }

  return (
    <div className="flex flex-col items-end gap-0.5">
      <div className="flex items-center gap-1">
        <input
          aria-label={`Nuevo importe ${VEHICLE_CLASS_LABELS[vehicleClass]} ${SERVICE_TYPE_LABELS[serviceType]} ${currency}`}
          type="number"
          min="0"
          step="0.01"
          autoFocus
          value={value}
          onChange={event => { setValue(event.target.value); setError('') }}
          onKeyDown={event => { if (event.key === 'Enter') void save(); if (event.key === 'Escape') cancel() }}
          className={`w-20 rounded-md border px-1.5 py-0.5 text-right text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 ${error ? 'border-red-400' : 'border-line-control'}`}
        />
        <button type="button" title="Guardar importe" onClick={() => void save()} disabled={busy} className="text-emerald-600 disabled:opacity-40">
          {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
        </button>
      </div>
      {error && <p role="alert" className="max-w-28 text-right text-ops-caption leading-tight text-red-600">{error}</p>}
    </div>
  )
}

function TariffMatrix({
  group, canEditTariffs, onSaved, showHeading = true,
}: {
  group: RateGroupDetail
  canEditTariffs: boolean
  onSaved: (rate: TariffRate) => void
  showHeading?: boolean
}) {
  const currencies = Array.from(new Set(group.rates.map(r => r.currency)))
  if (currencies.length === 0) currencies.push('MXN')
  currencies.sort()
  const vehicleClasses = [...RATE_VEHICLE_CLASSES]
  const serviceTypes = Object.keys(SERVICE_TYPE_LABELS) as RateServiceType[]

  return (
    <div className="space-y-6">
      {showHeading && <div>
        <p className="text-sm font-semibold text-divoc-ink">{group.name}</p>
        {group.notes && <p className="mt-0.5 text-xs text-content-secondary">{group.notes}</p>}
      </div>}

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
                return (
                  <tr key={vc}>
                    <td className="px-3 py-2 font-medium text-divoc-ink whitespace-nowrap">{VEHICLE_CLASS_LABELS[vc]}</td>
                    {serviceTypes.map(st => {
                      const rate = rowRates.find(r => r.serviceType === st)
                      return (
                        <td key={st} className="px-1 py-1 text-right">
                          {rate
                            ? <TariffCell rate={rate} canEdit={canEditTariffs} onSaved={onSaved} />
                            : <EditableNaTariffCell groupId={group.id} vehicleClass={vc} serviceType={st} currency={currency} canEdit={canEditTariffs} onSaved={onSaved} />}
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
          <button disabled={busy || preview.length !== RATE_VEHICLE_CLASSES.length * Object.keys(SERVICE_TYPE_LABELS).length} onClick={recalculate} className="rounded-xl bg-divoc-navy px-3 py-2 text-xs font-semibold text-white disabled:opacity-40">Regenerar tarifario estándar</button>
        </div>
      </div>
      {message && <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700">{message}</p>}
      {preview.length === RATE_VEHICLE_CLASSES.length * Object.keys(SERVICE_TYPE_LABELS).length && (
        <details className="mt-3 text-xs"><summary className="cursor-pointer font-semibold text-divoc-ink">Ver las {preview.length} celdas calculadas</summary>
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

function corporateRateGroupNumber(name: string): number {
  const match = name.match(/\bCO(?:RP|PR)\s*(\d+)\b/i)
  return match ? Number(match[1]) : Number.MAX_SAFE_INTEGER
}

function compareCorporateRateGroups(left: RateGroupSummary, right: RateGroupSummary): number {
  const numberDifference = corporateRateGroupNumber(left.name) - corporateRateGroupNumber(right.name)
  return numberDifference || left.name.localeCompare(right.name, 'es', { numeric: true })
}

function TariffsAdministration({
  canEditTariffs,
  connectionState,
}: {
  canEditTariffs: boolean
  connectionState: RealtimeConnectionState
}) {
  const [groups, setGroups] = useState<RateGroupSummary[] | null>(null)
  const [details, setDetails] = useState<Record<string, RateGroupDetail>>({})
  const [openGroupId, setOpenGroupId] = useState<string | null>(null)
  const [loadingGroupId, setLoadingGroupId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [detailErrors, setDetailErrors] = useState<Record<string, string>>({})
  const [creatingCorp, setCreatingCorp] = useState(false)

  const loadGroups = useCallback(async () => {
    setError('')
    try {
      const result = await api.rateGroups.list()
      setGroups(result.data
        .filter(group => group.systemKey === null)
        .sort(compareCorporateRateGroups))
    } catch (caught) {
      setError((caught as Error).message || 'No se pudieron cargar los tarifarios.')
    }
  }, [])

  const loadGroup = useCallback(async (id: string, showLoading = true) => {
    if (showLoading) setLoadingGroupId(id)
    setDetailErrors(current => ({ ...current, [id]: '' }))
    try {
      const result = await api.rateGroups.get(id)
      setDetails(current => ({ ...current, [id]: result.group }))
    } catch (caught) {
      setDetailErrors(current => ({
        ...current,
        [id]: (caught as Error).message || 'No se pudo cargar este tarifario.',
      }))
    } finally {
      if (showLoading) setLoadingGroupId(current => current === id ? null : current)
    }
  }, [])

  const refreshTariffs = useCallback(async () => {
    await Promise.all([
      loadGroups(),
      openGroupId ? loadGroup(openGroupId, false) : Promise.resolve(),
    ])
  }, [loadGroup, loadGroups, openGroupId])

  useEffect(() => { void loadGroups() }, [loadGroups])
  useRealtimeRefresh(['rates', 'clients'], refreshTariffs, { connectionState })

  function toggleGroup(id: string) {
    if (openGroupId === id) {
      setOpenGroupId(null)
      return
    }
    setOpenGroupId(id)
    if (!details[id]) void loadGroup(id)
  }

  function handleSaved(groupId: string, savedRate: TariffRate) {
    setDetails(current => {
      const group = current[groupId]
      if (!group) return current
      return {
        ...current,
        [groupId]: {
          ...group,
          rates: group.rates.some(rate => rate.id === savedRate.id)
            ? group.rates.map(rate => rate.id === savedRate.id ? savedRate : rate)
            : [...group.rates, savedRate],
        },
      }
    })
  }

  const existingCorpNumbers = (groups ?? [])
    .map(group => corporateRateGroupNumber(group.name))
    .filter(number => Number.isSafeInteger(number) && number !== Number.MAX_SAFE_INTEGER)
  const nextCorpNumber = Math.max(0, ...existingCorpNumbers) + 1

  return (
    <>
    <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-semibold text-divoc-ink">Tarifarios</h2>
            {groups && (
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-ops-caption font-semibold text-slate-600">
                {groups.length} CORP
              </span>
            )}
          </div>
          <p className="text-xs text-content-secondary">
            Tarifas corporativas vigentes por unidad, servicio y moneda.
            {canEditTariffs ? ' Selecciona un importe o una celda N/A para editarla.' : ''}
          </p>
        </div>
        {canEditTariffs && (
          <button
            type="button"
            onClick={() => setCreatingCorp(true)}
            className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-divoc-gold to-divoc-gold-2 px-4 py-2 text-sm font-semibold text-divoc-navy shadow-gold transition hover:opacity-90"
          >
            <Plus className="h-4 w-4" /> Crear CORP
          </button>
        )}
      </div>

      {error && (
        <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span className="flex items-center gap-2"><AlertCircle className="h-4 w-4 shrink-0" />{error}</span>
          <button type="button" onClick={() => void loadGroups()} className="shrink-0 text-xs font-semibold underline">Reintentar</button>
        </div>
      )}

      {groups === null && !error && <Spinner className="py-10" />}

      {groups?.length === 0 && (
        <p className="py-10 text-center text-sm text-content-secondary">No hay tarifarios corporativos registrados.</p>
      )}

      {groups && groups.length > 0 && (
        <div className="mt-4 overflow-hidden rounded-xl border border-slate-200">
          {groups.map((group, index) => {
            const isOpen = openGroupId === group.id
            const detail = details[group.id]
            const detailError = detailErrors[group.id]
            return (
              <div key={group.id} className={index > 0 ? 'border-t border-slate-200' : ''}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={`tariff-group-${group.id}`}
                  onClick={() => toggleGroup(group.id)}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-slate-50"
                >
                  <ChevronDown className={`h-4 w-4 shrink-0 text-content-secondary transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-divoc-ink">{group.name}</p>
                    {group.notes && <p className="mt-0.5 truncate text-xs text-content-secondary">{group.notes}</p>}
                  </div>
                  <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-ops-caption font-medium text-slate-600">
                    {group._count.clients} {group._count.clients === 1 ? 'cliente' : 'clientes'}
                  </span>
                </button>

                {isOpen && (
                  <div id={`tariff-group-${group.id}`} className="border-t border-slate-100 bg-slate-50/60 px-4 py-4">
                    {loadingGroupId === group.id && !detail && <Spinner className="py-8" />}
                    {detailError && (
                      <div className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                        <span>{detailError}</span>
                        <button type="button" onClick={() => void loadGroup(group.id)} className="shrink-0 text-xs font-semibold underline">Reintentar</button>
                      </div>
                    )}
                    {detail && (
                      <TariffMatrix
                        group={detail}
                        canEditTariffs={canEditTariffs}
                        onSaved={rate => handleSaved(group.id, rate)}
                        showHeading={false}
                      />
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </section>
    {creatingCorp && (
      <CreateCorpModal
        suggestedName={`CORP ${nextCorpNumber}`}
        onClose={() => setCreatingCorp(false)}
        onCreated={group => {
          setDetails(current => ({ ...current, [group.id]: group }))
          setOpenGroupId(group.id)
          void loadGroups()
        }}
      />
    )}
    </>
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
      <div className="p-4 sm:p-8">
        {user?.role === 'admin' && <CommercialAdministration />}
        <TariffsAdministration canEditTariffs={user?.role === 'admin'} connectionState={connectionState} />
        <div className="flex flex-wrap items-center gap-3 mb-6">
          <input type="search" placeholder="Buscar por nombre o RFC…"
            value={search} onChange={e => { setSearch(e.target.value); setPage(1) }}
            className="min-w-0 w-full max-w-full px-4 py-2 rounded-xl border border-line-control bg-white text-sm text-divoc-ink placeholder-content-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 sm:w-64" />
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
                  <th colSpan={2} scope="colgroup" className="px-5 py-3.5 text-left text-xs font-semibold text-content-secondary uppercase tracking-wide">Cliente</th>
                  {['RFC','Contacto','Crédito','Límite','Estado'].map(h => (
                    <th key={h} className="px-5 py-3.5 text-left text-xs font-semibold text-content-secondary uppercase tracking-wide whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              {loading
                ? <SkeletonRow cols={7} />
                : error
                ? <tbody><tr><td colSpan={7} className="p-8 text-center text-red-500 text-sm">{error}</td></tr></tbody>
                : !result?.data.length
                ? <EmptyState title="Sin clientes registrados" subtitle="Agrega el primer cliente corporativo con el botón superior." />
                : <tbody className="divide-y divide-slate-50">
                    {result.data.map(c => (
                      <tr key={c.id} onClick={() => openEdit(c.id)} className="hover:bg-slate-50 transition cursor-pointer">
                        <td className="w-24 py-3 pl-5 pr-2">
                          <ClientLogo name={c.commercialName || c.name} logo={c.logo} />
                        </td>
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
