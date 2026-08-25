const OPERATIONAL_FOLIO_PATTERN = /^(SOL|DIV|RSV)-(.+)$/

export function toPendingReservationFolio(folio: string): string {
  const match = OPERATIONAL_FOLIO_PATTERN.exec(folio)
  if (!match) throw new RangeError(`Invalid operational reservation folio: ${folio}`)
  return `SOL-${match[2]}`
}

export function toConfirmedReservationFolio(folio: string): string {
  const match = OPERATIONAL_FOLIO_PATTERN.exec(folio)
  if (!match) throw new RangeError(`Invalid operational reservation folio: ${folio}`)
  return `RSV-${match[2]}`
}
