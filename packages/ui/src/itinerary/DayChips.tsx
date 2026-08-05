import { ChevronLeft, ChevronRight } from 'lucide-react'
import { formatDayChip } from './dateUtils'
import type { IsoDate } from './types'

interface DaySummary {
  count: number
  subtotal?: number
}

interface DayChipsProps {
  days: IsoDate[]
  selectedDay: IsoDate | null
  onSelect: (day: IsoDate) => void
  summaries: Record<IsoDate, DaySummary>
  density?: 'normal' | 'compact'
  showSubtotal?: boolean
}

const money = (n: number) => n.toLocaleString('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 })

export default function DayChips({
  days,
  selectedDay,
  onSelect,
  summaries,
  density = 'normal',
  showSubtotal = true,
}: DayChipsProps) {
  if (days.length === 0) return null
  const selectedIndex = Math.max(0, days.findIndex(d => d === selectedDay))
  const visibleDays = density === 'compact'
    ? days.slice(Math.max(0, selectedIndex - 1), Math.min(days.length, selectedIndex + 2))
    : days

  function step(delta: number) {
    const idx = days.findIndex(d => d === selectedDay)
    const nextIdx = idx + delta
    const next = days[nextIdx]
    if (next) onSelect(next)
  }

  return (
    <div className="flex items-center gap-2">
      <button type="button" onClick={() => step(-1)}
        className="p-1.5 rounded-lg text-slate-400 hover:text-divoc-ink hover:bg-slate-100 transition shrink-0">
        <ChevronLeft className="w-4 h-4" />
      </button>
      <div className="flex-1 flex gap-2 overflow-x-auto pb-1">
        {visibleDays.map(day => {
          const { weekday, dayNum, month } = formatDayChip(day)
          const summary = summaries[day]
          const active = day === selectedDay
          return (
            <button
              key={day}
              type="button"
              onClick={() => onSelect(day)}
              className={[
                'shrink-0 rounded-xl text-center border transition',
                density === 'compact' ? 'min-w-[74px] px-2 py-1.5' : 'min-w-[92px] px-3 py-2',
                active ? 'bg-divoc-navy text-white border-divoc-navy' : 'bg-white text-divoc-ink border-slate-200 hover:border-divoc-gold',
              ].join(' ')}
            >
              <p className={`text-[10px] uppercase font-semibold ${active ? 'text-white/70' : 'text-slate-400'}`}>{weekday}</p>
              <p className="text-sm font-bold">{dayNum} {month.slice(0, 3)}</p>
              {summary && summary.count > 0 ? (
                <>
                  <p className={`text-[11px] font-medium mt-0.5 ${active ? 'text-divoc-gold' : 'text-divoc-gold-2'}`}>
                    {summary.count} {summary.count === 1 ? 'tramo' : 'tramos'}
                  </p>
                  {showSubtotal && summary.subtotal !== undefined && (
                    <p className={`text-[11px] ${active ? 'text-white/80' : 'text-slate-500'}`}>{money(summary.subtotal)}</p>
                  )}
                </>
              ) : density === 'compact' ? (
                <p className={`text-[11px] mt-0.5 ${active ? 'text-white/50' : 'text-slate-300'}`}>-</p>
              ) : (
                <p className={`text-[11px] mt-0.5 ${active ? 'text-white/50' : 'text-slate-300'}`}>Sin tramos</p>
              )}
            </button>
          )
        })}
      </div>
      {density === 'compact' && days.length > visibleDays.length && (
        <select
          value={selectedDay ?? ''}
          onChange={event => event.target.value && onSelect(event.target.value)}
          className="h-10 max-w-[150px] rounded-lg border border-slate-200 bg-white px-2 text-xs font-medium text-divoc-ink"
          aria-label="Seleccionar día del itinerario"
        >
          {days.map(day => {
            const { weekday, dayNum, month } = formatDayChip(day)
            return <option key={day} value={day}>{weekday} {dayNum} {month.slice(0, 3)}</option>
          })}
        </select>
      )}
      <button type="button" onClick={() => step(1)}
        className="p-1.5 rounded-lg text-slate-400 hover:text-divoc-ink hover:bg-slate-100 transition shrink-0">
        <ChevronRight className="w-4 h-4" />
      </button>
    </div>
  )
}
