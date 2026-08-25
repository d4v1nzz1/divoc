import { useEffect, useRef, useState } from 'react'
import { Loader2, MapPin } from 'lucide-react'

interface GeocodingSuggestion {
  id: string
  label: string
  lat: number
  lon: number
}

interface LocationAutocompleteProps {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  className?: string
  id?: string
  /** Marca el control como inválido para tecnologías de asistencia. */
  invalid?: boolean
  /** Id del mensaje de error que renderiza el formulario contenedor. */
  describedBy?: string
}

const GEOCODING_SEARCH_URL = '/api/public/geocoding/search'

function getSearchErrorMessage(status: number) {
  if (status === 429) return 'Demasiadas busquedas. Intente de nuevo en unos segundos.'
  if (status === 502 || status === 503) return 'El servicio de busqueda no esta disponible por el momento.'
  return 'No se pudo completar la busqueda de direccion.'
}

export default function LocationAutocomplete({
  value,
  onChange,
  placeholder,
  className,
  id,
  invalid,
  describedBy,
}: LocationAutocompleteProps) {
  const [suggestions, setSuggestions] = useState<GeocodingSuggestion[]>([])
  const [isOpen, setIsOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const [error, setError] = useState('')

  const searchErrorId = id ? `${id}-search-error` : undefined
  const describedByIds = [describedBy, error ? searchErrorId : undefined].filter(Boolean).join(' ')

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const wrapperRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    function onMouseDown(e: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setIsOpen(false)
        setActiveIndex(-1)
      }
    }
    document.addEventListener('mousedown', onMouseDown)
    return () => document.removeEventListener('mousedown', onMouseDown)
  }, [])

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [])

  function handleInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    const val = e.target.value
    onChange(val)
    setActiveIndex(-1)
    setError('')

    if (debounceRef.current) clearTimeout(debounceRef.current)

    if (val.trim().length < 3) {
      setSuggestions([])
      setIsOpen(false)
      return
    }

    debounceRef.current = setTimeout(async () => {
      setLoading(true)
      try {
        const res = await fetch(`${GEOCODING_SEARCH_URL}?q=${encodeURIComponent(val.trim())}`)
        if (!res.ok) {
          setError(getSearchErrorMessage(res.status))
          setSuggestions([])
          setIsOpen(false)
          return
        }
        const data = (await res.json()) as { suggestions: GeocodingSuggestion[] }
        setSuggestions(data.suggestions)
        setIsOpen(data.suggestions.length > 0)
        if (data.suggestions.length === 0) {
          setError('Sin resultados para esta busqueda.')
        }
      } catch {
        setError('No se pudo conectar al servicio de busqueda.')
        setSuggestions([])
        setIsOpen(false)
      } finally {
        setLoading(false)
      }
    }, 300)
  }

  function selectSuggestion(suggestion: GeocodingSuggestion) {
    onChange(suggestion.label)
    setSuggestions([])
    setIsOpen(false)
    setActiveIndex(-1)
    inputRef.current?.focus()
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!isOpen) return

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault()
        setActiveIndex(i => Math.min(i + 1, suggestions.length - 1))
        break
      case 'ArrowUp':
        e.preventDefault()
        setActiveIndex(i => Math.max(i - 1, 0))
        break
      case 'Enter':
        e.preventDefault()
        if (activeIndex >= 0) selectSuggestion(suggestions[activeIndex])
        break
      case 'Escape':
        e.preventDefault()
        e.stopPropagation()
        setIsOpen(false)
        setActiveIndex(-1)
        break
    }
  }

  return (
    <div ref={wrapperRef} className="relative">
      <div className="relative">
        <input
          ref={inputRef}
          id={id}
          type="text"
          value={value}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          autoComplete="off"
          role="combobox"
          aria-expanded={isOpen}
          aria-autocomplete="list"
          aria-controls={`${id}-suggestions`}
          aria-invalid={invalid ? true : undefined}
          aria-describedby={describedByIds || undefined}
          className={className}
        />
        {loading && (
          <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
            {/* This spinner is the only sign that a search is running — it carries
                meaning alone, so SC 1.4.11 applies. `divoc-gold` was 2.25:1 on the
                white field; `content-accent` is 5.60:1. */}
            <Loader2 className="w-3.5 h-3.5 text-content-accent animate-spin" />
          </div>
        )}
      </div>

      {error && <p id={searchErrorId} role="alert" className="mt-2 text-cdivoc-body-sm text-status-danger">{error}</p>}

      {isOpen && suggestions.length > 0 && (
        <ul
          id={`${id}-suggestions`}
          role="listbox"
          className="absolute z-50 w-full mt-1 bg-white border border-line-control rounded-cdivoc-input max-h-60 overflow-y-auto"
        >
          {suggestions.map((s, idx) => (
            <li
              key={s.id}
              role="option"
              aria-selected={idx === activeIndex}
              onMouseDown={() => selectSuggestion(s)}
              className={[
                'flex items-start gap-2 px-4 py-3 text-cdivoc-body-sm cursor-pointer transition-colors',
                idx === activeIndex
                  ? 'bg-divoc-gold/15 text-content'
                  : 'text-content hover:bg-divoc-sand',
                idx < suggestions.length - 1 ? 'border-b border-line' : '',
              ].join(' ')}
            >
              <MapPin className="w-3.5 h-3.5 mt-0.5 shrink-0 text-divoc-gold/70" />
              <span className="leading-snug line-clamp-2">{s.label}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
