export const BUSINESS_TIME_ZONE = 'America/Ciudad_Juarez' as const

export const SERVICE_PERIODS = ['after_hours', 'morning', 'afternoon'] as const
export type ServicePeriod = (typeof SERVICE_PERIODS)[number]

export interface BusinessDateTimeParts {
  year: number
  month: number
  day: number
  hour: number
  minute: number
  second: number
}

export interface BusinessDayRange {
  from: Date
  to: Date
  toExclusive: Date
}

const businessPartsFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: BUSINESS_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
})

function integerPart(parts: Intl.DateTimeFormatPart[], type: Intl.DateTimeFormatPartTypes): number {
  const value = parts.find(part => part.type === type)?.value
  if (value === undefined) throw new RangeError(`Unable to resolve ${type} in ${BUSINESS_TIME_ZONE}`)
  return Number(value)
}

export function getBusinessDateTimeParts(value: Date | string | number): BusinessDateTimeParts {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) throw new RangeError('Invalid date')
  const parts = businessPartsFormatter.formatToParts(date)
  return {
    year: integerPart(parts, 'year'),
    month: integerPart(parts, 'month'),
    day: integerPart(parts, 'day'),
    hour: integerPart(parts, 'hour'),
    minute: integerPart(parts, 'minute'),
    second: integerPart(parts, 'second'),
  }
}

function pad(value: number, length = 2): string {
  return String(value).padStart(length, '0')
}

export function businessDateKey(value: Date | string | number = new Date()): string {
  const parts = getBusinessDateTimeParts(value)
  return `${pad(parts.year, 4)}-${pad(parts.month)}-${pad(parts.day)}`
}

export function businessTimeValue(value: Date | string | number = new Date()): string {
  const parts = getBusinessDateTimeParts(value)
  return `${pad(parts.hour)}:${pad(parts.minute)}`
}

export function classifyServicePeriod(value: Date | string | number): ServicePeriod {
  const hour = getBusinessDateTimeParts(value).hour
  if (hour < 5) return 'after_hours'
  if (hour < 12) return 'morning'
  return 'afternoon'
}

export function isAfterHoursScheduled(value: Date | string | number): boolean {
  return classifyServicePeriod(value) === 'after_hours'
}

interface CivilDateTime extends BusinessDateTimeParts {
  millisecond: number
}

function parseCivilDateTime(dateKey: string, timeValue: string): CivilDateTime {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey)
  const timeMatch = /^(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?$/.exec(timeValue)
  if (!dateMatch || !timeMatch) throw new RangeError('Expected YYYY-MM-DD and HH:mm[:ss[.SSS]]')

  const result: CivilDateTime = {
    year: Number(dateMatch[1]),
    month: Number(dateMatch[2]),
    day: Number(dateMatch[3]),
    hour: Number(timeMatch[1]),
    minute: Number(timeMatch[2]),
    second: Number(timeMatch[3] ?? 0),
    millisecond: Number((timeMatch[4] ?? '').padEnd(3, '0') || 0),
  }
  const check = new Date(Date.UTC(result.year, result.month - 1, result.day))
  if (
    result.month < 1 || result.month > 12
    || result.day < 1 || result.day > 31
    || check.getUTCFullYear() !== result.year
    || check.getUTCMonth() + 1 !== result.month
    || check.getUTCDate() !== result.day
    || result.hour < 0 || result.hour > 23
    || result.minute < 0 || result.minute > 59
    || result.second < 0 || result.second > 59
  ) {
    throw new RangeError('Invalid Ciudad Juarez date or time')
  }
  return result
}

function sameCivilSecond(left: BusinessDateTimeParts, right: CivilDateTime): boolean {
  return left.year === right.year
    && left.month === right.month
    && left.day === right.day
    && left.hour === right.hour
    && left.minute === right.minute
    && left.second === right.second
}

function offsetAt(instant: Date): number {
  const parts = getBusinessDateTimeParts(instant)
  const representedAsUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  )
  return representedAsUtc - Math.floor(instant.getTime() / 1000) * 1000
}

/**
 * Resolves a Ciudad Juarez wall-clock value to an instant. A nonexistent local
 * time (DST spring gap) is rejected. If the clock repeats, the earliest valid
 * occurrence is selected consistently.
 */
export function businessDateTimeToInstant(dateKey: string, timeValue: string): Date {
  const civil = parseCivilDateTime(dateKey, timeValue)
  const civilAsUtc = Date.UTC(
    civil.year,
    civil.month - 1,
    civil.day,
    civil.hour,
    civil.minute,
    civil.second,
    civil.millisecond,
  )
  const offsets = new Set<number>()
  for (let hours = -36; hours <= 36; hours += 3) {
    offsets.add(offsetAt(new Date(civilAsUtc + hours * 60 * 60 * 1000)))
  }
  const candidates = [...offsets]
    .map(offset => new Date(civilAsUtc - offset))
    .filter(candidate => sameCivilSecond(getBusinessDateTimeParts(candidate), civil))
    .sort((left, right) => left.getTime() - right.getTime())
  if (candidates.length === 0) {
    throw new RangeError(`The local time ${dateKey} ${timeValue} does not exist in ${BUSINESS_TIME_ZONE}`)
  }
  return candidates[0] as Date
}

export function addBusinessDateDays(dateKey: string, days: number): string {
  const civil = parseCivilDateTime(dateKey, '12:00')
  const date = new Date(Date.UTC(civil.year, civil.month - 1, civil.day + days))
  return `${pad(date.getUTCFullYear(), 4)}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`
}

export function businessDayRange(dateKey: string): BusinessDayRange {
  const from = businessDateTimeToInstant(dateKey, '00:00')
  const toExclusive = businessDateTimeToInstant(addBusinessDateDays(dateKey, 1), '00:00')
  return { from, to: new Date(toExclusive.getTime() - 1), toExclusive }
}

export function currentBusinessDayRange(now: Date = new Date()): BusinessDayRange {
  return businessDayRange(businessDateKey(now))
}

export function formatBusinessDate(
  value: Date | string | number,
  locale = 'es-MX',
  options: Intl.DateTimeFormatOptions = {},
): string {
  return new Intl.DateTimeFormat(locale, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    ...options,
    timeZone: BUSINESS_TIME_ZONE,
  }).format(value instanceof Date ? value : new Date(value))
}

export function formatBusinessTime(
  value: Date | string | number,
  locale = 'es-MX',
  options: Intl.DateTimeFormatOptions = {},
): string {
  return new Intl.DateTimeFormat(locale, {
    hour: '2-digit',
    minute: '2-digit',
    ...options,
    timeZone: BUSINESS_TIME_ZONE,
  }).format(value instanceof Date ? value : new Date(value))
}

export function formatBusinessDateTime(
  value: Date | string | number,
  locale = 'es-MX',
  options: Intl.DateTimeFormatOptions = {},
): string {
  const resolvedOptions: Intl.DateTimeFormatOptions = Object.keys(options).length > 0
    ? options
    : { dateStyle: 'medium', timeStyle: 'short' }
  return new Intl.DateTimeFormat(locale, {
    ...resolvedOptions,
    timeZone: BUSINESS_TIME_ZONE,
  }).format(value instanceof Date ? value : new Date(value))
}
