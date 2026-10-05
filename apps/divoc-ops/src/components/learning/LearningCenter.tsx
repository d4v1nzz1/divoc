import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, BookOpen, Download, ExternalLink, Search } from 'lucide-react'
import Modal from '@/components/ui/Modal'
import { useAuth } from '@/contexts/AuthContext'
import { LEARNING_MANUALS, normalizeManualSearch, type LearningManual } from './manuals'

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])'

export default function LearningCenter({ onClose }: { onClose: () => void }) {
  const { user } = useAuth()
  const isAdmin = user?.role === 'admin'
  const [query, setQuery] = useState('')
  const [manual, setManual] = useState<LearningManual | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)
  const [documentHtml, setDocumentHtml] = useState<string | null>(null)
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const backRef = useRef<HTMLButtonElement>(null)
  const downloadRef = useRef<HTMLAnchorElement>(null)
  const cleanupFrame = useRef<(() => void) | null>(null)
  const needle = normalizeManualSearch(query)
  const matches = LEARNING_MANUALS.filter(item => (!item.adminOnly || isAdmin) && normalizeManualSearch(
    [item.title, item.description, item.category, ...item.keywords].join(' '),
  ).includes(needle))

  useEffect(() => {
    if (manual) backRef.current?.focus()
    return () => { cleanupFrame.current?.(); cleanupFrame.current = null }
  }, [manual, attempt])

  useEffect(() => {
    if (!manual) return
    if (manual.adminOnly && !isAdmin) { setManual(null); return }
    const controller = new AbortController()
    let objectUrl: string | null = null
    setDocumentHtml(null)
    setDownloadUrl(null)
    const timeout = window.setTimeout(() => {
      controller.abort()
      setStatus('error')
    }, 30_000)
    // Production denies framing served pages. Fetch the reviewed static asset
    // into an isolated document without weakening those server protections.
    const token = manual.adminOnly ? localStorage.getItem('divoc_token') : null
    void fetch(manual.href, {
      signal: controller.signal,
      credentials: 'include',
      cache: manual.adminOnly ? 'no-store' : 'default',
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    }).then(async response => {
      if (!response.ok || !response.headers.get('content-type')?.includes('text/html')) {
        throw new Error('Manual unavailable')
      }
      const html = await response.text()
      // Fragment links must stay in srcDoc instead of resolving against OPS.
      if (!controller.signal.aborted) {
        if (new DOMParser().parseFromString(html, 'text/html').title !== manual.documentTitle) throw new Error('Invalid manual')
        if (manual.adminOnly) {
          objectUrl = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }))
          setDownloadUrl(objectUrl)
        }
        setDocumentHtml(html.replace(/<head>/i, '<head><base href="about:srcdoc">'))
      }
    }).catch(() => {
      if (!controller.signal.aborted) setStatus('error')
    }).finally(() => window.clearTimeout(timeout))
    return () => {
      controller.abort(); window.clearTimeout(timeout)
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [manual, attempt, isAdmin, user?.id])

  function openManual(item: LearningManual) {
    setDocumentHtml(null)
    setDownloadUrl(null)
    setStatus('loading')
    setManual(item)
  }

  function onFrameLoad(frame: HTMLIFrameElement) {
    cleanupFrame.current?.()
    const doc = frame.contentDocument
    // SPA fallback pages can return HTTP 200 for a missing static file.
    if (!doc || !manual || doc.title !== manual.documentTitle) {
      setStatus('error')
      return
    }
    setStatus('ready')
    function onKey(event: KeyboardEvent) {
      // The manual's native image dialog owns its own Escape/Tab handling.
      if (doc!.querySelector('dialog[open]')) return
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      } else if (event.key === 'Tab') {
        const elements = [...doc!.querySelectorAll<HTMLElement>(FOCUSABLE)]
          .filter(element => element.getClientRects().length > 0 && !element.closest('[inert]'))
        const first = elements[0], last = elements[elements.length - 1]
        if (event.shiftKey && (doc!.activeElement === first || doc!.activeElement === doc!.body)) {
          event.preventDefault()
          downloadRef.current?.focus()
        } else if (!event.shiftKey && doc!.activeElement === last) {
          event.preventDefault()
          frame.closest('[role="dialog"]')?.querySelector<HTMLButtonElement>('button[aria-label="Cerrar"]')?.focus()
        }
      }
    }
    doc.addEventListener('keydown', onKey)
    cleanupFrame.current = () => doc.removeEventListener('keydown', onKey)
  }

  return (
    <Modal title="Centro de Aprendizaje" onClose={onClose} size={manual ? 'full' : 'xl'}>
      {manual ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button ref={backRef} type="button" onClick={() => {
              setManual(null)
              requestAnimationFrame(() => searchRef.current?.focus())
            }} className="inline-flex items-center gap-2 rounded-lg py-2 text-sm font-semibold text-divoc-navy hover:underline">
              <ArrowLeft aria-hidden="true" className="h-4 w-4" /> Biblioteca
            </button>
            {(!manual.adminOnly || (isAdmin && status === 'ready' && downloadUrl)) && <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
              <a href={manual.adminOnly ? downloadUrl! : manual.href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded text-divoc-navy hover:underline">
                <ExternalLink aria-hidden="true" className="h-4 w-4" /> Abrir en otra pestaña
              </a>
              <a ref={downloadRef} href={manual.adminOnly ? downloadUrl! : manual.href} download={`${manual.documentTitle}.html`} className="inline-flex items-center gap-1 rounded text-divoc-navy hover:underline">
                <Download aria-hidden="true" className="h-4 w-4" /> Descargar HTML
              </a>
            </div>}
          </div>
          <h3 className="text-lg font-bold text-divoc-navy">{manual.title}</h3>
          {status === 'loading' && <p role="status" className="text-sm text-slate-500">Cargando manual…</p>}
          {status === 'error' ? (
            <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-slate-700">
              <p>{manual.adminOnly ? 'No pudimos abrir el manual. Verifica que tu sesión ADMIN siga activa e intenta de nuevo.' : 'No pudimos abrir el manual. Puedes intentar de nuevo o usar el enlace para abrirlo en otra pestaña.'}</p>
              <button type="button" onClick={() => { setDocumentHtml(null); setStatus('loading'); setAttempt(value => value + 1) }} className="mt-3 rounded-lg bg-divoc-navy px-4 py-2 font-semibold text-white">Intentar de nuevo</button>
            </div>
          ) : documentHtml !== null ? (
            <iframe
              key={`${manual.id}-${attempt}`}
              title={`Manual: ${manual.title}`}
              srcDoc={documentHtml}
              tabIndex={0}
              onLoad={event => onFrameLoad(event.currentTarget)}
              onError={() => setStatus('error')}
              className="h-[57vh] w-full rounded-xl border border-slate-200 bg-slate-50 sm:h-[63vh]"
            />
          ) : null}
        </div>
      ) : (
        <div className="space-y-5">
          <div className="rounded-xl bg-divoc-navy p-5 text-white">
            <p className="text-lg font-semibold">Tu guía para operar DIVOC</p>
            <p className="mt-2 text-sm leading-relaxed text-slate-200">Consulta los pasos, revisa ejemplos y vuelve a tu operación cuando lo necesites.</p>
          </div>
          <div>
            <label htmlFor="learning-search" className="mb-2 block text-sm font-semibold text-divoc-navy">Buscar un manual o tema</label>
            <div className="relative">
              <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <input ref={searchRef} id="learning-search" type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Ej. anticipos, facturas, cobranza…" className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-divoc-gold focus:outline-none focus:ring-2 focus:ring-divoc-gold/30" />
            </div>
          </div>
          <p role="status" className="text-sm text-slate-500">{matches.length} {matches.length === 1 ? 'manual disponible' : 'manuales disponibles'}</p>
          {matches.length ? (
            <div className="grid gap-4 sm:grid-cols-2">
              {matches.map(item => (
                <article key={item.id} className="flex flex-col rounded-xl border border-slate-200 p-5">
                  <BookOpen aria-hidden="true" className="mb-3 h-6 w-6 text-divoc-gold" />
                  <p className="text-xs font-semibold text-slate-500">{item.category}</p>
                  <h3 className="mt-1 text-lg font-bold text-divoc-navy">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.description}</p>
                  <p className="mb-4 mt-3 text-xs leading-relaxed text-slate-500">{item.contents}<br />Edición: {item.edition}</p>
                  <button type="button" onClick={() => openManual(item)} aria-label={`Leer manual: ${item.title}`} className="mt-auto inline-flex items-center justify-center gap-2 rounded-lg bg-divoc-navy px-4 py-2.5 text-sm font-semibold text-white hover:opacity-90">
                    Leer manual <ArrowRight aria-hidden="true" className="h-4 w-4" />
                  </button>
                </article>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-300 p-5 text-sm text-slate-600">
              <p>No encontramos manuales con ese término.</p>
              <button type="button" onClick={() => { setQuery(''); searchRef.current?.focus() }} className="mt-2 font-semibold text-divoc-navy hover:underline">Ver todos los manuales</button>
            </div>
          )}
          <p className="border-t border-slate-100 pt-4 text-xs leading-relaxed text-slate-500">Esta biblioteca crecerá con nuevas guías de operación. Los manuales explican los procesos; las acciones disponibles en DIVOC dependen de tus permisos.</p>
        </div>
      )}
    </Modal>
  )
}
