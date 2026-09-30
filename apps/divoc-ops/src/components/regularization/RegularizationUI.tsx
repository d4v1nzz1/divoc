import { useEffect, useId, useRef, useState, type InputHTMLAttributes, type ReactNode } from 'react'
import { AlertCircle, Check, ChevronDown, Loader2, Search, type LucideIcon } from 'lucide-react'
import { api } from '@/lib/api'

export const control = 'block min-h-11 w-full min-w-0 rounded-lg border border-line-control bg-surface px-3 py-2.5 text-ops-body text-content placeholder:text-content-secondary focus:border-focus focus:outline-none focus:ring-2 focus:ring-focus/20 disabled:bg-surface-raised disabled:text-content-secondary'
export const secondaryAction = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-line-control bg-surface px-4 py-2.5 text-ops-control text-content transition-colors hover:bg-surface-raised disabled:cursor-not-allowed disabled:opacity-50'
export const primaryAction = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-divoc-navy bg-divoc-navy px-5 py-2.5 text-ops-control text-white transition-colors hover:bg-divoc-navy-2 disabled:cursor-not-allowed disabled:opacity-50'
export const quietAction = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-3 py-2 text-ops-control text-content-secondary-on-tint hover:bg-surface-raised disabled:opacity-50'
export const money = (v: string | number | null) => v == null ? '—' : Number(v).toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })

export function Section({ title, description, icon: Icon, children, id }: { title: string; description?: string; icon: LucideIcon; children: ReactNode; id?: string }) {
  const heading = useId()
  return <section id={id} aria-labelledby={heading} className="min-w-0 scroll-mt-28 rounded-xl border border-line bg-surface shadow-sm">
    <header className="flex items-start gap-3 border-b border-line px-4 py-4 sm:px-6">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface-brand text-content-accent"><Icon className="h-5 w-5" aria-hidden="true" /></span>
      <div><h2 id={heading} className="text-ops-panel text-content">{title}</h2>{description && <p className="mt-1 text-ops-caption text-content-secondary">{description}</p>}</div>
    </header><div className="space-y-5 p-4 sm:p-6">{children}</div>
  </section>
}

export function Field({ label, hint, value, onChange, type = 'text', ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> & { label: string; hint?: string; value: string | number; onChange: (v: string) => void }) {
  const id = useId()
  return <div className="min-w-0"><label htmlFor={id} className="mb-1.5 block text-ops-control">{label}</label>
    <input id={id} required className={control} type={type} value={value} step={type === 'number' ? '0.01' : undefined} min={type === 'number' ? 0 : undefined} aria-describedby={hint ? `${id}-hint` : undefined} {...props} onChange={e => onChange(e.target.value)} />
    {hint && <p id={`${id}-hint`} className="mt-1.5 text-ops-caption text-content-secondary">{hint}</p>}
  </div>
}

export function Notice({ children, danger = false }: { children: ReactNode; danger?: boolean }) {
  return <div role={danger ? 'alert' : undefined} className={`flex items-start gap-3 rounded-xl border p-4 text-ops-body ${danger ? 'border-status-danger/30 bg-status-danger-bg text-status-danger' : 'border-line bg-surface-raised text-content-secondary-on-tint'}`}>
    <AlertCircle aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0" /><div className="min-w-0 break-words">{children}</div>
  </div>
}

export function Metric({ label, value, emphasized = false }: { label: string; value: string; emphasized?: boolean }) {
  return <div className={`min-w-0 rounded-xl border p-4 ${emphasized ? 'border-divoc-navy bg-divoc-navy text-white' : 'border-line bg-surface'}`}>
    <p className={`text-ops-label ${emphasized ? 'text-divoc-gold' : 'text-content-secondary'}`}>{label}</p><p className="mt-2 break-words text-ops-section tabular-nums">{value}</p>
  </div>
}

export function LoadingCards() {
  return <div role="status" aria-label="Cargando información" className="space-y-5"><span className="sr-only">Cargando información…</span>{[1, 2, 3].map(i => <div key={i} aria-hidden="true" className="space-y-4 rounded-xl border border-line bg-surface p-6 motion-safe:animate-pulse"><div className="h-5 w-1/3 rounded bg-slate-200" /><div className="h-11 rounded bg-surface-raised" /><div className="h-11 rounded bg-surface-raised" /></div>)}</div>
}

const loaders = {
  clients: async (search: string) => (await api.clients.list({ search, limit: 30 })).data.map(x => ({ id: x.id, name: x.name })),
  drivers: async (search: string) => (await api.drivers.list({ search, limit: 30 })).data.map(x => ({ id: x.id, name: x.name })),
  vehicles: async (search: string) => (await api.vehicles.list({ search, limit: 30 })).data.map(x => ({ id: x.id, name: `${x.plate} · ${x.brand} ${x.model}` })),
  passengers: async (search: string) => (await api.passengers.list({ search, limit: 30 })).data.map(x => ({ id: x.id, name: x.name })),
}

/** Editable combobox: typed text searches; only a catalog option commits an ID. */
export function CatalogChoice({ label, kind, value, name, optional = false, onChange }: { label: string; kind: keyof typeof loaders; value: string; name?: string; optional?: boolean; onChange: (id: string, name: string) => void }) {
  const id = useId(), input = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState(''), [open, setOpen] = useState(false), [active, setActive] = useState(-1)
  const [rows, setRows] = useState<Array<{ id: string; name: string }>>([]), [error, setError] = useState(''), [loading, setLoading] = useState(false)
  const [selected, setSelected] = useState({ id: value, name: name || '' })
  const display = value ? (selected.id === value && selected.name ? selected.name : name || rows.find(r => r.id === value)?.name || 'Selección guardada') : ''
  useEffect(() => { input.current?.setCustomValidity(!optional && !value ? `Seleccione ${label.toLowerCase()} del catálogo.` : '') }, [value, optional, label, query])
  useEffect(() => { if (open && active >= 0) document.getElementById(`${id}-option-${active}`)?.scrollIntoView({ block: 'nearest' }) }, [id, open, active])
  useEffect(() => {
    if (!open) return
    let alive = true
    setLoading(true); setError(''); setRows([]); setActive(-1)
    const timer = setTimeout(() => { loaders[kind](query).then(v => { if (alive) setRows(v) }).catch(() => { if (alive) setError('No se pudo cargar el catálogo. Cierre y vuelva a abrir para reintentar.') }).finally(() => { if (alive) setLoading(false) }) }, 250)
    return () => { alive = false; clearTimeout(timer) }
  }, [query, kind, open])
  const choose = (row: { id: string; name: string }) => { setSelected(row); onChange(row.id, row.name); setOpen(false); setQuery('') }
  return <div className="relative min-w-0" onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) { setOpen(false); setQuery('') } }}>
    <label htmlFor={id} className="mb-1.5 block text-ops-control">{label}</label>
    <div className="relative"><Search aria-hidden="true" className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-content-secondary" />
      <input ref={input} id={id} role="combobox" aria-expanded={open} aria-controls={`${id}-list`} aria-autocomplete="list" aria-activedescendant={open && active >= 0 && rows[active] ? `${id}-option-${active}` : undefined} autoComplete="off" required={!optional} className={`${control} pl-9 pr-9`} placeholder={`Buscar ${kind === 'passengers' ? 'en catálogo (opcional)' : label.toLowerCase()}`} value={open ? query : display}
        onFocus={() => { setOpen(true); setQuery('') }} onClick={() => { if (!open) { setOpen(true); setQuery('') } }} onChange={e => { setQuery(e.target.value); setOpen(true) }}
        onKeyDown={e => {
          if (e.key === 'Escape') { e.preventDefault(); setOpen(false); setQuery('') }
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setOpen(true); setActive(i => Math.max(0, Math.min(rows.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))) }
          if (e.key === 'Enter' && open) { e.preventDefault(); if (rows[active]) choose(rows[active]!) }
        }} />
      <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 top-3.5 h-4 w-4 text-content-secondary" />
    </div>
    {open && <div className="absolute z-30 mt-1 w-full overflow-hidden rounded-lg border border-line-control bg-surface shadow-lg">
      {(loading || error || rows.length === 0) && <p role="status" className="flex gap-2 p-3 text-ops-caption text-content-secondary">{loading && <Loader2 className="h-4 w-4 animate-spin" />}{loading ? 'Buscando…' : error || 'Sin coincidencias. Pruebe con otro nombre.'}</p>}
      <ul id={`${id}-list`} role="listbox" aria-label={label} className="max-h-56 overflow-y-auto">
        {rows.map((row, i) => <li key={row.id} id={`${id}-option-${i}`} role="option" aria-selected={row.id === value} onMouseDown={e => e.preventDefault()} onClick={() => choose(row)} className={`flex min-h-11 cursor-pointer items-center justify-between gap-2 px-3 py-2 text-ops-body hover:bg-surface-brand ${i === active ? 'bg-surface-brand' : ''}`}><span>{row.name}</span>{row.id === value && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}</li>)}
      </ul>
    </div>}
    {optional && value && <button type="button" className="mt-1 min-h-8 text-ops-caption underline" onClick={() => choose({ id: '', name: '' })}>Desvincular del catálogo</button>}
  </div>
}
