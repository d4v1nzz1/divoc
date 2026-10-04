import { describe, expect, it } from 'vitest'
import type { InvoiceAccountDetail, ServiceNoteView } from '@divoc/shared-types'
import { accountNoteLinks } from './account-note-links'

const note = (patch = {}) => ({ id: 'note', folio: 'NOT-1', invoiceId: null, status: 'issued',
  lines: [{ passengerChargeId: 'c1' }, { passengerChargeId: 'c1' }, { passengerChargeId: 'c2' }], ...patch }) as ServiceNoteView
const invoice = (id: string, patch = {}) => ({ id, folio: 'FAC-1', amount: '116.00', status: 'emitted',
  uuid: null, documentType: 'invoice', purpose: 'standard', issuedAt: '2026-10-04T12:00:00Z', dueAt: null,
  amountPaid: '0.00', currency: 'MXN', collectionStatus: 'pending',
  coverage: { billingScope: 'segment', subjectPassengerName: null, recipientName: null, responsibleName: null,
    otherAccountCount: 0, accountLineAmount: null, noteFolios: [], passengerChargeIds: [], segments: [{ id: 'same-segment', folio: 'RSV-1' }] }, ...patch }) as InvoiceAccountDetail['invoices'][number]

describe('evidence linking an account note to documents', () => {
  it('uses direct historical IDs even when no granular charge evidence exists', () => {
    expect(accountNoteLinks(note({ invoiceId: 'i1', lines: [] }), [invoice('i1')])).toMatchObject([{ direct: true, matching: 0, chargeCount: 0 }])
  })
  it('uses explicit note references without guessing by segment or amount', () => {
    const docs = [invoice('same-segment-and-amount'), invoice('explicit', { coverage: { noteFolios: ['NOT-1'] } })]
    expect(accountNoteLinks(note(), docs).map(link => link.invoice.id)).toEqual(['explicit'])
  })
  it('counts unique matching charges and keeps drafts and cancelled documents as references', () => {
    const docs = [invoice('draft', { status: 'draft', coverage: { passengerChargeIds: ['c1', 'c1'], noteFolios: [] } }),
      invoice('cancelled', { status: 'cancelled', coverage: { passengerChargeIds: ['c2'], noteFolios: [] } })]
    expect(accountNoteLinks(note({ status: 'cancelled' }), docs).map(({ matching, chargeCount, direct }) => ({ matching, chargeCount, direct })))
      .toEqual([{ matching: 1, chargeCount: 2, direct: false }, { matching: 1, chargeCount: 2, direct: false }])
  })
  it('returns a document once when both evidence paths match', () => {
    const result = accountNoteLinks(note({ invoiceId: 'i1' }), [invoice('i1', { coverage: { noteFolios: ['NOT-1'], passengerChargeIds: ['c1', 'c2'] } })])
    expect(result).toHaveLength(1); expect(result[0]).toMatchObject({ direct: true, matching: 2 })
  })
  it('handles missing historical fields and restricted fiscal projections without inferring links', () => {
    expect(accountNoteLinks(note({ lines: undefined }), [invoice('unknown', { coverage: undefined })])).toEqual([])
    expect(accountNoteLinks(note({ invoiceId: 'restricted' }), [])).toEqual([])
  })
})
