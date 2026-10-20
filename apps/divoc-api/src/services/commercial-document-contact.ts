export const COMMERCIAL_DOCUMENT_EMAIL = 'reservaciones@cdivoc.com'

/** Contact printed on commercial documents; transport sender settings stay independent. */
export function commercialDocumentEmail(): string {
  const configured = process.env.QUOTE_ISSUER_EMAIL?.trim()
  return !configured || configured.toLowerCase() === 'divocte@gmail.com'
    ? COMMERCIAL_DOCUMENT_EMAIL
    : configured
}
