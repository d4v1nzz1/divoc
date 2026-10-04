import { Prisma } from '@divoc/db'
import type { InvoiceAccountDetail } from '@divoc/shared-types'

const reservation = { id: true, folio: true, itineraryId: true } as const
export const accountCoverageSelect = {
  billingScope: true, recipientName: true, subjectPassengerName: true,
  client: { select: { name: true } }, responsiblePassenger: { select: { name: true } },
  services: { select: { reservation: { select: reservation } } },
  serviceNotes: { select: { folio: true, itineraryId: true } },
  paymentRequest: { select: { reservation: { select: reservation } } },
  lines: { select: { total: true, reservationFolio: true, passengerChargeId: true,
    passengerCharge: { select: { allocation: { select: { service: { select: { reservation: { select: reservation } } } } } } },
  } },
} satisfies Prisma.InvoiceSelect
type Row = Prisma.InvoiceGetPayload<{ select: typeof accountCoverageSelect & { amount: true } }>

/** Documentary attribution only. Never distribute invoice payments or alter account debt. */
export function invoiceAccountCoverage(row: Row, accountId: string): NonNullable<InvoiceAccountDetail['invoices'][number]['coverage']> {
  const accounts = new Set<string>()
  const segments = new Map<string, { id: string; folio: string }>()
  const link = (r: { id: string; folio: string; itineraryId: string }) => {
    accounts.add(r.itineraryId)
    if (r.itineraryId === accountId) segments.set(r.id, { id: r.id, folio: r.folio })
  }
  for (const service of row.services) link(service.reservation)
  for (const note of row.serviceNotes) accounts.add(note.itineraryId)
  if (row.paymentRequest) link(row.paymentRequest.reservation)
  let total = new Prisma.Decimal(0), accountTotal = new Prisma.Decimal(0), accountLines = 0
  for (const line of row.lines) {
    const r = line.passengerCharge.allocation.service.reservation
    link({ ...r, folio: line.reservationFolio })
    total = total.add(line.total)
    if (r.itineraryId === accountId) { accountTotal = accountTotal.add(line.total); accountLines++ }
  }
  return {
    billingScope: row.billingScope, subjectPassengerName: row.subjectPassengerName,
    recipientName: row.recipientName || null, responsibleName: row.client?.name ?? row.responsiblePassenger?.name ?? null,
    otherAccountCount: [...accounts].filter(id => id !== accountId).length,
    segments: [...segments.values()].sort((a, b) => a.folio.localeCompare(b.folio)),
    noteFolios: [...new Set(row.serviceNotes.filter(n => n.itineraryId === accountId).map(n => n.folio))].sort(),
    passengerChargeIds: [...new Set(row.lines.filter(line => line.passengerCharge.allocation.service.reservation.itineraryId === accountId).map(line => line.passengerChargeId))].sort(),
    // A legacy link or an incomplete line sum cannot establish this account's amount.
    accountLineAmount: accountLines > 0 && total.eq(row.amount) ? accountTotal.toFixed(2) : null,
  }
}
