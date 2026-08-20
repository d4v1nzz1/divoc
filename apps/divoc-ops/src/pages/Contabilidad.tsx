import { useCallback, useEffect, useMemo, useState, useId } from 'react'
import { AlertTriangle, Calculator, HandCoins, Loader2, Pencil, Plus, Trash2 } from 'lucide-react'
import TopBar from '@/components/layout/TopBar'
import ExportButtons from '@/components/ui/ExportButtons'
import Modal from '@/components/ui/Modal'
import SkeletonRow from '@/components/ui/SkeletonRow'
import EmptyState from '@/components/ui/EmptyState'
import Pagination from '@/components/ui/Pagination'
import { api } from '@/lib/api'
import { fmt } from '@/lib/format'
import {
  ACCOUNTING_ENTRY_TYPES,
  ACCOUNTING_ENTRY_TYPE_LABELS,
  ACCOUNTING_ENTRY_CATEGORY_LABELS,
  ACCOUNTING_CATEGORIES_BY_TYPE,
  PAYMENT_METHOD_LABELS,
} from '@divoc/shared-types'
import { useRealtimeRefresh } from '@divoc/realtime-client'
import { useOpsConnectionState } from '@/contexts/RealtimeContext'
import type {
  AccountingEntry, AccountingEntryType, AccountingEntryCategory,
  Paginated, IncomeStatement, BalanceSheet, CashFlowStatement,
  VehicleSummary, DriverSummary,
  PendingTip,
} from '@/types'

type Tab = 'movimientos' | 'propinas' | 'resultados' | 'balance' | 'flujo'
type Preset = 'daily' | 'weekly' | 'monthly' | 'custom'

function localDate(value = new Date()): string {
  const offset = value.getTimezoneOffset() * 60_000
  return new Date(value.getTime() - offset).toISOString().slice(0, 10)
}

function toIso(date: string, endOfDay = false): string {
  return new Date(`${date}T${endOfDay ? '23:59:59' : '00:00:00'}`).toISOString()
}

function rangeForPreset(preset: Preset): { from: string; to: string } {
  const today = new Date()
  if (preset === 'weekly') {
    const start = new Date(today)
    start.setDate(start.getDate() - 6)
    return { from: localDate(start), to: localDate(today) }
  }
  if (preset === 'monthly') {
    const start = new Date(today.getFullYear(), today.getMonth(), 1)
    return { from: localDate(start), to: localDate(today) }
  }
  return { from: localDate(today), to: localDate(today) }
}

const input = 'w-full text-sm border border-line-control rounded-xl px-3 py-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 text-divoc-ink'
const label = 'block text-xs font-medium text-slate-500 mb-1'

function Stat({ label: statLabel, value, tone }: { label: string; value: string; tone?: 'positive' | 'negative' }) {
  return (
    <div className="rounded-2xl bg-white p-5 shadow-lux">
      <p className="mb-2 text-xs text-content-secondary">{statLabel}</p>
      <p className={`text-2xl font-bold ${tone === 'positive' ? 'text-emerald-600' : tone === 'negative' ? 'text-red-600' : 'text-divoc-ink'}`}>
        {value}
      </p>
    </div>
  )
}

function CategoryBreakdown({ title, rows }: { title: string; rows: [string, number][] }) {
  if (rows.length === 0) return null
  return (
    <div className="rounded-2xl bg-white p-5 shadow-lux">
      <p className="mb-4 text-sm font-semibold text-divoc-ink">{title}</p>
      <div className="space-y-2">
        {rows.map(([category, amount]) => (
          <div key={category} className="flex items-center justify-between text-sm">
            <span className="text-slate-600">
              {ACCOUNTING_ENTRY_CATEGORY_LABELS[category as AccountingEntryCategory] ?? category}
            </span>
            <span className="font-medium text-divoc-ink">{fmt.currency(amount)}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

// ---------- Entry Modal (create / edit) ----------

function EntryModal({
  entry, vehicles, drivers, onClose, onSaved,
}: {
  entry: AccountingEntry | null
  vehicles: VehicleSummary[]
  drivers: DriverSummary[]
  onClose: () => void
  onSaved: () => void
}) {
  const [type, setType] = useState<AccountingEntryType>(entry?.type ?? 'expense')
  const [category, setCategory] = useState<AccountingEntryCategory>(
    entry?.category ?? ACCOUNTING_CATEGORIES_BY_TYPE.expense[0],
  )
  const [amount, setAmount] = useState(entry?.amount ?? '')
  const [description, setDescription] = useState(entry?.description ?? '')
  const [occurredAt, setOccurredAt] = useState(entry ? localDate(new Date(entry.occurredAt)) : localDate())
  const [paymentMethod, setPaymentMethod] = useState(entry?.paymentMethod ?? '')
  const [vehicleId, setVehicleId] = useState(entry?.vehicleId ?? '')
  const [driverId, setDriverId] = useState(entry?.driverId ?? '')
  const [receiptUrl, setReceiptUrl] = useState(entry?.receiptUrl ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  function changeType(next: AccountingEntryType) {
    setType(next)
    setCategory(ACCOUNTING_CATEGORIES_BY_TYPE[next][0])
  }

  async function submit() {
    if (!amount || !description.trim()) {
      setError('Completa el monto y la descripción.')
      return
    }
    setBusy(true); setError('')
    try {
      const payload = {
        type,
        category,
        amount: parseFloat(amount),
        description: description.trim(),
        occurredAt: toIso(occurredAt),
        paymentMethod: paymentMethod || undefined,
        vehicleId: vehicleId || undefined,
        driverId: driverId || undefined,
        receiptUrl: receiptUrl.trim() || undefined,
      }
      if (entry) await api.accounting.update(entry.id, payload)
      else await api.accounting.create(payload)
      onSaved(); onClose()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title={entry ? 'Editar movimiento' : 'Nuevo movimiento'} onClose={onClose} size="lg">
      {error && <p className="mb-4 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-500">{error}</p>}
      <div className="space-y-4">
        <div>
          <p className={label}>Tipo *</p>
          <div className="flex rounded-xl border border-slate-200 bg-slate-50 p-1">
            {ACCOUNTING_ENTRY_TYPES.map(t => (
              <button
                key={t}
                type="button"
                onClick={() => changeType(t)}
                className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  type === t
                    ? t === 'income' ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white'
                    : 'text-slate-500 hover:bg-white'
                }`}
              >
                {ACCOUNTING_ENTRY_TYPE_LABELS[t]}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="col-span-2">
            <label className={label} htmlFor="entry-category">Categoría *</label>
            <select id="entry-category" className={input} value={category} onChange={e => setCategory(e.target.value as AccountingEntryCategory)}>
              {ACCOUNTING_CATEGORIES_BY_TYPE[type].map(c => (
                <option key={c} value={c}>{ACCOUNTING_ENTRY_CATEGORY_LABELS[c]}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={label} htmlFor="entry-amount">Monto (MXN) *</label>
            <input id="entry-amount" type="number" min="0" step="0.01" className={input} value={amount} onChange={e => setAmount(e.target.value)} placeholder="0.00" />
          </div>
          <div>
            <label className={label} htmlFor="entry-date">Fecha *</label>
            <input id="entry-date" type="date" className={input} value={occurredAt} onChange={e => setOccurredAt(e.target.value)} />
          </div>
          <div>
            <label className={label} htmlFor="entry-method">Forma de pago</label>
            <select id="entry-method" className={input} value={paymentMethod} onChange={e => setPaymentMethod(e.target.value)}>
              <option value="">— Sin especificar —</option>
              {Object.entries(PAYMENT_METHOD_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </div>
          <div>
            <label className={label} htmlFor="entry-vehicle">Unidad (opcional)</label>
            <select id="entry-vehicle" className={input} value={vehicleId} onChange={e => setVehicleId(e.target.value)}>
              <option value="">— Ninguna —</option>
              {vehicles.map(v => <option key={v.id} value={v.id}>{v.plate} — {v.brand} {v.model}</option>)}
            </select>
          </div>
          <div>
            <label className={label} htmlFor="entry-driver">Chofer (opcional)</label>
            <select id="entry-driver" className={input} value={driverId} onChange={e => setDriverId(e.target.value)}>
              <option value="">— Ninguno —</option>
              {drivers.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <div className="col-span-2">
            <label className={label} htmlFor="entry-receipt">URL de comprobante (opcional)</label>
            <input id="entry-receipt" className={input} value={receiptUrl} onChange={e => setReceiptUrl(e.target.value)} placeholder="https://…" />
          </div>
          <div className="col-span-2">
            <label className={label} htmlFor="entry-description">Descripción *</label>
            <input id="entry-description" className={input} value={description} onChange={e => setDescription(e.target.value)} placeholder="Detalle del movimiento" />
          </div>
        </div>

        <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
          <button onClick={onClose} className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm text-slate-600 hover:border-slate-300">
            Cancelar
          </button>
          <button onClick={submit} disabled={busy}
            className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-divoc-gold to-divoc-gold-2 px-5 py-2.5 text-sm font-semibold text-divoc-navy disabled:opacity-50">
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {entry ? 'Guardar cambios' : 'Registrar movimiento'}
          </button>
        </div>
      </div>
    </Modal>
  )
}

// ---------- Movimientos tab ----------

function MovimientosTab({ vehicles, drivers }: { vehicles: VehicleSummary[]; drivers: DriverSummary[] }) {
  const connectionState = useOpsConnectionState()
  const [result, setResult] = useState<Paginated<AccountingEntry> | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [page, setPage] = useState(1)
  const [editing, setEditing] = useState<AccountingEntry | null | 'new'>(null)

  const load = useCallback(() => {
    setLoading(true); setError('')
    const params: Record<string, string | number> = { page, limit: 20 }
    if (typeFilter) params.type = typeFilter
    api.accounting.list(params)
      .then(setResult)
      .catch(e => setError((e as Error).message))
      .finally(() => setLoading(false))
  }, [page, typeFilter])

  useEffect(() => { load() }, [load])
  useRealtimeRefresh(['accounting', 'payments', 'vehicle-expenses', 'fuel-logs'], load, { connectionState })

  async function remove(id: string) {
    if (!window.confirm('¿Eliminar este movimiento? Esta acción no se puede deshacer.')) return
    try {
      await api.accounting.delete(id)
      load()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <select className={`${input} w-auto`} value={typeFilter} onChange={e => { setTypeFilter(e.target.value); setPage(1) }}>
          <option value="">Todos los movimientos</option>
          {ACCOUNTING_ENTRY_TYPES.map(t => <option key={t} value={t}>{ACCOUNTING_ENTRY_TYPE_LABELS[t]}</option>)}
        </select>
        <button onClick={() => setEditing('new')}
          className="ml-auto flex items-center gap-2 rounded-xl bg-gradient-to-r from-divoc-gold to-divoc-gold-2 px-4 py-2 text-sm font-semibold text-divoc-navy shadow-gold hover:opacity-90">
          <Plus className="h-4 w-4" /> Nuevo movimiento
        </button>
      </div>

      {error && <p className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-500">{error}</p>}

      <div className="overflow-x-auto rounded-2xl bg-white shadow-lux">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-100">
              {['Tipo', 'Categoría', 'Fecha', 'Descripción', 'Monto', ''].map(h => (
                <th key={h} className="whitespace-nowrap px-5 py-3.5 text-left text-xs font-semibold uppercase tracking-wide text-content-secondary">{h}</th>
              ))}
            </tr>
          </thead>
          {loading ? (
            <SkeletonRow cols={6} />
          ) : !result?.data.length ? (
            <EmptyState title="Sin movimientos registrados" subtitle="Nómina, renta, honorarios e ingresos no operativos aparecerán aquí." />
          ) : (
            <tbody className="divide-y divide-slate-50">
              {result.data.map(e => (
                <tr key={e.id}>
                  <td className="px-5 py-4">
                    <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${e.type === 'income' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>
                      {ACCOUNTING_ENTRY_TYPE_LABELS[e.type]}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-divoc-ink">{ACCOUNTING_ENTRY_CATEGORY_LABELS[e.category]}</td>
                  <td className="px-5 py-4 text-xs text-slate-500">{fmt.date(e.occurredAt)}</td>
                  <td className="px-5 py-4 text-slate-600">{e.description}</td>
                  <td className={`px-5 py-4 font-semibold ${e.type === 'income' ? 'text-emerald-600' : 'text-red-600'}`}>
                    {e.type === 'income' ? '+' : '−'} {fmt.currencyDecimal(e.amount)}
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex items-center justify-end gap-2">
                      <button onClick={() => setEditing(e)} className="rounded-lg p-1.5 text-content-secondary hover:bg-slate-100 hover:text-divoc-ink">
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button onClick={() => remove(e.id)} className="rounded-lg p-1.5 text-content-secondary hover:bg-red-50 hover:text-red-600">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          )}
        </table>
      </div>

      {result && (
        <Pagination page={page} totalPages={result.meta.totalPages} onChange={setPage} />
      )}

      {editing && (
        <EntryModal
          entry={editing === 'new' ? null : editing}
          vehicles={vehicles}
          drivers={drivers}
          onClose={() => setEditing(null)}
          onSaved={load}
        />
      )}
    </div>
  )
}

function PropinasTab() {
  const connectionState = useOpsConnectionState()
  const [tips, setTips] = useState<PendingTip[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)

  const load = useCallback(() => {
    setLoading(true)
    api.accounting.pendingTips()
      .then(result => setTips(result.tips))
      .catch(e => setError((e as Error).message))
      .finally(() => setLoading(false))
  }, [])
  useEffect(() => { load() }, [load])
  useRealtimeRefresh(['accounting', 'payments'], load, { connectionState })

  async function settle(serviceId: string) {
    if (!window.confirm('¿Confirmar que esta propina ya fue entregada y conciliada?')) return
    setBusyId(serviceId); setError('')
    try {
      await api.accounting.settleTip(serviceId)
      load()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusyId(null)
    }
  }

  const total = tips.reduce((sum, tip) => sum + Number(tip.tip), 0)
  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white p-5 shadow-lux">
        <p className="text-xs text-content-secondary">Propinas cobradas pendientes de entregar</p>
        <p className="text-2xl font-bold text-divoc-ink">{fmt.currency(total)}</p>
      </div>
      {error && <p className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-500">{error}</p>}
      <div className="overflow-x-auto rounded-2xl bg-white shadow-lux">
        <table className="w-full text-sm">
          <thead><tr className="border-b border-slate-100">
            {['Servicio', 'Pasajero', 'Chofer', 'Cobrado', 'Propina', ''].map(h => (
              <th key={h} className="px-5 py-3.5 text-left text-xs font-semibold uppercase tracking-wide text-content-secondary">{h}</th>
            ))}
          </tr></thead>
          <tbody className="divide-y divide-slate-50">
            {loading ? <tr><td colSpan={6} className="p-8 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin" /></td></tr>
            : tips.length === 0 ? <tr><td colSpan={6} className="p-8 text-center text-content-secondary">No hay propinas pendientes.</td></tr>
            : tips.map(tip => (
              <tr key={tip.id}>
                <td className="px-5 py-4 font-mono text-xs">{tip.reservation.folio}</td>
                <td className="px-5 py-4">{tip.reservation.passengerName}</td>
                <td className="px-5 py-4">{tip.reservation.driver?.name ?? '—'}</td>
                <td className="px-5 py-4 text-xs text-slate-500">{fmt.date(tip.paidAt)}</td>
                <td className="px-5 py-4 font-semibold">{fmt.currencyDecimal(tip.tip)}</td>
                <td className="px-5 py-4 text-right">
                  <button onClick={() => settle(tip.id)} disabled={busyId === tip.id}
                    className="rounded-lg bg-divoc-navy px-3 py-2 text-xs font-semibold text-white disabled:opacity-40">
                    {busyId === tip.id ? 'Guardando…' : 'Marcar entregada'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// ---------- Period picker (shared by Resultados / Flujo) ----------

function PeriodPicker({ preset, from, to, onPreset, onFrom, onTo }: {
  preset: Preset; from: string; to: string
  onPreset: (p: Preset) => void; onFrom: (v: string) => void; onTo: (v: string) => void
}) {
  const fieldId = useId()
  return (
    <div className="mb-6 flex flex-wrap items-end gap-3 rounded-2xl bg-white p-5 shadow-lux">
      <div className="flex rounded-xl border border-slate-200 bg-slate-50 p-1">
        {(['weekly', 'monthly', 'custom'] as const).map(p => (
          <button key={p} onClick={() => onPreset(p)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${preset === p ? 'bg-divoc-navy text-white' : 'text-slate-500 hover:bg-white'}`}>
            {p === 'weekly' ? 'Últimos 7 días' : p === 'monthly' ? 'Mes actual' : 'Rango libre'}
          </button>
        ))}
      </div>
      <div>
        <label className={label} htmlFor={`${fieldId}-desde`}>Desde</label>
        <input id={`${fieldId}-desde`} type="date" className={input} value={from} onChange={e => { onFrom(e.target.value); onPreset('custom') }} />
      </div>
      <div>
        <label className={label} htmlFor={`${fieldId}-hasta`}>Hasta</label>
        <input id={`${fieldId}-hasta`} type="date" className={input} value={to} onChange={e => { onTo(e.target.value); onPreset('custom') }} />
      </div>
    </div>
  )
}

// ---------- Estado de Resultados tab ----------

function ResultadosTab() {
  const [preset, setPreset] = useState<Preset>('monthly')
  const [from, setFrom] = useState(rangeForPreset('monthly').from)
  const [to, setTo] = useState(rangeForPreset('monthly').to)
  const [statement, setStatement] = useState<IncomeStatement | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  function applyPreset(next: Preset) {
    setPreset(next)
    if (next === 'custom') return
    const range = rangeForPreset(next)
    setFrom(range.from); setTo(range.to)
  }

  useEffect(() => {
    setLoading(true); setError('')
    api.accounting.incomeStatement({ from: toIso(from), to: toIso(to, true) })
      .then(setStatement)
      .catch(e => setError((e as Error).message))
      .finally(() => setLoading(false))
  }, [from, to])

  const incomeRows = useMemo(
    () => statement ? Object.entries(statement.income.otherByCategory).sort(([, a], [, b]) => b - a) : [],
    [statement],
  )
  const expenseRows = useMemo(
    () => statement ? Object.entries(statement.expenses.general.byCategory).sort(([, a], [, b]) => b - a) : [],
    [statement],
  )

  return (
    <div>
      <PeriodPicker preset={preset} from={from} to={to} onPreset={applyPreset} onFrom={setFrom} onTo={setTo} />
      {error && <p className="mb-4 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-500">{error}</p>}
      {loading ? (
        <Loader2 className="mx-auto h-6 w-6 animate-spin text-content-secondary" />
      ) : statement && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
            <Stat label="Ingresos por viajes" value={fmt.currency(statement.income.trips)} />
            <Stat label="Propinas (no ingreso)" value={fmt.currency(statement.income.tips)} />
            <Stat label="Otros ingresos" value={fmt.currency(statement.income.other)} />
            <Stat label="Egresos totales" value={fmt.currency(statement.expenses.total)} />
            <Stat label="Utilidad neta" value={fmt.currency(statement.netIncome)} tone={statement.netIncome >= 0 ? 'positive' : 'negative'} />
          </div>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
            <Stat label="Gastos operativos (flota)" value={fmt.currency(statement.expenses.operating.total)} />
            <Stat label="Combustible" value={fmt.currency(statement.expenses.operating.fuel)} />
            <Stat label="Mantenimiento" value={fmt.currency(statement.expenses.operating.patrimonial)} />
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <CategoryBreakdown title="Otros ingresos por categoría" rows={incomeRows} />
            <CategoryBreakdown title="Egresos generales por categoría" rows={expenseRows} />
          </div>
        </div>
      )}
    </div>
  )
}

// ---------- Balance General tab ----------

function BalanceTab() {
  const fieldId = useId()
  const [asOf, setAsOf] = useState(localDate())
  const [balanceSheet, setBalanceSheet] = useState<BalanceSheet | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    setLoading(true); setError('')
    api.accounting.balanceSheet({ asOf: toIso(asOf, true) })
      .then(setBalanceSheet)
      .catch(e => setError((e as Error).message))
      .finally(() => setLoading(false))
  }, [asOf])

  return (
    <div>
      <div className="mb-6 flex items-end gap-3 rounded-2xl bg-white p-5 shadow-lux">
        <div>
          <label className={label} htmlFor={`${fieldId}-al-dia-de`}>Al día de</label>
          <input id={`${fieldId}-al-dia-de`} type="date" className={input} value={asOf} onChange={e => setAsOf(e.target.value)} />
        </div>
      </div>

      {error && <p className="mb-4 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-500">{error}</p>}

      {loading ? (
        <Loader2 className="mx-auto h-6 w-6 animate-spin text-content-secondary" />
      ) : balanceSheet && (
        <div className="space-y-6">
          <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div className="space-y-1 text-sm text-amber-800">
              {balanceSheet.notes.map((note, i) => <p key={i}>{note}</p>)}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            <div className="rounded-2xl bg-white p-5 shadow-lux">
              <p className="mb-4 text-sm font-semibold text-divoc-ink">Activo</p>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between"><span className="text-slate-500">Caja y bancos (estimado)</span><span className="font-medium text-divoc-ink">{fmt.currency(balanceSheet.assets.cash)}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Cuentas por cobrar</span><span className="font-medium text-divoc-ink">{fmt.currency(balanceSheet.assets.accountsReceivable)}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Activo fijo</span><span className="font-medium text-divoc-ink">{fmt.currency(balanceSheet.assets.fixedAssets)}</span></div>
                <div className="flex justify-between border-t border-slate-100 pt-2 font-semibold"><span>Total activo</span><span>{fmt.currency(balanceSheet.assets.total)}</span></div>
              </div>
            </div>
            <div className="rounded-2xl bg-white p-5 shadow-lux">
              <p className="mb-4 text-sm font-semibold text-divoc-ink">Pasivo</p>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between"><span className="text-slate-500">Cuentas por pagar</span><span className="font-medium text-divoc-ink">{fmt.currency(balanceSheet.liabilities.accountsPayable)}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Propinas por pagar</span><span className="font-medium text-divoc-ink">{fmt.currency(balanceSheet.liabilities.tipsPayable)}</span></div>
                <div className="flex justify-between border-t border-slate-100 pt-2 font-semibold"><span>Total pasivo</span><span>{fmt.currency(balanceSheet.liabilities.total)}</span></div>
              </div>
            </div>
            <div className="rounded-2xl bg-white p-5 shadow-lux">
              <p className="mb-4 text-sm font-semibold text-divoc-ink">Capital</p>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between border-t border-slate-100 pt-2 font-semibold"><span>Total capital (residual)</span><span>{fmt.currency(balanceSheet.equity.total)}</span></div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ---------- Flujo de Efectivo tab ----------

function FlujoTab() {
  const [preset, setPreset] = useState<Preset>('monthly')
  const [from, setFrom] = useState(rangeForPreset('monthly').from)
  const [to, setTo] = useState(rangeForPreset('monthly').to)
  const [cashFlow, setCashFlow] = useState<CashFlowStatement | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  function applyPreset(next: Preset) {
    setPreset(next)
    if (next === 'custom') return
    const range = rangeForPreset(next)
    setFrom(range.from); setTo(range.to)
  }

  useEffect(() => {
    setLoading(true); setError('')
    api.accounting.cashFlow({ from: toIso(from), to: toIso(to, true) })
      .then(setCashFlow)
      .catch(e => setError((e as Error).message))
      .finally(() => setLoading(false))
  }, [from, to])

  return (
    <div>
      <PeriodPicker preset={preset} from={from} to={to} onPreset={applyPreset} onFrom={setFrom} onTo={setTo} />
      {error && <p className="mb-4 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-500">{error}</p>}
      {loading ? (
        <Loader2 className="mx-auto h-6 w-6 animate-spin text-content-secondary" />
      ) : cashFlow && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
            <Stat label="Entradas de efectivo" value={fmt.currency(cashFlow.operating.in.total)} tone="positive" />
            <Stat label="Salidas de efectivo" value={fmt.currency(cashFlow.operating.out.total)} tone="negative" />
            <Stat label="Flujo neto" value={fmt.currency(cashFlow.netCashFlow)} tone={cashFlow.netCashFlow >= 0 ? 'positive' : 'negative'} />
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-2xl bg-white p-5 shadow-lux">
              <p className="mb-4 text-sm font-semibold text-divoc-ink">Entradas</p>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between"><span className="text-slate-500">Cobros de viajes</span><span className="font-medium text-divoc-ink">{fmt.currency(cashFlow.operating.in.tripCollections)}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Propinas cobradas</span><span className="font-medium text-divoc-ink">{fmt.currency(cashFlow.operating.in.tipCollections)}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Otros ingresos</span><span className="font-medium text-divoc-ink">{fmt.currency(cashFlow.operating.in.otherIncome)}</span></div>
              </div>
            </div>
            <div className="rounded-2xl bg-white p-5 shadow-lux">
              <p className="mb-4 text-sm font-semibold text-divoc-ink">Salidas</p>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between"><span className="text-slate-500">Gastos de flota</span><span className="font-medium text-divoc-ink">{fmt.currency(cashFlow.operating.out.vehicleExpenses)}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Combustible</span><span className="font-medium text-divoc-ink">{fmt.currency(cashFlow.operating.out.fuel)}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Mantenimiento</span><span className="font-medium text-divoc-ink">{fmt.currency(cashFlow.operating.out.patrimonial)}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Egresos generales</span><span className="font-medium text-divoc-ink">{fmt.currency(cashFlow.operating.out.generalExpenses)}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Propinas entregadas</span><span className="font-medium text-divoc-ink">{fmt.currency(cashFlow.operating.out.tipSettlements)}</span></div>
              </div>
            </div>
          </div>
          <p className="text-xs text-content-secondary">{cashFlow.note}</p>
        </div>
      )}
    </div>
  )
}

// ---------- Page ----------

export default function Contabilidad() {
  const [tab, setTab] = useState<Tab>('movimientos')
  const [vehicles, setVehicles] = useState<VehicleSummary[]>([])
  const [drivers, setDrivers] = useState<DriverSummary[]>([])

  useEffect(() => {
    api.vehicles.list({ limit: 100 }).then(r => setVehicles(r.data)).catch(() => {})
    api.drivers.list({ limit: 100 }).then(r => setDrivers(r.data)).catch(() => {})
  }, [])

  const tabs: { key: Tab; label: string }[] = [
    { key: 'movimientos', label: 'Movimientos' },
    { key: 'propinas', label: 'Propinas' },
    { key: 'resultados', label: 'Estado de Resultados' },
    { key: 'balance', label: 'Balance General' },
    { key: 'flujo', label: 'Flujo de Efectivo' },
  ]

  return (
    <>
      <TopBar title="Contabilidad" subtitle="Ingresos, egresos y estados financieros gerenciales de DIVOC">
        <ExportButtons reportKey={tab === 'resultados' ? 'income_statement' : tab === 'balance' ? 'balance_sheet' : tab === 'flujo' ? 'cash_flow' : 'accounting_entries'} compact />
      </TopBar>
      <div className="p-8">
        <div className="mb-6 flex items-center gap-2 rounded-2xl bg-white p-1.5 shadow-lux">
          {tabs.map(t => (
            <button key={t.key} onClick={() => setTab(t.key)}
              className={`flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition ${
                tab === t.key ? 'bg-divoc-navy text-white' : 'text-slate-500 hover:bg-slate-50'
              }`}>
              {t.key === 'movimientos' && <Calculator className="h-4 w-4" />}
              {t.key === 'propinas' && <HandCoins className="h-4 w-4" />}
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'movimientos' && <MovimientosTab vehicles={vehicles} drivers={drivers} />}
        {tab === 'propinas' && <PropinasTab />}
        {tab === 'resultados' && <ResultadosTab />}
        {tab === 'balance' && <BalanceTab />}
        {tab === 'flujo' && <FlujoTab />}
      </div>
    </>
  )
}
