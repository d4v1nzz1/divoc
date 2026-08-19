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
 * Focus indicator for this section. The hero is a navy gradient
 * (`divoc-navy` → `divoc-navy-2` → `divoc-navy-3`), so the default navy outline
 * of `index.css` would be invisible. Gold renders 7.74:1 on `divoc-navy` and
 * 5.25:1 on the lightest stop `divoc-navy-3` — over 3:1 across the whole ramp.
 */
const FOCUS_ON_NAVY = 'focus-visible:outline-divoc-gold'

/**
 * Minimum white alpha that carries text on this gradient.
 *
 * Composited and measured against all three stops: `white/70` is 8.97:1 on
 * `divoc-navy`, 7.99:1 on `divoc-navy-2` and 6.68:1 on `divoc-navy-3`.
 *
 * It replaces two alphas. `white/50` genuinely failed — 4.22:1 on `divoc-navy-3`.
 * `white/55` measured 4.77:1 there, i.e. it passed AA by 0.27; it is unified here
 * anyway because the section is `min-h-screen` with a `to-br` gradient, so which
 * stop actually sits under a given glyph moves with the viewport and a margin
 * that thin is not something a screenshot can confirm.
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

  const slide = SLIDES[current]

  return (
    <section id="inicio" className="relative min-h-screen flex flex-col justify-center bg-gradient-to-br from-divoc-navy via-divoc-navy-2 to-divoc-navy-3 overflow-hidden">

      {/* Decorative blurs */}
      <div className="absolute top-1/4 -left-32 w-96 h-96 rounded-full bg-divoc-gold opacity-[0.04] blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/4 -right-32 w-96 h-96 rounded-full bg-divoc-electric opacity-[0.04] blur-3xl pointer-events-none" />

      {/* Subtle grid texture overlay */}
      <div className="absolute inset-0 opacity-[0.015] pointer-events-none"
        style={{ backgroundImage: 'linear-gradient(rgba(255,255,255,.5) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.5) 1px, transparent 1px)', backgroundSize: '60px 60px' }} />

      <div className="relative max-w-7xl mx-auto px-6 lg:px-8 pt-24 pb-20">
        <div className="max-w-3xl">

          {/* F1-style accent + tag */}
          <div className="flex items-center gap-4 mb-8">
            <span className="h-[3px] w-10 bg-divoc-gold rounded-full shrink-0" />
            <div className="inline-flex items-center gap-2 px-3 py-1.5 border border-divoc-gold/30 bg-divoc-gold/10 rounded-lg">
              <span className="w-1.5 h-1.5 rounded-full bg-divoc-gold motion-safe:animate-pulse" />
              <span className="text-divoc-gold text-xs font-bold uppercase tracking-widest">{t('Ciudad Juárez · Empresa 100% Juarense')}</span>
            </div>
          </div>

          {/* Headline */}
          <div className={`transition-opacity duration-300 ${visible ? 'opacity-100' : 'opacity-0'}`}>
            {/* Slide tag */}
            {/* `divoc-gold/70` composited to 4.40:1 on navy, 3.96:1 on navy-2 and
                3.34:1 on navy-3 — under AA on two of the three stops for this 12px
                label. Opaque gold is 7.74:1 / 6.61:1 / 5.25:1. */}
            <p className="text-xs font-bold uppercase tracking-[0.25em] text-divoc-gold mb-3">
              {t(slide.tag)}
            </p>
            <h1 className="font-display text-5xl md:text-7xl font-bold text-white leading-[1.05]">
              {t(slide.title)}{' '}
              <span className="gold-gradient-text">{t(slide.highlight)}</span>
            </h1>
            <p className={`mt-6 text-lg ${TEXT_ON_NAVY} leading-relaxed max-w-xl`}>{t(slide.body)}</p>
          </div>

          {/* CTAs */}
          <div className="mt-10 flex flex-wrap gap-4">
            <a
              href="#reservar"
              className={`px-8 py-3.5 rounded-xl bg-divoc-gold text-divoc-navy font-bold text-sm uppercase tracking-wide hover:bg-divoc-gold-2 transition shadow-gold ${FOCUS_ON_NAVY}`}
            >
              {t('Reservar Servicio')}
            </a>
            <a
              href="#acerca"
              className={`px-8 py-3.5 rounded-xl border border-white/25 text-white font-medium text-sm uppercase tracking-wide hover:border-white/50 hover:bg-white/5 transition ${FOCUS_ON_NAVY}`}
            >
              {t('Conocer Más')}
            </a>
          </div>

          {/* Slide indicators */}
          <div className="mt-7 flex items-center gap-3">
            {SLIDES.map((_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => goTo(i)}
                className={`group flex items-center justify-center px-1 py-5 rounded-lg ${FOCUS_ON_NAVY}`}
                aria-label={`${i + 1} / ${SLIDES.length}`}
                aria-current={i === current ? 'true' : undefined}
              >
                <span
                  className={`block h-[3px] rounded-full transition-all duration-300 ${i === current ? 'w-10 bg-divoc-gold' : 'w-4 bg-white/50 group-hover:bg-white/80'}`}
                />
              </button>
            ))}
            {!reducedMotion && (
              <button
                type="button"
                onClick={() => setPaused(p => !p)}
                className={`ml-1 p-2.5 rounded-lg ${TEXT_ON_NAVY} hover:text-white hover:bg-white/10 transition ${FOCUS_ON_NAVY}`}
                aria-label={paused ? t('Reanudar la rotación de diapositivas') : t('Pausar la rotación de diapositivas')}
              >
                {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
              </button>
            )}
            <span className={`ml-1 text-xs ${TEXT_ON_NAVY} font-mono tabular-nums`}>{current + 1}/{SLIDES.length}</span>
          </div>
        </div>
      </div>

      {/* Scroll indicator */}
      <div className="absolute bottom-8 inset-x-0 flex justify-center">
        <a href="#acerca" aria-label={t('Ir a la sección Quiénes somos')} className={`rounded-lg ${TEXT_ON_NAVY} hover:text-divoc-gold transition motion-safe:animate-bounce ${FOCUS_ON_NAVY}`}>
          <ChevronDown className="w-6 h-6" />
        </a>
      </div>
    </section>
  )
}
