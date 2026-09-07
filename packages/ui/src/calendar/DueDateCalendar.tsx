import { useEffect, useMemo, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { monthGrid, weekRow } from './dateGrid'
import { toIsoDate, fromIsoDate, addDays, monthLabel, formatDayLong, WEEKDAY_LABELS } from '../itinerary/dateUtils'
import type { IsoDate } from '../itinerary/types'

export interface DueDateEvent {
  id: string
  date: IsoDate
  label: string
  amount: string
  overdue: boolean
  kind: 'invoice_due' | 'cxc_collection'
}

const KIND_LABELS: Record<DueDateEvent['kind'], string> = {
  invoice_due: 'Factura',
  cxc_collection: 'Cobro CxC',
}

type ViewMode = 'month' | 'week' | 'day'

interface DueDateCalendarProps {
  events: DueDateEvent[]
  /** Called on mount and whenever navigation changes the visible range — fetch data for [from, to]. */
  onRangeChange: (from: IsoDate, to: IsoDate) => void
  onSelectEvent?: (event: DueDateEvent) => void
  /** Dense dashboard treatment with the selected-day detail beside the grid. */
  compact?: boolean
}

const VIEW_LABELS: Record<ViewMode, string> = { month: 'Mensual', week: 'Semanal', day: 'Diario' }

export default function DueDateCalendar({ events, onRangeChange, onSelectEvent, compact = false }: DueDateCalendarProps) {
  const today = toIsoDate(new Date())
  const [view, setView] = useState<ViewMode>('month')
  const [anchor, setAnchor] = useState<IsoDate>(today)
  const [selectedDate, setSelectedDate] = useState<IsoDate>(today)

  const anchorObj = fromIsoDate(anchor)
  const year = anchorObj.getFullYear()
  const month = anchorObj.getMonth()

  const grid = useMemo(() => {
    if (view === 'month') {
      const weeks = monthGrid(year, month, today)
      if (compact && weeks.length > 5 && weeks.at(-1)?.every(day => !day.inMonth)) weeks.pop()
      return weeks
    }
    if (view === 'week') return [weekRow(anchor, today)]
    return [[{ date: anchor, inMonth: true, isToday: anchor === today }]]
  }, [view, year, month, anchor, today, compact])

  useEffect(() => {
    const from = grid[0]?.[0]?.date ?? anchor
    const lastWeek = grid[grid.length - 1]
    const to = lastWeek?.[lastWeek.length - 1]?.date ?? anchor
    onRangeChange(from, to)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, year, month, anchor])

  const eventsByDay = useMemo(() => {
    const map = new Map<IsoDate, DueDateEvent[]>()
    for (const e of events) {
      const list = map.get(e.date) ?? []
      list.push(e)
      map.set(e.date, list)
    }
    return map
  }, [events])

  function navigate(dir: -1 | 1) {
    if (view === 'month') {
      const d = new Date(year, month + dir, 1)
      setAnchor(toIsoDate(d))
    } else if (view === 'week') {
      setAnchor(addDays(anchor, 7 * dir))
    } else {
      setAnchor(addDays(anchor, dir))
    }
  }

  const headerLabel = view === 'day' ? formatDayLong(anchor) : monthLabel(year, month)
  const selectedEvents = eventsByDay.get(selectedDate) ?? []

  return (
    <div className={`${compact ? '' : 'rounded-2xl border border-slate-200'} overflow-hidden`}>
      <div className={`flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50 ${compact ? 'px-3 py-2' : 'px-5 py-3'}`}>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => navigate(-1)}
            aria-label={view === 'month' ? 'Mostrar mes anterior' : view === 'week' ? 'Mostrar semana anterior' : 'Mostrar día anterior'}
            className="p-1.5 rounded-lg text-slate-400 hover:text-divoc-ink hover:bg-white transition">
            <ChevronLeft className="w-4 h-4" />
          </button>
          <p className={`${compact ? 'min-w-36' : 'min-w-40'} text-center text-sm font-semibold text-divoc-ink first-letter:uppercase`}>{headerLabel}</p>
          <button type="button" onClick={() => navigate(1)}
            aria-label={view === 'month' ? 'Mostrar mes siguiente' : view === 'week' ? 'Mostrar semana siguiente' : 'Mostrar día siguiente'}
            className="p-1.5 rounded-lg text-slate-400 hover:text-divoc-ink hover:bg-white transition">
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
        <div className="flex gap-1">
          {(['month', 'week', 'day'] as const).map(v => (
            <button key={v} type="button" onClick={() => setView(v)} aria-pressed={view === v}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                view === v ? 'bg-divoc-navy text-white' : 'text-slate-500 hover:bg-white'
              }`}>
              {VIEW_LABELS[v]}
            </button>
          ))}
        </div>
      </div>

      <div className={compact ? 'grid lg:grid-cols-[minmax(0,1fr)_300px]' : ''}>
      <div className={compact ? 'p-3' : 'p-4'}>
        {view !== 'day' && (
          <div className="grid grid-cols-7 mb-1">
            {WEEKDAY_LABELS.map(w => (
              <div key={w} className="text-center text-[11px] font-semibold uppercase tracking-wide text-slate-400 py-1">{w}</div>
            ))}
          </div>
        )}
        <div className={view === 'day' ? '' : 'grid grid-cols-7 gap-1'}>
          {grid.flat().map(day => {
            const dayEvents = eventsByDay.get(day.date) ?? []
            const hasOverdue = dayEvents.some(e => e.overdue)
            const isSelected = day.date === selectedDate
            return (
              <button key={day.date} type="button" onClick={() => setSelectedDate(day.date)}
                className={`text-left border px-2 transition ${compact ? 'rounded-lg py-1' : 'rounded-xl py-1.5'} ${view === 'day' ? 'w-full' : compact ? 'h-8 overflow-hidden' : 'min-h-16'} ${
                  isSelected ? 'border-divoc-gold bg-divoc-gold/10' : 'border-slate-100 hover:border-slate-200'
                } ${!day.inMonth && view === 'month' ? 'opacity-40' : ''}`}>
                <span className={`text-xs font-semibold ${day.isToday ? 'text-divoc-gold' : 'text-divoc-ink'}`}>
                  {fromIsoDate(day.date).getDate()}
                </span>
                {dayEvents.length > 0 && (
                  <div className="mt-1 flex items-center gap-1">
                    <span className={`h-1.5 w-1.5 rounded-full ${hasOverdue ? 'bg-red-500' : 'bg-amber-500'}`} />
                    <span className="text-[10px] text-slate-500">{dayEvents.length}</span>
                  </div>
                )}
              </button>
            )
          })}
        </div>
      </div>

      <div className={`${compact ? 'border-t px-4 py-3 lg:border-l lg:border-t-0' : 'border-t px-5 py-3'} border-slate-100`}>
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-400 mb-2">
          Vencimientos y cobros el {formatDayLong(selectedDate)}
        </p>
        {selectedEvents.length === 0 ? compact ? (
          <div className="flex min-h-40 flex-col items-center justify-center text-center text-slate-400">
            <CalendarDays className="h-9 w-9 text-slate-300" aria-hidden="true" />
            <p className="mt-2 max-w-44 text-xs leading-5">Sin vencimientos ni cobros programados este día.</p>
          </div>
        ) : (
          <p className="text-xs text-slate-400">Sin vencimientos ni cobros programados este día.</p>
        ) : (
          <ul className="space-y-1.5">
            {selectedEvents.map(e => (
              <li key={e.id}>
                <button type="button" onClick={() => onSelectEvent?.(e)}
                  disabled={!onSelectEvent}
                  className="w-full flex items-center justify-between gap-2 text-sm rounded-lg px-2 py-1 hover:bg-slate-50 transition disabled:cursor-default">
                  <span className="min-w-0 flex items-center gap-2">
                    <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-slate-400 rounded-full bg-slate-100 px-1.5 py-0.5">
                      {KIND_LABELS[e.kind]}
                    </span>
                    <span className="text-divoc-ink truncate">{e.label}</span>
                  </span>
                  <span className={`shrink-0 font-semibold ${e.overdue ? 'text-red-600' : 'text-amber-600'}`}>${e.amount}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      </div>
    </div>
  )
}
