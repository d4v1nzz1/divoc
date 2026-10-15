import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, Loader2, X, Ticket, Building2, User, UserCheck, Car, ClipboardList } from 'lucide-react'
import { api } from '@/lib/api'
import type { GlobalSearchResult, GlobalSearchResultType } from '@/types'

const TYPE_LABELS: Record<GlobalSearchResultType, string> = {
  request: 'Solicitudes',
  reservation: 'Reservaciones',
  client: 'Clientes',
  passenger: 'Pasajeros',
  driver: 'Choferes',
  vehicle: 'Vehículos',
}

// Matches the category order the backend concatenates results in — keep in sync
// with apps/divoc-api/src/services/search.service.ts so flat keyboard nav lines up.
const TYPE_ORDER: GlobalSearchResultType[] = ['request', 'reservation', 'client', 'passenger', 'driver', 'vehicle']

const TYPE_ICONS: Record<GlobalSearchResultType, typeof Search> = {
  request: ClipboardList,
  reservation: Ticket,
  client: Building2,
  passenger: User,
  driver: UserCheck,
  vehicle: Car,
}

const isMac = typeof navigator !== 'undefined' && /Mac|iPod|iPhone|iPad/.test(navigator.platform)

function highlight(text: string, query: string) {
  const q = query.trim()
  if (!q) return text
  const idx = text.toLowerCase().indexOf(q.toLowerCase())
  if (idx === -1) return text
  return (
    <>
      {text.slice(0, idx)}
      <mark className="rounded-sm bg-divoc-gold/30 px-0.5 text-divoc-ink">{text.slice(idx, idx + q.length)}</mark>
      {text.slice(idx + q.length)}
    </>
  )
}

export default function GlobalSearch() {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<GlobalSearchResult[]>([])
  const [loading, setLoading] = useState(false)
  const [isOpen, setIsOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const [error, setError] = useState('')

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const wrapperRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  // Ctrl/Cmd+K focuses the search bar from anywhere in the app, VSCode-style.
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const meta = isMac ? e.metaKey : e.ctrlKey
      if (meta && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        inputRef.current?.focus()
        inputRef.current?.select()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  useEffect(() => {
    function onMouseDown(e: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setIsOpen(false)
      }
    }
    document.addEventListener('mousedown', onMouseDown)
    return () => document.removeEventListener('mousedown', onMouseDown)
  }, [])

  useEffect(() => () => { if (debounceRef.current) clearTimeout(debounceRef.current) }, [])

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const val = e.target.value
    setQuery(val)
    setActiveIndex(-1)
    setError('')

    if (debounceRef.current) clearTimeout(debounceRef.current)

    if (val.trim().length < 2) {
      setResults([])
      setIsOpen(false)
      return
    }

    debounceRef.current = setTimeout(() => {
      setLoading(true)
      api.search.global(val.trim())
        .then(r => {
          setResults(r.results)
          setIsOpen(true)
        })
        .catch(() => setError('No se pudo completar la búsqueda.'))
        .finally(() => setLoading(false))
    }, 300)
  }

  function select(result: GlobalSearchResult) {
    navigate(result.route)
    setQuery('')
    setResults([])
    setIsOpen(false)
    setActiveIndex(-1)
    inputRef.current?.blur()
  }

  function clear() {
    setQuery('')
    setResults([])
    setIsOpen(false)
    setActiveIndex(-1)
    inputRef.current?.focus()
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!isOpen || results.length === 0) {
      if (e.key === 'Escape') inputRef.current?.blur()
      return
    }
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault()
        setActiveIndex(i => Math.min(i + 1, results.length - 1))
        break
      case 'ArrowUp':
        e.preventDefault()
        setActiveIndex(i => Math.max(i - 1, 0))
        break
      case 'Enter':
        e.preventDefault()
        select(results[activeIndex >= 0 ? activeIndex : 0])
        break
      case 'Escape':
        e.preventDefault()
        e.stopPropagation()
        setIsOpen(false)
        setActiveIndex(-1)
        break
    }
  }

  let flatIndex = -1

  return (
    <div ref={wrapperRef} className="relative w-full max-w-sm">
      <div className="relative">
        {/* Decorative: redundant with the field's own placeholder and label — no contrast minimum applies. */}
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-600" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onFocus={() => { if (results.length > 0) setIsOpen(true) }}
          placeholder="Buscar folio, pasajero, cliente, unidad…"
          autoComplete="off"
          role="combobox"
          aria-expanded={isOpen}
          aria-autocomplete="list"
          aria-controls="global-search-results"
          className="w-full rounded-xl border border-line-control bg-white py-2 pl-9 pr-16 text-sm text-divoc-ink placeholder-content-secondary transition focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
        />
        <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1">
          {loading && <Loader2 className="h-3.5 w-3.5 animate-spin text-content-accent" />}
          {!loading && query && (
            <button onClick={clear} className="rounded-lg p-1 text-slate-500 transition hover:text-divoc-ink" aria-label="Limpiar búsqueda">
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          {!loading && !query && (
            <kbd className="hidden rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-ops-caption font-medium text-content-secondary sm:inline-block">
              {isMac ? '⌘K' : 'Ctrl K'}
            </kbd>
          )}
        </div>
      </div>

      {isOpen && (
        <div
          id="global-search-results"
          role="listbox"
          className="absolute z-50 mt-1.5 max-h-96 w-full overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-lux"
        >
          {error ? (
            <p className="px-4 py-6 text-center text-sm text-red-500">{error}</p>
          ) : results.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-content-secondary">Sin resultados para “{query}”</p>
          ) : (
            TYPE_ORDER.map(type => {
              const items = results.filter(r => r.type === type)
              if (items.length === 0) return null
              const Icon = TYPE_ICONS[type]
              return (
                <div key={type} className="py-1.5">
                  <p className="px-4 py-1 text-ops-caption font-semibold uppercase tracking-wide text-content-secondary">
                    {TYPE_LABELS[type]}
                  </p>
                  {items.map(item => {
                    flatIndex += 1
                    const idx = flatIndex
                    return (
                      <button
                        key={`${item.type}-${item.id}`}
                        type="button"
                        role="option"
                        aria-selected={idx === activeIndex}
                        onMouseDown={() => select(item)}
                        onMouseEnter={() => setActiveIndex(idx)}
                        className={`flex w-full items-center gap-3 px-4 py-2 text-left text-sm transition ${
                          idx === activeIndex ? 'bg-divoc-gold/10' : 'hover:bg-slate-50'
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0 text-divoc-gold/70" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium text-divoc-ink">{highlight(item.title, query)}</span>
                          {item.subtitle && (
                            <span className="block truncate text-xs text-content-secondary">{item.subtitle}</span>
                          )}
                        </span>
                      </button>
                    )
                  })}
                </div>
              )
            })
          )}
        </div>
      )}
    </div>
  )
}
