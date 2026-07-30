import { toIsoDate, fromIsoDate, addDays } from '../itinerary/dateUtils'
import type { IsoDate } from '../itinerary/types'

export interface CalendarDay {
  date: IsoDate
  inMonth: boolean
  isToday: boolean
}

function markDay(date: IsoDate, inMonth: boolean, today: IsoDate): CalendarDay {
  return { date, inMonth, isToday: date === today }
}

/** 6 weeks × 7 days, padded with the trailing/leading days of adjacent months. */
export function monthGrid(year: number, month: number, today: IsoDate): CalendarDay[][] {
  const first = new Date(year, month, 1)
  const gridStart = addDays(toIsoDate(first), -first.getDay())
  const weeks: CalendarDay[][] = []
  let cursor = gridStart
  for (let w = 0; w < 6; w++) {
    const week: CalendarDay[] = []
    for (let d = 0; d < 7; d++) {
      week.push(markDay(cursor, fromIsoDate(cursor).getMonth() === month, today))
      cursor = addDays(cursor, 1)
    }
    weeks.push(week)
  }
  return weeks
}

/** The Sun–Sat week containing `anchor`. */
export function weekRow(anchor: IsoDate, today: IsoDate): CalendarDay[] {
  const start = addDays(anchor, -fromIsoDate(anchor).getDay())
  const days: CalendarDay[] = []
  for (let i = 0; i < 7; i++) days.push(markDay(addDays(start, i), true, today))
  return days
}
