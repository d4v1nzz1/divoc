import { describe, expect, it } from 'vitest'
import { businessDateKey, businessDateTimeToInstant, businessDayRange, commonCollectionDate, serviceCreditDate } from '@divoc/shared-types'
import { creditTermsAtClose } from './service-credit-date'
import { invoiceCreditTerms } from './invoice-credit-date'

describe('D06 civil credit dates', () => {
  it('N09: realization October 3 + 30 days is November 2 regardless of capture or invoice time', () => {
    const terms = creditTermsAtClose(new Date('2026-10-03T18:00:00Z'), 30, true)
    expect(businessDateKey(terms.scheduledCollectionAt!)).toBe('2026-11-02')
    expect(terms.creditTermsAtClose).toMatchObject({ version: 'service-credit-date.v1', basis: 'completedAt', creditDays: 30 })
    expect(terms.scheduledCollectionAt).toEqual(businessDayRange('2026-11-02').to)
  })
  it.each([['2026-03-07', '2026-03-08'], ['2026-10-31', '2026-11-01'], ['2026-12-31', '2027-01-01']])('adds calendar days across %s', (start, expected) => {
    expect(serviceCreditDate({ completedAt: businessDateTimeToInstant(start, '23:30'), creditDays: 1 })).toEqual(businessDayRange(expected).to)
  })
  it('uses the local completion date when UTC has crossed midnight', () => {
    expect(businessDateKey(serviceCreditDate({ completedAt: '2026-10-04T03:00:00Z', creditDays: 0 })!)).toBe('2026-10-03')
  })
  it('retains an explicitly agreed historical instant even without completion', () => {
    expect(serviceCreditDate({ completedAt: null, creditDays: 30, agreedDueAt: '2026-10-20T17:30:00Z' })?.toISOString()).toBe('2026-10-20T17:30:00.000Z')
  })
  it('does not invent missing evidence', () => {
    expect(serviceCreditDate({ completedAt: null, creditDays: 30 })).toBeNull()
    expect(() => creditTermsAtClose(null, 30, true)).toThrow('evidencia')
    expect(creditTermsAtClose(null, 30, false)).toEqual({ scheduledCollectionAt: null })
  })
  it.each([-1, 1.5, 366])('rejects invalid credit days %s', creditDays => {
    expect(() => serviceCreditDate({ completedAt: new Date(), creditDays })).toThrow()
  })
  it('does not average mixed or missing dates', () => {
    expect(commonCollectionDate(['2026-10-03T18:00:00Z', '2026-10-04T18:00:00Z'])).toBeNull()
    expect(commonCollectionDate(['2026-10-03T18:00:00Z', null])).toBeNull()
    expect(commonCollectionDate([])).toBeNull()
  })
  it('inherits the stored civil date, without using invoice emission', () => {
    const due = businessDayRange('2026-11-02').to
    expect(invoiceCreditTerms(due.toISOString(), undefined, [{ id: 's1', scheduledCollectionAt: due }])).toMatchObject({ basis: 'stored_service_dates', reason: null })
  })
  it('requires a reason for divergent or unknown document dates and keeps the per-service evidence', () => {
    const due = businessDayRange('2026-11-02').to
    const rows = [{ id: 's1', scheduledCollectionAt: due }, { id: 's2', scheduledCollectionAt: null }]
    expect(() => invoiceCreditTerms(due.toISOString(), undefined, rows)).toThrow('motivo')
    expect(invoiceCreditTerms(due.toISOString(), 'Convenio confirmado por el cliente', rows)).toMatchObject({ basis: 'document_agreement', serviceDates: [{ serviceId: 's1', dueAt: due.toISOString() }, { serviceId: 's2', dueAt: null }] })
  })
})
