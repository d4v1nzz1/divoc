interface Props {
  /** Current page, 1-based. */
  page: number
  /** Total number of pages. Renders nothing when there is only one. */
  totalPages: number
  onChange: (page: number) => void
  className?: string
}

const BUTTON =
  'min-h-11 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm text-divoc-ink transition ' +
  'hover:border-divoc-navy disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-slate-300 ' +
  'focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2'

/**
 * Single pagination control for every paginated table in the app.
 * Replaces the eight literal copies that had drifted into three visual variants.
 */
export default function Pagination({ page, totalPages, onChange, className = '' }: Props) {
  if (totalPages <= 1) return null

  const isFirst = page <= 1
  const isLast = page >= totalPages

  return (
    <nav
      aria-label="Paginación de resultados"
      className={`mt-6 flex flex-wrap items-center justify-center gap-3 ${className}`}
    >
      <button
        type="button"
        disabled={isFirst}
        onClick={() => onChange(page - 1)}
        className={BUTTON}
      >
        Anterior
      </button>
      <span aria-live="polite" className="order-first w-full text-center text-sm text-slate-600 sm:order-none sm:w-auto">
        Página {page} de {totalPages}
      </span>
      <button
        type="button"
        disabled={isLast}
        onClick={() => onChange(page + 1)}
        className={BUTTON}
      >
        Siguiente
      </button>
    </nav>
  )
}
