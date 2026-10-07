import { useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { brand, neutral } from '../../../../../packages/ui-tokens/src/primitives'
import { lightStatus } from '../../../../../packages/ui-tokens/src/semantic'
import theme from './manual-divoc.css?raw'

const tokens = Object.entries({ brand, neutral, lightStatus }).flatMap(([group, values]) => Object.entries(values).map(([key, value]) => `--${group}-${key}:${value};`)).join('')
const readerStyle = `
:host{display:block;min-width:0;${tokens}}
.manual-document{background:var(--neutral-raised)}
.hero{padding:24px;border-radius:12px}.hero h1{font-size:24px}.hero .tools,.skip{display:none}
.layout{max-width:none;padding:0;margin:24px 0;grid-template-columns:220px minmax(0,1fr);gap:20px}
.sidebar{top:96px;max-height:calc(100vh - 120px)}
.sidebar .tip{display:none}.chapter,.intro{padding:24px}.chapter,.intro,.journey{scroll-margin-top:100px}
.zoom{overflow-x:auto}.zoom[aria-pressed="true"] img{width:auto;max-width:none;max-height:none;object-fit:initial}
.zoom[aria-pressed="true"] .zoom-hint{position:sticky;display:block;bottom:0;right:auto;text-align:center}
@media(max-width:1100px){.layout{grid-template-columns:1fr}.sidebar{position:static;max-height:none}.sidebar nav{grid-template-columns:1fr 1fr}}
@media(max-width:600px){.hero,.chapter,.intro{padding:20px 16px}.sidebar nav{grid-template-columns:1fr}.hero h1{font-size:20px;line-height:28px}.chapter-heading{align-items:flex-start}.journey-route{flex-wrap:wrap}.journey-route>span{min-width:58px}}
@media print{.manual-document{background:white}.hero{padding:5mm 0}.layout{display:block;margin:0}.sidebar,.back,.zoom-hint{display:none!important}.chapter,.intro{padding:4mm 0}.zoom[aria-pressed="true"] img{width:100%;max-width:100%;max-height:110mm;object-fit:contain}.zoom{overflow:visible}}
`

// Only reviewed, allowlisted manual documents enter this renderer. Shadow DOM
// isolates document styles without an iframe, second scroll area or executable scripts.
export default function ManualDocument({ html }: { html: string }) {
  const host = useRef<HTMLDivElement>(null)
  const { hash, state } = useLocation()
  const navigate = useNavigate()
  useEffect(() => {
    const node = host.current!
    const root = node.shadowRoot || node.attachShadow({ mode: 'open' })
    const parsed = new DOMParser().parseFromString(html, 'text/html')
    const originalStyles = [...parsed.querySelectorAll('style')].map(style => style.textContent).join('\n')
    parsed.querySelectorAll('script,style,dialog,iframe,object,embed,base,.hero .tools').forEach(el => el.remove())
    parsed.querySelectorAll('*').forEach(el => [...el.attributes].forEach(attr => {
      if (/^on/i.test(attr.name) || /^(javascript|vbscript):/i.test(attr.value.trim())) el.removeAttribute(attr.name)
    }))
    const style = document.createElement('style')
    style.textContent = (originalStyles + '\n' + theme).replace(/:root/g, ':host').replace(/\bhtml\b/g, ':host').replace(/\bbody\b/g, '.manual-document') + readerStyle
    const content = document.createElement('div')
    content.className = 'manual-document'
    content.append(...parsed.body.childNodes)
    root.replaceChildren(style, content)
    root.querySelectorAll<HTMLImageElement>('.zoom img').forEach(img => {
      // Reserve screenshot space before lazy decoding, including older manuals.
      if (!img.hasAttribute('width') && img.src.startsWith('data:image/png;base64,')) {
        const header = atob(img.src.split(',')[1].slice(0, 44))
        const data = new DataView(Uint8Array.from(header, ch => ch.charCodeAt(0)).buffer)
        img.width = data.getUint32(16); img.height = data.getUint32(20)
      }
    })
    root.querySelectorAll<HTMLButtonElement>('.zoom').forEach(button => { button.setAttribute('aria-pressed', 'false') })
    const details = root.querySelector<HTMLDetailsElement>('.sidebar details')
    if (details && window.matchMedia('(max-width:1100px)').matches) details.open = false
    function onClick(event: Event) {
      const target = event.target as Element
      const link = target.closest<HTMLAnchorElement>('a[href^="#"]')
      if (link) {
        event.preventDefault()
        navigate({ hash: link.hash }, { state })
        const section = root.getElementById(decodeURIComponent(link.hash.slice(1)))
        section?.scrollIntoView({ block: 'start' })
        section?.setAttribute('tabindex', '-1'); section?.focus({ preventScroll: true })
      }
      const zoom = target.closest<HTMLButtonElement>('.zoom')
      if (zoom) {
        const expanded = zoom.getAttribute('aria-pressed') !== 'true'
        zoom.setAttribute('aria-pressed', String(expanded))
        const hint = zoom.querySelector('.zoom-hint')
        if (hint) hint.textContent = expanded ? 'Reducir captura · Desliza para ver los detalles' : 'Ampliar captura ↗'
        zoom.setAttribute('aria-label', `${expanded ? 'Reducir' : 'Ampliar'} captura: ${zoom.querySelector('img')?.alt || ''}`)
      }
    }
    root.addEventListener('click', onClick)
    const observer = new IntersectionObserver(entries => {
      const current = entries.filter(entry => entry.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0]
      if (current) root.querySelectorAll<HTMLAnchorElement>('.sidebar nav a').forEach(link => {
        const active = link.hash === `#${current.target.id}`
        link.classList.toggle('active', active)
        if (active) link.setAttribute('aria-current', 'location'); else link.removeAttribute('aria-current')
      })
    }, { root: document.getElementById('ops-content'), rootMargin: '-90px 0px -55% 0px', threshold: 0 })
    root.querySelectorAll('section[id]').forEach(el => observer.observe(el))
    return () => { observer.disconnect(); root.removeEventListener('click', onClick); root.replaceChildren() }
  }, [html, navigate, state])
  useEffect(() => {
    if (!hash) return
    const frame = requestAnimationFrame(() => {
      try { host.current?.shadowRoot?.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView({ block: 'start' }) } catch { /* Invalid fragment: keep the manual readable. */ }
    })
    return () => cancelAnimationFrame(frame)
  }, [hash, html])
  return <div ref={host} data-testid="manual-document" />
}
