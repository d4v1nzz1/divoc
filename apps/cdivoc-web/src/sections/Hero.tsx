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
      <div className="absolute top-1/4 -left-32 w-96 h-96 rounded-full bg-divoc-gold opacity-[0.03] blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/4 -right-32 w-96 h-96 rounded-full bg-divoc-gold opacity-[0.04] blur-3xl pointer-events-none" />

      <div className="relative max-w-7xl mx-auto px-6 lg:px-8 pt-24 pb-20">
        <div className="max-w-3xl">

          {/* Badge */}
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-divoc-gold/30 bg-divoc-gold/10 mb-8">
            <span className="w-2 h-2 rounded-full bg-divoc-gold animate-pulse" />
            <span className="text-divoc-gold text-sm font-medium">Ciudad Juárez · Empresa 100% Juarense</span>
          </div>

          {/* Headline */}
          <div className={`transition-opacity duration-300 ${visible ? 'opacity-100' : 'opacity-0'}`}>
            <h1 className="font-display text-5xl md:text-7xl font-bold text-white leading-tight">
              {slide.title}{' '}
              <span className="gold-gradient-text">{slide.highlight}</span>
            </h1>
            <p className="mt-6 text-lg text-white/60 leading-relaxed max-w-xl">{slide.body}</p>
          </div>

          {/* CTAs */}
          <div className="mt-10 flex flex-wrap gap-4">
            <a
              href="#reservar"
              className="px-8 py-4 rounded-2xl bg-gradient-to-r from-divoc-gold to-divoc-gold-2
                         text-divoc-navy font-semibold text-base hover:opacity-90 transition shadow-gold"
            >
              Reservar Servicio
            </a>
            <a
              href="#acerca"
              className="px-8 py-4 rounded-2xl border border-white/20 text-white font-medium text-base
                         hover:bg-white/5 transition"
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
                className={`h-1 rounded-full transition-all duration-300 ${i === current ? 'w-8 bg-divoc-gold' : 'w-4 bg-white/20 hover:bg-white/40'}`}
                aria-label={`Diapositiva ${i + 1}`}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Scroll indicator */}
      <div className="absolute bottom-8 inset-x-0 flex justify-center">
        <a href="#acerca" className="text-white/30 hover:text-white/60 transition animate-bounce">
          <ChevronDown className="w-6 h-6" />
        </a>
      </div>
    </section>
  )
}
