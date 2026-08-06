import { AlertTriangle, RefreshCw } from 'lucide-react'

interface Props {
  /** Technical detail from the API. Shown as secondary text, never as the headline. */
  message?: string
  title?: string
  onRetry?: () => void
  className?: string
}

/**
 * Failure state with a recovery path. Use it instead of printing a raw error
 * string, and never fall back to an empty state when a request fails: the
 * operator must be able to tell "no hay datos" from "no se pudo cargar".
 */
export default function ErrorState({
  message,
  title = 'No pudimos cargar la información',
  onRetry,
  className = '',
}: Props) {
  return (
    <div
      role="alert"
      className={`mx-auto flex max-w-md flex-col items-center gap-3 rounded-2xl border border-red-200 bg-red-50 px-6 py-8 text-center ${className}`}
    >
      <AlertTriangle className="h-8 w-8 text-red-600" aria-hidden="true" />
      <p className="text-sm font-semibold text-red-800">{title}</p>
      {message && <p className="text-xs text-red-700">{message}</p>}
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-1 inline-flex items-center gap-2 rounded-xl bg-divoc-navy px-4 py-2 text-sm font-semibold text-white transition hover:bg-divoc-navy-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-divoc-navy focus-visible:ring-offset-2"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" /> Reintentar
        </button>
      )}
    </div>
  )
}

/**
 * Compact inline variant for secondary panels that failed while the rest of
 * the page loaded fine (calendars, autocompletes, side lists).
 */
export function InlineError({ message, onRetry, className = '' }: Props) {
  return (
    <div
      role="alert"
      className={`flex flex-wrap items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 ${className}`}
    >
      <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1">{message ?? 'No se pudo cargar esta sección.'}</span>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="shrink-0 rounded-md border border-amber-400 px-2 py-0.5 font-semibold transition hover:bg-amber-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-divoc-navy focus-visible:ring-offset-1"
        >
          Reintentar
        </button>
      )}
    </div>
  )
}
