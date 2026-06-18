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
}

export default function LocationAutocomplete({
  value,
  onChange,
  placeholder,
  className,
  id,
}: LocationAutocompleteProps) {
  const [suggestions, setSuggestions] = useState<GeocodingSuggestion[]>([])
  const [isOpen, setIsOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const [error, setError] = useState('')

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
        const res = await fetch(`/api/geocoding/search?q=${encodeURIComponent(val.trim())}`)
        if (!res.ok) throw new Error('Error al buscar dirección')
        const data = (await res.json()) as { suggestions: GeocodingSuggestion[] }
        setSuggestions(data.suggestions)
        setIsOpen(data.suggestions.length > 0)
      } catch {
        setError('No se pudo conectar al servicio de búsqueda')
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
          className={className}
        />
        {loading && (
          <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
            <Loader2 className="w-3.5 h-3.5 text-divoc-gold animate-spin" />
          </div>
        )}
      </div>

      {error && <p className="mt-1.5 text-xs text-red-500">{error}</p>}

      {isOpen && suggestions.length > 0 && (
        <ul
          id={`${id}-suggestions`}
          role="listbox"
          className="absolute z-50 w-full mt-1 bg-white border border-slate-200 rounded-xl shadow-lux max-h-60 overflow-y-auto"
        >
          {suggestions.map((s, idx) => (
            <li
              key={s.id}
              role="option"
              aria-selected={idx === activeIndex}
              onMouseDown={() => selectSuggestion(s)}
              className={[
                'flex items-start gap-2 px-4 py-2.5 text-sm cursor-pointer transition-colors',
                idx === activeIndex
                  ? 'bg-divoc-gold/10 text-divoc-ink'
                  : 'text-slate-700 hover:bg-slate-50',
                idx < suggestions.length - 1 ? 'border-b border-slate-50' : '',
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
