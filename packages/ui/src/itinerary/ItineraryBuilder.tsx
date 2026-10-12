import { type ComponentProps, useEffect, useMemo, useRef, useState } from 'react'
import { Plus, Copy, Pencil, Trash2 } from 'lucide-react'
import { RATE_VEHICLE_CLASS_LABELS } from '@divoc/shared-types'
import DateRangePicker from './DateRangePicker'
import DayChips from './DayChips'
import SegmentFormModal from './SegmentFormModal'
import CopyConfirmationModal from './CopyConfirmationModal'
import { useItineraryBuilder } from './useItineraryBuilder'
import { buildTariffIndex, estimateSegmentFare, type TariffRateLike } from './estimate'
import { formatDayLong } from './dateUtils'
import type { IsoDate, ItineraryPassengerOption, SegmentDraft } from './types'
import { diagnoseSegments, type SegmentIssue } from './assistance'
import { useAssistanceSource } from '../assistance/AssistanceContext'

export interface SegmentWithEstimate extends SegmentDraft {
  /** Estimated fare against the tariff at confirmation time — null when no
   * tariff rate resolves for this segment (informational, never guessed). */
  estimatedAmount: number | null
}

interface ItineraryBuilderProps {
  onDraftChange?: (segments: SegmentWithEstimate[]) => void
  syncPassengers?: boolean
  onConfirm: (segments: SegmentWithEstimate[]) => void | Promise<void>
  onCancel: () => void
  tariff?: { rateGroupId: string | null; rates: TariffRateLike[] }
  minDate?: IsoDate
  busy?: boolean
  errorMessage?: string
  geocodingSearchUrl?: string
  passengers: ItineraryPassengerOption[]
  showEstimates?: boolean
  confirmLabel?: string
  busyLabel?: string
  cancelLabel?: string
  dayDensity?: 'normal' | 'compact'
  showDaySubtotals?: boolean
  segmentLabels?: ComponentProps<typeof SegmentFormModal>['labels']
  segmentModalVariant?: ComponentProps<typeof SegmentFormModal>['layoutVariant']
  timePickerVariant?: ComponentProps<typeof SegmentFormModal>['timePickerVariant']
  dateRangeVariant?: ComponentProps<typeof DateRangePicker>['variant']
  selectSingleDayOnFirstPick?: boolean
  initialSegments?: SegmentDraft[]
  assistance?: boolean
  onReviewTariff?: () => void
}

interface CopyConfirmation {
  fromDay: IsoDate
  toDay: IsoDate
  segmentCount: number
}

function money(n: number): string {
  return n.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })
}

export default function ItineraryBuilder({
  onDraftChange,
  syncPassengers = false,
  onConfirm,
  onCancel,
  tariff,
  minDate,
  busy,
  errorMessage,
  geocodingSearchUrl,
  passengers,
  showEstimates = true,
  confirmLabel,
  busyLabel = 'Creando...',
  cancelLabel = 'Cancelar',
  dayDensity = 'normal',
  showDaySubtotals = true,
  segmentLabels,
  segmentModalVariant = 'default',
  timePickerVariant = 'default',
  dateRangeVariant = 'default',
  selectSingleDayOnFirstPick = false,
  initialSegments = [],
  assistance = false,
  onReviewTariff,
}: ItineraryBuilderProps) {
  const b = useItineraryBuilder()
  const initializedSegments = useRef<string | null>(null)
  const [editing, setEditing] = useState<{ day: IsoDate; segment?: SegmentDraft } | null>(null)
  const [copyDaySource, setCopyDaySource] = useState<IsoDate | ''>('')
  const [copyDayTarget, setCopyDayTarget] = useState<IsoDate | ''>('')
  const [copyConfirmation, setCopyConfirmation] = useState<CopyConfirmation | null>(null)
  const [focusField, setFocusField] = useState<SegmentIssue['field'] | undefined>()

  useEffect(() => {
    if (initialSegments.length === 0) return
    const fingerprint = initialSegments.map(segment => `${segment.localId}:${segment.date}:${segment.time}`).join('|')
    if (initializedSegments.current === fingerprint) return
    initializedSegments.current = fingerprint
    const dates = initialSegments.map(segment => segment.date).sort()
    b.setRange(dates[0] ?? null, dates[dates.length - 1] ?? null)
    for (const segment of initialSegments) {
      const { date: _date, ...payload } = segment
      b.addSegment(segment.date, payload)
    }
  }, [initialSegments, b.setRange, b.addSegment])

  const tariffIndex = useMemo(
    () => (tariff?.rateGroupId ? buildTariffIndex(tariff.rateGroupId, tariff.rates) : null),
    [tariff],
  )
  const estimate = (segment: SegmentDraft) => estimateSegmentFare(segment, tariff?.rateGroupId ?? null, tariffIndex)

  function daySubtotal(day: IsoDate): { amount: number; complete: boolean } {
    const segs = b.segmentsByDay[day] ?? []
    let amount = 0
    let complete = true
    for (const s of segs) {
      const est = estimate(s)
      if (est === null) complete = false
      else amount += est
    }
    return { amount, complete: complete && segs.length > 0 }
  }

  const grandTotal = b.days.reduce((sum, day) => sum + daySubtotal(day).amount, 0)
  const grandComplete = b.days.every(day => {
    const segs = b.segmentsByDay[day] ?? []
    return segs.length === 0 || daySubtotal(day).complete
  })

  function handleSaveSegment(payload: Omit<SegmentDraft, 'localId' | 'date'>) {
    if (!editing) return
    if (editing.segment) {
      b.updateSegment(editing.day, editing.segment.localId, payload)
    } else {
      b.addSegment(editing.day, payload)
    }
    setEditing(null)
  }

  const selectedDay = b.selectedDay
  const selectedSegments = selectedDay ? (b.segmentsByDay[selectedDay] ?? []) : []
  const allSegments = useMemo(() => b.days.flatMap(d => b.segmentsByDay[d] ?? []), [b.days, b.segmentsByDay])
  useEffect(() => {
    if (!syncPassengers) return
    const valid = new Set(passengers.map(passenger => passenger.key))
    for (const segment of allSegments) {
      const keys = segment.passengerKeys.filter(key => valid.has(key))
      if (keys.length !== segment.passengerKeys.length) b.updateSegment(segment.date, segment.localId, { ...segment, passengerKeys: keys })
    }
  }, [syncPassengers, passengers, allSegments, b.updateSegment])
  const emittedDraft = useRef('')
  useEffect(() => {
    if (!onDraftChange) return
    const signature = JSON.stringify(allSegments)
    if (signature === emittedDraft.current) return
    emittedDraft.current = signature
    onDraftChange(allSegments.map(segment => ({ ...segment, estimatedAmount: null })))
  }, [allSegments, onDraftChange])
  const issues = useMemo(() => assistance
    ? diagnoseSegments(allSegments, passengers.map(passenger => passenger.key), tariff) : [],
  [assistance, allSegments, passengers, tariff])
  const assistanceItems = useMemo(() => issues.map(issue => {
    const segment = allSegments.find(item => item.localId === issue.segmentId)!
    return {
      id: issue.id,
      title: `${formatDayLong(segment.date)} · ${segment.time}`,
      detail: issue.message,
      severity: 'blocking' as const,
      actionLabel: issue.field === 'tariff' ? 'Revisar CORP' : 'Completar tramo',
      action: () => {
        if (issue.field === 'tariff' && onReviewTariff) { onReviewTariff(); return }
        b.selectDay(segment.date)
        setFocusField(issue.field)
        setEditing({ day: segment.date, segment })
      },
    }
  }), [issues, allSegments, b.selectDay, onReviewTariff])
  const itineraryTasks = useMemo(() => assistance && !allSegments.length ? [{
    id: 'itinerary-empty', title: 'Fechas y tramos', detail: 'Seleccione las fechas y agregue al menos un tramo.',
    severity: 'blocking' as const, actionLabel: 'Diseñar servicio',
    action: () => document.getElementById('itinerary-dates')?.scrollIntoView({ block: 'center', behavior: 'smooth' }),
  }] : assistanceItems, [assistance, allSegments.length, assistanceItems])
  useAssistanceSource('itinerary', itineraryTasks)
  const confirmButtonLabel = busy ? busyLabel : (confirmLabel ?? `Crear itinerario (${allSegments.length})`)
  const copySourceDays = b.days.filter(day => (b.segmentsByDay[day] ?? []).length > 0)
  const copyDestinationDays = b.days.filter(day => day !== copyDaySource)

  useEffect(() => {
    setCopyDaySource(current => {
      if (current && copySourceDays.includes(current)) return current
      if (selectedDay && copySourceDays.includes(selectedDay)) return selectedDay
      return copySourceDays[0] ?? ''
    })
  }, [selectedDay, b.days, b.segmentsByDay])

  useEffect(() => {
    if (copyDayTarget && (!b.days.includes(copyDayTarget) || copyDayTarget === copyDaySource)) {
      setCopyDayTarget('')
    }
  }, [copyDaySource, copyDayTarget, b.days])

  function executeDayCopy(fromDay: IsoDate, toDay: IsoDate) {
    b.copyDay(fromDay, toDay)
    b.selectDay(toDay)
    setCopyDaySource(toDay)
    setCopyDayTarget('')
    setCopyConfirmation(null)
  }

  function requestDayCopy() {
    if (!copyDaySource || !copyDayTarget || copyDaySource === copyDayTarget) return
    const segmentCount = (b.segmentsByDay[copyDaySource] ?? []).length
    if (segmentCount === 0) return

    if ((b.segmentsByDay[copyDayTarget] ?? []).length > 0) {
      setCopyConfirmation({ fromDay: copyDaySource, toDay: copyDayTarget, segmentCount })
      return
    }

    executeDayCopy(copyDaySource, copyDayTarget)
  }

  function confirmCopy() {
    if (!copyConfirmation) return
    executeDayCopy(copyConfirmation.fromDay, copyConfirmation.toDay)
  }

  return (
    <div className="space-y-6">
      {errorMessage && (
        <p className="text-sm text-red-500 bg-red-50 border border-red-100 rounded-xl px-4 py-3">{errorMessage}</p>
      )}

      {assistance && issues.length > 0 && (
        <section id="itinerary-pending" aria-label="Pendientes del itinerario" className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <p className="text-sm font-semibold text-divoc-ink" role="status">Asistente DIVOC · {issues.length} pendiente(s) en los tramos</p>
          <ul className="mt-2 max-h-64 space-y-2 overflow-y-auto">
            {assistanceItems.map(item => <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <div><p className="font-medium">{item.title}</p><p>{item.detail}</p></div>
              <button type="button" onClick={item.action} className="shrink-0 rounded-lg border border-amber-300 bg-white px-3 py-2 font-medium">{item.actionLabel}</button>
            </li>)}
          </ul>
        </section>
      )}

      <div id="itinerary-dates">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-400 mb-2">Rango de fechas del servicio</p>
        <div className="rounded-2xl border border-slate-200 p-4">
          <DateRangePicker
            start={b.rangeStart}
            end={b.rangeEnd}
            onChange={b.setRange}
            minDate={minDate}
            variant={dateRangeVariant}
            selectSingleDayOnFirstPick={selectSingleDayOnFirstPick}
          />
        </div>
      </div>

      {b.days.length > 0 && (
        <>
          <DayChips
            days={b.days}
            selectedDay={selectedDay}
            onSelect={day => {
              b.selectDay(day)
              if ((b.segmentsByDay[day] ?? []).length > 0) setCopyDaySource(day)
            }}
            summaries={Object.fromEntries(
              b.days.map(d => [d, {
                count: (b.segmentsByDay[d] ?? []).length,
                subtotal: showEstimates ? daySubtotal(d).amount : undefined,
              }]),
            )}
            density={dayDensity}
            showSubtotal={showDaySubtotals && showEstimates}
          />

          {selectedDay && (
            <div className="rounded-2xl border border-slate-200 overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 px-5 py-3 border-b border-slate-100">
                <div>
                  <p className="text-sm font-semibold text-divoc-ink">{formatDayLong(selectedDay)}</p>
                  <p className="text-xs text-slate-400">{selectedSegments.length} tramo(s)</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => { setFocusField(undefined); setEditing({ day: selectedDay }) }}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-divoc-navy text-white text-xs font-semibold hover:opacity-90 transition">
                    <Plus className="w-3.5 h-3.5" /> Agregar tramo
                  </button>
                </div>
              </div>

              <div className="divide-y divide-slate-50">
                {selectedSegments.length === 0 ? (
                  <p className="px-5 py-6 text-sm text-slate-400 text-center">Sin tramos este día. Agrega el primero.</p>
                ) : selectedSegments.map(seg => {
                  const est = estimate(seg)
                  return (
                    <div key={seg.localId} className="flex items-center justify-between gap-3 px-5 py-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-divoc-ink">{seg.time}</p>
                        <p className="text-sm text-divoc-ink truncate">
                          {seg.pickup} <span className="text-slate-300">→</span> {seg.dropoff}
                        </p>
                        <p className="text-xs text-slate-400">
                          {seg.passengerKeys.length} pax · {seg.luggage} maletas{seg.vehicleClass ? ` · ${RATE_VEHICLE_CLASS_LABELS[seg.vehicleClass]}` : ''}
                          {seg.dispositionHours ? ` · Disposición ${seg.dispositionHours}h` : ''}
                          {seg.waitingHours > 0 ? ` · ${seg.waitingHours}h espera` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {showEstimates && (
                          <span className="text-sm font-medium text-divoc-ink">{est !== null ? money(est) : '—'}</span>
                        )}
                        <button type="button" aria-label={`Editar tramo ${seg.time}`} onClick={() => { setFocusField(undefined); setEditing({ day: selectedDay, segment: seg }) }}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-divoc-ink hover:bg-slate-100 transition">
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button type="button" onClick={() => b.removeSegment(selectedDay, seg.localId)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 transition">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>

              {showEstimates && selectedSegments.length > 0 && (
                <div className="flex items-center justify-between px-5 py-3 bg-slate-50 border-t border-slate-100">
                  <span className="text-xs font-semibold text-slate-500">Subtotal del día</span>
                  <span className="text-sm font-bold text-divoc-ink">
                    {money(daySubtotal(selectedDay).amount)}
                    {!daySubtotal(selectedDay).complete && <span className="text-xs font-normal text-slate-400"> (estimado parcial)</span>}
                  </span>
                </div>
              )}
            </div>
          )}

          <section aria-labelledby="copy-tools-title" className="border-y border-slate-100">
            <div className="flex items-center gap-2 py-3">
              <Copy className="h-4 w-4 text-divoc-gold" />
              <h3 id="copy-tools-title" className="text-sm font-semibold text-divoc-ink">Copiar día</h3>
            </div>

            <div className="border-t border-slate-100">
              <div className="grid gap-3 py-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="min-w-0">
                    <span className="mb-1 block text-xs font-medium text-slate-500">Día origen</span>
                    <select
                      value={copyDaySource}
                      disabled={copySourceDays.length === 0}
                      onChange={event => {
                        const source = event.target.value
                        setCopyDaySource(source)
                        if (copyDayTarget === source) setCopyDayTarget('')
                      }}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-divoc-ink disabled:bg-slate-50 disabled:text-slate-400"
                    >
                      {copySourceDays.length === 0 && <option value="">Sin días con tramos</option>}
                      {copySourceDays.map(day => <option key={day} value={day}>{formatDayLong(day)}</option>)}
                    </select>
                  </label>
                  <label className="min-w-0">
                    <span className="mb-1 block text-xs font-medium text-slate-500">Día destino</span>
                    <select
                      value={copyDayTarget}
                      disabled={!copyDaySource || copyDestinationDays.length === 0}
                      onChange={event => setCopyDayTarget(event.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-divoc-ink disabled:bg-slate-50 disabled:text-slate-400"
                    >
                      <option value="">Seleccionar día</option>
                      {copyDestinationDays.map(day => <option key={day} value={day}>{formatDayLong(day)}</option>)}
                    </select>
                  </label>
                </div>
                <button
                  type="button"
                  disabled={!copyDaySource || !copyDayTarget}
                  onClick={requestDayCopy}
                  className="flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-200 px-4 text-sm font-semibold text-divoc-ink transition hover:border-divoc-gold disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Copy className="h-4 w-4" /> Copiar día
                </button>
              </div>
            </div>
          </section>
        </>
      )}

      <div className="flex items-center justify-between pt-4 border-t border-slate-100">
        <div>
          <p className="text-xs text-slate-400">
            {showEstimates ? 'Total acumulado provisional' : 'Itinerario capturado'}
          </p>
          {showEstimates ? (
            <p className="text-lg font-bold text-divoc-ink">
              {money(grandTotal)}
              {!grandComplete && allSegments.length > 0 && (
                <span className="ml-1.5 text-xs font-normal text-slate-400">(estimado parcial)</span>
              )}
            </p>
          ) : (
            <p className="text-sm font-medium text-divoc-ink">{allSegments.length} tramo(s)</p>
          )}
        </div>
        <div className="flex gap-3">
          <button type="button" onClick={onCancel}
            className="px-5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-600 hover:border-slate-300 transition">
            {cancelLabel}
          </button>
          <button type="button" disabled={allSegments.length === 0 || busy}
            aria-label={confirmButtonLabel}
            onClick={() => onConfirm(allSegments.map(s => ({ ...s, estimatedAmount: estimate(s) })))}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-divoc-gold to-divoc-gold-2 text-divoc-navy font-semibold text-sm hover:opacity-90 transition disabled:opacity-50">
            {confirmButtonLabel}
          </button>
        </div>
      </div>

      {editing && (
        <SegmentFormModal
          initial={editing.segment}
          suggestedPickup={editing.segment ? null : b.lastDropoffOf(editing.day)}
          onSave={handleSaveSegment}
          onClose={() => setEditing(null)}
          geocodingSearchUrl={geocodingSearchUrl}
          passengers={passengers}
          labels={segmentLabels}
          layoutVariant={segmentModalVariant}
          timePickerVariant={timePickerVariant}
          requireClassification={assistance}
          focusField={focusField}
        />
      )}

      {copyConfirmation && (
        <CopyConfirmationModal
          title="Reemplazar día destino"
          confirmLabel="Reemplazar día"
          onConfirm={confirmCopy}
          onCancel={() => setCopyConfirmation(null)}
        >
          <p>
            Se copiarán <strong>{copyConfirmation.segmentCount} tramo(s)</strong> de{' '}
            <strong>{formatDayLong(copyConfirmation.fromDay)}</strong> a{' '}
            <strong>{formatDayLong(copyConfirmation.toDay)}</strong>. Los tramos que ya existen en el día destino serán reemplazados.
          </p>
        </CopyConfirmationModal>
      )}
    </div>
  )
}
