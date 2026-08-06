import { useEffect, useId, useRef } from 'react'
import { AlertTriangle, Loader2 } from 'lucide-react'

interface Props {
  title: string
  /** Say plainly what will change and whether it can be undone. */
  description: string
  confirmLabel: string
  cancelLabel?: string
  /** `danger` for irreversible or financially binding actions. */
  tone?: 'danger' | 'default'
  busy?: boolean
  onConfirm: () => void
  onCancel: () => void
}

const TONE_CLASSES: Record<'danger' | 'default', string> = {
  danger: 'bg-red-600 hover:bg-red-700',
  default: 'bg-divoc-navy hover:bg-divoc-navy-2',
}

/**
 * Confirmation for actions the operator cannot undo. Deliberately not
 * `window.confirm`: that dialog cannot be styled, cannot be tested and reads
 * the browser locale rather than the app's.
 */
export default function ConfirmDialog({
  title,
  description,
  confirmLabel,
  cancelLabel = 'Cancelar',
  tone = 'danger',
  busy = false,
  onConfirm,
  onCancel,
}: Props) {
  const titleId = useId()
  const descriptionId = useId()
  const cancelRef = useRef<HTMLButtonElement>(null)

  // Focus lands on the safe option, never on the destructive one.
  useEffect(() => { cancelRef.current?.focus() }, [])

  useEffect(() => {
    function onKey(e: KeyboardEvent) { if (e.key === 'Escape') onCancel() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onCancel])

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onCancel} />
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className="relative w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
      >
        <div className="flex items-start gap-3">
          <span className={`mt-0.5 shrink-0 rounded-full p-2 ${tone === 'danger' ? 'bg-red-50 text-red-600' : 'bg-slate-100 text-divoc-navy'}`}>
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 id={titleId} className="font-display text-lg font-semibold text-divoc-ink">{title}</h2>
            <p id={descriptionId} className="mt-1.5 text-sm text-slate-600">{description}</p>
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-3">
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-divoc-ink transition hover:border-divoc-navy disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-divoc-navy focus-visible:ring-offset-2"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={`flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold text-white transition disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-divoc-navy focus-visible:ring-offset-2 ${TONE_CLASSES[tone]}`}
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
