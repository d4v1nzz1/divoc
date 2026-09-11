import {
  addBusinessDateDays,
  businessDateKey,
  businessDateTimeToInstant,
  businessTimeValue,
} from '@divoc/shared-types'

export interface PerformancePeriod {
  from: string
  to: string
  fromDate: string
  toDate: string
}

export function currentMonthPeriod(): PerformancePeriod {
  const current = businessDateKey()
  const fromDate = `${current.slice(0, 8)}01`
  const [year, month] = fromDate.split('-').map(Number)
  const nextMonth = month === 12
    ? `${year + 1}-01-01`
    : `${year}-${String(month + 1).padStart(2, '0')}-01`
  const toDate = addBusinessDateDays(nextMonth, -1)
  return datePeriod(fromDate, toDate)
}

export function datePeriod(fromDate: string, toDate: string): PerformancePeriod {
  return {
    fromDate,
    toDate,
    from: businessDateTimeToInstant(fromDate, '00:00').toISOString(),
    to: new Date(businessDateTimeToInstant(addBusinessDateDays(toDate, 1), '00:00').getTime() - 1).toISOString(),
  }
}

export function currentBusinessDateTimeInput(): string {
  return `${businessDateKey()}T${businessTimeValue()}`
}

export function businessInputToIso(value: string): string {
  const [date, time] = value.split('T')
  if (!date || !time) throw new RangeError('Fecha y hora inválidas')
  return businessDateTimeToInstant(date, time).toISOString()
}
