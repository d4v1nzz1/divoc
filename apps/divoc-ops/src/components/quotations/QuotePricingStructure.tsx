import { useEffect, useId, useMemo, useState } from 'react'
import { Calculator, ShieldCheck, Loader2, Save, Link2 } from 'lucide-react'
import { calculateOrdinaryQuote, quoteDiscountSchema, type QuoteDiscount, type UpdateQuotePricingPayload } from '@divoc/shared-types'
import type { ItineraryView } from '@/types'
import ForaneoPricingPanel from '@/components/reservations/ForaneoPricingPanel'
import { api } from '@/lib/api'
import { fmt } from '@/lib/format'
type QuotePricingDraft = {
  servicePercent: string
  tolls: string
  floorFee: string
  pets: string
  additionalPurchases: string
  waitingTime: string
  vatPercent: string
}

const EMPTY_QUOTE_PRICING: QuotePricingDraft = {
  servicePercent: '',
  tolls: '0.00',
  floorFee: '0.00',
  pets: '0.00',
  additionalPurchases: '0.00',
  waitingTime: '0.00',
  vatPercent: '',
}

type QuoteMoneyField = 'tolls' | 'floorFee' | 'pets' | 'additionalPurchases'

const QUOTE_AMOUNT_FIELDS: Array<{ key: QuoteMoneyField; label: string; help: string }> = [
  { key: 'tolls', label: 'Peaje', help: 'Casetas y cruces aplicables' },
  { key: 'floorFee', label: 'Derecho de piso', help: 'Accesos, terminales o recintos' },
  { key: 'pets', label: 'Mascotas', help: 'Cargo por traslado de mascotas' },
  { key: 'additionalPurchases', label: 'Compras adicionales', help: 'Gastos autorizados para el servicio' },
]

const QUOTE_INPUT_CLASS = 'w-full rounded-lg border border-line-control bg-white py-2 pl-7 pr-3 text-right text-sm font-semibold tabular-nums text-divoc-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:bg-slate-100 disabled:text-slate-500'

function QuoteMoneyInput({ field, label, help, fieldId, value, disabled, onChange }: {
  field: QuoteMoneyField
  label: string
  help: string
  fieldId: string
  value: string
  disabled: boolean
  onChange: (field: QuoteMoneyField, value: string) => void
}) {
  return (
    <label className="block rounded-xl border border-slate-200 bg-slate-50/70 p-3" htmlFor={`${fieldId}-${field}`}>
      <span className="flex items-center justify-between gap-2 text-xs font-semibold text-divoc-ink">
        {label}<span className="font-normal text-slate-400">MXN</span>
      </span>
      <span className="relative mt-2 block">
        <span className="pointer-events-none absolute left-3 top-2 text-sm text-slate-400">$</span>
        <input id={`${fieldId}-${field}`} type="number" min="0" max="999999999.99" step="0.01"
          value={value} disabled={disabled} onChange={event => onChange(field, event.target.value)} className={QUOTE_INPUT_CLASS} />
      </span>
      <span className="mt-1.5 block text-[11px] leading-4 text-slate-500">{help}</span>
    </label>
  )
}

function QuotePercentageSelector({ field, label, options, contractValue, contractDescription, value, disabled, onChange }: {
  field: 'servicePercent' | 'vatPercent'
  label: string
  options: number[]
  contractValue: number
  contractDescription: string
  value: string
  disabled: boolean
  onChange: (field: 'servicePercent' | 'vatPercent', value: string) => void
}) {
  const selectedValue = Number(value)
  const matchesContract = selectedValue === contractValue
  return (
    <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-emerald-950">{label}</p>
          <p className="mt-1 text-[11px] leading-4 text-emerald-700">{contractDescription}</p>
        </div>
        <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[10px] font-bold text-emerald-800">Contrato: {contractValue}%</span>
      </div>
      <div className="mt-3 flex gap-2" role="group" aria-label={`${label}: seleccione un porcentaje`}>
        {options.map(option => {
          const selected = selectedValue === option
          return (
            <button key={option} type="button" aria-pressed={selected} disabled={disabled}
              onClick={() => onChange(field, String(option))}
              className={`min-w-16 rounded-full border px-4 py-2 text-sm font-bold tabular-nums transition focus:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-50 ${selected ? 'border-divoc-gold bg-divoc-navy text-white shadow-sm' : 'border-slate-300 bg-white text-slate-600 hover:border-divoc-gold hover:text-divoc-navy'}`}>
              {option}%
            </button>
          )
        })}
      </div>
      <div className={`mt-3 flex flex-wrap items-center gap-2 text-[11px] font-medium ${matchesContract ? 'text-emerald-700' : 'text-amber-700'}`}>
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck className="h-3.5 w-3.5" />
          {matchesContract ? 'Aplicando contrato vigente' : 'Excepción para esta cotización'}
        </span>
        {!matchesContract && (
          <button type="button" disabled={disabled} onClick={() => onChange(field, String(contractValue))}
            className="rounded-full border border-amber-300 bg-white px-2 py-1 font-semibold text-amber-800 hover:bg-amber-50 disabled:opacity-50">
            Usar contrato
          </button>
        )}
      </div>
    </div>
  )
}

function QuoteResultRow({ operator, label, value, displayValue, strong = false }: {
  operator: string
  label: string
  value: number | null
  displayValue?: string
  strong?: boolean
}) {
  return (
    <div className={`grid grid-cols-[24px_1fr_auto] items-center gap-2 border-t px-4 py-3 ${strong ? 'border-divoc-gold/40 bg-divoc-navy text-white' : 'border-slate-100 bg-white'}`}>
      <span className={`text-center text-sm font-bold ${strong ? 'text-divoc-gold' : 'text-slate-400'}`}>{operator}</span>
      <span className={`text-sm ${strong ? 'font-semibold' : 'font-medium text-slate-600'}`}>{label}</span>
      <span className={`text-right tabular-nums ${strong ? 'text-xl font-bold' : 'font-semibold text-divoc-ink'}`}>{displayValue ?? (value == null ? '—' : fmt.currencyDecimal(value))}</span>
    </div>
  )
}

export default function QuotePricingStructure({ itinerary, busy, setBusy, setError, onChanged }: {
  itinerary: ItineraryView
  busy: boolean
  setBusy: (value: boolean) => void
  setError: (value: string) => void
  onChanged: () => Promise<void>
}) {
  const fieldId = useId()
  const [draft, setDraft] = useState<QuotePricingDraft>(EMPTY_QUOTE_PRICING)
  const [discountDraft, setDiscountDraft] = useState<{ type: QuoteDiscount['type']; value: string; reason: string }>({ type: 'none', value: '0', reason: '' })
  const [saved, setSaved] = useState(false)
  const locked = itinerary.quote?.status === 'accepted'
  const baseTariffCost = itinerary.totals.budgetTotal == null ? null : Number(itinerary.totals.budgetTotal)
  const contractTerms = itinerary.quoteContractTerms
  const contractServicePercent = contractTerms == null ? null : Number(contractTerms.servicePercent)
  const contractVatPercent = contractTerms == null ? null : Number(contractTerms.vatPercent)
  const servicePercent = draft.servicePercent === '' ? null : Number(draft.servicePercent)
  const vatPercent = draft.vatPercent === '' ? null : Number(draft.vatPercent)
  const quotedSegments = itinerary.segments.filter(segment => !['cancelled', 'no_show', 'merged'].includes(segment.status))
  const quotedSegmentCount = quotedSegments.length
  const foraneos = quotedSegments.filter(row => row.category === 'foraneo')
  const distanceTotal = foraneos.reduce((sum, row) => sum + Number(row.foraneoPricing?.distanceAmount ?? 0), 0)
  const foraneoExtras = foraneos.reduce((sum, row) => sum + Number(row.foraneoPricing?.conceptsTotal ?? 0), 0)
  const tariffOnly = (baseTariffCost ?? 0) - distanceTotal - foraneoExtras
  const registeredWaitingSegments = quotedSegments.filter(segment => segment.isClosed)
  const pendingWaitingSegments = quotedSegments.filter(segment => !segment.isClosed)
  const missingWaitingSnapshots = registeredWaitingSegments.filter(segment => segment.waitingCost == null)

  useEffect(() => {
    const pricing = itinerary.quotePricing
    setDraft({
      servicePercent: pricing?.servicePercent ?? contractTerms?.servicePercent ?? '',
      tolls: pricing?.tolls ?? EMPTY_QUOTE_PRICING.tolls,
      floorFee: pricing?.floorFee ?? EMPTY_QUOTE_PRICING.floorFee,
      pets: pricing?.pets ?? EMPTY_QUOTE_PRICING.pets,
      additionalPurchases: pricing?.additionalPurchases ?? EMPTY_QUOTE_PRICING.additionalPurchases,
      waitingTime: pricing?.waitingTime ?? itinerary.totals.waitingCostTotal,
      vatPercent: pricing?.vatPercent ?? contractTerms?.vatPercent ?? '',
    })
    setDiscountDraft({ type: pricing?.discount?.type ?? 'none', value: pricing?.discount?.value ?? '0', reason: pricing?.discount?.reason ?? '' })
    setSaved(false)
  }, [itinerary.id, itinerary.quotePricing, itinerary.totals.waitingCostTotal, contractTerms?.servicePercent, contractTerms?.vatPercent])

  const calculation = useMemo(() => {
    const parsed = Object.fromEntries(Object.entries(draft).map(([key, value]) => [key, value === '' ? null : Number(value)])) as Record<keyof QuotePricingDraft, number | null>
    const values = Object.values(parsed)
    const servicePercent = parsed.servicePercent
    const vatPercent = parsed.vatPercent
    const valid = baseTariffCost != null && (servicePercent === 0 || servicePercent === 10) && (vatPercent === 8 || vatPercent === 16)
      && values.every(value => value != null && Number.isFinite(value) && value >= 0 && value <= 999999999.99)
    if (!valid || baseTariffCost == null || servicePercent == null || vatPercent == null) return null
    const discount = quoteDiscountSchema.safeParse(discountDraft.type === 'none'
      ? { type: 'none', value: 0, reason: '' }
      : { ...discountDraft, value: discountDraft.value === '' ? NaN : Number(discountDraft.value) })
    try {
      if (!discount.success) throw new Error('Capture un valor válido (máximo dos decimales) y el motivo del descuento.')
      const result = locked ? itinerary.quotePricing : calculateOrdinaryQuote({
        ...draft, baseTariffCost: itinerary.totals.budgetTotal!, discount: { ...discount.data, value: String(discount.data.value) },
        segments: quotedSegments.map(row => ({ amount: row.budgetAmount ?? '0.00', scheduledAt: row.scheduledAt,
          category: row.category, waitingAmount: row.isClosed ? row.waitingCost ?? '0.00' : '0.00' })),
      })
      if (!result) return null
      return { parsed, discount: discount.data, discountIssue: null,
        serviceAmount: Number(result.serviceAmount), serviceSubtotal: Number(result.serviceSubtotal),
        serviceBaseAmount: result.serviceBaseAmount == null ? null : Number(result.serviceBaseAmount),
        nightAmount: result.nightAmount == null ? null : Number(result.nightAmount),
        additionalCostsSubtotal: Number(result.additionalCostsSubtotal), preDiscountSubtotal: Number(result.preDiscountSubtotal),
        discountAmount: Number(result.discount.amount), preTaxSubtotal: Number(result.preTaxSubtotal),
        vatAmount: Number(result.vatAmount), invoiceTotal: Number(result.invoiceTotal) }
    } catch (error) {
      return { parsed, discount: null, discountIssue: (error as Error).message,
        serviceAmount: null, serviceSubtotal: null, serviceBaseAmount: null, nightAmount: null,
        additionalCostsSubtotal: null, preDiscountSubtotal: null, discountAmount: null, preTaxSubtotal: null, vatAmount: null, invoiceTotal: null }
    }
  }, [baseTariffCost, draft, discountDraft, itinerary, locked])

  function setField(field: keyof QuotePricingDraft, value: string) {
    setSaved(false)
    setDraft(current => ({ ...current, [field]: value }))
  }

  async function savePricing() {
    if (!calculation || calculation.discountIssue || !calculation.discount) {
      setError(calculation?.discountIssue ?? itinerary.quoteContractTermsIssue ?? 'Complete montos válidos antes de guardar la estructura de cotización.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const payload: UpdateQuotePricingPayload = {
        servicePercent: calculation.parsed.servicePercent as 0 | 10,
        tolls: calculation.parsed.tolls!,
        floorFee: calculation.parsed.floorFee!,
        pets: calculation.parsed.pets!,
        additionalPurchases: calculation.parsed.additionalPurchases!,
        vatPercent: calculation.parsed.vatPercent as 8 | 16,
        discount: calculation.discount,
      }
      await api.reservations.updateQuotePricing(itinerary.id, payload)
      await onChanged()
      setSaved(true)
    } catch (reason) {
      setError((reason as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="overflow-hidden rounded-2xl border-2 border-divoc-gold/40 bg-white shadow-sm" aria-labelledby={`${fieldId}-title`}>
      <div className="border-b border-divoc-gold/20 bg-gradient-to-r from-divoc-navy to-[#1c426b] px-5 py-4 text-white">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex gap-3">
            <span className="mt-0.5 rounded-xl bg-white/10 p-2"><Calculator className="h-5 w-5 text-divoc-gold" /></span>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-divoc-gold">Estructura de cotización</p>
              <h3 id={`${fieldId}-title`} className="mt-1 text-lg font-bold">Cálculo controlado del monto a emitir</h3>
              <p className="mt-1 max-w-2xl text-xs leading-5 text-blue-100">El contrato vigente propone los porcentajes. Puede elegir una excepción para esta cotización antes de guardarla.</p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" /> Cálculo protegido
          </span>
        </div>
      </div>

      <ForaneoPricingPanel itinerary={itinerary} onChanged={onChanged} mode="quotation" />
      {baseTariffCost == null ? (
        <div className="m-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <p className="font-semibold">Falta el presupuesto de uno o más tramos.</p>
          <p className="mt-1 text-xs">Complete todos los presupuestos para habilitar el cálculo. El sistema no asumirá importes faltantes.</p>
        </div>
      ) : contractTerms == null ? (
        <div className="m-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <p className="font-semibold">No fue posible vincular los términos del contrato.</p>
          <p className="mt-1 text-xs">{itinerary.quoteContractTermsIssue ?? 'Revise el cliente y las condiciones contractuales de los tramos vigentes.'}</p>
        </div>
      ) : (
        <div className="grid lg:grid-cols-[minmax(0,1.15fr)_minmax(340px,.85fr)]">
          <div className="space-y-5 p-5 lg:border-r lg:border-slate-200">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">{foraneos.length ? 'Distancia recorrida' : 'Costo base tarifario · vinculado'}</p>
                  <p className="mt-1 text-xs text-emerald-700">Suma automática de {quotedSegmentCount} tramo{quotedSegmentCount === 1 ? '' : 's'} vigente{quotedSegmentCount === 1 ? '' : 's'}.</p>
                </div>
                <p className="text-2xl font-bold tabular-nums text-emerald-800">{fmt.currencyDecimal(foraneos.length ? distanceTotal : baseTariffCost)}</p>
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Costos adicionales</p>
              <div className="grid gap-3 sm:grid-cols-2">{QUOTE_AMOUNT_FIELDS.map(field => (
                <QuoteMoneyInput key={field.key} field={field.key} label={field.label} help={field.help}
                  fieldId={fieldId} value={draft[field.key]} disabled={locked || busy} onChange={setField} />
              ))}</div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <QuotePercentageSelector field="servicePercent" label="Porcentaje de servicio" options={[0, 10]}
                contractValue={contractServicePercent!}
                contractDescription={contractTerms.contractType === 'service_included' ? 'Contrato vigente con servicio incluido' : 'Contrato vigente sin servicio incluido'}
                value={draft.servicePercent} disabled={locked || busy} onChange={setField} />
              <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3">
                <p className="text-xs font-semibold text-blue-800">Costo del servicio · automático</p>
                <p className="mt-3 text-right text-xl font-bold tabular-nums text-blue-900">{calculation?.serviceAmount != null ? fmt.currencyDecimal(calculation.serviceAmount) : '—'}</p>
                <p className="mt-2 text-[11px] text-blue-700">{calculation?.serviceBaseAmount != null ? '(Tarifa + adicionales + Waiting Time) × servicio' : 'Base y porcentaje conservados de la cotización'}</p>
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-emerald-200 bg-emerald-50/70">
              <div className="flex flex-wrap items-start justify-between gap-3 p-4">
                <div>
                  <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-emerald-800">
                    <Link2 className="h-3.5 w-3.5" /> Waiting Time · vinculado
                  </p>
                  <p className="mt-1 max-w-md text-[11px] leading-4 text-emerald-700">
                    Suma automática de los importes confirmados al cierre financiero de cada tramo.
                  </p>
                </div>
                <p className="text-2xl font-bold tabular-nums text-emerald-900">{fmt.currencyDecimal(Number(draft.waitingTime || 0))}</p>
              </div>
              <div className="border-t border-emerald-200 bg-white/80">
                {quotedSegments.map(segment => (
                  <div key={segment.id} className="grid grid-cols-[1fr_auto] items-center gap-3 border-b border-emerald-100 px-4 py-2.5 last:border-b-0">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-slate-700">Tramo {segment.sequence}{!itinerary.commercialQuotation && ` · ${segment.folio}`}</p>
                      <p className={`mt-0.5 text-[10px] font-medium ${segment.isClosed ? (segment.waitingCost == null ? 'text-amber-700' : 'text-emerald-700') : 'text-slate-500'}`}>
                        {segment.isClosed
                          ? (segment.waitingCost == null ? 'Cierre sin importe WT registrado' : 'Importe confirmado al cierre')
                          : 'Pendiente de cierre financiero'}
                      </p>
                    </div>
                    <span className={`text-xs font-bold tabular-nums ${segment.isClosed && segment.waitingCost != null ? 'text-emerald-900' : 'text-slate-500'}`}>
                      {segment.isClosed && segment.waitingCost != null ? fmt.currencyDecimal(Number(segment.waitingCost)) : '—'}
                    </span>
                  </div>
                ))}
              </div>
              <div className="border-t border-emerald-200 px-4 py-2.5 text-[11px] leading-4 text-emerald-800">
                {registeredWaitingSegments.length} de {quotedSegmentCount} tramo{quotedSegmentCount === 1 ? '' : 's'} con cierre financiero.
                {pendingWaitingSegments.length > 0 && ` Los ${pendingWaitingSegments.length} pendiente${pendingWaitingSegments.length === 1 ? '' : 's'} no se suman hasta quedar confirmados.`}
                {missingWaitingSnapshots.length > 0 && (
                  <span className="mt-1 block font-semibold text-amber-700">
                    {missingWaitingSnapshots.length} cierre{missingWaitingSnapshots.length === 1 ? '' : 's'} histórico{missingWaitingSnapshots.length === 1 ? '' : 's'} sin desglose de Waiting Time; no se asumió ningún monto.
                  </span>
                )}
              </div>
            </div>

            <div className="space-y-3 rounded-xl border border-blue-200 bg-blue-50/50 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-blue-900">Descuento manual</p>
              <p className="text-xs text-slate-600">Se aplica al subtotal completo, incluido WT, antes del IVA.</p>
              <label className="block text-xs font-semibold text-divoc-ink" htmlFor={`${fieldId}-discount-type`}>
                Tipo de descuento
                <select id={`${fieldId}-discount-type`} value={discountDraft.type} disabled={locked || busy}
                  className="mt-1 w-full rounded-lg border border-line-control bg-white p-2 text-sm"
                  onChange={event => { setSaved(false); setDiscountDraft({ type: event.target.value as QuoteDiscount['type'], value: '0', reason: '' }) }}>
                  <option value="none">Sin descuento</option>
                  <option value="percentage">Porcentaje (%)</option>
                  <option value="fixed">Monto fijo (MXN)</option>
                </select>
              </label>
              {discountDraft.type !== 'none' && <>
                <label className="block text-xs font-semibold text-divoc-ink" htmlFor={`${fieldId}-discount-value`}>
                  {discountDraft.type === 'percentage' ? 'Descuento (%)' : 'Descuento (MXN)'}
                  <input id={`${fieldId}-discount-value`} type="number" min="0" step="0.01"
                    max={discountDraft.type === 'percentage' ? 100 : calculation?.preDiscountSubtotal ?? 9999999999.99}
                    value={discountDraft.value} disabled={locked || busy} className={`${QUOTE_INPUT_CLASS} mt-1`}
                    onChange={event => { setSaved(false); setDiscountDraft(current => ({ ...current, value: event.target.value })) }} />
                </label>
                <label className="block text-xs font-semibold text-divoc-ink" htmlFor={`${fieldId}-discount-reason`}>
                  Motivo del descuento
                  <textarea id={`${fieldId}-discount-reason`} required maxLength={1000} rows={2}
                    value={discountDraft.reason} disabled={locked || busy}
                    className="mt-1 w-full rounded-lg border border-line-control bg-white p-2 text-sm font-normal"
                    onChange={event => { setSaved(false); setDiscountDraft(current => ({ ...current, reason: event.target.value })) }} />
                </label>
                {calculation?.discountIssue && <p role="alert" className="text-xs text-red-700">{calculation.discountIssue}</p>}
                <p className="text-sm font-semibold text-blue-900">Importe descontado: {calculation?.discountAmount == null ? '—' : fmt.currencyDecimal(calculation.discountAmount)}</p>
              </>}
            </div>

            <QuotePercentageSelector field="vatPercent" label="IVA a seleccionar" options={[8, 16]}
              contractValue={contractVatPercent!}
              contractDescription={`${contractTerms.vatRate === 'reduced_8' ? 'IVA reducido' : 'IVA estándar'} · contrato vigente de ${itinerary.customer.company ?? itinerary.customer.name ?? 'cliente'}`}
              value={draft.vatPercent} disabled={locked || busy} onChange={setField} />
          </div>

          <div className="flex flex-col bg-slate-50 p-5">
            <div className="overflow-hidden rounded-xl border border-slate-200 shadow-sm">
              {foraneos.length ? <>
                {tariffOnly > 0 && <QuoteResultRow operator="" label="Costo tarifario · otros tramos" value={tariffOnly} />}
                <QuoteResultRow operator="+" label="Distancia recorrida" value={distanceTotal} />
                <QuoteResultRow operator="+" label="Conceptos foráneos" value={foraneoExtras} />
              </> : <QuoteResultRow operator="" label="Costo base tarifario" value={baseTariffCost} />}
              <QuoteResultRow operator="+" label="Peaje" value={Number(draft.tolls || 0)} />
              <QuoteResultRow operator="+" label="Derecho de piso" value={Number(draft.floorFee || 0)} />
              <QuoteResultRow operator="+" label="Mascotas" value={Number(draft.pets || 0)} />
              <QuoteResultRow operator="+" label="Compras adicionales" value={Number(draft.additionalPurchases || 0)} />
              <QuoteResultRow operator="=" label="Subtotal sin costo de servicio (base + adicionales)" value={calculation?.additionalCostsSubtotal ?? null} />
              {calculation?.serviceBaseAmount != null && <QuoteResultRow operator="=" label="Base de servicio (incluye Waiting Time)" value={calculation.serviceBaseAmount} />}
              <QuoteResultRow operator="×" label="Porcentaje de servicio" value={null} displayValue={servicePercent == null ? '—' : `${servicePercent}%`} />
              <QuoteResultRow operator="=" label="Costo del servicio" value={calculation?.serviceAmount ?? null} />
              <QuoteResultRow operator="+" label="Subtotal sin costo de servicio (base + adicionales)" value={calculation?.additionalCostsSubtotal ?? null} />
              <QuoteResultRow operator="=" label="Subtotal del servicio" value={calculation?.serviceSubtotal ?? null} />
              <QuoteResultRow operator="+" label="WT · Waiting Time" value={Number(draft.waitingTime || 0)} />
              {calculation?.nightAmount != null && <QuoteResultRow operator="+" label="Recargo horario (15% en tramos de 00:00 a 04:59)" value={calculation.nightAmount} />}
              <QuoteResultRow operator="=" label="Subtotal antes del descuento" value={calculation?.preDiscountSubtotal ?? null} />
              <QuoteResultRow operator="−" label={discountDraft.type === 'percentage' ? `Descuento manual (${discountDraft.value || '0'}%)` : 'Descuento manual'} value={calculation?.discountAmount ?? null} />
              <QuoteResultRow operator="=" label="Subtotal antes de impuestos" value={calculation?.preTaxSubtotal ?? null} />
              <QuoteResultRow operator="×" label="Porcentaje de IVA" value={null} displayValue={vatPercent == null ? '—' : `${vatPercent}%`} />
              <QuoteResultRow operator="=" label="IVA" value={calculation?.vatAmount ?? null} />
              <QuoteResultRow operator="+" label="Subtotal antes de impuestos" value={calculation?.preTaxSubtotal ?? null} />
              <QuoteResultRow operator="=" label="Total neto · Invoice" value={calculation?.invoiceTotal ?? null} strong />
            </div>
            <p className="mt-3 text-[11px] leading-4 text-slate-500">El contrato vigente define la selección inicial; cualquier excepción elegida aquí se guarda y audita para esta cotización. Waiting Time proviene de los cierres financieros de los tramos. Los importes porcentuales se truncan a centavos y el servidor vuelve a calcular todo.</p>
            <div className="mt-auto pt-5">
              {calculation?.discountIssue && <p role="alert" className="mb-3 text-xs text-red-700">{calculation.discountIssue}</p>}
              {!locked && itinerary.quotePricing && !itinerary.quotePricing.calculationVersion && <p className="mb-3 text-xs text-slate-600">Esta vista previa incluye espera en el servicio y recargo horario. Guardar actualizará el borrador; los documentos publicados conservan sus importes.</p>}
              {locked && <p className="mb-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600">Estructura bloqueada porque la cotización ya fue aceptada.</p>}
              {itinerary.quotePricing && !locked && <p className="mb-3 text-xs text-slate-500">Último guardado por {itinerary.quotePricing.updatedByName} · {fmt.datetime(itinerary.quotePricing.updatedAt)}</p>}
              <button type="button" onClick={() => void savePricing()} disabled={busy || locked || !calculation || !!calculation.discountIssue}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-divoc-gold px-4 py-3 text-sm font-bold text-divoc-navy transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-40">
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                {saved ? 'Estructura guardada' : itinerary.quotePricing ? 'Guardar cambios de cálculo' : 'Guardar estructura de cotización'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
