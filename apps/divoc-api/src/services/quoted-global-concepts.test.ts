import { describe, expect, it } from 'vitest'
import { readQuotedGlobalConcepts as read } from './quoted-global-concepts'

describe('accepted global concept diagnostic', () => {
  it('reads each positive accepted concept separately without recomputing a percentage discount', () => {
    expect(read({ totals: { discount: '12.34', financialBreakdown: {
      tolls: '00100', floorFee: 12.5, pets: '0.01', additionalPurchases: '25.00',
      discount: { type: 'percentage', value: '99', amount: '12.34' },
    } } })).toEqual({ status: 'readable', items: [
      { code: 'tolls', amount: '100.00' }, { code: 'floorFee', amount: '12.50' },
      { code: 'pets', amount: '0.01' }, { code: 'additionalPurchases', amount: '25.00' },
      { code: 'discount', amount: '12.34' },
    ] })
  })
  it('distinguishes absent information from explicit zero concepts', () => {
    expect(read({})).toEqual({ status: 'unavailable', items: [] })
    expect(read({ totals: { financialBreakdown: { tolls: '0', discount: { amount: '0.00' } } } }))
      .toEqual({ status: 'readable', items: [] })
  })
  it('retains an explicit legacy discount even without a breakdown', () => {
    expect(read({ totals: { discount: '50.01' } })).toEqual({ status: 'unavailable', items: [{ code: 'discount', amount: '50.01' }] })
  })
  it.each(['NaN', 'Infinity', '-1.00', '0.001', {}, [], ''])('marks an invalid amount unavailable rather than coercing it to zero: %j', value => {
    expect(read({ totals: { financialBreakdown: { tolls: value } } })).toEqual({ status: 'invalid', items: [{ code: 'tolls', amount: null }] })
  })
  it('does not derive an accepted discount from its percentage or accept contradictory snapshots', () => {
    for (const totals of [
      { financialBreakdown: { discount: { type: 'percentage', value: '10' } } },
      { discount: '20', financialBreakdown: { discount: { amount: '10' } } },
    ]) expect(read({ totals })).toEqual({ status: 'invalid', items: [{ code: 'discount', amount: null }] })
  })
  it('handles malformed breakdowns without throwing', () => {
    expect(read({ totals: { financialBreakdown: 'invalid' } })).toEqual({ status: 'invalid', items: [] })
  })
})
