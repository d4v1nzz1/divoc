import { useEffect, useRef, useState } from 'react'
import { Loader2, MapPin } from 'lucide-react'
import { useI18n } from '@/i18n'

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
  name?: string
  required?: boolean
  disabled?: boolean
  maxLength?: number
  /** Marca el control como inválido para tecnologías de asistencia. */
  invalid?: boolean
  /** Id del mensaje de error que renderiza el formulario contenedor. */
  describedBy?: string
}

const GEOCODING_SEARCH_URL = '/api/public/geocoding/search'

function getSearchErrorMessage(status: number) {
  if (status === 429) return 'Puede escribir la dirección completa o volver a buscar en unos segundos.'
  return 'La búsqueda no está disponible. Puede escribir la dirección completa.'
}

export default function LocationAutocomplete({
  value,
  onChange,
  placeholder,
  className,
  id,
  name,
  required,
  disabled,
  maxLength,
  invalid,
  describedBy,
}: LocationAutocompleteProps) {
  const { t } = useI18n()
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
  const requestRef = useRef<AbortController | null>(null)
  const sequenceRef = useRef(0)

  function cancelSearch() {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    requestRef.current?.abort()
    sequenceRef.current += 1
  }

  useEffect(() => {
    function onMouseDown(e: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setIsOpen(false)
        setActiveIndex(-1)
        cancelSearch()
        setLoading(false)
      }
    }
    document.addEventListener('mousedown', onMouseDown)
    return () => document.removeEventListener('mousedown', onMouseDown)
  }, [])

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
      requestRef.current?.abort()
      sequenceRef.current += 1
    }
  }, [])

  function handleInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    const val = e.target.value
    onChange(val)
    setActiveIndex(-1)
    setError('')

    cancelSearch()
    setLoading(false)
    setSuggestions([])
    setIsOpen(false)
    const sequence = sequenceRef.current

    if (val.trim().length < 3) {
      setSuggestions([])
      setIsOpen(false)
      return
    }

    debounceRef.current = setTimeout(async () => {
      setLoading(true)
      const controller = new AbortController()
      requestRef.current = controller
      try {
        const res = await fetch(`${GEOCODING_SEARCH_URL}?q=${encodeURIComponent(val.trim())}`, { signal: controller.signal })
        if (sequence !== sequenceRef.current) return
        if (!res.ok) {
          setError(getSearchErrorMessage(res.status))
          setSuggestions([])
          setIsOpen(false)
          return
        }
        const data = (await res.json()) as { suggestions: GeocodingSuggestion[] }
        if (sequence !== sequenceRef.current) return
        setSuggestions(data.suggestions)
        setIsOpen(data.suggestions.length > 0)
        if (data.suggestions.length === 0) {
          setError('No encontramos sugerencias. Puede usar la dirección que escribió.')
        }
      } catch {
        if (sequence !== sequenceRef.current) return
        setError('La búsqueda no está disponible. Puede escribir la dirección completa.')
        setSuggestions([])
        setIsOpen(false)
      } finally {
        if (sequence === sequenceRef.current) setLoading(false)
      }
    }, 300)
  }

  function selectSuggestion(suggestion: GeocodingSuggestion) {
    cancelSearch()
    setLoading(false)
    setError('')
    onChange(suggestion.label)
    setSuggestions([])
    setIsOpen(false)
    setActiveIndex(-1)
    inputRef.current?.focus()
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      cancelSearch()
      setLoading(false)
      setIsOpen(false)
      setActiveIndex(-1)
      return
    }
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
    }
  }

  return (
    <div ref={wrapperRef} className="relative">
      <div className="relative">
        <input
          ref={inputRef}
          id={id}
          name={name}
          required={required}
          disabled={disabled}
          maxLength={maxLength}
          type="text"
          value={value}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          onBlur={() => { cancelSearch(); setLoading(false); setIsOpen(false); setActiveIndex(-1) }}
          placeholder={placeholder}
          autoComplete="off"
          role="combobox"
          aria-expanded={isOpen}
          aria-autocomplete="list"
          aria-controls={isOpen ? `${id}-suggestions` : undefined}
          aria-activedescendant={isOpen && activeIndex >= 0 ? `${id}-suggestion-${activeIndex}` : undefined}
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

      {error && <p id={searchErrorId} role="status" className="mt-2 text-xs text-content-secondary">{t(error)}</p>}

      {isOpen && suggestions.length > 0 && (
        <ul
          id={`${id}-suggestions`}
          role="listbox"
          className="absolute z-50 w-full mt-1 bg-white border border-line-control rounded-cdivoc-input max-h-60 overflow-y-auto"
        >
          {suggestions.map((s, idx) => (
            <li
              key={s.id}
              id={`${id}-suggestion-${idx}`}
              role="option"
              aria-selected={idx === activeIndex}
              onMouseDown={event => { event.preventDefault(); selectSuggestion(s) }}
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
