import { useEffect, useState } from 'react'
import { CheckCircle2, Loader2 } from 'lucide-react'
import {
  DIRECT_PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  type DirectPaymentMethod,
} from '@divoc/shared-types'
import { api } from '@/lib/api'

interface Props {
  reservationId: string
  folio: string
  value: DirectPaymentMethod | null
  disabled: boolean
  onSaved: () => Promise<void>
}

export default function DirectPaymentMethodEditor({
  reservationId,
  folio,
  value,
  disabled,
  onSaved,
}: Props) {
  const [paymentMethod, setPaymentMethod] = useState<DirectPaymentMethod | ''>(value ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => setPaymentMethod(value ?? ''), [value])

  async function save() {
    if (!paymentMethod || paymentMethod === value) return
    setBusy(true)
    setError('')
    try {
      await api.reservations.setDirectPaymentMethod(reservationId, paymentMethod)
      await onSaved()
    } catch (reason) {
      setError((reason as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid gap-3 border-t border-slate-100 px-4 py-3 first:border-t-0 sm:grid-cols-[minmax(0,1fr)_minmax(220px,280px)_auto] sm:items-end">
      <div>
        <p className="text-xs font-semibold text-divoc-ink">{folio}</p>
        <p className="mt-0.5 text-ops-caption text-content-secondary">Cobro directo</p>
      </div>
      <label className="block text-xs font-medium text-slate-600">
        Forma de pago
        <select
          value={paymentMethod}
          onChange={event => {
            setPaymentMethod(event.target.value as DirectPaymentMethod | '')
            setError('')
          }}
          disabled={disabled || busy}
          className="mt-1 w-full rounded-lg border border-line-control bg-white px-3 py-2 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 disabled:bg-slate-100"
        >
          <option value="">Seleccione una opción</option>
          {DIRECT_PAYMENT_METHODS.map(method => (
            <option key={method} value={method}>{PAYMENT_METHOD_LABELS[method]}</option>
          ))}
        </select>
      </label>
      <button
        type="button"
        onClick={() => void save()}
        disabled={disabled || busy || !paymentMethod || paymentMethod === value}
        className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg bg-divoc-gold px-3 py-2 text-xs font-semibold text-divoc-navy transition hover:brightness-95 disabled:opacity-40"
      >
        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : value === paymentMethod && value ? <CheckCircle2 className="h-3.5 w-3.5" /> : null}
        {value === paymentMethod && value ? 'Guardada' : 'Guardar'}
      </button>
      {error && <p role="alert" className="text-xs text-red-600 sm:col-span-3">{error}</p>}
    </div>
  )
}
