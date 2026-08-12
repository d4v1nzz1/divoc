import { useState } from 'react'
import { Loader2, Wallet, AlertTriangle } from 'lucide-react'
import { api } from '@/lib/api'
import { fmt } from '@/lib/format'

interface Props {
  reservationId: string
  authorizedAmount: string | null
  authorizedAt: string | null
  authorizedBy: { id: string; name: string } | null
  hasService: boolean
  onAuthorized: (amount: string, at: string, by: { id: string; name: string } | null) => void
}

// Shared by Reservaciones.tsx (detail modal) and TripDetailPanel.tsx (Centro de
// Control) — same endpoint, same field, editable from either surface.
export default function AuthorizedAmountEditor({
  reservationId, authorizedAmount, authorizedAt, authorizedBy, hasService, onAuthorized,
}: Props) {
  const [value, setValue] = useState(authorizedAmount ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (hasService) return null

  async function save() {
    const amount = parseFloat(value)
    if (Number.isNaN(amount) || amount < 0) {
      setError('Ingrese un monto válido.')
      return
    }
    setBusy(true); setError('')
    try {
      const { reservation } = await api.reservations.authorizeAmount(reservationId, amount)
      onAuthorized(reservation.authorizedAmount ?? '', reservation.authorizedAt ?? '', reservation.authorizedBy)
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
        <p className="text-sm font-semibold text-divoc-ink">Monto autorizado (cobro directo)</p>
      </div>
      <div className="flex items-center gap-2">
        <input
          type="number" min="0" step="0.01" value={value}
          onChange={e => setValue(e.target.value)}
          placeholder="0.00"
          className="w-32 rounded-lg border border-line-control px-3 py-2 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
        />
        <button
          onClick={save}
          disabled={busy || !value}
          className="flex items-center gap-1.5 rounded-lg bg-divoc-gold px-3 py-2 text-xs font-semibold text-divoc-navy hover:opacity-90 transition disabled:opacity-40"
        >
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Guardar'}
        </button>
      </div>
      {error && <p className="mt-1.5 text-xs text-red-600">{error}</p>}
      {authorizedAmount ? (
        <p className="mt-2 text-xs text-slate-500">
          Autorizado por {authorizedBy?.name ?? '—'} el {authorizedAt ? fmt.datetime(authorizedAt) : '—'}
        </p>
      ) : (
        <p className="mt-2 flex items-center gap-1.5 text-xs text-amber-600">
          <AlertTriangle className="h-3.5 w-3.5" />
          Sin autorizar — el chofer no podrá registrar el cobro hasta que se capture este monto.
        </p>
      )}
    </div>
  )
}
