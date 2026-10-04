import { describe, expect, it } from 'vitest'
import { Prisma } from '@divoc/db'
import { invoiceAccountCoverage } from './invoice-account-coverage'

type Row = Parameters<typeof invoiceAccountCoverage>[0]
const reservation = (id: string, itineraryId = 'A') => ({ id, itineraryId, folio: 'RSV-' + id })
const line = (id: string, account: string, amount: string): Row['lines'][number] => ({ total: new Prisma.Decimal(amount), passengerChargeId: 'charge-' + id,
  reservationFolio: 'RSV-' + id, passengerCharge: { allocation: { service: { reservation: reservation(id, account) } } } })
const row = (): Row => ({ amount: new Prisma.Decimal('1044.00'), billingScope: 'segment', recipientName: 'Receptor fiscal',
  subjectPassengerName: null, client: { name: 'Responsable comercial' }, responsiblePassenger: null,
  services: [{ reservation: reservation('1') }, { reservation: reservation('2', 'B') }],
  serviceNotes: [{ folio: 'NOT-A', itineraryId: 'A' }, { folio: 'NOT-B', itineraryId: 'B' }], paymentRequest: null,
  lines: [line('1', 'A', '522.00'), line('2', 'B', '522.00')] })

describe('documentary coverage for one account', () => {
  it('deduplicates overlapping references and attributes only stored lines, without exposing another account detail', () => {
    const input = row(), before = JSON.stringify(input)
    expect(invoiceAccountCoverage(input, 'A')).toEqual({ billingScope: 'segment', subjectPassengerName: null,
      recipientName: 'Receptor fiscal', responsibleName: 'Responsable comercial', otherAccountCount: 1,
      segments: [{ id: '1', folio: 'RSV-1' }], noteFolios: ['NOT-A'], passengerChargeIds: ['charge-1'], accountLineAmount: '522.00' })
    expect(invoiceAccountCoverage(input, 'B').accountLineAmount).toBe('522.00')
    expect(invoiceAccountCoverage(input, 'B').passengerChargeIds).toEqual(['charge-2'])
    expect(JSON.stringify(input)).toBe(before)
  })
  it('does not invent an amount from legacy service or note links', () => {
    expect(invoiceAccountCoverage({ ...row(), lines: [] }, 'A')).toMatchObject({ accountLineAmount: null, otherAccountCount: 1 })
  })
  it('requires the complete document line sum to agree with its total', () => {
    expect(invoiceAccountCoverage({ ...row(), amount: new Prisma.Decimal('1045.00') }, 'A').accountLineAmount).toBeNull()
  })
  it('does not present zero attribution when the account has only a note reference', () => {
    const input = { ...row(), amount: new Prisma.Decimal('522'), lines: [line('2', 'B', '522')] }
    expect(invoiceAccountCoverage(input, 'A').accountLineAmount).toBeNull()
  })
  it('retains receipt-request links and missing party evidence without substituting the recipient as payer', () => {
    const input: Row = { ...row(), client: null, services: [], serviceNotes: [], lines: [],
      paymentRequest: { reservation: reservation('3') } }
    expect(invoiceAccountCoverage(input, 'A')).toMatchObject({ recipientName: 'Receptor fiscal', responsibleName: null,
      accountLineAmount: null, otherAccountCount: 0, segments: [{ id: '3', folio: 'RSV-3' }] })
  })
  it('sums fractional line amounts exactly and preserves the passenger scope', () => {
    const input: Row = { ...row(), amount: new Prisma.Decimal('.30'), services: [], serviceNotes: [], client: null,
      responsiblePassenger: { name: 'Pagador pasajero' }, billingScope: 'passenger', subjectPassengerName: 'Pasajero',
      lines: [line('1', 'A', '.10'), line('1', 'A', '.20')] }
    expect(invoiceAccountCoverage(input, 'A')).toMatchObject({ accountLineAmount: '0.30', otherAccountCount: 0,
      billingScope: 'passenger', subjectPassengerName: 'Pasajero', responsibleName: 'Pagador pasajero', segments: [{ id: '1', folio: 'RSV-1' }] })
  })
})
