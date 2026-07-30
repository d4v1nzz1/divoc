import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { PAYMENT_METHODS, PAYMENT_METHOD_LABELS } from '@divoc/shared-types'
import { ArrowLeft, Loader2, AlertTriangle } from 'lucide-react'
import { api } from '@/lib/api'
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

  useEffect(() => {
    if (!id) return
    api.getMyTrip(id)
      .then(({ trip: value }) => setTrip(value))
      .catch(() => navigate('/', { replace: true }))
      .finally(() => setLoading(false))
  }, [id, navigate])

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-divoc-gold border-t-transparent" />
      </div>
    )
  }
  if (!trip) return null

  const authorizedAmount = trip.authorizedAmount ? parseFloat(trip.authorizedAmount) : null
  const tipAllowed = trip.client?.tipAllowed !== false
  const tipValue = parseFloat(tip) || 0
  const total = authorizedAmount !== null ? authorizedAmount + tipValue : null

  async function submit() {
    if (!trip || authorizedAmount === null) return
    setBusy(true); setError('')
    try {
      await api.collectPayment(trip.id, {
        tip: tipAllowed ? tipValue : 0,
        paymentMethod,
        notes: notes.trim() || undefined,
      })
      navigate(-1)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-5 px-4 py-6 pb-28">
      <div className="flex items-center gap-3">
        <button onClick={() => navigate(-1)}
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/8 bg-divoc-surface">
          <ArrowLeft className="h-5 w-5 text-white/60" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="font-mono text-xs text-white/40">{trip.folio}</p>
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
          <div className="rounded-2xl border border-white/8 bg-divoc-surface px-4 py-4">
            <p className="text-xs text-white/40">Monto autorizado por operaciones</p>
            <p className="text-3xl font-bold tabular-nums text-divoc-gold">{currency(authorizedAmount)}</p>
          </div>

          {tipAllowed ? (
            <div className="space-y-2 rounded-2xl border border-white/8 bg-divoc-surface px-4 py-4">
              <label className="text-xs font-semibold uppercase tracking-widest text-white/30">Propina (opcional)</label>
              <input
                type="number" min="0" step="0.01" value={tip}
                onChange={e => setTip(e.target.value)}
                className="w-full rounded-xl border border-white/8 bg-black/20 px-3 py-2 text-white focus:outline-none focus:ring-2 focus:ring-divoc-gold/40"
              />
            </div>
          ) : (
            <div className="rounded-2xl border border-white/8 bg-divoc-surface px-4 py-4">
              <p className="text-sm text-white/50">Este cliente no permite propina.</p>
            </div>
          )}

          <div className="space-y-2 rounded-2xl border border-white/8 bg-divoc-surface px-4 py-4">
            <label className="text-xs font-semibold uppercase tracking-widest text-white/30">Forma de pago</label>
            <select
              value={paymentMethod}
              onChange={e => setPaymentMethod(e.target.value)}
              className="w-full rounded-xl border border-white/8 bg-black/20 px-3 py-2 text-white focus:outline-none focus:ring-2 focus:ring-divoc-gold/40"
            >
              {PAYMENT_METHODS.map(m => (
                <option key={m} value={m} className="bg-divoc-navy">{PAYMENT_METHOD_LABELS[m]}</option>
              ))}
            </select>
          </div>

          <div className="space-y-2 rounded-2xl border border-white/8 bg-divoc-surface px-4 py-4">
            <label className="text-xs font-semibold uppercase tracking-widest text-white/30">Notas (opcional)</label>
            <textarea
              rows={2} value={notes} onChange={e => setNotes(e.target.value)}
              className="w-full resize-none rounded-xl border border-white/8 bg-black/20 px-3 py-2 text-white focus:outline-none focus:ring-2 focus:ring-divoc-gold/40"
            />
          </div>

          {total !== null && (
            <div className="flex items-center justify-between rounded-2xl border border-divoc-gold/30 bg-divoc-gold/10 px-4 py-4">
              <span className="text-sm font-semibold text-divoc-gold">Total a cobrar</span>
              <span className="text-xl font-bold tabular-nums text-divoc-gold">{currency(total)}</span>
            </div>
          )}

          {error && <p className="text-sm text-red-400">{error}</p>}

          <button
            onClick={submit}
            disabled={busy}
            className="flex min-h-14 w-full items-center justify-center gap-2 rounded-xl bg-green-500 text-base font-semibold text-white transition active:scale-[0.98] disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : 'Confirmar cobro'}
          </button>
        </>
      )}
    </div>
  )
}
