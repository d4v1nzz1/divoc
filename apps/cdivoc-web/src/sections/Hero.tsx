import { useState, useEffect, useRef } from 'react'
import { ChevronDown, Pause, Play } from 'lucide-react'
import { useI18n } from '@/i18n'

const SLIDES = [
  {
    tag: 'Chofer Personal',
    title: 'Contrate a su nuevo',
    highlight: 'Chofer Personal',
    body: 'Conductores certificados en inglés y español, altamente capacitados a su disposición.',
  },
  {
    tag: 'Valores DIVOC',
    title: 'Seguridad, puntualidad',
    highlight: 'y confianza',
    body: 'Los valores que nos distinguen en cada servicio que brindamos a nuestros clientes.',
  },
  {
    tag: 'Nuestra promesa',
    title: 'Garantizamos la',
    highlight: 'Satisfacción Total',
    body: 'Su experiencia de viaje es nuestra prioridad número uno, sin excepciones.',
  },
]

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'

/**
 * Focus indicator for this section. The hero is a flat `divoc-navy` band, so the
 * default navy outline of `index.css` would be invisible. Gold renders 7.74:1
 * against it, well over the 3:1 of SC 1.4.11.
 */
const FOCUS_ON_NAVY = 'focus-visible:outline-divoc-gold'

/**
 * Minimum white alpha that carries text on this band.
 *
 * The section used to be a three-stop gradient (`divoc-navy` → `divoc-navy-2` →
 * `divoc-navy-3`), which is why this constant once carried three measurements:
 * which stop sat under a given glyph moved with the viewport. The band is flat
 * `divoc-navy` now, so there is a single number to hold — `white/70` composites
 * to 8.97:1, and the gold carrying the highlight to 7.74:1.
 */
const TEXT_ON_NAVY = 'text-white/70'

export default function Hero() {
  const { t } = useI18n()
  const [current, setCurrent] = useState(0)
  const [visible, setVisible] = useState(true)
  const [paused, setPaused] = useState(false)
  const [reducedMotion, setReducedMotion] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(REDUCED_MOTION_QUERY).matches,
  )
  const fadeRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    const media = window.matchMedia(REDUCED_MOTION_QUERY)
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches)
    media.addEventListener('change', handler)
    return () => media.removeEventListener('change', handler)
  }, [])

  // WCAG 2.2.2: la rotación se detiene si el usuario la pausa o si su sistema
  // pide movimiento reducido. `current` es dependencia a propósito: reinicia el
  // ciclo cuando la diapositiva se elige a mano, para no descartar esa elección.
  useEffect(() => {
    if (paused || reducedMotion) return
    const interval = setInterval(() => {
      setVisible(false)
      fadeRef.current = setTimeout(() => {
        setCurrent(c => (c + 1) % SLIDES.length)
        setVisible(true)
      }, 300)
    }, 4800)
    return () => clearInterval(interval)
  }, [current, paused, reducedMotion])

  useEffect(() => {
    return () => { if (fadeRef.current) clearTimeout(fadeRef.current) }
  }, [])

  function goTo(i: number) {
    if (fadeRef.current) clearTimeout(fadeRef.current)
    setVisible(false)
    fadeRef.current = setTimeout(() => { setCurrent(i); setVisible(true) }, 300)
  }

  return (
    /*
     * 88vh rather than a full screen: the sand section below shows a sliver at
     * rest, so the page reads as a document that continues rather than a wall.
     */
    <section id="inicio" className="relative min-h-[88vh] flex flex-col justify-center bg-divoc-navy overflow-hidden">
      <div className="relative w-full max-w-cdivoc-page mx-auto px-6 lg:px-8 pt-cdivoc-hero pb-cdivoc-section">
        <div className="max-w-4xl">

          {/* Eyebrow */}
          <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-divoc-gold/10 rounded-cdivoc-badge mb-8">
            <span className="w-1.5 h-1.5 rounded-full bg-divoc-gold motion-safe:animate-pulse" />
            <span className="text-divoc-gold text-cdivoc-caption font-semibold uppercase">
              {t('Ciudad Juárez · Empresa 100% Juarense')}
            </span>
          </div>

          {/*
            * Headline. The three slides share a single grid cell, stacked on top
            * of one another, so this block is always as tall as the longest of
            * them and nothing below it moves when the rotation swaps a
            * three-line headline for a two-line one.
            *
            * Reserving a fixed height instead would mean a constant tied to the
            * display line-heights, and this page runs in six languages where the
            * longest headline is not the same one — nor is it reliably the same
            * number of lines, since the h1 sets `text-balance`.
            *
            * Nothing inside is focusable (the CTAs live outside), so hiding the
            * inactive slides needs `aria-hidden` and nothing more; there is no
            * tab trap to guard against.
            */}
          <div className="grid">
            {SLIDES.map((s, i) => (
              <div
                key={i}
                aria-hidden={i !== current || undefined}
                className={`col-start-1 row-start-1 transition-opacity duration-300 ${
                  i === current && visible ? 'opacity-100' : 'opacity-0 pointer-events-none'
                }`}
              >
                {/* Opaque gold, not `divoc-gold/70`: the translucent value composited
                    to 4.40:1 here, under AA for a 12px label. Opaque is 7.74:1. */}
                <p className="text-cdivoc-caption font-semibold uppercase text-divoc-gold mb-4">
                  {t(s.tag)}
                </p>
                <h1 className="text-cdivoc-display-xs sm:text-cdivoc-display-sm lg:text-cdivoc-display-md text-white text-balance">
                  {t(s.title)}{' '}
                  <span className="text-divoc-gold">{t(s.highlight)}</span>
                </h1>
                <p className={`mt-8 text-cdivoc-subheading ${TEXT_ON_NAVY} max-w-xl`}>{t(s.body)}</p>
              </div>
            ))}
          </div>

          {/* CTAs */}
          <div className="mt-10 flex flex-wrap gap-3">
            {/* Gold is a fill-only colour, so the label is `content` (7.93:1 on
                gold, 6.44:1 on the darker hover) — never white, which is 2.25:1. */}
            <a
              href="#reservar"
              className={`px-7 py-3.5 rounded-cdivoc-btn bg-divoc-gold text-content font-semibold text-cdivoc-body-sm hover:bg-divoc-gold-2 transition ${FOCUS_ON_NAVY}`}
            >
              {t('Reservar Servicio')}
            </a>
            <a
              href="#acerca"
              className={`px-7 py-3.5 rounded-cdivoc-btn border border-white/25 text-white font-medium text-cdivoc-body-sm hover:border-white/50 hover:bg-white/5 transition ${FOCUS_ON_NAVY}`}
            >
              {t('Conocer Más')}
            </a>
          </div>

          {/* Slide indicators */}
          <div className="mt-10 flex items-center gap-3">
            {SLIDES.map((_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => goTo(i)}
                className={`group flex items-center justify-center px-1 py-5 rounded-cdivoc-btn ${FOCUS_ON_NAVY}`}
                aria-label={`${i + 1} / ${SLIDES.length}`}
                aria-current={i === current ? 'true' : undefined}
              >
                <span
                  className={`block h-[2px] rounded-full transition-all duration-300 ${i === current ? 'w-10 bg-divoc-gold' : 'w-4 bg-white/50 group-hover:bg-white/80'}`}
                />
              </button>
            ))}
            {!reducedMotion && (
              <button
                type="button"
                onClick={() => setPaused(p => !p)}
                className={`ml-1 p-2.5 rounded-cdivoc-btn ${TEXT_ON_NAVY} hover:text-white hover:bg-white/10 transition ${FOCUS_ON_NAVY}`}
                aria-label={paused ? t('Reanudar la rotación de diapositivas') : t('Pausar la rotación de diapositivas')}
              >
                {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
              </button>
            )}
            <span className={`ml-1 text-cdivoc-caption ${TEXT_ON_NAVY} tabular-nums`}>{current + 1}/{SLIDES.length}</span>
          </div>
        </div>
      </div>

      {/* Scroll indicator */}
      <div className="absolute bottom-8 inset-x-0 flex justify-center">
        <a href="#acerca" aria-label={t('Ir a la sección Quiénes somos')} className={`rounded-cdivoc-btn ${TEXT_ON_NAVY} hover:text-divoc-gold transition motion-safe:animate-bounce ${FOCUS_ON_NAVY}`}>
          <ChevronDown className="w-6 h-6" />
        </a>
      </div>
    </section>
  )
}
