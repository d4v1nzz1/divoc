import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react'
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

type CalendarView = 'month' | 'week' | 'agenda'

function EventCard({ event }: { event: DashboardCalendarEvent }) {
  const navigate = useNavigate()
  const meta = KIND_META[event.kind]
  const Icon = meta.Icon
  return (
    <button type="button" onClick={() => navigate(event.href)}
      className={`group flex w-full min-w-0 items-start gap-3 rounded-xl border border-l-4 border-slate-200 bg-white p-4 text-left transition hover:border-slate-400 hover:bg-slate-50 ${meta.panelClass}`}>
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${meta.iconClass}`}><Icon className="h-5 w-5" /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-ops-caption font-medium text-content-secondary">{meta.label}</span>
        <span className="mt-1 block break-words text-base font-semibold text-divoc-navy">{event.title}</span>
        {event.detail && <span className="mt-1 block break-words text-ops-caption leading-6 text-content-secondary">{event.detail}</span>}
        <span className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-ops-caption">
          <span className="flex items-center gap-1.5 font-medium text-divoc-navy"><Clock3 className="h-4 w-4" />{eventTime(event)}</span>
          <span className="rounded-md bg-slate-100 px-2 py-1 text-slate-700">{STATUS_LABELS[event.status] ?? event.status}</span>
          {event.amount && <span className="font-semibold text-ops-blue">{fmt.currencyDecimal(event.amount)}{event.currency ? ` ${event.currency}` : ''}</span>}
        </span>
      </span>
      <ExternalLink className="mt-1 hidden h-4 w-4 shrink-0 text-slate-600 sm:block" />
    </button>
  )
}

function EmptyDay() {
  return (
    <div className="flex min-h-40 flex-col items-center justify-center gap-2 px-5 py-8 text-center">
      <CalendarDays className="h-8 w-8 text-ops-blue" />
      <p className="font-semibold text-divoc-navy">Día sin compromisos</p>
      <p className="text-ops-caption text-content-secondary">No hay eventos visibles con los filtros seleccionados.</p>
    </div>
  )
}

export default function BusinessCalendar({ events, counts, loading, error, onRangeChange, onRetry }: BusinessCalendarProps) {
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
  const agendaRef = useRef<HTMLDivElement>(null)
  const [view, setView] = useState<CalendarView>(() => window.matchMedia('(max-width: 767px)').matches ? 'agenda' : 'month')
  const [enabledKinds, setEnabledKinds] = useState<Record<DashboardCalendarEventKind, boolean>>({
    reservation: true, invoice_due: true, cxc_collection: true, patrimonial: true,
  })
  const days = useMemo(() => {
    if (view === 'week') {
      const first = addDays(anchor, -fromDateKey(anchor).getUTCDay())
      return Array.from({ length: 7 }, (_, index) => {
        const date = addDays(first, index)
        return { date, inMonth: true, isToday: date === today }
      })
    }
    const month = monthGrid(anchor, today)
    return view === 'agenda' ? month.filter(day => day.inMonth) : month
  }, [anchor, today, view])
  const visibleFrom = days[0]?.date ?? anchor
  const visibleTo = days.at(-1)?.date ?? anchor

  useEffect(() => { onRangeChange(visibleFrom, visibleTo) }, [onRangeChange, visibleFrom, visibleTo])

  const eventsByDay = useMemo(() => {
    const byDay = new Map<string, DashboardCalendarEvent[]>()
    for (const event of events) {
      if (!enabledKinds[event.kind]) continue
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
  }, [enabledKinds, events, visibleFrom, visibleTo])
  const selectedEvents = eventsByDay.get(selectedDate) ?? []
  const agendaDays = days.filter(day => eventsByDay.has(day.date))
  const anchorDate = fromDateKey(anchor)
  const monthTitle = `${MONTHS[anchorDate.getUTCMonth()]} ${anchorDate.getUTCFullYear()}`
  const rangeTitle = view === 'week'
    ? `${fromDateKey(visibleFrom).getUTCDate()} ${MONTHS[fromDateKey(visibleFrom).getUTCMonth()]} – ${fromDateKey(visibleTo).getUTCDate()} ${MONTHS[fromDateKey(visibleTo).getUTCMonth()]} ${fromDateKey(visibleTo).getUTCFullYear()}`
    : monthTitle

  function changeView(next: CalendarView) { setView(next); setAnchor(selectedDate) }
  function navigatePeriod(offset: number) {
    const next = view === 'week' ? addDays(anchor, offset * 7)
      : toDateKey(new Date(Date.UTC(anchorDate.getUTCFullYear(), anchorDate.getUTCMonth() + offset, 1, 12)))
    setAnchor(next); setSelectedDate(next)
  }
  function showToday() { setAnchor(today); setSelectedDate(today) }
  function selectMonthDay(date: string) {
    setSelectedDate(date)
    agendaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <section id="business-calendar" className="ops-card scroll-mt-44 overflow-hidden sm:scroll-mt-28" aria-labelledby="business-calendar-title" aria-busy={loading}>
      <header className="space-y-5 border-b border-slate-200 bg-gradient-to-b from-[#e8f1f7] to-white px-4 py-5 sm:px-6 sm:py-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 id="business-calendar-title" className="text-ops-section text-divoc-navy">Calendario general DIVOC</h2>
            <p className="mt-1 max-w-2xl text-ops-caption leading-6 text-content-secondary">Reservaciones, vencimientos, cobros e intervenciones en una sola agenda.</p>
          </div>
          <div className="flex rounded-xl border border-slate-300 bg-white p-1" role="group" aria-label="Vista del calendario">
            {([['month', 'Mes'], ['week', 'Semana'], ['agenda', 'Agenda']] as const).map(([value, label]) => (
              <button key={value} type="button" aria-pressed={view === value} onClick={() => changeView(value)}
                className={`ops-calendar-button !px-2 sm:!px-3 ${view === value ? '!bg-ops-blue !text-white shadow-sm' : ''}`}>{label}</button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-1">
            <button type="button" onClick={() => navigatePeriod(-1)} aria-label={view === 'week' ? 'Semana anterior' : 'Mes anterior'} className="ops-calendar-button !px-2"><ChevronLeft className="h-5 w-5" /></button>
            <p className="min-w-0 text-center text-base font-semibold text-divoc-navy sm:min-w-44" aria-live="polite">{rangeTitle}</p>
            <button type="button" onClick={() => navigatePeriod(1)} aria-label={view === 'week' ? 'Semana siguiente' : 'Mes siguiente'} className="ops-calendar-button !px-2"><ChevronRight className="h-5 w-5" /></button>
          </div>
          <button type="button" onClick={showToday} className="ops-calendar-button border border-slate-300 bg-white"><CalendarDays className="h-4 w-4" />Hoy</button>
        </div>
        <div className="flex flex-wrap gap-2" aria-label="Filtros del calendario">
          {(Object.keys(KIND_META) as DashboardCalendarEventKind[]).map(kind => {
            const meta = KIND_META[kind]
            const Icon = meta.Icon
            const enabled = enabledKinds[kind]
            return (
              <button key={kind} type="button" aria-pressed={enabled}
                onClick={() => setEnabledKinds(current => ({ ...current, [kind]: !current[kind] }))}
                className={`flex min-h-11 items-center gap-2 rounded-xl border px-3 py-2 text-ops-caption font-medium transition ${enabled ? meta.chipClass : 'border-dashed border-slate-400 bg-white text-slate-600'}`}>
                <Icon className="h-4 w-4" />{meta.label}
                <span className="rounded-md bg-white/80 px-1.5 tabular-nums">{counts[kind]}</span>
                {!enabled && <span className="sr-only">ocultos</span>}
              </button>
            )
          })}
        </div>
      </header>

      {error && <div className="flex flex-wrap items-center justify-between gap-3 border-b border-red-200 bg-red-50 px-4 py-3 text-ops-caption text-red-800 sm:px-6" role="alert">
        <span>No se pudo actualizar el calendario: {error}</span>
        <button type="button" onClick={onRetry} className="flex min-h-11 items-center gap-2 font-semibold underline"><RotateCcw className="h-4 w-4" />Reintentar</button>
      </div>}
      {loading && <div className="flex items-center gap-2 border-b border-slate-200 bg-blue-50 px-5 py-3 text-ops-caption text-ops-blue" role="status"><Loader2 className="h-4 w-4 animate-spin" />Actualizando calendario</div>}

      {view === 'month' && <div>
        <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50">
          {WEEKDAYS.map(weekday => <div key={weekday} className="py-3 text-center text-ops-caption font-medium text-slate-700">{weekday}</div>)}
        </div>
        <div className="grid grid-cols-7">
          {days.map(day => {
            const dayEvents = eventsByDay.get(day.date) ?? []
            const isSelected = selectedDate === day.date
            return (
              <div key={day.date} className={`min-w-0 border-b border-r border-slate-200 p-1 sm:p-2 ${isSelected ? 'bg-[#e4eff5] ring-2 ring-inset ring-ops-blue' : day.inMonth ? 'bg-white' : 'bg-slate-100'}`}>
                <button type="button" onClick={() => selectMonthDay(day.date)} aria-pressed={isSelected}
                  aria-label={`${longDate(day.date)}, ${dayEvents.length} eventos`}
                  className="flex min-h-11 w-full items-center justify-center gap-1 rounded-lg text-base font-semibold text-slate-700 transition hover:bg-blue-100 sm:justify-start">
                  <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${day.isToday ? 'bg-ops-blue text-white' : !day.inMonth ? 'text-slate-600' : ''}`}>{fromDateKey(day.date).getUTCDate()}</span>
                </button>
                <div className="hidden min-h-24 space-y-1.5 md:block">
                  {dayEvents.slice(0, 2).map(event => {
                    const meta = KIND_META[event.kind]
                    const Icon = meta.Icon
                    return <button key={event.id} type="button" onClick={() => selectMonthDay(day.date)} title={`${meta.label}: ${event.title}`}
                      className={`block w-full rounded-lg border p-2 text-left text-ops-caption leading-5 ${meta.chipClass}`}>
                      <span className="sr-only">{meta.label}: </span>
                      <span className="mb-1 flex items-center gap-1 font-semibold"><Icon className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{event.allDay ? 'Todo el día' : formatBusinessTime(event.startAt)}</span></span>
                      <span className="line-clamp-2 break-words">{event.title}</span>
                    </button>
                  })}
                  {dayEvents.length > 2 && <button type="button" onClick={() => selectMonthDay(day.date)} className="min-h-9 w-full rounded-lg px-1 text-left text-ops-caption font-semibold text-ops-blue hover:bg-blue-100">+{dayEvents.length - 2} más</button>}
                </div>
                <button type="button" onClick={() => selectMonthDay(day.date)} aria-label={`Ver ${dayEvents.length} eventos del ${longDate(day.date)}`}
                  className="mb-1 flex min-h-8 w-full items-center justify-center rounded-md text-ops-caption font-semibold text-ops-blue md:hidden">
                  {dayEvents.length > 0 ? <><span>{dayEvents.length}</span><span className="ml-1 hidden sm:inline">eventos</span></> : <span aria-hidden="true">·</span>}
                </button>
              </div>
            )
          })}
        </div>
      </div>}

      {view === 'week' && <div className="flex gap-2 overflow-x-auto border-b border-slate-200 p-4 sm:px-6" aria-label="Días de la semana">
        {days.map(day => <button key={day.date} type="button" onClick={() => setSelectedDate(day.date)} aria-pressed={selectedDate === day.date} aria-label={longDate(day.date)}
          className={`flex min-h-24 min-w-16 flex-1 flex-col items-center justify-center gap-1 rounded-xl border px-2 py-3 ${selectedDate === day.date ? 'border-ops-blue bg-ops-blue text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-blue-50'}`}>
          <span className="text-ops-caption">{WEEKDAYS[fromDateKey(day.date).getUTCDay()]}</span>
          <span className="text-xl font-semibold">{fromDateKey(day.date).getUTCDate()}</span>
          <span className="text-ops-caption">{eventsByDay.get(day.date)?.length ?? 0}</span>
        </button>)}
      </div>}

      <div ref={agendaRef} className="scroll-mt-44 p-4 sm:scroll-mt-36 sm:p-6" aria-label={view === 'agenda' ? 'Agenda del período' : 'Agenda del día seleccionado'}>
        {view === 'agenda' ? <>
          {agendaDays.length === 0 && <div className="py-10 text-center"><CalendarDays className="mx-auto mb-3 h-8 w-8 text-ops-blue" /><p className="font-semibold text-divoc-navy">Sin compromisos en este período</p><p className="mt-2 text-ops-caption text-content-secondary">Prueba otra fecha o ajusta los filtros del calendario.</p></div>}
          <div className="space-y-6">{agendaDays.map(day => <section key={day.date} aria-label={longDate(day.date)} className="grid gap-3 xl:grid-cols-[220px_minmax(0,1fr)]">
            <h3 className="text-base font-semibold text-divoc-navy first-letter:uppercase">{longDate(day.date)}</h3>
            <div className="min-w-0 space-y-3">{(eventsByDay.get(day.date) ?? []).map(event => <EventCard key={event.id} event={event} />)}</div>
          </section>)}</div>
        </> : <>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-lg font-semibold text-divoc-navy first-letter:uppercase">{longDate(selectedDate)}</h3>
            <span className="text-ops-caption font-medium text-content-secondary">{selectedEvents.length} {selectedEvents.length === 1 ? 'compromiso' : 'compromisos'}</span>
          </div>
          {selectedEvents.length === 0 ? <EmptyDay /> : <div className="grid gap-3 lg:grid-cols-2">{selectedEvents.map(event => <EventCard key={event.id} event={event} />)}</div>}
        </>}
      </div>
    </section>
  )
}
