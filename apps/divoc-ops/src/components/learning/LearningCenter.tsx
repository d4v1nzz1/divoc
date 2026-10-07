import { useEffect, useLayoutEffect, useRef } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { ArrowRight, BookOpen, Search, Layers, Users, Car, Wallet, CalendarCheck, ShieldCheck } from 'lucide-react'
import TopBar from '@/components/layout/TopBar'
import { useAuth } from '@/contexts/AuthContext'
import { LEARNING_MANUALS, normalizeManualSearch, type LearningManual } from './manuals'
import './learning.css'

export const LEARNING_PATH = '/centro-de-aprendizaje'
export function manualCategory(item: LearningManual) {
  if (item.adminOnly) return 'Administración'
  if (item.id === 'flujo-del-dinero') return 'Finanzas'
  if (['solicitudes-cotizaciones-y-reservaciones', 'clientes-pasajeros-y-autoservicio'].includes(item.id)) return 'Atención y reservaciones'
  if (item.id === 'flotilla-y-patrimonio') return 'Flotilla'
  if (item.id === 'trabajo-del-conductor') return 'Conductores'
  return 'Operación'
}
const icons = { Administración: ShieldCheck, Finanzas: Wallet, 'Atención y reservaciones': CalendarCheck, Flotilla: Car, Conductores: Users, Operación: Layers }
const positions = new Map<string, number>()

export default function LearningCenter() {
  const { user } = useAuth()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const searchRef = useRef<HTMLInputElement>(null)
  const query = params.get('q') || ''
  const category = params.get('categoria') || ''
  const available = LEARNING_MANUALS.filter(item => !item.adminOnly || user?.role === 'admin')
  const categories = [...new Set(available.map(manualCategory))]
  const words = normalizeManualSearch(query).split(/\s+/).filter(Boolean)
  const matches = available.filter(item => (!category || manualCategory(item) === category) && words.every(word => normalizeManualSearch([item.title, item.description, item.category, ...item.keywords].join(' ')).includes(word)))
  const scrollKey = `${user?.id}:${location.search}`
  useLayoutEffect(() => {
    const scroller = document.getElementById('ops-content')
    if (!scroller) return
    scroller.scrollTop = positions.get(scrollKey) || 0
    const remember = () => positions.set(scrollKey, scroller.scrollTop)
    scroller.addEventListener('scroll', remember, { passive: true })
    return () => scroller.removeEventListener('scroll', remember)
  }, [scrollKey])
  useEffect(() => { document.title = 'Centro de Aprendizaje · DIVOC' }, [])
  function filter(key: string, value: string) {
    setParams(current => { const next = new URLSearchParams(current); value ? next.set(key, value) : next.delete(key); return next }, { replace: true })
  }
  return <div className="learning-page">
    <TopBar title="Centro de Aprendizaje" subtitle="Guías y recursos para tu operación" />
    <div className="learning-content">
      <section className="learning-hero">
        <BookOpen aria-hidden="true" size={36} />
        <div><p className="learning-eyebrow">APRENDE · CONSULTA · APLICA</p><h2>Tu guía para operar DIVOC</h2><p>Encuentra el proceso que necesitas, revisa sus pasos y vuelve a tu operación con claridad.</p></div>
      </section>
      <section aria-label="Buscar y filtrar manuales" className="learning-filters">
        <div><label htmlFor="learning-search">Buscar un manual o tema</label><div className="learning-search"><Search size={18} aria-hidden="true" /><input ref={searchRef} id="learning-search" type="search" value={query} onChange={e => filter('q', e.target.value)} placeholder="Ej. anticipos, facturas, reservaciones…" /></div></div>
        <div><label htmlFor="learning-category">Categoría</label><select id="learning-category" value={category} onChange={e => filter('categoria', e.target.value)}><option value="">Todas las categorías</option>{categories.map(value => <option key={value}>{value}</option>)}</select></div>
      </section>
      <div className="learning-results"><p role="status">{matches.length} {matches.length === 1 ? 'manual disponible' : 'manuales disponibles'}</p>{(query || category) && <button className="learning-text-button" onClick={() => { setParams({}, { replace: true }); searchRef.current?.focus() }}>Limpiar filtros</button>}</div>
      {matches.length ? <div className="learning-grid">{matches.map(item => {
        const group = manualCategory(item), Icon = icons[group]
        return <article key={item.id} className="learning-card">
          <div className="learning-card-label"><span className="learning-icon"><Icon size={24} aria-hidden="true" /></span>{item.adminOnly && <span className="learning-badge">Solo administración</span>}</div>
          <p className="learning-category">{group}</p><h2>{item.title}</h2><p className="learning-description">{item.description}</p>
          <p className="learning-meta">{item.contents}<br />Edición: {item.edition}</p>
          <Link className="learning-button" to={`${LEARNING_PATH}/${item.id}`} state={{ catalogueSearch: location.search }} aria-label={`Leer manual: ${item.title}`}>Leer manual <ArrowRight size={16} aria-hidden="true" /></Link>
        </article>
      })}</div> : <section className="learning-empty"><Search size={32} aria-hidden="true" /><h2>No encontramos manuales</h2><p>Prueba con otro tema o elimina los filtros para consultar la biblioteca.</p><button className="learning-button" onClick={() => { setParams({}, { replace: true }); searchRef.current?.focus() }}>Ver todos los manuales</button></section>}
      <p className="learning-footnote">Las guías explican los procesos. Las acciones disponibles en DIVOC dependen de los permisos de tu cuenta.</p>
    </div>
  </div>
}
