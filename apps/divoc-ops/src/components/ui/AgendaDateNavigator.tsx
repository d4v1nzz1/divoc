import { useEffect, useMemo, useRef, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { addBusinessDateDays, businessDateKey } from '@divoc/shared-types'

const dateFormatter = new Intl.DateTimeFormat('es-MX', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})

const monthFormatter = new Intl.DateTimeFormat('es-MX', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})

const WEEKDAYS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']

function fromDateValue(value: string): Date {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1, 12))
}

function toDateValue(date: Date): string {
  return [
    date.getUTCFullYear(),
    String(date.getUTCMonth() + 1).padStart(2, '0'),
    String(date.getUTCDate()).padStart(2, '0'),
  ].join('-')
}

function startOfMonth(value: string): string {
  const date = fromDateValue(value)
  date.setUTCDate(1)
  return toDateValue(date)
}

function addMonths(value: string, amount: number): string {
  const date = fromDateValue(value)
  date.setUTCDate(1)
  date.setUTCMonth(date.getUTCMonth() + amount)
  return toDateValue(date)
}

function calendarMonthDays(value: string): Array<{ date: string; inMonth: boolean }> {
  const month = fromDateValue(value)
  const monthIndex = month.getUTCMonth()
  const gridStart = new Date(Date.UTC(month.getUTCFullYear(), monthIndex, 1, 12))
  gridStart.setUTCDate(gridStart.getUTCDate() - gridStart.getUTCDay())

  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(gridStart)
    date.setUTCDate(gridStart.getUTCDate() + index)
    return { date: toDateValue(date), inMonth: date.getUTCMonth() === monthIndex }
  })
}

export default function AgendaDateNavigator({
  selectedDate,
  onChange,
  label = 'Orden del día',
  className = '',
  compact = false,
}: {
  selectedDate: string
  onChange: (date: string) => void
  label?: string
  className?: string
  compact?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [visibleMonth, setVisibleMonth] = useState(() => startOfMonth(selectedDate))
  const containerRef = useRef<HTMLDivElement>(null)
  const days = useMemo(() => calendarMonthDays(visibleMonth), [visibleMonth])
  const today = businessDateKey()
  const selectedDateLabel = dateFormatter.format(fromDateValue(selectedDate))
  const visibleMonthLabel = monthFormatter.format(fromDateValue(visibleMonth))

  useEffect(() => {
    if (!open) return

    function handlePointerDown(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false)
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  function toggleCalendar() {
    if (!open) setVisibleMonth(startOfMonth(selectedDate))
    setOpen(current => !current)
  }

  return (
    <div className={`flex items-center justify-center ${compact ? 'gap-2' : 'gap-3'} ${className}`}>
      <button
        type="button"
        onClick={() => onChange(addBusinessDateDays(selectedDate, -1))}
        aria-label="Mostrar el día anterior"
        className={`border border-black/10 bg-white text-slate-500 transition hover:border-divoc-gold hover:text-divoc-ink ${compact ? 'rounded-lg p-2' : 'rounded-xl p-2.5'}`}
      >
        <ChevronLeft className="h-4 w-4" />
      </button>

      <div ref={containerRef} className="relative">
        <button
          type="button"
          onClick={toggleCalendar}
          aria-haspopup="dialog"
          aria-expanded={open}
          className={`${compact ? 'min-w-60 rounded-xl px-4 py-1.5 sm:min-w-72' : 'min-w-56 rounded-2xl px-5 py-2 sm:min-w-80'} border border-divoc-gold/40 bg-white text-center shadow-sm transition hover:border-divoc-gold focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2`}
        >
          <span className="flex items-center justify-center gap-1.5 text-xs font-medium text-content-secondary">
            <CalendarDays className="h-3.5 w-3.5" />
            {label}
          </span>
          <span className="block text-sm font-semibold text-divoc-ink first-letter:uppercase">{selectedDateLabel}</span>
        </button>

        {open && (
          <div
            role="dialog"
            aria-label="Seleccionar fecha de la agenda"
            className="absolute left-1/2 top-full z-50 mt-2 w-72 -translate-x-1/2 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl sm:w-80"
          >
            <div className="mb-3 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setVisibleMonth(month => addMonths(month, -1))}
                aria-label="Mostrar mes anterior"
                className="rounded-lg p-2 text-content-secondary transition hover:bg-slate-50 hover:text-content-accent"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <p className="text-sm font-semibold text-divoc-ink first-letter:uppercase">{visibleMonthLabel}</p>
              <button
                type="button"
                onClick={() => setVisibleMonth(month => addMonths(month, 1))}
                aria-label="Mostrar mes siguiente"
                className="rounded-lg p-2 text-content-secondary transition hover:bg-slate-50 hover:text-content-accent"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-7">
              {WEEKDAYS.map(weekday => (
                <span key={weekday} className="py-1 text-center text-ops-caption font-semibold text-content-secondary">
                  {weekday}
                </span>
              ))}
            </div>

            <div className="mt-1 grid grid-cols-7 gap-1">
              {days.map(day => {
                const isSelected = day.date === selectedDate
                const isToday = day.date === today
                return (
                  <button
                    key={day.date}
                    type="button"
                    onClick={() => {
                      onChange(day.date)
                      setOpen(false)
                    }}
                    aria-label={dateFormatter.format(fromDateValue(day.date))}
                    aria-pressed={isSelected}
                    className={`flex h-9 items-center justify-center rounded-full text-sm transition ${
                      isSelected
                        ? 'bg-divoc-gold font-semibold text-divoc-navy shadow-sm'
                        : isToday
                          ? 'border border-divoc-gold/60 font-semibold text-content-accent hover:bg-divoc-gold/10'
                          : day.inMonth
                            ? 'text-divoc-ink hover:bg-divoc-gold/10 hover:text-content-accent'
                            : 'text-content-secondary hover:bg-slate-50'
                    }`}
                  >
                    {fromDateValue(day.date).getUTCDate()}
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={() => onChange(addBusinessDateDays(selectedDate, 1))}
        aria-label="Mostrar el día siguiente"
        className={`border border-black/10 bg-white text-slate-500 transition hover:border-divoc-gold hover:text-divoc-ink ${compact ? 'rounded-lg p-2' : 'rounded-xl p-2.5'}`}
      >
        <ChevronRight className="h-4 w-4" />
      </button>
    </div>
  )
}
