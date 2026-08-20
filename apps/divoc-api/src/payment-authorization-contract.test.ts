import { describe, expect, it } from 'vitest'
import {
  DIRECT_PAYMENT_METHODS,
  authorizeAmountSchema,
  driverCollectPaymentSchema,
} from '@divoc/shared-types'

describe('direct payment authorization contracts', () => {
  it('exposes only the four OPS methods in the requested order', () => {
    expect(DIRECT_PAYMENT_METHODS).toEqual([
      'card_zettle',
      'transfer',
      'check',
      'cash',
    ])
  })

  it('requires OPS to authorize amount and a non-credit method', () => {
    expect(authorizeAmountSchema.safeParse({ amount: 900, paymentMethod: 'card_zettle' }).success).toBe(true)
    expect(authorizeAmountSchema.safeParse({ amount: 900 }).success).toBe(false)
    expect(authorizeAmountSchema.safeParse({ amount: 900, paymentMethod: 'credit' }).success).toBe(false)
  })

  it('does not accept a payment method selected by the driver', () => {
    expect(driverCollectPaymentSchema.safeParse({ tip: 0, notes: 'Cobrado' }).success).toBe(true)
    expect(driverCollectPaymentSchema.safeParse({ tip: 0, paymentMethod: 'cash' }).success).toBe(false)
  })
})
