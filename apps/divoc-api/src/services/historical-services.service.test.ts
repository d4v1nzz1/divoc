import { describe, expect, it } from 'vitest'
import { historicalServiceSchema } from '@divoc/shared-types'
import { previewHistoricalService } from './historical-services.service'
import { historicalPayload } from './historical-services.test-data'

describe('historical service validation', () => {
  it('calculates actual totals and requires no current tariff', () => {
    const data = historicalPayload()
    expect(previewHistoricalService(data)).toMatchObject({ total: '116.00', paid: '0.00', balance: '116.00' })
    data.segments[0]!.servicePercent = 10
    expect(previewHistoricalService(data).total).toBe('127.60')
  })
  it('keeps prepaid agreement separate from final amount and later settlement', () => {
    const data = historicalPayload(); const s = data.segments[0]!
    s.paymentType = 'prepaid_50'; s.agreedAmount = 116
    s.payments = [{ kind: 'advance', amount: 58, method: 'transfer', receivedAt: '2025-07-15T18:00:00.000Z' }]
    expect(previewHistoricalService(data).balance).toBe('58.00')
    s.payments.push({ kind: 'settlement', amount: 58, method: 'cash', receivedAt: '2025-09-02T18:00:00.000Z' })
    expect(previewHistoricalService(data).balance).toBe('0.00')
    s.fare = 150
    expect(previewHistoricalService(data).balance).toBe('58.00')
  })
  it('rejects future execution, receipts, overpayments, incomplete direct collection and unknown passengers', () => {
    const data = historicalPayload(); const s = data.segments[0]!
    s.completedAt = '2099-01-01T00:00:00.000Z'
    expect(() => previewHistoricalService(data)).toThrow('pasado')
    s.completedAt = '2025-09-01T12:00:00.000Z'; s.paymentType = 'direct'
    expect(() => previewHistoricalService(data)).toThrow('completo')
    s.payments = [{ kind: 'settlement', amount: 120, method: 'cash', receivedAt: '2025-09-01T12:00:00.000Z' }]
    expect(() => previewHistoricalService(data)).toThrow('exceden')
    s.payments[0]!.receivedAt = '2099-01-01T00:00:00.000Z'
    expect(() => previewHistoricalService(data)).toThrow('futura')
    s.passengerKeys = ['unknown']
    expect(historicalServiceSchema.safeParse(data).success).toBe(false)
  })
  it('requires true prepayment amounts, real payment dates and historical due dates', () => {
    const data = historicalPayload(); const s = data.segments[0]!
    s.paymentType = 'prepaid_100'; s.agreedAmount = 116
    expect(() => previewHistoricalService(data)).toThrow('116.00')
    s.payments = [{ kind: 'advance', amount: 116, method: 'cash', receivedAt: '2025-09-02T12:00:00.000Z' }]
    expect(historicalServiceSchema.safeParse(data).success).toBe(false)
    s.paymentType = 'cxc'; s.payments = []; delete s.dueAt
    expect(() => previewHistoricalService(data)).toThrow('vencimiento')
  })
  it('records full courtesy with no money, never as an artificial zero receipt', () => {
    const data = historicalPayload(); const s = data.segments[0]!
    s.paymentType = 'courtesy'; s.fare = 0
    expect(previewHistoricalService(data)).toMatchObject({ total: '0.00', paid: '0.00', balance: '0.00' })
    s.payments = [{ kind: 'settlement', amount: 0, method: 'cash', receivedAt: s.completedAt }]
    expect(historicalServiceSchema.safeParse(data).success).toBe(false)
  })
})
