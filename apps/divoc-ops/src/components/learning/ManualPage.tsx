import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { ArrowLeft, Download, Printer, BookOpen } from 'lucide-react'
import TopBar from '@/components/layout/TopBar'
import { useAuth } from '@/contexts/AuthContext'
import { LEARNING_MANUALS } from './manuals'
import { LEARNING_PATH } from './LearningCenter'
import ManualDocument from './ManualDocument'

export default function ManualPage() {
  const { slug } = useParams()
  const { user } = useAuth()
  const location = useLocation()
  const manual = LEARNING_MANUALS.find(item => item.id === slug)
  const allowed = Boolean(manual && (!manual.adminOnly || user?.role === 'admin'))
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{ key: string; html: string; url: string } | null>(null)
  const [error, setError] = useState('')
  const [printing, setPrinting] = useState(false)
  const key = `${user?.id}:${user?.role}:${slug}:${attempt}`
  const ready = result?.key === key ? result : null
  const back = LEARNING_PATH + (typeof location.state?.catalogueSearch === 'string' ? location.state.catalogueSearch : '')
  useEffect(() => {
    document.title = `${allowed ? manual?.title : 'Manual no disponible'} · DIVOC`
    document.getElementById('ops-content')?.scrollTo(0, 0)
  }, [slug, allowed, manual?.title])
  useEffect(() => {
    setError(''); setResult(null)
    if (!manual || !allowed) return
    const controller = new AbortController()
    let url: string | undefined
    const timeout = window.setTimeout(() => { controller.abort(); setError('La carga tardó más de lo esperado. Intenta de nuevo.') }, 30000)
    const token = manual.adminOnly ? localStorage.getItem('divoc_token') : null
    void fetch(manual.href, { signal: controller.signal, credentials: 'include', cache: manual.adminOnly ? 'no-store' : 'default', headers: token ? { Authorization: `Bearer ${token}` } : undefined }).then(async response => {
      if (!response.ok || !response.headers.get('content-type')?.includes('text/html')) throw new Error('unavailable')
      const html = await response.text()
      if (new DOMParser().parseFromString(html, 'text/html').title !== manual.documentTitle) throw new Error('invalid')
      if (controller.signal.aborted) return
      url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }))
      setResult({ key, html, url })
    }).catch(() => { if (!controller.signal.aborted) setError('No pudimos cargar el manual. Revisa tu conexión y que tu sesión siga activa.') }).finally(() => clearTimeout(timeout))
    return () => { controller.abort(); clearTimeout(timeout); if (url) URL.revokeObjectURL(url) }
  }, [manual, allowed, key])
  async function print() {
    setPrinting(true)
    const root = document.querySelector('[data-testid="manual-document"]')?.shadowRoot
    await Promise.all([...root?.querySelectorAll<HTMLImageElement>('img') || []].map(async img => { img.loading = 'eager'; await img.decode().catch(() => undefined) }))
    document.body.classList.add('printing-learning')
    try { window.print() } finally { document.body.classList.remove('printing-learning'); setPrinting(false) }
  }
  return <div className="learning-page learning-reader">
    <TopBar title="Centro de Aprendizaje" subtitle="Manual de consulta" />
    <div className="learning-content">
      <nav className="learning-breadcrumb" aria-label="Ruta de navegación"><Link to={back}>Centro de Aprendizaje</Link><span aria-hidden="true">/</span><span aria-current="page">{allowed ? manual?.title : 'Manual no disponible'}</span></nav>
      <div className="learning-reader-tools"><Link className="learning-text-button" to={back}><ArrowLeft size={16} aria-hidden="true" /> Volver a los manuales</Link>{ready && allowed && <div><a className="learning-button secondary" href={ready.url} download={`${manual!.id}.html`}><Download size={16} aria-hidden="true" /> Descargar HTML</a><button className="learning-button" onClick={() => void print()} disabled={printing}><Printer size={16} aria-hidden="true" /> {printing ? 'Preparando…' : 'Imprimir / PDF'}</button></div>}</div>
      {!allowed ? <section className="learning-empty"><BookOpen size={32} aria-hidden="true" /><h2>Manual no disponible</h2><p>Este manual no existe o no está disponible para tu rol.</p><Link className="learning-button" to={LEARNING_PATH}>Consultar la biblioteca</Link></section> : error ? <section role="alert" className="learning-empty"><h2>No se pudo abrir el manual</h2><p>{error}</p><button className="learning-button" onClick={() => setAttempt(value => value + 1)}>Intentar de nuevo</button></section> : ready ? <ManualDocument html={ready.html} /> : <p role="status" className="learning-loading">Cargando manual…</p>}
    </div>
  </div>
}
