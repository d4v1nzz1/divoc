import { useState } from 'react'
import { Loader2, Wallet, AlertTriangle } from 'lucide-react'
import { api } from '@/lib/api'
import { fmt } from '@/lib/format'
import {
  DIRECT_PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  type DirectPaymentMethod,
} from '@divoc/shared-types'

interface Props {
  reservationId: string
  authorizedAmount: string | null
  authorizedPaymentMethod: DirectPaymentMethod | null
  authorizedAt: string | null
  authorizedBy: { id: string; name: string } | null
  hasService: boolean
  onAuthorized: (
    amount: string,
    paymentMethod: DirectPaymentMethod,
    at: string,
    by: { id: string; name: string } | null,
  ) => void
}

// Shared by Reservaciones.tsx (detail modal) and TripDetailPanel.tsx (Centro de
// Control) — same endpoint, same field, editable from either surface.
export default function AuthorizedAmountEditor({
  reservationId, authorizedAmount, authorizedPaymentMethod, authorizedAt, authorizedBy, hasService, onAuthorized,
}: Props) {
  const [value, setValue] = useState(authorizedAmount ?? '')
  const [paymentMethod, setPaymentMethod] = useState<DirectPaymentMethod | ''>(authorizedPaymentMethod ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (hasService) return null

  async function save() {
    const amount = parseFloat(value)
    if (Number.isNaN(amount) || amount < 0) {
      setError('Ingrese un monto válido.')
      return
    }
    if (!paymentMethod) {
      setError('Seleccione una forma de pago.')
      return
    }
    setBusy(true); setError('')
    try {
      const { reservation } = await api.reservations.authorizeAmount(reservationId, amount, paymentMethod)
      onAuthorized(
        reservation.authorizedAmount ?? '',
        paymentMethod,
        reservation.authorizedAt ?? '',
        reservation.authorizedBy,
      )
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
      <div className="mb-2 flex items-center gap-2">
        <Wallet className="h-4 w-4 text-divoc-gold" />
        <p className="text-sm font-semibold text-divoc-ink">Subtotal autorizado (cobro directo)</p>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="block">
          <span className="mb-1 block text-xs text-slate-500">Cotización + waiting + ajuste</span>
          <input
            type="number" min="0" step="0.01" value={value}
            onChange={e => setValue(e.target.value)}
            placeholder="0.00"
            className="w-full rounded-lg border border-line-control px-3 py-2 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 sm:w-32"
          />
        </label>
        <label className="block sm:min-w-52">
          <span className="mb-1 block text-xs text-slate-500">Forma de pago</span>
          <select
            value={paymentMethod}
            onChange={e => setPaymentMethod(e.target.value as DirectPaymentMethod | '')}
            className="w-full rounded-lg border border-line-control bg-white px-3 py-2 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
          >
            <option value="">Seleccione una opción</option>
            {DIRECT_PAYMENT_METHODS.map(method => (
              <option key={method} value={method}>{PAYMENT_METHOD_LABELS[method]}</option>
            ))}
          </select>
        </label>
        <button
          onClick={save}
          disabled={busy || !value || !paymentMethod}
          className="flex items-center gap-1.5 rounded-lg bg-divoc-gold px-3 py-2 text-xs font-semibold text-divoc-navy hover:opacity-90 transition disabled:opacity-40"
        >
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Guardar'}
        </button>
      </div>
      <p className="mt-2 text-xs text-slate-500">El sistema agregará propina, servicio contractual, recargo FdH e IVA conforme a las condiciones del servicio.</p>
      {error && <p className="mt-1.5 text-xs text-red-600">{error}</p>}
      {authorizedAmount && authorizedPaymentMethod ? (
        <p className="mt-2 text-xs text-slate-500">
          Autorizado por {authorizedBy?.name ?? '—'} el {authorizedAt ? fmt.datetime(authorizedAt) : '—'}
          {' · '}{PAYMENT_METHOD_LABELS[authorizedPaymentMethod]}
        </p>
      ) : (
        <p className="mt-2 flex items-center gap-1.5 text-xs text-amber-600">
          <AlertTriangle className="h-3.5 w-3.5" />
          Sin autorizar — el chofer no podrá registrar el cobro hasta que se guarden monto y forma de pago.
        </p>
      )}
    </div>
  )
}
