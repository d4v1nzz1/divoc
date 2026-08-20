import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { PAYMENT_METHOD_LABELS } from '@divoc/shared-types'
import { ArrowLeft, Loader2, AlertTriangle, WifiOff } from 'lucide-react'
import { api, isRetryableError } from '@/lib/api'
import type { Trip } from '@/types'
import { useRealtimeRefresh } from '@divoc/realtime-client'
import { useDriverConnectionState } from '@/hooks/useDriverConnectionState'

function currency(amount: number): string {
  return amount.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })
}

function truncateMoney(amount: number): number {
  return Math.floor((amount + Number.EPSILON) * 100) / 100
}

function isNightScheduled(value: string): boolean {
  const hour = Number(new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Ciudad_Juarez', hour: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(value)).find(part => part.type === 'hour')?.value ?? '-1')
  return hour >= 0 && hour < 5
}

export default function CobroDirecto() {
  const connectionState = useDriverConnectionState()
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [trip, setTrip] = useState<Trip | null>(null)
  const [loading, setLoading] = useState(true)
  const [tip, setTip] = useState('0')
  const [tipPercent, setTipPercent] = useState<0 | 10 | 15 | 20>(0)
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
  const externalUpdate = useRealtimeRefresh(
    ['reservations', 'payments'],
    load,
    { connectionState, entityId: id, dirty: tip !== '0' || tipPercent !== 0 || notes.length > 0 },
  )

  if (externalUpdate.updateAvailable) {
    return (
      <div className="px-4 py-8 text-white">
        <div className="rounded-xl border border-amber-400/30 bg-amber-400/10 p-4">
          <p>Hay una versión más reciente. Sus datos de cobro no se reemplazaron.</p>
          <button type="button" onClick={externalUpdate.reload} className="mt-3 min-h-11 font-semibold text-amber-300 underline">Recargar viaje</button>
        </div>
      </div>
    )
  }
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
        <p className="text-lg font-medium text-white">No pudimos abrir el cobro</p>
        <p className="mt-1 max-w-xs text-base text-dark-driver-content-secondary">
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
          className="mt-3 min-h-14 w-full max-w-xs rounded-xl border border-dark-driver-line-control text-base font-medium text-dark-driver-content-secondary"
        >
          Volver
        </button>
      </div>
    )
  }
  if (!trip) return null

  const authorizedAmount = trip.authorizedAmount ? parseFloat(trip.authorizedAmount) : null
  const serviceIncluded = trip.contractTypeSnapshot === 'service_included'
  const tipAllowed = trip.tipAllowedSnapshot
  const usesTipButtons = !serviceIncluded && !tipAllowed
  // `parseFloat(tip) || 0` used to swallow "abc" as 0 and let "-50" through,
  // silently subtracting from the total. Both are now blocked before sending.
  const tipRaw = tip.trim()
  const tipParsed = tipRaw === '' ? 0 : Number(tipRaw)
  const tipInvalid = !serviceIncluded && tipAllowed && (!Number.isFinite(tipParsed) || tipParsed < 0)
  const tipValue = authorizedAmount === null || serviceIncluded
    ? 0
    : usesTipButtons
      ? truncateMoney(authorizedAmount * tipPercent / 100)
      : (tipInvalid ? 0 : tipParsed)
  const baseAmount = authorizedAmount !== null ? authorizedAmount + tipValue : null
  const serviceAmount = baseAmount !== null && serviceIncluded ? truncateMoney(baseAmount * 0.10) : 0
  const subtotalWithService = baseAmount !== null ? baseAmount + serviceAmount : null
  const nightAmount = subtotalWithService !== null && isNightScheduled(trip.scheduledAt)
    ? truncateMoney(subtotalWithService * 0.15) : 0
  const taxBase = subtotalWithService !== null ? subtotalWithService + nightAmount : null
  const vatRate = trip.vatRateSnapshot === 'reduced_8' ? 0.08 : 0.16
  const vatAmount = taxBase !== null ? truncateMoney(taxBase * vatRate) : 0
  const total = taxBase !== null ? taxBase + vatAmount : null

  async function submit() {
    if (!trip || authorizedAmount === null) return
    if (tipInvalid) {
      setError('La propina debe ser un monto en pesos igual o mayor a cero.')
      return
    }
    setBusy(true); setError('')
    try {
      await api.collectPayment(trip.id, {
        tip: !serviceIncluded && tipAllowed ? tipValue : 0,
        ...(usesTipButtons ? { tipPercent } : {}),
        notes: notes.trim() || undefined,
      })
      navigate(-1)
    } catch (e) {
      // No idempotency key yet (UX-230), so a blind retry could double-register
      // the payment. Say so instead of inviting one.
      setError(isRetryableError(e)
        ? 'No pudimos confirmar el cobro. Revisa tu conexión y confirma con Control antes de volver a intentar.'
        : 'Operaciones rechazó el cobro. Revisa la propina o habla con Control.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-5 px-4 py-6 pb-28">
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => navigate(-1)} aria-label="Volver"
          className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-dark-driver-line-control bg-divoc-surface">
          <ArrowLeft className="h-6 w-6 text-dark-driver-content" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="font-mono text-base text-dark-driver-content-secondary">{trip.folio}</p>
          <h1 className="truncate text-xl font-bold leading-tight text-white">Registrar Cobro</h1>
        </div>
      </div>

      {authorizedAmount === null || trip.authorizedPaymentMethod === null ? (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-400/30 bg-amber-400/10 px-4 py-4">
          <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-amber-300" />
          <div>
            <p className="text-lg font-semibold text-amber-200">Pendiente por definir por OPS</p>
            <p className="text-base text-amber-300">Operaciones debe autorizar el monto y la forma de pago antes de continuar.</p>
          </div>
        </div>
      ) : (
        <>
          <div className="rounded-2xl border border-dark-driver-line bg-divoc-surface px-4 py-4">
            <p className="text-base text-dark-driver-content-secondary">Monto autorizado por operaciones</p>
            <p className="text-3xl font-bold tabular-nums text-divoc-gold">{currency(authorizedAmount)}</p>
          </div>

          {serviceIncluded ? (
            <div className="rounded-2xl border border-divoc-gold/30 bg-divoc-gold/10 px-4 py-4">
              <p className="text-base font-semibold text-divoc-gold">Contrato con servicio incluido</p>
              <p className="text-base text-dark-driver-content-secondary">Se agregará automáticamente 10% de servicio.</p>
            </div>
          ) : usesTipButtons ? (
            <div className="space-y-3 rounded-2xl border border-dark-driver-line bg-divoc-surface px-4 py-4">
              <p className="text-base font-semibold uppercase tracking-widest text-dark-driver-content-secondary">Propina</p>
              <div className="grid grid-cols-2 gap-2">
                {([0, 10, 15, 20] as const).map(percent => (
                  <button key={percent} type="button" onClick={() => setTipPercent(percent)}
                    className={`min-h-14 rounded-xl border text-base font-semibold ${tipPercent === percent ? 'border-divoc-gold bg-divoc-gold/15 text-divoc-gold' : 'border-dark-driver-line-control text-white'}`}>
                    {percent === 0 ? 'Sin propina' : `${percent}% · ${currency(authorizedAmount * percent / 100)}`}
                  </button>
                ))}
              </div>
            </div>
          ) : tipAllowed ? (
            <div className="space-y-2 rounded-2xl border border-dark-driver-line bg-divoc-surface px-4 py-4">
              <label htmlFor="cobro-propina" className="block text-base font-semibold uppercase tracking-widest text-dark-driver-content-secondary">Propina (opcional)</label>
              <input
                id="cobro-propina"
                type="number" min="0" step="0.01" inputMode="decimal" value={tip}
                onChange={e => setTip(e.target.value)}
                aria-invalid={tipInvalid}
                aria-describedby={tipInvalid ? 'cobro-propina-error' : undefined}
                className={`min-h-14 w-full rounded-xl border bg-black/20 px-3 text-base text-white focus:outline-none focus:ring-2 focus:ring-divoc-gold/40
                  ${tipInvalid ? 'border-red-500/60' : 'border-dark-driver-line-control'}`}
              />
              {tipInvalid && (
                <p id="cobro-propina-error" className="text-base text-red-300">
                  Escribe un monto en pesos igual o mayor a cero. Déjalo en 0 si no hubo propina.
                </p>
              )}
            </div>
          ) : null}

          <div className="space-y-2 rounded-2xl border border-dark-driver-line bg-divoc-surface px-4 py-4">
            <p className="block text-base font-semibold uppercase tracking-widest text-dark-driver-content-secondary">Forma de pago</p>
            <p className="text-lg font-semibold text-white">
              {PAYMENT_METHOD_LABELS[trip.authorizedPaymentMethod]}
            </p>
          </div>

          <div className="space-y-2 rounded-2xl border border-dark-driver-line bg-divoc-surface px-4 py-4">
            <label htmlFor="cobro-notas" className="block text-base font-semibold uppercase tracking-widest text-dark-driver-content-secondary">Notas (opcional)</label>
            <textarea
              id="cobro-notas"
              rows={2} value={notes} onChange={e => setNotes(e.target.value)}
              className="min-h-14 w-full resize-none rounded-xl border border-dark-driver-line-control bg-black/20 px-3 py-3 text-base text-white focus:outline-none focus:ring-2 focus:ring-divoc-gold/40"
            />
          </div>

          {total !== null && (
            <div className="rounded-2xl border border-divoc-gold/30 bg-divoc-gold/10 px-4 py-4">
              <div className="space-y-1 text-base text-dark-driver-content-secondary">
                <p className="flex justify-between"><span>Propina</span><span>{currency(tipValue)}</span></p>
                {serviceAmount > 0 && <p className="flex justify-between"><span>Servicio 10%</span><span>{currency(serviceAmount)}</span></p>}
                {nightAmount > 0 && <p className="flex justify-between"><span>Recargo nocturno 15%</span><span>{currency(nightAmount)}</span></p>}
                <p className="flex justify-between"><span>IVA {vatRate * 100}%</span><span>{currency(vatAmount)}</span></p>
              </div>
              <div className="mt-3 flex items-center justify-between gap-3 border-t border-divoc-gold/20 pt-3">
                <span className="text-lg font-semibold text-divoc-gold">Total a cobrar</span>
                <span className="text-2xl font-bold tabular-nums text-divoc-gold">{currency(total)}</span>
              </div>
            </div>
          )}

          {error && (
            // Deliberately no retry button: `collectPayment` has no idempotency
            // key (UX-230), so a second tap could register the charge twice. The
            // copy sends the driver to Control instead. Do not "fix" this by
            // adding a retry until the API is idempotent.
            <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-500/40 bg-red-500/15 px-4 py-3">
              <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-red-300" />
              <p className="text-base text-red-200">{error}</p>
            </div>
          )}

          <button
            type="button"
            onClick={submit}
            disabled={busy}
            className="flex min-h-14 w-full items-center justify-center gap-2 rounded-xl bg-green-700 text-base font-semibold text-white transition active:scale-[0.98] disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-6 w-6 animate-spin" /> : 'Confirmar cobro'}
          </button>
        </>
      )}
    </div>
  )
}
