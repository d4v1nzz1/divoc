import type { IsoDate } from './types'

export function toIsoDate(d: Date): IsoDate {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`
}

export function fromIsoDate(s: IsoDate): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1, 12))
}

export function addDays(date: IsoDate, n: number): IsoDate {
  const d = fromIsoDate(date)
  d.setUTCDate(d.getUTCDate() + n)
  return toIsoDate(d)
}

export function diffDays(a: IsoDate, b: IsoDate): number {
  const msPerDay = 24 * 60 * 60 * 1000
  return Math.round((fromIsoDate(b).getTime() - fromIsoDate(a).getTime()) / msPerDay)
}

/** Inclusive list of every day between start and end. */
export function daysInRange(start: IsoDate, end: IsoDate): IsoDate[] {
  const count = diffDays(start, end)
  if (count < 0) return []
  const days: IsoDate[] = []
  for (let i = 0; i <= count; i++) days.push(addDays(start, i))
  return days
}

const WEEKDAY_LABELS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']
const MONTH_LABELS = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
]

export function formatDayChip(date: IsoDate): { weekday: string; dayNum: number; month: string } {
  const d = fromIsoDate(date)
  return {
    weekday: WEEKDAY_LABELS[d.getUTCDay()] ?? '',
    dayNum: d.getUTCDate(),
    month: MONTH_LABELS[d.getUTCMonth()] ?? '',
  }
}

const WEEKDAY_LONG = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']

export function formatDayLong(date: IsoDate): string {
  const d = fromIsoDate(date)
  const weekday = WEEKDAY_LONG[d.getUTCDay()] ?? ''
  const month = (MONTH_LABELS[d.getUTCMonth()] ?? '').toLowerCase()
  return `${weekday}, ${d.getUTCDate()} de ${month} de ${d.getUTCFullYear()}`
}

export function monthLabel(year: number, month: number): string {
  return `${MONTH_LABELS[month] ?? ''} ${year}`
}

export { MONTH_LABELS, WEEKDAY_LABELS }
