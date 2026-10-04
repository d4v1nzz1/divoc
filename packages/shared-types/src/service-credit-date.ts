import { addBusinessDateDays, businessDateKey, businessDayRange } from './business-time'

export const SERVICE_CREDIT_DATE_VERSION = 'service-credit-date.v1' as const

/** Civil credit days, from actual completion. Never substitute capture/scheduled time. */
export function serviceCreditDate(input: {
  completedAt: Date | string | null | undefined
  creditDays: number
  agreedDueAt?: Date | string | null
}): Date | null {
  if (input.agreedDueAt) {
    const agreed = new Date(input.agreedDueAt)
    if (Number.isNaN(agreed.getTime())) throw new RangeError('Invalid agreed due date')
    return agreed
  }
  if (!Number.isInteger(input.creditDays) || input.creditDays < 0 || input.creditDays > 365) {
    throw new RangeError('Invalid credit days')
  }
  if (!input.completedAt) return null
  // End of the local civil day: overdue only from the following day, including DST.
  return businessDayRange(addBusinessDateDays(businessDateKey(input.completedAt), input.creditDays)).to
}

/** One document can inherit a date only when every selected charge has the same date. */
export function commonCollectionDate(dates: Array<Date | string | null | undefined>): string | null {
  if (!dates.length || dates.some(date => !date)) return null
  const keys = new Set(dates.map(date => businessDateKey(date!)))
  return keys.size === 1 ? [...keys][0]! : null
}
