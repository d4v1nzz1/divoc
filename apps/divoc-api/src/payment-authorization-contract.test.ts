import { describe, expect, it } from 'vitest'
import {
  DIRECT_PAYMENT_METHODS,
  authorizeAmountSchema,
  driverCollectPaymentSchema,
} from '@divoc/shared-types'

describe('direct payment authorization contracts', () => {
  it('requires a meaningful bounded reason when requesting early collection', () => {
    expect(driverCollectPaymentSchema.safeParse({ tip: 0, earlyClosureReason: '   ' }).success).toBe(false)
    expect(driverCollectPaymentSchema.safeParse({ tip: 0, earlyClosureReason: 'x'.repeat(501) }).success).toBe(false)
    expect(driverCollectPaymentSchema.parse({ tip: 0, earlyClosureReason: ' Cambio de planes ' }).earlyClosureReason).toBe('Cambio de planes')
  })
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

  it('accepts direct collection methods while keeping older driver clients compatible', () => {
    expect(driverCollectPaymentSchema.safeParse({ tip: 0, notes: 'Cobrado' }).success).toBe(true)
    for (const paymentMethod of DIRECT_PAYMENT_METHODS) {
      expect(driverCollectPaymentSchema.safeParse({ tip: 0, paymentMethod }).success).toBe(true)
    }
    for (const paymentMethod of ['credit', 'courtesy', 'unknown']) {
      expect(driverCollectPaymentSchema.safeParse({ tip: 0, paymentMethod }).success).toBe(false)
    }
    expect(driverCollectPaymentSchema.safeParse({ tip: 0, fare: 1, paymentMethod: 'cash' }).success).toBe(false)
    expect(driverCollectPaymentSchema.safeParse({ tip: 0, paymentMethodChangeReason: '  ' }).success).toBe(false)
    expect(driverCollectPaymentSchema.safeParse({ tip: 0, paymentMethodChangeReason: 'x'.repeat(501) }).success).toBe(false)
  })
})
