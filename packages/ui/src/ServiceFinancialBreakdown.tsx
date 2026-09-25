import ForaneoPricingDetails from './ForaneoPricingDetails'
import type { ForaneoPricingView } from '@divoc/shared-types'
import type { ReactNode } from 'react'
import { CheckCircle2, Download, FileText, MapPin, TrendingDown, TrendingUp } from 'lucide-react'
import { formatBusinessDateTime } from '@divoc/shared-types'

type QuoteLine = {
  id?: string
  sequence: number
  reservationFolio: string
  scheduledAt: string
  passengerName: string
  pickup: string
  dropoff: string
  passengers?: number
  vehicleClass?: string | null
  vehiclePlate?: string | null
  budgetAmount: string
}

type NoteLine = {
  foraneoPricing?: ForaneoPricingView | null
  id?: string
  sequence: number
  reservationFolio: string
  scheduledAt: string
  passengerName: string
  pickup: string
  dropoff: string
  driverName?: string | null
  budgetAmount?: string | null
  waitingCost?: string | null
  adjustment?: string | null
  fare: string
  tip: string
  serviceAmount?: string
  nightAmount?: string
  vatAmount?: string
  vatRate?: 'reduced_8' | 'standard_16'
  total: string
}

type Quote = {
  foraneoSegments?: Array<{ reservationId: string; folio: string; pricing: ForaneoPricingView }>
  folio: string
  version: number
  status: string
  currency: string
  budgetTotal: string
  publishedAt: string
  acceptedAt: string | null
  lines: QuoteLine[]
}

type Note = {
  folio: string
  version: number
  currency: string
  budgetTotal?: string | null
  waitingTotal?: string
  adjustmentTotal?: string | null
  fareTotal: string
  tipTotal: string
  serviceTotal?: string
  nightTotal?: string
  vatTotal?: string
  total: string
  issuedAt: string
  lines: NoteLine[]
}

type Props = {
  quote?: Quote | null
  note?: Note | null
  fallbackBudgetTotal?: string | null
  quoteHasUnpublishedChanges?: boolean
  quoteActions?: ReactNode
  noteActions?: ReactNode
  notePendingMessage?: string
  noteBlockReason?: string | null
  className?: string
}

type ComparisonLine = {
  key: string
  sequence: number
  reservationFolio: string
  scheduledAt: string
  passengerName: string
  pickup: string
  dropoff: string
  passengers?: number
  vehicleLabel: string
  driverName?: string | null
  budget: number | null
  waiting: number
  adjustment: number
  tip: number
  service: number
  night: number
  vat: number
  final: number | null
  delta: number | null
}

const currency = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' })

const mxn = (value: string | number | null | undefined) =>
  value == null ? '-' : currency.format(Number(value))

const dateTime = (value: string) => formatBusinessDateTime(value)

const numberValue = (value: string | number | null | undefined) =>
  value == null || value === '' ? null : Number(value)

const signedMxn = (value: number | null) => {
  if (value == null) return '-'
  if (Math.abs(value) < 0.005) return mxn(0)
  return `${value > 0 ? '+' : '-'}${mxn(Math.abs(value))}`
}

function pct(delta: number | null, base: number | null) {
  if (delta == null || !base) return null
  return `${delta > 0 ? '+' : ''}${((delta / base) * 100).toFixed(1)}%`
}

function mergeLines(quote?: Quote | null, note?: Note | null): ComparisonLine[] {
  const byFolio = new Map<string, { quote?: QuoteLine; note?: NoteLine }>()
  quote?.lines.forEach(line => byFolio.set(line.reservationFolio, { ...byFolio.get(line.reservationFolio), quote: line }))
  note?.lines.forEach(line => byFolio.set(line.reservationFolio, { ...byFolio.get(line.reservationFolio), note: line }))

  return Array.from(byFolio.values()).map(({ quote: q, note: n }, index) => {
    const budget = numberValue(n?.budgetAmount ?? q?.budgetAmount)
    const final = numberValue(n?.total)
    const waiting = numberValue(n?.waitingCost) ?? 0
    const adjustment = numberValue(n?.adjustment) ?? 0
    const tip = numberValue(n?.tip) ?? 0
    const service = numberValue(n?.serviceAmount) ?? 0
    const night = numberValue(n?.nightAmount) ?? 0
    const vat = numberValue(n?.vatAmount) ?? 0
    const vehicleLabel = [q?.vehicleClass, q?.vehiclePlate].filter(Boolean).join(' · ') || 'Unidad pendiente'

    return {
      key: n?.id ?? q?.id ?? n?.reservationFolio ?? q?.reservationFolio ?? String(index),
      sequence: n?.sequence ?? q?.sequence ?? index + 1,
      reservationFolio: n?.reservationFolio ?? q?.reservationFolio ?? '-',
      scheduledAt: n?.scheduledAt ?? q?.scheduledAt ?? new Date().toISOString(),
      passengerName: n?.passengerName ?? q?.passengerName ?? 'Pasajero',
      pickup: n?.pickup ?? q?.pickup ?? '',
      dropoff: n?.dropoff ?? q?.dropoff ?? '',
      passengers: q?.passengers,
      vehicleLabel,
      driverName: n?.driverName,
      budget,
      waiting,
      adjustment,
      tip,
      service,
      night,
      vat,
      final,
      delta: final == null || budget == null ? null : final - budget,
    }
  }).sort((a, b) => a.sequence - b.sequence)
}

export default function ServiceFinancialBreakdown({
  quote,
  note,
  fallbackBudgetTotal,
  quoteHasUnpublishedChanges,
  quoteActions,
  noteActions,
  notePendingMessage = 'La nota final estara disponible cuando Operaciones concluya y revise el cierre financiero de todos los tramos.',
  noteBlockReason,
  className = '',
}: Props) {
  const approvedBudget = numberValue(quote?.budgetTotal ?? note?.budgetTotal ?? fallbackBudgetTotal)
  const finalTotal = numberValue(note?.total)
  const netDelta = finalTotal == null || approvedBudget == null ? null : finalTotal - approvedBudget
  const waitingTotal = numberValue(note?.waitingTotal) ?? 0
  const adjustmentTotal = numberValue(note?.adjustmentTotal) ?? 0
  const tipTotal = numberValue(note?.tipTotal) ?? 0
  const serviceTotal = numberValue(note?.serviceTotal) ?? 0
  const nightTotal = numberValue(note?.nightTotal) ?? 0
  const vatTotal = numberValue(note?.vatTotal) ?? 0
  const lines = mergeLines(quote, note)
  const hasFinal = !!note
  const primaryCause = [
    { label: 'waiting time', value: waitingTotal },
    { label: 'ajustes operativos', value: adjustmentTotal },
    { label: 'propinas', value: tipTotal },
    { label: 'servicio', value: serviceTotal },
    { label: 'recargo FdH', value: nightTotal },
    { label: 'IVA', value: vatTotal },
  ].filter(item => Math.abs(item.value) >= 0.005).sort((a, b) => Math.abs(b.value) - Math.abs(a.value))[0]

  return (
    <section className={`overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm ${className}`}>
      <div className="border-b border-slate-100 px-5 py-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Comparacion presupuesto vs nota final</p>
            <h2 className="mt-1 text-lg font-bold text-slate-950">
              {hasFinal ? deltaHeadline(netDelta, approvedBudget, primaryCause?.label) : 'Presupuesto pendiente de cierre final'}
            </h2>
            <p className="mt-1 max-w-3xl text-sm text-slate-500">
              {hasFinal
                ? 'Esta vista cruza lo aprobado originalmente contra lo realmente ejecutado para que cada diferencia sea visible por concepto y por tramo.'
                : noteBlockReason ?? notePendingMessage}
            </p>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            {quoteActions}
            {noteActions}
          </div>
        </div>

        {quoteHasUnpublishedChanges && (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
            Hay cambios en tramos, pasajeros, unidades o rutas que no estan reflejados en la ultima cotizacion publicada.
          </div>
        )}
      </div>

      <div className="grid border-b border-slate-100 md:grid-cols-[1fr_auto_1fr_auto_1fr]">
        <MoneyPanel label="Presupuesto aprobado" value={approvedBudget} meta={quote ? `${quote.folio} · v${quote.version}` : 'Sin cotizacion publicada'} />
        <Operator />
        <MoneyPanel label="Ajustes del servicio" value={netDelta} signed tone={deltaTone(netDelta)} meta={pct(netDelta, approvedBudget) ?? 'Sin variacion calculable'} />
        <Operator equals />
        <MoneyPanel label="Nota final" value={finalTotal} meta={note ? `${note.folio} · v${note.version}` : 'Pendiente de emision'} strong />
      </div>

      <div className="grid gap-3 border-b border-slate-100 px-5 py-4 md:grid-cols-3 xl:grid-cols-6">
        <CauseCard
          label="Waiting time"
          value={waitingTotal}
          description="Tiempo de espera registrado durante la operacion."
        />
        <CauseCard
          label="Ajustes operativos"
          value={adjustmentTotal}
          description="Cambios de ruta, unidad, pasajeros u otros ajustes de cierre."
        />
        <CauseCard
          label="Propinas"
          value={tipTotal}
          description="Importes agregados por propina en el cierre del servicio."
        />
        <CauseCard label="Servicio" value={serviceTotal} description="Cargo contractual de servicio incluido." />
        <CauseCard label="Recargo FdH" value={nightTotal} description="15% para servicios programados de 00:00 a 04:59, hora de Ciudad Juárez." />
        <CauseCard label="IVA" value={vatTotal} description="Impuesto aplicable según el snapshot del cliente." />
      </div>

      <div className="px-5 py-4">
        {quote?.foraneoSegments?.map(row => <ForaneoPricingDetails key={row.reservationId} title={`COT · ${row.folio}`} pricing={row.pricing} />)}
        {note?.lines.filter((row, index, all) => row.foraneoPricing && all.findIndex(other => other.reservationFolio === row.reservationFolio) === index).map(row => <ForaneoPricingDetails key={row.reservationFolio} title={`Nota final · desglose total del tramo ${row.reservationFolio}`} pricing={row.foraneoPricing} />)}
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-sm font-semibold text-slate-950">Detalle comparativo por tramo</p>
            <p className="text-xs text-slate-500">La diferencia se calcula como Nota final menos Presupuesto aprobado.</p>
          </div>
          <Legend />
        </div>

        {lines.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-sm">
              <thead>
                <tr className="border-y border-slate-200 bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-3 py-2">Tramo</th>
                  <th className="px-3 py-2 text-right">Presupuesto</th>
                  <th className="px-3 py-2 text-right">WT</th>
                  <th className="px-3 py-2 text-right">Ajuste</th>
                  <th className="px-3 py-2 text-right">Propina</th>
                  <th className="px-3 py-2 text-right">Servicio</th>
                  <th className="px-3 py-2 text-right">FdH</th>
                  <th className="px-3 py-2 text-right">IVA</th>
                  <th className="px-3 py-2 text-right">Nota final</th>
                  <th className="px-3 py-2 text-right">Diferencia</th>
                </tr>
              </thead>
              <tbody>
                {lines.map(line => (
                  <tr key={line.key} className="border-b border-slate-100 align-top">
                    <td className="px-3 py-3">
                      <p className="font-semibold text-slate-950">Tramo {line.sequence} · {line.reservationFolio}</p>
                      <p className="text-xs text-slate-500">{dateTime(line.scheduledAt)} · {line.passengerName}</p>
                      <p className="mt-1 flex items-start gap-1.5 text-xs text-slate-600">
                        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span>{line.pickup}{' -> '}{line.dropoff}</span>
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        {line.passengers ? `${line.passengers} pax · ` : ''}{line.vehicleLabel}
                        {line.driverName ? ` · Chofer: ${line.driverName}` : ''}
                      </p>
                    </td>
                    <MoneyCell value={line.budget} />
                    <MoneyCell value={line.waiting} mutedZero />
                    <MoneyCell value={line.adjustment} signed mutedZero />
                    <MoneyCell value={line.tip} mutedZero />
                    <MoneyCell value={line.service} mutedZero />
                    <MoneyCell value={line.night} mutedZero />
                    <MoneyCell value={line.vat} mutedZero />
                    <MoneyCell value={line.final} strong />
                    <MoneyCell value={line.delta} signed tone={deltaTone(line.delta)} strong />
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-950 text-white">
                  <td className="px-3 py-3 text-sm font-semibold">Total del servicio</td>
                  <td className="px-3 py-3 text-right font-semibold">{mxn(approvedBudget)}</td>
                  <td className="px-3 py-3 text-right font-semibold">{mxn(waitingTotal)}</td>
                  <td className="px-3 py-3 text-right font-semibold">{signedMxn(adjustmentTotal)}</td>
                  <td className="px-3 py-3 text-right font-semibold">{mxn(tipTotal)}</td>
                  <td className="px-3 py-3 text-right font-semibold">{mxn(serviceTotal)}</td>
                  <td className="px-3 py-3 text-right font-semibold">{mxn(nightTotal)}</td>
                  <td className="px-3 py-3 text-right font-semibold">{mxn(vatTotal)}</td>
                  <td className="px-3 py-3 text-right text-base font-bold">{mxn(finalTotal)}</td>
                  <td className="px-3 py-3 text-right text-base font-bold">{signedMxn(netDelta)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center text-sm text-slate-500">
            No hay tramos financieros disponibles para comparar.
          </div>
        )}
      </div>

      <div className="border-t border-slate-100 bg-slate-50 px-5 py-3 text-xs text-slate-500">
        Fórmula: cotización + waiting time + ajuste + propina + servicio + recargo FdH + IVA = nota final.
      </div>
    </section>
  )
}

function deltaHeadline(delta: number | null, budget: number | null, cause?: string) {
  if (delta == null) return 'Nota final emitida sin comparativo completo'
  if (Math.abs(delta) < 0.005) return 'La nota final coincide con el presupuesto aprobado'
  const direction = delta > 0 ? 'supera' : 'queda por debajo de'
  const causeText = cause ? `, principalmente por ${cause}` : ''
  return `La nota final ${direction} el presupuesto por ${signedMxn(delta)}${budget ? ` (${pct(delta, budget)})` : ''}${causeText}`
}

function deltaTone(value: number | null): 'up' | 'down' | 'flat' {
  if (value == null || Math.abs(value) < 0.005) return 'flat'
  return value > 0 ? 'up' : 'down'
}

function Operator({ equals = false }: { equals?: boolean }) {
  return (
    <div className="hidden items-center justify-center border-x border-slate-100 px-3 text-slate-300 md:flex">
      {equals ? '=' : '+'}
    </div>
  )
}

function MoneyPanel({ label, value, meta, signed = false, strong = false, tone = 'flat' }: {
  label: string
  value: number | null
  meta: string
  signed?: boolean
  strong?: boolean
  tone?: 'up' | 'down' | 'flat'
}) {
  const icon = tone === 'up' ? <TrendingUp className="h-4 w-4" /> : tone === 'down' ? <TrendingDown className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />
  const toneClass = tone === 'up' ? 'text-amber-700' : tone === 'down' ? 'text-emerald-700' : 'text-slate-700'
  return (
    <div className="px-5 py-4">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className={`mt-1 flex items-center gap-2 tabular-nums ${toneClass} ${strong ? 'text-3xl font-bold' : 'text-2xl font-bold'}`}>
        {icon}
        {signed ? signedMxn(value) : mxn(value)}
      </p>
      <p className="mt-1 text-xs text-slate-400">{meta}</p>
    </div>
  )
}

function CauseCard({ label, value, description }: { label: string; value: number; description: string }) {
  const active = Math.abs(value) >= 0.005
  return (
    <div className={`rounded-xl border px-4 py-3 ${active ? 'border-slate-200 bg-white' : 'border-slate-100 bg-slate-50'}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-slate-950">{label}</p>
          <p className="mt-1 text-xs text-slate-500">{description}</p>
        </div>
        <p className={`shrink-0 text-sm font-bold tabular-nums ${active ? 'text-slate-950' : 'text-slate-400'}`}>{signedMxn(value)}</p>
      </div>
    </div>
  )
}

function Legend() {
  return (
    <div className="flex flex-wrap gap-2 text-[11px] text-slate-500">
      <span className="rounded-full bg-amber-50 px-2 py-1 text-amber-700">+ sobre presupuesto</span>
      <span className="rounded-full bg-emerald-50 px-2 py-1 text-emerald-700">- a favor del cliente</span>
      <span className="rounded-full bg-slate-100 px-2 py-1 text-slate-600">0 sin cambio</span>
    </div>
  )
}

function MoneyCell({ value, signed = false, mutedZero = false, strong = false, tone = 'flat' }: {
  value: number | null
  signed?: boolean
  mutedZero?: boolean
  strong?: boolean
  tone?: 'up' | 'down' | 'flat'
}) {
  const isZero = value != null && Math.abs(value) < 0.005
  const color = tone === 'up' ? 'text-amber-700' : tone === 'down' ? 'text-emerald-700' : mutedZero && isZero ? 'text-slate-300' : 'text-slate-700'
  return (
    <td className={`px-3 py-3 text-right tabular-nums ${color} ${strong ? 'font-bold' : 'font-medium'}`}>
      {signed ? signedMxn(value) : mxn(value)}
    </td>
  )
}

export function PdfButton({ children, onClick, variant = 'dark' }: {
  children: ReactNode
  onClick: () => void
  variant?: 'dark' | 'light'
}) {
  return (
    <button
      onClick={onClick}
      className={variant === 'dark'
        ? 'inline-flex items-center gap-2 rounded-xl bg-slate-950 px-4 py-2 text-sm font-semibold text-white'
        : 'inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-900'}
    >
      <Download className="h-4 w-4" />
      {children}
    </button>
  )
}

export function ActionButton({ children, onClick, disabled, tone = 'primary' }: {
  children: ReactNode
  onClick: () => void
  disabled?: boolean
  tone?: 'primary' | 'danger' | 'neutral'
}) {
  const classes = {
    primary: 'bg-cyan-700 text-white',
    danger: 'border border-red-200 bg-white text-red-600',
    neutral: 'border border-slate-200 bg-white text-slate-900',
  }[tone]
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-40 ${classes}`}
    >
      <FileText className="h-4 w-4" />
      {children}
    </button>
  )
}
