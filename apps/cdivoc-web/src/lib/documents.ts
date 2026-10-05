import { CONTACT } from './contact'
export const DOCUMENTS: readonly { title: string; url: string | null }[] = [
  { title: 'Aviso de privacidad', url: null },
  { title: 'Términos y condiciones', url: null },
  { title: 'Política de cookies', url: null },
]
export const documentHref = (document: { title: string; url: string | null }): string => document.url ?? CONTACT.emailHref + '?subject=' + encodeURIComponent('Solicitud de documento: ' + document.title)
