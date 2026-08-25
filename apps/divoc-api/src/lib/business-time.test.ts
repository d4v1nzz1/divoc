import { describe, expect, it } from 'vitest'
import {
  BUSINESS_TIME_ZONE,
  businessDateKey,
  businessDateTimeToInstant,
  businessDayRange,
  classifyServicePeriod,
  formatBusinessDateTime,
} from '@divoc/shared-types'

describe('Ciudad Juarez business time', () => {
  it.each([
    ['2026-08-20', '00:00', 'after_hours'],
    ['2026-08-20', '04:59', 'after_hours'],
    ['2026-08-20', '05:00', 'morning'],
    ['2026-08-20', '11:59', 'morning'],
    ['2026-08-20', '12:00', 'afternoon'],
    ['2026-08-20', '23:59', 'afternoon'],
    ['2026-01-20', '00:00', 'after_hours'],
    ['2026-01-20', '05:00', 'morning'],
    ['2026-01-20', '12:00', 'afternoon'],
  ] as const)('classifies %s %s as %s', (date, time, expected) => {
    expect(classifyServicePeriod(businessDateTimeToInstant(date, time))).toBe(expected)
  })

  it('keeps the 21:00 Aug 25 service inside Aug 25 and converts it to the expected instant', () => {
    const scheduledAt = businessDateTimeToInstant('2026-08-25', '21:00')
    const range = businessDayRange('2026-08-25')

    expect(scheduledAt.toISOString()).toBe('2026-08-26T03:00:00.000Z')
    expect(businessDateKey(scheduledAt)).toBe('2026-08-25')
    expect(classifyServicePeriod(scheduledAt)).toBe('afternoon')
    expect(scheduledAt.getTime()).toBeGreaterThanOrEqual(range.from.getTime())
    expect(scheduledAt.getTime()).toBeLessThan(range.toExclusive.getTime())
  })

  it('uses IANA daylight-saving rules for 23-hour and 25-hour business days', () => {
    const spring = businessDayRange('2026-03-08')
    const fall = businessDayRange('2026-11-01')

    expect((spring.toExclusive.getTime() - spring.from.getTime()) / 3_600_000).toBe(23)
    expect((fall.toExclusive.getTime() - fall.from.getTime()) / 3_600_000).toBe(25)
  })

  it('rejects a nonexistent spring-forward wall time and chooses the first repeated fall occurrence', () => {
    expect(() => businessDateTimeToInstant('2026-03-08', '02:30')).toThrow('does not exist')
    expect(businessDateTimeToInstant('2026-11-01', '01:30').toISOString()).toBe('2026-11-01T07:30:00.000Z')
  })

  it('formats independently of the process time zone', () => {
    expect(BUSINESS_TIME_ZONE).toBe('America/Ciudad_Juarez')
    expect(formatBusinessDateTime('2026-08-26T03:00:00.000Z')).toContain('25 ago 2026')
  })
})
