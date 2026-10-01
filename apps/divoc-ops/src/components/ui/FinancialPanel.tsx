import type { ComponentProps } from 'react'
import Modal from './Modal'

/** Existing financial editors can live in the account's single dialog. */
export default function FinancialPanel({ embedded, children, ...props }: ComponentProps<typeof Modal> & { embedded?: boolean }) {
  return embedded ? <section aria-label={props.title}><h3 className="mb-4 font-semibold text-divoc-ink">{props.title}</h3>{children}</section> : <Modal {...props}>{children}</Modal>
}
