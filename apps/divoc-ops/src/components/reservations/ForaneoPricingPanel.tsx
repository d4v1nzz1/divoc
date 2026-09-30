import { useEffect, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { foraneoPricingSchema, type ForaneoPricingView, type ItineraryView } from '@divoc/shared-types'
import { api } from '@/lib/api'
import { fmt } from '@/lib/format'

function Editor({ reservationId, pricing, locked, phase, onChanged }: {
  reservationId: string; pricing?: ForaneoPricingView | null; locked: boolean; phase: 'quote' | 'final'; onChanged: () => Promise<void>
}) {
  const [distance, setDistance] = useState('')
  const [rate, setRate] = useState('')
  const [concepts, setConcepts] = useState<Array<{ description: string; amount: string }>>([])
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  useEffect(() => {
    setDistance(pricing ? String(pricing.distanceKm) : '')
    setRate(pricing ? String(pricing.ratePerKm) : '')
    setConcepts(pricing?.concepts.map(row => ({ description: row.description, amount: String(row.amount) })) ?? [])
    setReason(pricing?.reason ?? '')
    setMessage('')
  }, [reservationId, pricing, phase])
  const distanceAmount = Math.floor((Number(distance) * Number(rate) + 1e-8) * 100) / 100
  const subtotal = distanceAmount + concepts.reduce((sum, row) => sum + Number(row.amount || 0), 0)
  const disabled = locked || busy
  const input = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-100'
  async function save() {
    const parsed = foraneoPricingSchema.safeParse({ distanceKm: Number(distance), ratePerKm: Number(rate),
      concepts: concepts.map(row => ({ description: row.description, amount: row.amount === '' ? NaN : Number(row.amount) })) })
    if (!parsed.success || (phase === 'final' && reason.trim().length < 3)) {
      setMessage('Capture km e importe/km mayores a cero, descripción e importe en cada concepto y el motivo del cierre definitivo.'); return
    }
    setBusy(true); setMessage('')
    try {
      await api.reservations.saveForaneoPricing(reservationId, { phase, pricing: parsed.data, ...(phase === 'final' ? { reason } : {}) })
      await onChanged()
      setMessage('Desglose guardado')
    } catch (error) { setMessage((error as Error).message) } finally { setBusy(false) }
  }
  return <div className="space-y-3">
    <div className="grid gap-3 sm:grid-cols-3">
      <label className="text-xs font-medium text-slate-700">{phase === 'quote' ? 'Distancia estimada (km)' : 'Distancia recorrida (km)'}
        <input aria-label={phase === 'quote' ? 'Distancia estimada (km)' : 'Distancia recorrida (km)'} className={input} type="number" min="0.01" step="0.01" value={distance} disabled={disabled} onChange={e => setDistance(e.target.value)} /></label>
      <label className="text-xs font-medium text-slate-700">Importe por km (MXN)
        <input aria-label="Importe por km (MXN)" className={input} type="number" min="0.01" step="0.01" value={rate} disabled={disabled} onChange={e => setRate(e.target.value)} /></label>
      <div className="rounded-lg bg-blue-50 p-3 text-blue-950"><p className="text-xs">Distancia recorrida</p><p className="font-bold">{fmt.currencyDecimal(Number.isFinite(distanceAmount) ? distanceAmount : 0)}</p></div>
    </div>
    <p className="text-xs text-slate-500">Capture los km cobrables, incluyendo regreso si corresponde. Hospedaje, viáticos o espera acordada pueden agregarse como conceptos. Evite repetir cargos capturados en otros campos.</p>
    {concepts.map((row, index) => <div key={index} className="flex flex-wrap items-end gap-2">
      <label className="min-w-40 flex-1 text-xs text-slate-700">Concepto
        <input aria-label={`Concepto ${index + 1}`} className={input} maxLength={200} value={row.description} disabled={disabled} onChange={e => setConcepts(current => current.map((item, i) => i === index ? { ...item, description: e.target.value } : item))} /></label>
      <label className="w-32 text-xs text-slate-700">Importe (MXN)
        <input aria-label={`Importe ${index + 1}`} className={input} type="number" min="0" step="0.01" value={row.amount} disabled={disabled} onChange={e => setConcepts(current => current.map((item, i) => i === index ? { ...item, amount: e.target.value } : item))} /></label>
      {!locked && <button type="button" aria-label={`Eliminar concepto ${index + 1}`} disabled={busy} className="rounded-lg p-2 text-red-600" onClick={() => setConcepts(current => current.filter((_, i) => i !== index))}><Trash2 size={18} /></button>}
    </div>)}
    {!locked && <button type="button" disabled={busy || concepts.length >= 40} className="inline-flex items-center gap-1 rounded-lg border border-blue-300 px-3 py-2 text-sm font-semibold text-blue-800" onClick={() => setConcepts(current => [...current, { description: '', amount: '' }])}><Plus size={16} /> Agregar concepto</button>}
    <p className="text-right text-sm font-bold text-slate-900">Distancia + conceptos: {fmt.currencyDecimal(Number.isFinite(subtotal) ? subtotal : 0)}</p>
    {phase === 'final' && <label className="block text-xs text-slate-700">Motivo o confirmación del importe definitivo<input aria-label="Motivo del importe definitivo" className={input} maxLength={500} value={reason} disabled={disabled} onChange={e => setReason(e.target.value)} /></label>}
    {!locked && <button type="button" onClick={() => void save()} disabled={busy} className="rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? 'Guardando…' : phase === 'quote' ? 'Guardar presupuesto foráneo' : 'Guardar importe definitivo'}</button>}
    {message && <p role="status" className="text-sm text-blue-900">{message}</p>}
  </div>
}

export default function ForaneoPricingPanel({ itinerary, onChanged, mode }: { itinerary: ItineraryView; onChanged: () => Promise<void>; mode?: 'quotation' | 'administration' }) {
  const [phase, setPhase] = useState<'quote' | 'final'>(mode === 'administration' ? 'final' : 'quote')
  const segments = itinerary.segments.filter(row => row.category === 'foraneo' && !['cancelled', 'no_show', 'merged'].includes(row.status))
  if (!segments.length) return null
  const accepted = itinerary.quote?.status === 'accepted'
  return <div className="space-y-4 border-b border-slate-200 p-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h4 className="font-bold text-slate-950">Foráneo · Distancia recorrida</h4><p className="text-xs text-slate-500">Cotización particular por tramo, sin tarifa CORP.</p></div>
      {!mode && <div className="flex gap-2">{(['quote', 'final'] as const).map(value => <button type="button" key={value} onClick={() => setPhase(value)} className={`rounded-lg px-3 py-2 text-xs font-semibold ${phase === value ? 'bg-blue-900 text-white' : 'bg-slate-100 text-slate-700'}`}>{value === 'quote' ? 'Presupuesto COT' : 'Importe definitivo'}</button>)}</div>}</div>
    {phase === 'final' && <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">Los importes definitivos se usarán en el cierre y cobro. La cotización aceptada conserva sus importes originales.</p>}
    {segments.map(segment => <div key={`${segment.id}-${phase}`} className="space-y-3 rounded-xl border border-slate-200 p-4">
      <p className="text-sm font-semibold text-slate-800">Tramo {segment.sequence}{!itinerary.commercialQuotation && ` · ${segment.folio}`}</p><p className="text-xs text-slate-500">{segment.pickup} → {segment.dropoff}</p>
      <Editor reservationId={segment.id} pricing={phase === 'quote' ? segment.foraneoPricing : segment.foraneoFinalPricing ?? segment.foraneoPricing} phase={phase}
        locked={segment.isClosed || (phase === 'quote' && accepted)} onChanged={onChanged} />
    </div>)}
  </div>
}
