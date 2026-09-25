import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { DIRECT_PAYMENT_METHODS, driverCollectPaymentSchema, isAfterHoursScheduled, PAYMENT_METHOD_LABELS, type DirectPaymentMethod, type DriverCollectPaymentPayload } from '@divoc/shared-types'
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
  return isAfterHoursScheduled(value)
}

export default function CobroDirecto() {
  const connectionState = useDriverConnectionState()
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const earlyClosure = searchParams.get('cierre') === 'anticipado'
  const [earlyClosureReason, setEarlyClosureReason] = useState('')
  const [closureConfirmed, setClosureConfirmed] = useState(false)
  const [trip, setTrip] = useState<Trip | null>(null)
  const [loading, setLoading] = useState(true)
  const [experience, setExperience] = useState<'bad' | 'good' | 'excellent' | undefined>()
  const [tipPercent, setTipPercent] = useState<0 | 10 | 15 | 20>(0)
  const [notes, setNotes] = useState('')
  const [editingMethod, setEditingMethod] = useState(false)
  const [selectedMethod, setSelectedMethod] = useState<DirectPaymentMethod>()
  const [pendingSubmission, setPendingSubmission] = useState<DriverCollectPaymentPayload | null>(null)
  const [busy, setBusy] = useState(false)
  const fieldsLocked = busy || pendingSubmission !== null
  const [error, setError] = useState('')
  const [loadFailed, setLoadFailed] = useState(false)

  // Same rule as TripDetail: only a definitive answer (404/403/401) sends the
  // driver away; a dropped connection keeps him here with a retry.
  const load = useCallback(async () => {
    if (!id) return
    setLoading(true)
    try {
      const { trip: value } = await (earlyClosure ? api.getEarlyCollectionPreview(id) : api.getMyTrip(id))
      setTrip(value)
      setLoadFailed(false)
    } catch (e) {
      if (isRetryableError(e)) setLoadFailed(true)
      else navigate('/', { replace: true })
    } finally {
      setLoading(false)
    }
  }, [id, navigate, earlyClosure])

  useEffect(() => { void load() }, [load])
  const externalUpdate = useRealtimeRefresh(
    ['reservations', 'payments'],
    load,
    { connectionState, entityId: earlyClosure ? undefined : id,
      dirty: selectedMethod !== undefined || pendingSubmission !== null || tipPercent !== 0 || notes.length > 0 || experience !== undefined || earlyClosureReason.length > 0 || closureConfirmed },
  )

  if (externalUpdate.updateAvailable && !pendingSubmission) {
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

  const collection = trip.directCollection ?? null
  const quotedMethods = collection?.paymentBreakdown?.map(item => item.paymentMethod) ?? (collection ? [collection.paymentMethod] : [])
  const methodChanged = selectedMethod !== undefined && quotedMethods.some(method => method !== selectedMethod)
  const effectiveMethod = methodChanged ? selectedMethod : quotedMethods.length === 1 ? quotedMethods[0] : undefined
  const collectionSubtotal = collection ? Number(collection.subtotal) : null
  const serviceIncluded = collection?.allowsTip !== undefined ? !collection.allowsTip : trip.contractTypeSnapshot === 'service_included'
  const tipValue = collectionSubtotal === null || serviceIncluded
    ? 0
    : truncateMoney(collectionSubtotal * tipPercent / 100)
  const baseAmount = collectionSubtotal !== null ? collectionSubtotal + tipValue : null
  const serviceAmount = baseAmount !== null && serviceIncluded ? truncateMoney(baseAmount * 0.10) : 0
  const subtotalWithService = baseAmount !== null ? baseAmount + serviceAmount : null
  const nightAmount = subtotalWithService !== null && isNightScheduled(trip.scheduledAt)
    ? truncateMoney(subtotalWithService * 0.15) : 0
  const taxBase = subtotalWithService !== null ? subtotalWithService + nightAmount : null
  const vatRate = trip.vatRateSnapshot === 'reduced_8' ? 0.08 : 0.16
  const vatAmount = taxBase !== null ? truncateMoney(taxBase * vatRate) : 0
  const total = collection?.totalsByTipPercent ? Number(collection.totalsByTipPercent[tipPercent]) : taxBase !== null ? taxBase + vatAmount : null

  async function submit() {
    if (!trip || !collection || busy) return
    if (earlyClosure && (!closureConfirmed || earlyClosureReason.trim().length < 3)) return
    setBusy(true); setError('')
    try {
      const payload = pendingSubmission ?? driverCollectPaymentSchema.parse({
        tip: 0,
        ...(!serviceIncluded ? { tipPercent } : {}),
        experience,
        notes: notes.trim() || undefined,
        ...(methodChanged ? { paymentMethod: selectedMethod, paymentMethodChangeReason: 'Solicitud del pasajero' } : {}),
        ...(earlyClosure ? { earlyClosureReason: earlyClosureReason.trim() } : {}),
      })
      // Keep the exact payload after an uncertain response until the server confirms it.
      setPendingSubmission(payload)
      await api.collectPayment(trip.id, payload)
      navigate(`/viaje/${trip.id}`, { replace: true })
    } catch (e) {
      if (!isRetryableError(e)) setPendingSubmission(null)
      setError(isRetryableError(e)
        ? 'No pudimos comprobar la respuesta. Puedes confirmar de nuevo: el sistema verificará el cobro existente sin duplicarlo.'
        : e instanceof Error ? e.message : 'No fue posible registrar el cobro. Revise los datos o contacte a Control.')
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
          <h1 className="truncate text-xl font-bold leading-tight text-white">{earlyClosure ? 'Finalizar servicio' : 'Registrar Cobro'}</h1>
        </div>
      </div>

      {trip.service?.paidAt ? (
        <div className="space-y-2 rounded-2xl border border-green-500/30 bg-green-500/10 p-4 text-white">
          <p className="text-lg font-semibold">Cobro registrado</p>
          <p>{trip.service.paymentMethod ? PAYMENT_METHOD_LABELS[trip.service.paymentMethod] : 'Pago recibido'} · {currency(Number(trip.service.total))}</p>
          <p className="text-base text-dark-driver-content-secondary">Para corregir este cobro, contacte a Operaciones.</p>
        </div>
      ) : !collection ? (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-400/30 bg-amber-400/10 px-4 py-4">
          <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-amber-300" />
          <div>
            <p className="text-lg font-semibold text-amber-200">{earlyClosure ? 'No se puede cerrar todavía' : 'Cobro pendiente de configuración'}</p>
            <p className="text-base text-amber-300">{trip.directCollectionBlockReason ?? 'Operaciones debe revisar la cotización y la forma de pago antes de continuar.'}</p>
          </div>
        </div>
      ) : (
        <>
          {earlyClosure && trip.earlyClosure && (
            <div className="space-y-3 rounded-2xl border border-amber-400/30 bg-amber-400/10 p-4 text-white">
              <h2 className="text-lg font-semibold">Cierre anticipado del servicio</h2>
              <p>Se cobrarán los tramos realizados hasta este punto, con el Waiting Time de cada uno.</p>
              <ul className="space-y-2">
                {collection.segments?.map(segment => (
                  <li key={segment.id}>
                    <p className="font-semibold">Tramo {segment.sequence} · {segment.folio}</p>
                    <p className="text-sm">Tarifa: {currency(Number(segment.quotedAmount))} · WT: {currency(Number(segment.waitingAmount))}</p>
                  </li>
                ))}
              </ul>
              <p className="font-semibold">{trip.earlyClosure.remainingSegments.length > 0
                ? `Se cancelarán sin cobro los tramos ${trip.earlyClosure.remainingSegments.map(segment => segment.sequence).join(', ')}.`
                : 'No quedan tramos posteriores pendientes.'}</p>
              <label htmlFor="early-closure-reason" className="block font-semibold">Motivo del cierre anticipado</label>
              <textarea id="early-closure-reason" value={earlyClosureReason} onChange={e => setEarlyClosureReason(e.target.value)}
                minLength={3} maxLength={500} rows={2} required disabled={fieldsLocked}
                className="w-full rounded-xl border border-dark-driver-line-control bg-black/20 px-3 py-3 text-base text-white" />
              <label className="flex min-h-14 items-start gap-3">
                <input type="checkbox" checked={closureConfirmed} onChange={e => setClosureConfirmed(e.target.checked)} disabled={fieldsLocked} className="mt-1 h-5 w-5 shrink-0" />
                <span>Confirmo que el cliente desea finalizar el servicio y no requiere los tramos restantes.</span>
              </label>
            </div>
          )}
          {(collection.segmentCount ?? 0) > 1 && <p className="text-base text-dark-driver-content-secondary">Todo al Final · Cobro de {collection.segmentCount} tramos</p>}
          {!serviceIncluded && (
            <fieldset className="space-y-3 rounded-2xl border border-dark-driver-line bg-divoc-surface px-4 py-4">
              <legend className="text-base font-semibold text-dark-driver-content-secondary">Propina (opcional)</legend>
              <div className="grid grid-cols-4 gap-2">
                {([0, 10, 15, 20] as const).map(percent => (
                  <button key={percent} type="button" disabled={fieldsLocked} aria-pressed={tipPercent === percent} onClick={() => setTipPercent(percent)}
                    className={`min-h-14 rounded-xl border text-base font-semibold ${tipPercent === percent ? 'border-divoc-gold bg-divoc-gold/15 text-divoc-gold' : 'border-dark-driver-line-control text-white'}`}>
                    {percent}%
                  </button>
                ))}
              </div>
            </fieldset>
          )}

          <div className="space-y-2 rounded-2xl border border-dark-driver-line bg-divoc-surface px-4 py-4">
            <div className="flex items-center justify-between gap-3">
              <p className="text-base font-semibold text-dark-driver-content-secondary">Forma de pago pactada</p>
              <button type="button" disabled={fieldsLocked} aria-expanded={editingMethod} aria-controls="collection-method-options"
                onClick={() => setEditingMethod(value => !value)} className="min-h-14 px-3 font-semibold text-divoc-gold underline disabled:opacity-50">
                {editingMethod ? 'Ocultar opciones' : 'Cambiar'}
              </button>
            </div>
            {collection.paymentBreakdown ? collection.paymentBreakdown.map(item => (
              <p key={item.paymentMethod} className="flex justify-between gap-3 text-lg font-semibold text-white">
                <span>{PAYMENT_METHOD_LABELS[item.paymentMethod]}</span><span>{currency(Number(item.totalsByTipPercent[tipPercent]))}</span>
              </p>
            )) : <p className="text-lg font-semibold text-white">
              {PAYMENT_METHOD_LABELS[collection.paymentMethod]}
            </p>}
            {editingMethod && (
              <fieldset id="collection-method-options" disabled={fieldsLocked} className="space-y-3 border-t border-dark-driver-line pt-4">
                <legend className="sr-only">Forma de pago para este cobro</legend>
                <p className="text-base text-dark-driver-content-secondary">
                  {(collection.segmentCount ?? 0) > 1 ? `Seleccione el método para todo este cobro (${collection.segmentCount} tramos).` : 'Seleccione la forma de pago solicitada por el pasajero.'}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {DIRECT_PAYMENT_METHODS.map(method => (
                    <label key={method} className={`flex min-h-14 cursor-pointer items-center gap-2 rounded-xl border px-3 py-3 text-base font-semibold ${effectiveMethod === method ? 'border-divoc-gold bg-divoc-gold/15 text-divoc-gold' : 'border-dark-driver-line-control text-white'} ${fieldsLocked ? 'opacity-50' : ''}`}>
                      <input type="radio" name="collection-method" value={method} checked={effectiveMethod === method}
                        onChange={() => setSelectedMethod(method)} className="h-5 w-5 shrink-0 accent-divoc-gold" />
                      {PAYMENT_METHOD_LABELS[method]}
                    </label>
                  ))}
                </div>
                {methodChanged && <button type="button" disabled={fieldsLocked} onClick={() => setSelectedMethod(undefined)}
                  className="min-h-14 text-base font-semibold text-dark-driver-content-secondary underline">Conservar lo pactado</button>}
              </fieldset>
            )}
            {methodChanged && selectedMethod && (
              <div role="status" className="space-y-1 rounded-xl border border-divoc-gold/30 bg-divoc-gold/10 p-3">
                <p className="text-lg font-semibold text-divoc-gold">Cobrar con: {PAYMENT_METHOD_LABELS[selectedMethod]}</p>
                <p className="text-base text-dark-driver-content-secondary">Cambio solicitado por el pasajero. Se guardará al confirmar el cobro.</p>
              </div>
            )}
          </div>

          <div className="space-y-2 rounded-2xl border border-dark-driver-line bg-divoc-surface px-4 py-4">
            <label htmlFor="cobro-notas" className="block text-base font-semibold uppercase tracking-widest text-dark-driver-content-secondary">Notas (opcional)</label>
            <textarea
              id="cobro-notas"
              rows={2} value={notes} onChange={e => setNotes(e.target.value)}
              maxLength={1000} disabled={fieldsLocked}
              className="min-h-14 w-full resize-none rounded-xl border border-dark-driver-line-control bg-black/20 px-3 py-3 text-base text-white focus:outline-none focus:ring-2 focus:ring-divoc-gold/40"
            />
          </div>

          {total !== null && (
            <div className="rounded-2xl border border-divoc-gold/30 bg-divoc-gold/10 px-4 py-4">
              <div className="flex items-center justify-between gap-3">
                <span className="text-lg font-semibold text-divoc-gold">Total a cobrar</span>
                <span className="text-2xl font-bold tabular-nums text-divoc-gold">{currency(total)}</span>
              </div>
              <p className="mt-2 text-base text-dark-driver-content-secondary">
                {effectiveMethod ? `Forma de pago: ${PAYMENT_METHOD_LABELS[effectiveMethod]}` : 'Formas de pago según el desglose pactado.'}
              </p>
            </div>
          )}

          <fieldset className="space-y-3 rounded-2xl border border-dark-driver-line bg-divoc-surface px-4 py-4">
            <legend className="text-base font-semibold text-dark-driver-content-secondary">Encuesta de satisfacción (opcional)</legend>
            <p className="text-lg font-semibold text-white">¿Cómo fue su experiencia en este viaje?</p>
            <div className="grid grid-cols-3 gap-2">
              {([{ value: 'bad', label: 'Mala' }, { value: 'good', label: 'Buena' }, { value: 'excellent', label: 'Excelente' }] as const).map(option => (
                <button key={option.value} type="button" disabled={fieldsLocked} aria-pressed={experience === option.value}
                  onClick={() => setExperience(current => current === option.value ? undefined : option.value)}
                  className={`min-h-14 rounded-xl border text-base font-semibold ${experience === option.value ? 'border-divoc-gold bg-divoc-gold/15 text-divoc-gold' : 'border-dark-driver-line-control text-white'}`}>
                  {option.label}
                </button>
              ))}
            </div>
          </fieldset>

          {error && (
            <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-500/40 bg-red-500/15 px-4 py-3">
              <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-red-300" />
              <p className="text-base text-red-200">{error}</p>
            </div>
          )}

          <p className="text-base text-dark-driver-content-secondary">Confirme el cobro únicamente después de verificar que recibió el pago.</p>
          <button
            type="button"
            onClick={submit}
            disabled={busy || (earlyClosure && (!trip.earlyClosure || !closureConfirmed || earlyClosureReason.trim().length < 3))}
            className="flex min-h-14 w-full items-center justify-center gap-2 rounded-xl bg-green-700 text-base font-semibold text-white transition active:scale-[0.98] disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-6 w-6 animate-spin" /> : pendingSubmission ? 'Verificar cobro registrado' : effectiveMethod
              ? `Confirmar cobro con ${PAYMENT_METHOD_LABELS[effectiveMethod]} y ${earlyClosure ? 'cerrar' : 'completar'} servicio`
              : earlyClosure ? 'Confirmar cierre y cobro' : 'Confirmar cobro y completar servicio'}
          </button>
        </>
      )}
    </div>
  )
}
