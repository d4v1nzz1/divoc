import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { PAYMENT_METHODS, PAYMENT_METHOD_LABELS } from '@divoc/shared-types'
import { ArrowLeft, Loader2, AlertTriangle, WifiOff } from 'lucide-react'
import { api, isRetryableError } from '@/lib/api'
import type { Trip } from '@/types'

function currency(amount: number): string {
  return amount.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })
}

export default function CobroDirecto() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [trip, setTrip] = useState<Trip | null>(null)
  const [loading, setLoading] = useState(true)
  const [tip, setTip] = useState('0')
  const [paymentMethod, setPaymentMethod] = useState<string>(PAYMENT_METHODS[0])
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [loadFailed, setLoadFailed] = useState(false)

  // Same rule as TripDetail: only a definitive answer (404/403/401) sends the
  // driver away; a dropped connection keeps him here with a retry.
  const load = useCallback(async () => {
    if (!id) return
    setLoading(true)
    try {
      const { trip: value } = await api.getMyTrip(id)
      setTrip(value)
      setLoadFailed(false)
    } catch (e) {
      if (isRetryableError(e)) setLoadFailed(true)
      else navigate('/', { replace: true })
    } finally {
      setLoading(false)
    }
  }, [id, navigate])

  useEffect(() => { void load() }, [load])

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-divoc-gold border-t-transparent" />
      </div>
    )
  }
  if (loadFailed && !trip) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-red-500/30 bg-red-500/10">
          <WifiOff className="h-7 w-7 text-red-400" />
        </div>
        <p className="font-medium text-white">No pudimos abrir el cobro</p>
        <p className="mt-1 max-w-xs text-sm text-white/60">
          No se registró nada todavía. Revisa tu conexión e inténtalo otra vez.
        </p>
        <button
          type="button"
          onClick={() => void load()}
          className="mt-5 min-h-14 w-full max-w-xs rounded-xl bg-divoc-gold text-base font-semibold text-divoc-navy"
        >
          Reintentar
        </button>
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="mt-3 min-h-14 w-full max-w-xs rounded-xl border border-white/10 text-base font-medium text-white/60"
        >
          Volver
        </button>
      </div>
    )
  }
  if (!trip) return null

  const authorizedAmount = trip.authorizedAmount ? parseFloat(trip.authorizedAmount) : null
  const tipAllowed = trip.client?.tipAllowed !== false
  // `parseFloat(tip) || 0` used to swallow "abc" as 0 and let "-50" through,
  // silently subtracting from the total. Both are now blocked before sending.
  const tipRaw = tip.trim()
  const tipParsed = tipRaw === '' ? 0 : Number(tipRaw)
  const tipInvalid = tipAllowed && (!Number.isFinite(tipParsed) || tipParsed < 0)
  const tipValue = tipInvalid ? 0 : tipParsed
  const total = authorizedAmount !== null ? authorizedAmount + (tipAllowed ? tipValue : 0) : null

  async function submit() {
    if (!trip || authorizedAmount === null) return
    if (tipInvalid) {
      setError('La propina debe ser un monto en pesos igual o mayor a cero.')
      return
    }
    setBusy(true); setError('')
    try {
      await api.collectPayment(trip.id, {
        tip: tipAllowed ? tipValue : 0,
        paymentMethod,
        notes: notes.trim() || undefined,
      })
      navigate(-1)
    } catch (e) {
      // No idempotency key yet (UX-230), so a blind retry could double-register
      // the payment. Say so instead of inviting one.
      setError(isRetryableError(e)
        ? 'No pudimos confirmar el cobro. Revisa tu conexión y confirma con Control antes de volver a intentar.'
        : 'Operaciones rechazó el cobro. Revisa la propina y la forma de pago, o habla con Control.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-5 px-4 py-6 pb-28">
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => navigate(-1)} aria-label="Volver"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-divoc-surface">
          <ArrowLeft className="h-6 w-6 text-white/60" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="font-mono text-xs text-white/60">{trip.folio}</p>
          <h1 className="truncate text-lg font-bold leading-tight text-white">Registrar Cobro</h1>
        </div>
      </div>

      {authorizedAmount === null ? (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-400/30 bg-amber-400/10 px-4 py-4">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
          <div>
            <p className="font-semibold text-amber-200">Operaciones aún no autoriza el monto</p>
            <p className="text-sm text-amber-300/70">Contacte a Control antes de continuar.</p>
          </div>
        </div>
      ) : (
        <>
          <div className="rounded-2xl border border-white/10 bg-divoc-surface px-4 py-4">
            <p className="text-xs text-white/60">Monto autorizado por operaciones</p>
            <p className="text-3xl font-bold tabular-nums text-divoc-gold">{currency(authorizedAmount)}</p>
          </div>

          {tipAllowed ? (
            <div className="space-y-2 rounded-2xl border border-white/10 bg-divoc-surface px-4 py-4">
              <label htmlFor="cobro-propina" className="text-xs font-semibold uppercase tracking-widest text-white/60">Propina (opcional)</label>
              <input
                id="cobro-propina"
                type="number" min="0" step="0.01" inputMode="decimal" value={tip}
                onChange={e => setTip(e.target.value)}
                aria-invalid={tipInvalid}
                aria-describedby={tipInvalid ? 'cobro-propina-error' : undefined}
                className={`min-h-14 w-full rounded-xl border bg-black/20 px-3 text-base text-white focus:outline-none focus:ring-2 focus:ring-divoc-gold/40
                  ${tipInvalid ? 'border-red-500/60' : 'border-white/10'}`}
              />
              {tipInvalid && (
                <p id="cobro-propina-error" className="text-sm text-red-300">
                  Escribe un monto en pesos igual o mayor a cero. Déjalo en 0 si no hubo propina.
                </p>
              )}
            </div>
          ) : (
            <div className="rounded-2xl border border-white/10 bg-divoc-surface px-4 py-4">
              <p className="text-sm text-white/50">Este cliente no permite propina.</p>
            </div>
          )}

          <div className="space-y-2 rounded-2xl border border-white/10 bg-divoc-surface px-4 py-4">
            <label htmlFor="cobro-forma-pago" className="text-xs font-semibold uppercase tracking-widest text-white/60">Forma de pago</label>
            <select
              id="cobro-forma-pago"
              value={paymentMethod}
              onChange={e => setPaymentMethod(e.target.value)}
              className="min-h-14 w-full rounded-xl border border-white/10 bg-black/20 px-3 text-base text-white focus:outline-none focus:ring-2 focus:ring-divoc-gold/40"
            >
              {PAYMENT_METHODS.map(m => (
                <option key={m} value={m} className="bg-divoc-navy">{PAYMENT_METHOD_LABELS[m]}</option>
              ))}
            </select>
          </div>

          <div className="space-y-2 rounded-2xl border border-white/10 bg-divoc-surface px-4 py-4">
            <label htmlFor="cobro-notas" className="text-xs font-semibold uppercase tracking-widest text-white/60">Notas (opcional)</label>
            <textarea
              id="cobro-notas"
              rows={2} value={notes} onChange={e => setNotes(e.target.value)}
              className="min-h-14 w-full resize-none rounded-xl border border-white/10 bg-black/20 px-3 py-3 text-base text-white focus:outline-none focus:ring-2 focus:ring-divoc-gold/40"
            />
          </div>

          {total !== null && (
            <div className="flex items-center justify-between rounded-2xl border border-divoc-gold/30 bg-divoc-gold/10 px-4 py-4">
              <span className="text-sm font-semibold text-divoc-gold">Total a cobrar</span>
              <span className="text-xl font-bold tabular-nums text-divoc-gold">{currency(total)}</span>
            </div>
          )}

          {error && (
            <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-500/40 bg-red-500/15 px-4 py-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-300" />
              <p className="text-sm text-red-200">{error}</p>
            </div>
          )}

          <button
            type="button"
            onClick={submit}
            disabled={busy}
            className="flex min-h-14 w-full items-center justify-center gap-2 rounded-xl bg-green-700 text-base font-semibold text-white transition active:scale-[0.98] disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : 'Confirmar cobro'}
          </button>
        </>
      )}
    </div>
  )
}
