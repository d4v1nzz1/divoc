import { DIRECT_COLLECTION_MODES, DIRECT_COLLECTION_MODE_LABELS, type DirectCollectionMode } from '@divoc/shared-types'

export function DirectCollectionModeSelector({
  value,
  onChange,
}: {
  value: DirectCollectionMode
  onChange: (value: DirectCollectionMode) => void
}) {
  return (
    <fieldset className="mt-3 space-y-2">
      <legend className="text-xs font-medium text-content-secondary">Esquema de cobro del servicio</legend>
      <div className="flex flex-wrap gap-2">
        {DIRECT_COLLECTION_MODES.map((mode) => (
          <button
            key={mode}
            type="button"
            aria-pressed={value === mode}
            onClick={() => onChange(mode)}
            className={`rounded-lg border px-3 py-2 text-sm transition focus-visible:ring-2 focus-visible:ring-focus ${value === mode ? 'border-divoc-navy bg-divoc-navy text-white' : 'border-line-control text-divoc-ink hover:border-divoc-gold'}`}
          >
            {DIRECT_COLLECTION_MODE_LABELS[mode]}
          </button>
        ))}
      </div>
      <p className="text-xs text-content-secondary">
        {value === 'at_end'
          ? 'Complete cada tramo sin cobrar. El importe de todos los tramos se cobra al finalizar el último.'
          : 'El cobro se registra al finalizar cada tramo.'}
      </p>
    </fieldset>
  )
}
