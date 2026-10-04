import type { InvoiceAccountDetail, ServiceNoteView } from '@divoc/shared-types'

export function accountNoteLinks(note: ServiceNoteView, invoices: InvoiceAccountDetail['invoices']) {
  const charges = new Set((note.lines ?? []).flatMap(line => line.passengerChargeId ? [line.passengerChargeId] : []))
  return invoices.flatMap(invoice => {
    const direct = invoice.id === note.invoiceId || !!invoice.coverage?.noteFolios.includes(note.folio)
    const matching = new Set((invoice.coverage?.passengerChargeIds ?? []).filter(id => charges.has(id))).size
    // A shared segment, recipient or similar amount alone proves no note link.
    return direct || matching ? [{ invoice, direct, matching, chargeCount: charges.size }] : []
  })
}
