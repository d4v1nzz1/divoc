import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { businessDateKey } from '@divoc/shared-types'
import { fromIsoDate, toIsoDate, monthLabel, WEEKDAY_LABELS } from './dateUtils'
import type { IsoDate } from './types'

interface DateRangePickerProps {
  start: IsoDate | null
  end: IsoDate | null
  onChange: (start: IsoDate | null, end: IsoDate | null) => void
  minDate?: IsoDate
  variant?: 'default' | 'wide'
  selectSingleDayOnFirstPick?: boolean
}

function monthGrid(year: number, month: number): (IsoDate | null)[] {
  const first = new Date(Date.UTC(year, month, 1, 12))
  const startOffset = first.getUTCDay()
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0, 12)).getUTCDate()
  const cells: (IsoDate | null)[] = []
  for (let i = 0; i < startOffset; i++) cells.push(null)
  for (let d = 1; d <= daysInMonth; d++) cells.push(toIsoDate(new Date(Date.UTC(year, month, d, 12))))
  return cells
}

export default function DateRangePicker({
  start,
  end,
  onChange,
  minDate,
  variant = 'default',
  selectSingleDayOnFirstPick = false,
}: DateRangePickerProps) {
  const initial = start ? fromIsoDate(start) : fromIsoDate(businessDateKey())
  const [baseYear, setBaseYear] = useState(initial.getUTCFullYear())
  const [baseMonth, setBaseMonth] = useState(initial.getUTCMonth())

  function shiftMonth(delta: number) {
    const d = new Date(Date.UTC(baseYear, baseMonth + delta, 1, 12))
    setBaseYear(d.getUTCFullYear())
    setBaseMonth(d.getUTCMonth())
  }

  function handlePick(day: IsoDate) {
    if (minDate && day < minDate) return
    if (selectSingleDayOnFirstPick) {
      if (!start) {
        onChange(day, day)
        return
      }
      if (start && end && start === end) {
        if (day < start) onChange(day, start)
        else onChange(start, day)
        return
      }
    }
    if (!start || (start && end)) {
      onChange(day, null)
    } else if (day < start) {
      onChange(day, null)
    } else {
      onChange(start, day)
    }
  }

  function renderMonth(year: number, month: number, showPrev: boolean, showNext: boolean) {
    const cells = monthGrid(year, month)
    const wide = variant === 'wide'
    return (
      <div className={wide ? 'flex-1 min-w-[320px]' : 'flex-1 min-w-[240px]'}>
        <div className={wide ? 'mb-4 flex items-center justify-between' : 'flex items-center justify-between mb-2'}>
          {showPrev ? (
            <button type="button" onClick={() => shiftMonth(-1)}
              className="p-1 rounded-lg text-slate-400 hover:text-divoc-ink hover:bg-slate-100 transition">
              <ChevronLeft className={wide ? 'w-5 h-5' : 'w-4 h-4'} />
            </button>
          ) : <span className={wide ? 'w-7' : 'w-6'} />}
          <p className={wide ? 'text-base font-bold text-divoc-ink' : 'text-sm font-semibold text-divoc-ink'}>{monthLabel(year, month)}</p>
          {showNext ? (
            <button type="button" onClick={() => shiftMonth(1)}
              className="p-1 rounded-lg text-slate-400 hover:text-divoc-ink hover:bg-slate-100 transition">
              <ChevronRight className={wide ? 'w-5 h-5' : 'w-4 h-4'} />
            </button>
          ) : <span className={wide ? 'w-7' : 'w-6'} />}
        </div>
        <div
          className={wide ? 'grid gap-x-6 gap-y-2 mb-3' : 'grid gap-1 mb-1'}
          style={{ gridTemplateColumns: 'repeat(7, minmax(0, 1fr))' }}
        >
          {WEEKDAY_LABELS.map(w => (
            <span key={w} className={wide ? 'text-[11px] font-bold text-slate-400 text-center uppercase' : 'text-[10px] font-semibold text-slate-400 text-center uppercase'}>{w}</span>
          ))}
        </div>
        <div
          className={wide ? 'grid gap-x-6 gap-y-3' : 'grid gap-1'}
          style={{ gridTemplateColumns: 'repeat(7, minmax(0, 1fr))' }}
        >
          {cells.map((day, i) => {
            if (!day) return <span key={`empty-${i}`} />
            const disabled = !!minDate && day < minDate
            const isEdge = day === start || day === end
            const inRange = !!start && !!end && day > start && day < end
            return (
              <button
                key={day}
                type="button"
                disabled={disabled}
                onClick={() => handlePick(day)}
                className={[
                  wide ? 'h-10 w-full text-sm rounded-lg transition font-semibold' : 'h-8 text-xs rounded-lg transition font-medium',
                  disabled ? 'text-slate-200 cursor-not-allowed'
                    : isEdge ? 'bg-divoc-navy text-white'
                    : inRange ? 'bg-divoc-gold/15 text-divoc-ink'
                    : 'text-divoc-ink hover:bg-slate-100',
                ].join(' ')}
              >
                {Number(day.split('-')[2])}
              </button>
            )
          })}
        </div>
      </div>
    )
  }

  const nextMonthDate = new Date(Date.UTC(baseYear, baseMonth + 1, 1, 12))

  return (
    <div>
      <div className={variant === 'wide' ? 'flex flex-col md:flex-row gap-10 xl:gap-16' : 'flex flex-col sm:flex-row gap-6'}>
        {renderMonth(baseYear, baseMonth, true, false)}
        {renderMonth(nextMonthDate.getUTCFullYear(), nextMonthDate.getUTCMonth(), false, true)}
      </div>
      {start && (
        <p className="mt-3 text-xs text-slate-400">
          <span className="inline-block w-2 h-2 rounded-full bg-divoc-gold mr-1.5" />
          Rango seleccionado: {start}{end ? ` — ${end}` : ' (elige la fecha final, o vuelve a elegir la misma fecha para un servicio de un día)'}
        </p>
      )}
    </div>
  )
}
