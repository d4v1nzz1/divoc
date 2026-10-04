import { useEffect, useMemo, useState, type ComponentType } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  CalendarCheck,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Clock3,
  ExternalLink,
  Loader2,
  ReceiptText,
  RotateCcw,
  Wrench,
} from 'lucide-react'
import {
  businessDateKey,
  formatBusinessTime,
  type DashboardCalendarEvent,
  type DashboardCalendarEventKind,
} from '@divoc/shared-types'
import { fmt } from '@/lib/format'

interface BusinessCalendarProps {
  events: DashboardCalendarEvent[]
  counts: Record<DashboardCalendarEventKind, number>
  loading: boolean
  error: string
  onRangeChange: (from: string, to: string) => void
  onRetry: () => void
}

interface CalendarDay {
  date: string
  inMonth: boolean
  isToday: boolean
}

interface KindMeta {
  shortLabel: string
  label: string
  Icon: ComponentType<{ className?: string }>
  dotClass: string
  chipClass: string
  iconClass: string
  panelClass: string
}

const KIND_META: Record<DashboardCalendarEventKind, KindMeta> = {
  reservation: {
    shortLabel: 'RSV',
    label: 'Reservaciones',
    Icon: CalendarCheck,
    dotClass: 'bg-blue-500',
    chipClass: 'border-blue-200 bg-blue-50 text-blue-800 hover:bg-blue-100',
    iconClass: 'bg-blue-100 text-blue-700',
    panelClass: 'border-l-blue-500',
  },
  invoice_due: {
    shortLabel: 'Vence',
    label: 'Vencimientos',
    Icon: ReceiptText,
    dotClass: 'bg-red-500',
    chipClass: 'border-red-200 bg-red-50 text-red-800 hover:bg-red-100',
    iconClass: 'bg-red-100 text-red-700',
    panelClass: 'border-l-red-500',
  },
  cxc_collection: {
    shortLabel: 'Cobro',
    label: 'Cobros CxC',
    Icon: CircleDollarSign,
    dotClass: 'bg-amber-500',
    chipClass: 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100',
    iconClass: 'bg-amber-100 text-amber-700',
    panelClass: 'border-l-amber-500',
  },
  patrimonial: {
    shortLabel: 'Patr.',
    label: 'Intervenciones',
    Icon: Wrench,
    dotClass: 'bg-violet-500',
    chipClass: 'border-violet-200 bg-violet-50 text-violet-800 hover:bg-violet-100',
    iconClass: 'bg-violet-100 text-violet-700',
    panelClass: 'border-l-violet-500',
  },
}

const WEEKDAYS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']
const MONTHS = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
]

const STATUS_LABELS: Record<string, string> = {
  pending: 'Pendiente',
  confirmed: 'Confirmada',
  assigned: 'Asignada',
  in_progress: 'En curso',
  completed: 'Completada',
  no_show: 'No se presentó',
  emitted: 'Emitida',
  overdue: 'Vencida',
  scheduled: 'Programado',
  in_maintenance: 'En mantenimiento',
  in_cleaning: 'En limpieza',
  in_review: 'En revisión',
  ready_for_release: 'Lista para liberar',
  released: 'Liberada',
}

function fromDateKey(value: string): Date {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1, 12))
}

function toDateKey(value: Date): string {
  return `${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, '0')}-${String(value.getUTCDate()).padStart(2, '0')}`
}

function addDays(value: string, days: number): string {
  const date = fromDateKey(value)
  date.setUTCDate(date.getUTCDate() + days)
  return toDateKey(date)
}

function monthGrid(anchor: string, today: string): CalendarDay[] {
  const anchorDate = fromDateKey(anchor)
  const month = anchorDate.getUTCMonth()
  const first = new Date(Date.UTC(anchorDate.getUTCFullYear(), month, 1, 12))
  let cursor = addDays(toDateKey(first), -first.getUTCDay())
  const days = Array.from({ length: 42 }, () => {
    const date = cursor
    cursor = addDays(cursor, 1)
    return { date, inMonth: fromDateKey(date).getUTCMonth() === month, isToday: date === today }
  })
  return days.slice(-7).every(day => !day.inMonth) ? days.slice(0, -7) : days
}

function longDate(value: string): string {
  return new Intl.DateTimeFormat('es-MX', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(fromDateKey(value))
}

function eventDateKeys(event: DashboardCalendarEvent): string[] {
  const start = businessDateKey(event.startAt)
  const resolvedEnd = event.endAt ? businessDateKey(event.endAt) : start
  const end = resolvedEnd < start ? start : resolvedEnd
  const result: string[] = []
  let cursor = start
  while (cursor <= end && result.length < 63) {
    result.push(cursor)
    cursor = addDays(cursor, 1)
  }
  return result
}

function eventTime(event: DashboardCalendarEvent): string {
  if (event.allDay) return 'Todo el día'
  const start = formatBusinessTime(event.startAt)
  if (!event.endAt || businessDateKey(event.endAt) !== businessDateKey(event.startAt)) return start
  return `${start}–${formatBusinessTime(event.endAt)}`
}

function EventChip({ event, onSelect }: { event: DashboardCalendarEvent; onSelect: () => void }) {
  const meta = KIND_META[event.kind]
  return (
    <button
      type="button"
      onClick={onSelect}
      title={`${meta.label}: ${event.title}`}
      className={`flex w-full items-center gap-1.5 truncate rounded-md border px-1.5 py-1 text-left text-[10px] font-semibold leading-none transition ${meta.chipClass}`}
    >
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${meta.dotClass}`} />
      <span className="shrink-0 uppercase tracking-wide opacity-70">{meta.shortLabel}</span>
      <span className="truncate">{event.title}</span>
    </button>
  )
}

export default function BusinessCalendar({ events, counts, loading, error, onRangeChange, onRetry }: BusinessCalendarProps) {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const requested = params.get('calendarDate') ?? ''
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(requested) && !Number.isNaN(Date.parse(requested))
    && new Date(requested).toISOString().slice(0, 10) === requested ? requested : null
  const today = businessDateKey()
  const [anchor, setAnchor] = useState(validDate ?? today)
  const [selectedDate, setSelectedDate] = useState(validDate ?? today)
  useEffect(() => {
    if (!validDate) return
    setAnchor(validDate); setSelectedDate(validDate)
    document.getElementById('business-calendar')?.scrollIntoView()
  }, [validDate])
  const [enabledKinds, setEnabledKinds] = useState<Record<DashboardCalendarEventKind, boolean>>({
    reservation: true,
    invoice_due: true,
    cxc_collection: true,
    patrimonial: true,
  })

  const days = useMemo(() => monthGrid(anchor, today), [anchor, today])
  const visibleFrom = days[0]?.date ?? anchor
  const visibleTo = days.at(-1)?.date ?? anchor

  useEffect(() => {
    onRangeChange(visibleFrom, visibleTo)
  }, [onRangeChange, visibleFrom, visibleTo])

  const filteredEvents = useMemo(
    () => events.filter(event => enabledKinds[event.kind]),
    [enabledKinds, events],
  )

  const eventsByDay = useMemo(() => {
    const byDay = new Map<string, DashboardCalendarEvent[]>()
    for (const event of filteredEvents) {
      for (const date of eventDateKeys(event)) {
        if (date < visibleFrom || date > visibleTo) continue
        const current = byDay.get(date) ?? []
        current.push(event)
        byDay.set(date, current)
      }
    }
    for (const dayEvents of byDay.values()) {
      dayEvents.sort((left, right) => left.startAt.localeCompare(right.startAt) || left.title.localeCompare(right.title))
    }
    return byDay
  }, [filteredEvents, visibleFrom, visibleTo])

  const selectedEvents = eventsByDay.get(selectedDate) ?? []
  const anchorDate = fromDateKey(anchor)
  const monthTitle = `${MONTHS[anchorDate.getUTCMonth()]} ${anchorDate.getUTCFullYear()}`

  function navigateMonth(offset: number) {
    const next = new Date(Date.UTC(anchorDate.getUTCFullYear(), anchorDate.getUTCMonth() + offset, 1, 12))
    const nextKey = toDateKey(next)
    setAnchor(nextKey)
    setSelectedDate(nextKey)
  }

  function showToday() {
    setAnchor(today)
    setSelectedDate(today)
  }

  function toggleKind(kind: DashboardCalendarEventKind) {
    setEnabledKinds(current => ({ ...current, [kind]: !current[kind] }))
  }

  return (
    <section id="business-calendar" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lux" aria-labelledby="business-calendar-title">
      <header className="border-b border-slate-200 bg-gradient-to-r from-slate-50 via-white to-amber-50/50 px-4 py-4 sm:px-6">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-divoc-navy text-divoc-gold shadow-sm">
              <CalendarDays className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 id="business-calendar-title" className="text-ops-section text-divoc-navy">Calendario general DIVOC</h2>
              <p className="mt-0.5 text-xs leading-5 text-content-secondary">Reservaciones, compromisos de CxC e intervenciones patrimoniales en una sola vista.</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={showToday} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-divoc-navy transition hover:border-divoc-gold hover:bg-divoc-gold/5">
              Hoy
            </button>
            <div className="flex items-center rounded-lg border border-slate-200 bg-white p-1">
              <button type="button" onClick={() => navigateMonth(-1)} aria-label="Mes anterior" className="rounded-md p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-divoc-navy">
                <ChevronLeft className="h-4 w-4" />
              </button>
              <p className="min-w-40 px-2 text-center text-sm font-bold text-divoc-navy">{monthTitle}</p>
              <button type="button" onClick={() => navigateMonth(1)} aria-label="Mes siguiente" className="rounded-md p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-divoc-navy">
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        <div className="mt-4 flex gap-2 overflow-x-auto pb-1" aria-label="Filtros del calendario">
          {(Object.keys(KIND_META) as DashboardCalendarEventKind[]).map(kind => {
            const meta = KIND_META[kind]
            const enabled = enabledKinds[kind]
            return (
              <button
                key={kind}
                type="button"
                onClick={() => toggleKind(kind)}
                aria-pressed={enabled}
                className={`flex shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${enabled ? 'border-slate-300 bg-white text-divoc-navy shadow-sm' : 'border-slate-200 bg-slate-50 text-slate-400 opacity-70'}`}
              >
                <span className={`h-2 w-2 rounded-full ${enabled ? meta.dotClass : 'bg-slate-300'}`} />
                {meta.label}
                <span className="tabular-nums text-content-secondary">{counts[kind]}</span>
              </button>
            )
          })}
        </div>
      </header>

      {error && (
        <div className="flex items-center justify-between gap-3 border-b border-red-100 bg-red-50 px-4 py-2.5 text-xs text-red-700 sm:px-6" role="alert">
          <span>No se pudo actualizar el calendario: {error}</span>
          <button type="button" onClick={onRetry} className="flex shrink-0 items-center gap-1 font-semibold hover:underline">
            <RotateCcw className="h-3.5 w-3.5" /> Reintentar
          </button>
        </div>
      )}

      <div className="grid xl:grid-cols-[minmax(0,1fr)_330px]">
        <div className="relative min-w-0 overflow-x-auto">
          {loading && (
            <div className="absolute inset-x-0 top-0 z-20 flex items-center justify-center gap-2 bg-white/90 py-2 text-xs font-medium text-content-secondary backdrop-blur-sm">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Actualizando calendario
            </div>
          )}
          <div className="min-w-[720px]">
            <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50/80">
              {WEEKDAYS.map((weekday, index) => (
                <div key={weekday} className={`px-2 py-2 text-center text-[10px] font-bold uppercase tracking-widest ${index === 0 || index === 6 ? 'text-slate-400' : 'text-content-secondary'}`}>
                  {weekday}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7">
              {days.map((day, index) => {
                const dayEvents = eventsByDay.get(day.date) ?? []
                const visibleEvents = dayEvents.slice(0, 3)
                const hiddenCount = dayEvents.length - visibleEvents.length
                const isSelected = selectedDate === day.date
                const isWeekend = index % 7 === 0 || index % 7 === 6
                return (
                  <div
                    key={day.date}
                    className={`min-h-[108px] border-b border-r border-slate-100 p-1.5 transition ${isSelected ? 'bg-divoc-gold/10 ring-1 ring-inset ring-divoc-gold' : isWeekend ? 'bg-slate-50/50' : 'bg-white'} ${!day.inMonth ? 'opacity-45' : ''}`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedDate(day.date)}
                      aria-label={`${longDate(day.date)}, ${dayEvents.length} eventos`}
                      className="mb-1 flex w-full items-center justify-between rounded-md px-1 py-0.5 text-left hover:bg-slate-100/80"
                    >
                      <span className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${day.isToday ? 'bg-divoc-navy text-divoc-gold' : isSelected ? 'text-divoc-navy' : 'text-slate-600'}`}>
                        {fromDateKey(day.date).getUTCDate()}
                      </span>
                      {dayEvents.length > 0 && <span className="text-[10px] font-semibold tabular-nums text-content-secondary">{dayEvents.length}</span>}
                    </button>
                    <div className="space-y-1">
                      {visibleEvents.map(event => <EventChip key={event.id} event={event} onSelect={() => setSelectedDate(day.date)} />)}
                      {hiddenCount > 0 && (
                        <button type="button" onClick={() => setSelectedDate(day.date)} className="w-full px-1 text-left text-[10px] font-semibold text-content-secondary hover:text-divoc-navy">
                          +{hiddenCount} más
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>

        <aside className="border-t border-slate-200 bg-slate-50/60 xl:border-l xl:border-t-0" aria-label="Agenda del día seleccionado">
          <div className="sticky top-0 p-4 sm:p-5">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-divoc-gold">Agenda del día</p>
                <h3 className="mt-1 text-sm font-bold text-divoc-navy first-letter:uppercase">{longDate(selectedDate)}</h3>
              </div>
              <span className="rounded-full bg-divoc-navy px-2.5 py-1 text-xs font-bold tabular-nums text-white">{selectedEvents.length}</span>
            </div>

            {selectedEvents.length === 0 ? (
              <div className="flex min-h-64 flex-col items-center justify-center px-4 text-center">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-slate-300 shadow-sm">
                  <CalendarDays className="h-6 w-6" />
                </span>
                <p className="mt-3 text-sm font-semibold text-divoc-navy">Día sin compromisos</p>
                <p className="mt-1 max-w-52 text-xs leading-5 text-content-secondary">No hay eventos visibles con los filtros seleccionados.</p>
              </div>
            ) : (
              <div className="mt-4 max-h-[590px] space-y-2 overflow-y-auto pr-1">
                {selectedEvents.map(event => {
                  const meta = KIND_META[event.kind]
                  const Icon = meta.Icon
                  return (
                    <button
                      key={event.id}
                      type="button"
                      onClick={() => navigate(event.href)}
                      className={`group w-full rounded-xl border border-l-4 border-slate-200 bg-white p-3 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md ${meta.panelClass}`}
                    >
                      <div className="flex items-start gap-3">
                        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${meta.iconClass}`}>
                          <Icon className="h-4 w-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-bold uppercase tracking-wide text-content-secondary">{meta.label}</span>
                            <ExternalLink className="h-3.5 w-3.5 text-slate-300 transition group-hover:text-divoc-gold" />
                          </span>
                          <span className="mt-0.5 block truncate text-sm font-bold text-divoc-navy">{event.title}</span>
                          {event.detail && <span className="mt-1 block line-clamp-2 text-xs leading-4 text-content-secondary">{event.detail}</span>}
                          <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                            <span className="flex items-center gap-1 font-semibold text-slate-600"><Clock3 className="h-3 w-3" />{eventTime(event)}</span>
                            <span className="text-content-secondary">{STATUS_LABELS[event.status] ?? event.status}</span>
                            {event.amount && <span className="font-bold text-divoc-navy">{fmt.currencyDecimal(event.amount)}{event.currency ? ` ${event.currency}` : ''}</span>}
                          </span>
                        </span>
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        </aside>
      </div>
    </section>
  )
}
