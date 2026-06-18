import { useState, useEffect } from 'react'
import { ChevronDown } from 'lucide-react'

const SLIDES = [
  {
    tag: 'Chofer Personal',
    title: 'Contrata a tu nuevo',
    highlight: 'Chofer Personal',
    body: 'Conductores certificados en inglés y español, altamente capacitados a tu disposición.',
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
    body: 'Tu experiencia de viaje es nuestra prioridad número uno, sin excepciones.',
  },
]

export default function Hero() {
  const [current, setCurrent] = useState(0)
  const [visible, setVisible] = useState(true)

  useEffect(() => {
    const interval = setInterval(() => {
      setVisible(false)
      setTimeout(() => {
        setCurrent(c => (c + 1) % SLIDES.length)
        setVisible(true)
      }, 300)
    }, 4800)
    return () => clearInterval(interval)
  }, [])

  function goTo(i: number) {
    setVisible(false)
    setTimeout(() => { setCurrent(i); setVisible(true) }, 300)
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
            <div className="inline-flex items-center gap-2 px-3 py-1.5 border border-divoc-gold/30 bg-divoc-gold/8 rounded-lg">
              <span className="w-1.5 h-1.5 rounded-full bg-divoc-gold animate-pulse" />
              <span className="text-divoc-gold text-xs font-bold uppercase tracking-widest">Ciudad Juárez · Empresa 100% Juarense</span>
            </div>
          </div>

          {/* Headline */}
          <div className={`transition-opacity duration-300 ${visible ? 'opacity-100' : 'opacity-0'}`}>
            {/* Slide tag */}
            <p className="text-xs font-bold uppercase tracking-[0.25em] text-divoc-gold/70 mb-3">
              {slide.tag}
            </p>
            <h1 className="font-display text-5xl md:text-7xl font-bold text-white leading-[1.05]">
              {slide.title}{' '}
              <span className="gold-gradient-text">{slide.highlight}</span>
            </h1>
            <p className="mt-6 text-lg text-white/55 leading-relaxed max-w-xl">{slide.body}</p>
          </div>

          {/* CTAs */}
          <div className="mt-10 flex flex-wrap gap-4">
            <a
              href="#reservar"
              className="px-8 py-3.5 rounded-xl bg-divoc-gold text-divoc-navy font-bold text-sm uppercase tracking-wide hover:bg-divoc-gold-2 transition shadow-gold"
            >
              Reservar Servicio
            </a>
            <a
              href="#acerca"
              className="px-8 py-3.5 rounded-xl border border-white/25 text-white font-medium text-sm uppercase tracking-wide hover:border-white/50 hover:bg-white/5 transition"
            >
              Conocer Más
            </a>
          </div>

          {/* Slide indicators */}
          <div className="mt-12 flex items-center gap-3">
            {SLIDES.map((_, i) => (
              <button
                key={i}
                onClick={() => goTo(i)}
                className={`h-[3px] rounded-full transition-all duration-300 ${i === current ? 'w-10 bg-divoc-gold' : 'w-4 bg-white/20 hover:bg-white/40'}`}
                aria-label={`Diapositiva ${i + 1}`}
              />
            ))}
            <span className="ml-2 text-xs text-white/25 font-mono tabular-nums">{current + 1}/{SLIDES.length}</span>
          </div>
        </div>
      </div>

      {/* Scroll indicator */}
      <div className="absolute bottom-8 inset-x-0 flex justify-center">
        <a href="#acerca" className="text-white/30 hover:text-divoc-gold transition animate-bounce">
          <ChevronDown className="w-6 h-6" />
        </a>
      </div>
    </section>
  )
}
