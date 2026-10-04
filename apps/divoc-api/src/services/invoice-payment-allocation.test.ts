import { describe, expect, it } from 'vitest'
import { proportionalPaymentCents, previewInvoicePaymentSchema } from '@divoc/shared-types'
describe('reviewed invoice allocation cents', () => {
  it('allocates N05 exactly and ignores zero balances', () => {
    expect([...proportionalPaymentCents(10000, [{ id: 'a', balance: 52200 }, { id: 'b', balance: 52200 }, { id: 'z', balance: 0 }])]).toEqual([['a', 5000], ['b', 5000], ['z', 0]])
  })
  it('conserves cents with unequal balances and stable tie breaking independent of input order', () => {
    expect(Object.fromEntries(proportionalPaymentCents(2, [{ id: 'c', balance: 1 }, { id: 'a', balance: 1 }, { id: 'b', balance: 1 }]))).toEqual({ a: 1, b: 1, c: 0 })
    expect(Object.fromEntries(proportionalPaymentCents(100, [{ id: 'a', balance: 100 }, { id: 'b', balance: 200 }]))).toEqual({ a: 33, b: 67 })
  })
  it('keeps precision above floating-point multiplication limits', () => {
    const result = proportionalPaymentCents(99999999999, [{ id: 'a', balance: 99999999999 }, { id: 'b', balance: 99999999998 }])
    expect([...result.values()].reduce((n, v) => n + v, 0)).toBe(99999999999)
    expect(result.get('a')).toBe(50000000000)
  })
  it('rejects overpayments, duplicate destinations and fractional cents', () => {
    expect(() => proportionalPaymentCents(2, [{ id: 'a', balance: 1 }])).toThrow()
    expect(() => proportionalPaymentCents(1, [{ id: 'a', balance: 1 }, { id: 'a', balance: 1 }])).toThrow()
    expect(previewInvoicePaymentSchema.safeParse({ amount: 0.001 }).success).toBe(false)
  })
})
