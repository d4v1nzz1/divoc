import { useEffect, useId, useRef } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { useI18n } from '@/i18n'

export default function Hero() {
  const { t } = useI18n()
  const root = useRef<HTMLElement>(null)
  const titleId = useId()

  useEffect(() => {
    const hero = root.current
    if (!hero) return

    gsap.registerPlugin(ScrollTrigger)
    const media = gsap.matchMedia(hero)

    media.add('(prefers-reduced-motion: no-preference)', () => {
      const arrows = hero.querySelectorAll<HTMLElement>('.divoc-hero__chevron')
      const leadingArrow = arrows[0]
      if (!leadingArrow) return

      const tween = gsap.fromTo(
        arrows,
        { x: 0 },
        {
          x: () => Math.max(
            0,
            hero.clientWidth * 0.98 - leadingArrow.offsetLeft - leadingArrow.offsetWidth,
          ),
          ease: 'none',
          force3D: true,
          scrollTrigger: {
            trigger: hero,
            start: 'top top',
            end: () => `+=${hero.clientHeight * 0.4}`,
            scrub: 0.45,
            invalidateOnRefresh: true,
          },
        },
      )

      let active = true
      void document.fonts.ready.then(() => {
        if (active) tween.scrollTrigger?.refresh()
      })

      return () => {
        active = false
      }
    })

    return () => media.revert()
  }, [])

  return (
    <section
      ref={root}
      id="inicio"
      aria-labelledby={titleId}
      className="divoc-hero relative isolate m-0 flex min-h-[calc(100svh-4rem)] flex-col justify-center bg-divoc-navy px-[clamp(24px,7vw,112px)] py-[clamp(24px,5svh,56px)] font-sans text-white max-[680px]:px-6"
    >
      <div
        className="divoc-hero__graphics pointer-events-none absolute inset-0 z-0 overflow-hidden"
        aria-hidden="true"
      >
        <img
          className="absolute inset-0 h-full w-full object-cover object-center max-[900px]:object-[65%_center]"
          src="/hero-juarez.png"
          alt=""
          width={1672}
          height={941}
          fetchPriority="high"
        />
        <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(11,27,43,0.9)_0%,rgba(11,27,43,0.75)_32%,rgba(11,27,43,0.2)_65%,rgba(11,27,43,0.08)_100%)] max-[900px]:bg-[linear-gradient(90deg,rgba(11,27,43,0.88),rgba(11,27,43,0.5))]" />
        <div className="absolute inset-0 bg-gradient-to-t from-divoc-navy/70 via-transparent to-transparent" />

        <div className="divoc-hero__chevron absolute left-[-8%] top-[-4%] h-[108%] w-[46%] will-change-transform motion-reduce:!transform-none motion-reduce:will-change-auto max-[680px]:left-[-40%] max-[680px]:top-0 max-[680px]:h-full max-[680px]:w-full">
          <i className="block h-full w-full bg-gradient-to-r from-[rgba(0,132,163,0.035)] to-[rgba(0,132,163,0.12)] [clip-path:polygon(0_0,34%_0,100%_50%,34%_100%,0_100%,66%_50%)]" />
        </div>
        <div className="divoc-hero__chevron absolute left-[-24%] top-[-4%] h-[108%] w-[46%] opacity-[0.38] will-change-transform motion-reduce:!transform-none motion-reduce:will-change-auto max-[680px]:left-[-76%] max-[680px]:top-0 max-[680px]:h-full max-[680px]:w-full">
          <i className="block h-full w-full bg-gradient-to-r from-[rgba(0,132,163,0.035)] to-[rgba(0,132,163,0.12)] [clip-path:polygon(0_0,34%_0,100%_50%,34%_100%,0_100%,66%_50%)]" />
        </div>

        <img
          className="absolute bottom-[-2%] right-[-2%] block h-auto w-[min(76vw,1080px)] max-w-none opacity-[0.045]"
          src="/divoc-wordmark.svg"
          alt=""
          width={347}
          height={88}
        />
      </div>

      <div className="relative z-20 my-auto min-w-0 w-full max-w-[720px]">
        <p className="mb-4 flex items-center gap-3 text-[11px] font-bold uppercase leading-5 tracking-[0.12em] text-[#8ed9eb] sm:text-xs">
          <span className="h-px w-[34px] shrink-0 bg-current" aria-hidden="true" />
          {t('Mover personas. Proteger agendas.')}
        </p>

        <h1
          id={titleId}
          className="divoc-hero__title m-0 text-[clamp(2.125rem,4.6vw,4.5rem)] font-[430] leading-[1.08] tracking-[-0.045em] [text-wrap:balance]"
        >
          {t('Transporte ejecutivo en Ciudad Juárez y El Paso')}
        </h1>

        <p className="mb-0 mt-5 max-w-[580px] text-[clamp(1rem,1.35vw,1.125rem)] leading-[1.55] text-white/85">
          {t('Traslados ejecutivos, aeroportuarios y fronterizos en Ciudad Juárez y El Paso, con atención bilingüe y coordinación de principio a fin.')}
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-x-7 gap-y-3 max-[680px]:flex-col max-[680px]:items-start">
          <a
            href="#reservar"
            className="divoc-button-primary focus-visible:outline-divoc-gold"
          >
            {t('Solicitar servicio')}
          </a>
          <a
            href="#como-operamos"
            className="inline-flex min-h-11 cursor-pointer items-center border-0 bg-transparent p-0 text-sm font-semibold leading-6 tracking-[0.06em] text-white no-underline focus-visible:outline-divoc-gold focus-visible:outline-offset-[5px]"
          >
            {t('Ver cómo operamos')}
          </a>
        </div>
      </div>

      <div className="relative z-20 mt-6 flex w-full items-end justify-between gap-6 sm:mt-8">
        <p className="m-0 min-w-0 text-xs leading-[1.6] tracking-[0.22em] text-white/75 [overflow-wrap:anywhere]">
          {t('PRECISIÓN · PRESENCIA · CONTINUIDAD')}
        </p>
      </div>
    </section>
  )
}
