import { useMemo, useState } from 'react'
import { Plus, Copy, Pencil, Trash2 } from 'lucide-react'
import { RATE_VEHICLE_CLASS_LABELS } from '@divoc/shared-types'
import DateRangePicker from './DateRangePicker'
import DayChips from './DayChips'
import SegmentFormModal from './SegmentFormModal'
import { useItineraryBuilder } from './useItineraryBuilder'
import { buildTariffIndex, estimateSegmentFare, type TariffRateLike } from './estimate'
import { formatDayLong } from './dateUtils'
import type { IsoDate, ItineraryPassengerOption, SegmentDraft } from './types'

export interface SegmentWithEstimate extends SegmentDraft {
  /** Estimated fare against the tariff at confirmation time — null when no
   * tariff rate resolves for this segment (informational, never guessed). */
  estimatedAmount: number | null
}

interface ItineraryBuilderProps {
  onConfirm: (segments: SegmentWithEstimate[]) => void | Promise<void>
  onCancel: () => void
  tariff?: { rateGroupId: string | null; rates: TariffRateLike[] }
  minDate?: IsoDate
  busy?: boolean
  errorMessage?: string
  geocodingSearchUrl?: string
  passengers: ItineraryPassengerOption[]
}

function money(n: number): string {
  return n.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })
}

export default function ItineraryBuilder({
  onConfirm,
  onCancel,
  tariff,
  minDate,
  busy,
  errorMessage,
  geocodingSearchUrl,
  passengers,
}: ItineraryBuilderProps) {
  const b = useItineraryBuilder()
  const [editing, setEditing] = useState<{ day: IsoDate; segment?: SegmentDraft } | null>(null)
  const [copyTarget, setCopyTarget] = useState('')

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
  const otherDays = b.days.filter(d => d !== selectedDay)
  const allSegments = b.days.flatMap(d => b.segmentsByDay[d] ?? [])

  return (
    <div className="space-y-6">
      {errorMessage && (
        <p className="text-sm text-red-500 bg-red-50 border border-red-100 rounded-xl px-4 py-3">{errorMessage}</p>
      )}

      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-400 mb-2">Rango de fechas del servicio</p>
        <div className="rounded-2xl border border-slate-200 p-4">
          <DateRangePicker start={b.rangeStart} end={b.rangeEnd} onChange={b.setRange} minDate={minDate} />
        </div>
      </div>

      {b.days.length > 0 && (
        <>
          <DayChips
            days={b.days}
            selectedDay={selectedDay}
            onSelect={b.selectDay}
            summaries={Object.fromEntries(
              b.days.map(d => [d, { count: (b.segmentsByDay[d] ?? []).length, subtotal: daySubtotal(d).amount }]),
            )}
          />

          {selectedDay && (
            <div className="rounded-2xl border border-slate-200 overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 px-5 py-3 border-b border-slate-100">
                <div>
                  <p className="text-sm font-semibold text-divoc-ink">{formatDayLong(selectedDay)}</p>
                  <p className="text-xs text-slate-400">{selectedSegments.length} tramo(s)</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => setEditing({ day: selectedDay })}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-divoc-navy text-white text-xs font-semibold hover:opacity-90 transition">
                    <Plus className="w-3.5 h-3.5" /> Agregar tramo
                  </button>
                  {otherDays.length > 0 && selectedSegments.length > 0 && (
                    <select
                      value=""
                      onChange={e => { if (e.target.value) b.duplicateDay(selectedDay, e.target.value) }}
                      className="text-xs border border-slate-200 rounded-lg px-2 py-1.5 text-slate-500"
                    >
                      <option value="">Duplicar día a…</option>
                      {otherDays.map(d => <option key={d} value={d}>{formatDayLong(d)}</option>)}
                    </select>
                  )}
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
                        <span className="text-sm font-medium text-divoc-ink">{est !== null ? money(est) : '—'}</span>
                        <button type="button" onClick={() => setEditing({ day: selectedDay, segment: seg })}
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

              {selectedSegments.length > 0 && (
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

          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <Copy className="w-3.5 h-3.5" />
            <span>Copiar itinerario completo a partir de:</span>
            <input type="date" value={copyTarget} min={minDate} onChange={e => setCopyTarget(e.target.value)}
              className="border border-slate-200 rounded-lg px-2 py-1 text-xs" />
            <button type="button" disabled={!copyTarget}
              onClick={() => { b.copyItinerary(copyTarget); setCopyTarget('') }}
              className="px-3 py-1 rounded-lg border border-slate-200 text-divoc-ink hover:border-divoc-gold transition disabled:opacity-40">
              Copiar
            </button>
          </div>
        </>
      )}

      <div className="flex items-center justify-between pt-4 border-t border-slate-100">
        <div>
          <p className="text-xs text-slate-400">Total acumulado provisional</p>
          <p className="text-lg font-bold text-divoc-ink">
            {money(grandTotal)}
            {!grandComplete && allSegments.length > 0 && (
              <span className="ml-1.5 text-xs font-normal text-slate-400">(estimado parcial)</span>
            )}
          </p>
        </div>
        <div className="flex gap-3">
          <button type="button" onClick={onCancel}
            className="px-5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-600 hover:border-slate-300 transition">
            Cancelar
          </button>
          <button type="button" disabled={allSegments.length === 0 || busy}
            onClick={() => onConfirm(allSegments.map(s => ({ ...s, estimatedAmount: estimate(s) })))}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-divoc-gold to-divoc-gold-2 text-divoc-navy font-semibold text-sm hover:opacity-90 transition disabled:opacity-50">
            {busy ? 'Creando…' : `Crear itinerario (${allSegments.length})`}
          </button>
        </div>
      </div>

      {editing && (
        <SegmentFormModal
          initial={editing.segment}
          quickTimes={Array.from(new Set((b.segmentsByDay[editing.day] ?? []).map(s => s.time)))}
          suggestedPickup={editing.segment ? null : b.lastDropoffOf(editing.day)}
          onSave={handleSaveSegment}
          onClose={() => setEditing(null)}
          geocodingSearchUrl={geocodingSearchUrl}
          passengers={passengers}
        />
      )}
    </div>
  )
}
