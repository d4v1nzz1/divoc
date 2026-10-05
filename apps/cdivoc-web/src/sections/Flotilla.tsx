import { useEffect, useId, useRef, useState } from 'react'
import { ArrowDown, ArrowUpRight, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react'
import { publicFleetResponseSchema, type PublicFleetCategory, type PublicFleetVehicle } from '@divoc/shared-types'
import { useI18n } from '@/i18n'
import '@/fleet.css'
import { vehiclePublicName, vehiclePreference, translateColor } from '@/lib/fleet'

const CATEGORIES: { id: PublicFleetCategory; label: string }[] = [
  { id: 'sedan', label: 'Sedanes' }, { id: 'suv', label: 'SUV' }, { id: 'van', label: 'Vans' },
]
const COPY = {
  sedan: { tier: 'Sedán ejecutivo', intro: 'Un espacio propio entre el aeropuerto, la oficina y su próxima reunión.', luggage: 'Equipaje personal', comfort: 'Viaje ejecutivo', reason: 'Para viajes de trabajo y traslados individuales, con la comodidad que necesita para seguir con su día.' },
  suv: { tier: 'SUV ejecutiva', intro: 'Espacio para trabajar, conversar o simplemente llegar con calma.', luggage: 'Equipaje amplio', comfort: 'Confort ejecutivo', reason: 'Ideal cuando necesita que el espacio, la presencia y la tranquilidad viajen con usted.' },
  van: { tier: 'Van ejecutiva', intro: 'Su equipo viaja junto, con espacio para las personas y sus planes.', luggage: 'Equipaje grupal', comfort: 'Viaje en equipo', reason: 'Para grupos, eventos y traslados de personal que necesitan llegar al mismo lugar, a la misma hora.' },
}

function VehicleImage({ vehicle }: { vehicle: PublicFleetVehicle }) {
  const { t } = useI18n()
  const [failed, setFailed] = useState(false)
  const illustrative = !vehicle.photoUrl || failed
  return (
    <figure className="divoc-fleet__vehicle">
      <img
        src={illustrative ? '/fleet/' + vehicle.category + '.png' : vehicle.photoUrl!}
        alt={illustrative ? t('Imagen ilustrativa de la categoría') : vehiclePublicName(vehicle)}
        width={1536} height={1024} decoding="async"
        onError={illustrative ? undefined : () => setFailed(true)}
        className={illustrative ? 'divoc-fleet__image' : 'divoc-fleet__image divoc-fleet__image--photo'}
      />
      {illustrative && <figcaption className="text-center text-[10px] tracking-wide text-white/60">{t('Imagen ilustrativa')}</figcaption>}
    </figure>
  )
}

export default function Flotilla({ onRequest, disabled = false }: { onRequest: (vehicle: string) => void; disabled?: boolean }) {
  const { t } = useI18n()
  const id = useId()
  const [vehicles, setVehicles] = useState<PublicFleetVehicle[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [category, setCategory] = useState<PublicFleetCategory>('suv')
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)
  const categoryButtons = useRef<(HTMLButtonElement | null)[]>([])
  const selectedButton = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    const timeout = window.setTimeout(() => controller.abort(), 12000)
    let active = true
    setState('loading')
    void fetch('/api/public/fleet', { signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error('Fleet unavailable')
        return publicFleetResponseSchema.parse(await response.json()).vehicles
      })
      .then(data => {
        if (!active) return
        const preferred = data.find(vehicle => /suburban shark/i.test(vehicle.model))
          ?? data.find(vehicle => vehicle.category === 'suv') ?? data[0]
        setVehicles(data)
        setSelectedId(preferred?.id ?? '')
        setCategory(preferred?.category ?? 'suv')
        setState('ready')
      })
      .catch(() => { if (active) setState('error') })
      .finally(() => window.clearTimeout(timeout))
    return () => { active = false; window.clearTimeout(timeout); controller.abort() }
  }, [attempt])

  const filtered = vehicles.filter(vehicle => vehicle.category === category)
  const vehicle = filtered.find(item => item.id === selectedId) ?? filtered[0]
  const index = vehicle ? filtered.findIndex(item => item.id === vehicle.id) : -1
  const copy = COPY[category]

  useEffect(() => {
    const button = selectedButton.current
    const strip = button?.parentElement
    if (!button || !strip) return
    strip.scrollTo({ left: button.offsetLeft - strip.offsetLeft - (strip.clientWidth - button.clientWidth) / 2, behavior: 'auto' })
  }, [selectedId, category])

  function chooseCategory(next: PublicFleetCategory) {
    setCategory(next)
    setSelectedId(vehicles.find(item => item.category === next)?.id ?? '')
  }

  function move(direction: number) {
    if (filtered.length < 2) return
    setSelectedId(filtered[(index + direction + filtered.length) % filtered.length].id)
  }

  return (
    <section id="flotilla" aria-labelledby={id + '-heading'} className="bg-divoc-sand pt-cdivoc-section">
      <header className="mx-auto grid max-w-[1800px] items-center gap-8 px-6 pb-7 sm:px-10 xl:grid-cols-[1.4fr_1fr] xl:px-[clamp(40px,5vw,96px)]">
        <div>
          <p className="mb-5 flex items-center gap-5 text-xs font-medium uppercase tracking-[0.18em] text-content-accent">
            <span aria-hidden="true" className="h-px w-12 bg-current" />{t('Nuestra flotilla')}
          </p>
          <h2 id={id + '-heading'} className="text-[clamp(2.125rem,3.5vw,4rem)] font-medium leading-[1.06] tracking-[-0.045em] text-divoc-navy">
            {t('La unidad correcta para')}<br /><span className="text-content-accent">{t('cada forma de llegar.')}</span>
          </h2>
          <p className="mt-5 max-w-[760px] text-base leading-relaxed text-content-secondary-on-tint 2xl:text-lg">
            {t('No todos los traslados piden lo mismo. Seleccionamos la unidad que mejor acompaña su agenda, su equipaje y la forma en que desea viajar.')}
          </p>
        </div>
        <div role="tablist" aria-label={t('Categorías de vehículos')} className="flex justify-between gap-2 xl:justify-end xl:gap-10">
          {CATEGORIES.map((item, tabIndex) => (
            <button key={item.id} ref={element => { categoryButtons.current[tabIndex] = element }}
              id={id + '-tab-' + item.id} role="tab" type="button"
              aria-selected={category === item.id} aria-controls={id + '-panel'} tabIndex={category === item.id ? 0 : -1}
              onClick={() => chooseCategory(item.id)}
              onKeyDown={event => {
                let next = tabIndex
                if (event.key === 'ArrowRight') next = (tabIndex + 1) % CATEGORIES.length
                else if (event.key === 'ArrowLeft') next = (tabIndex + CATEGORIES.length - 1) % CATEGORIES.length
                else if (event.key === 'Home') next = 0
                else if (event.key === 'End') next = CATEGORIES.length - 1
                else return
                event.preventDefault()
                chooseCategory(CATEGORIES[next].id)
                categoryButtons.current[next]?.focus()
              }}
              className={`min-h-12 min-w-20 border-b-[3px] px-4 py-3 text-sm font-medium uppercase tracking-wider sm:min-w-28 sm:text-base ${category === item.id ? 'border-content-accent text-divoc-navy' : 'border-transparent text-content-secondary-on-tint hover:text-divoc-navy'}`}
            >{t(item.label)}</button>
          ))}
        </div>
      </header>

      <div className="divoc-fleet__frame">
        <div id={id + '-panel'} role="tabpanel" aria-labelledby={id + '-tab-' + category} tabIndex={0}
          className="divoc-fleet__stage focus-visible:outline-divoc-gold focus-visible:outline-offset-[-5px]">
          <div aria-hidden="true" className="divoc-fleet__watermark" />
          {state === 'ready' && vehicle ? (
            <>
              <div className="divoc-fleet__details" aria-live="polite" aria-atomic="true">
                <p className="mb-4 text-xs font-medium uppercase tracking-[0.18em] text-white/90">
                  {t(vehicle.category === 'suv' && vehicle.publicSize === 'compact' ? 'SUV compacta' : vehicle.category === 'suv' && vehicle.publicSize === 'full_size' ? 'SUV de tamaño completo' : copy.tier)}<span className="mx-3">·</span>
                  {String(index + 1).padStart(2, '0')} / {String(filtered.length).padStart(2, '0')}
                </p>
                <h3 className="text-[clamp(1.75rem,2.5vw,2.75rem)] font-medium leading-[1.1] tracking-[-0.025em]">{vehiclePublicName(vehicle)}</h3>
                <p className="mt-2 text-sm text-white/75">{vehicle.year}{vehicle.color ? ' · ' + translateColor(vehicle.color, t) : ''}</p>
                <p className="mt-4 max-w-[360px] text-base leading-relaxed text-white/90">{t(copy.intro)}</p>
                <dl className="my-7 grid max-w-[430px] grid-cols-3 divide-x divide-white/40">
                  <div className="pr-3"><dd className="text-2xl leading-none">1–{vehicle.capacity}</dd><dt className="mt-2 text-[10px] uppercase tracking-wider">{t('pasajeros')}</dt></div>
                  <div className="px-4"><dt className="sr-only">{t('Equipaje')}</dt><dd className="text-xs uppercase leading-relaxed tracking-wider">{vehicle.luggageCapacity == null ? t('Equipaje por confirmar') : t('{count} maletas de cabina', { count: vehicle.luggageCapacity })}</dd></div>
                  <div className="pl-4"><dt className="sr-only">{t('Experiencia')}</dt><dd className="text-xs uppercase leading-relaxed tracking-wider">{t(copy.comfort)}</dd></div>
                </dl>
                <p className="mb-4 text-xs leading-relaxed text-white/80">{t(vehicle.luggageCapacity == null ? 'Indique cantidad y tamaño de equipaje para confirmar la unidad adecuada.' : 'Maletas de hasta 55 × 40 × 25 cm, con los pasajeros indicados. Consulte por equipaje mayor.')}</p>
                <p className="mb-2 text-xs font-medium uppercase tracking-[0.14em] text-divoc-gold">{t('Por qué es para usted')}</p>
                <p className="max-w-[410px] text-sm leading-relaxed text-white/90">{t(copy.reason)}</p>
                <a href="#reservar" aria-disabled={disabled} onClick={event => { if (disabled) { event.preventDefault(); return }; onRequest(vehiclePreference(vehicle)) }}
                  className="divoc-button-primary mt-6 focus-visible:outline-white">
                  {t('Solicitar servicio')}<ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </a>
                <p className="mt-3 text-xs leading-relaxed text-white/80">{t('Unidad de preferencia, sujeta a disponibilidad y confirmación de DIVOC.')}</p>
              </div>
              <VehicleImage key={vehicle.id + vehicle.photoUrl} vehicle={vehicle} />
              <div className="divoc-fleet__navigation">
                <div className="divoc-fleet__models" role="group" aria-label={t('Unidades de la categoría')}>
                  {filtered.map(item => (
                    <button type="button" key={item.id} ref={item.id === vehicle.id ? selectedButton : undefined}
                      aria-pressed={item.id === vehicle.id} onClick={() => setSelectedId(item.id)}
                      className={`shrink-0 border-t-2 px-5 py-3 text-xs focus-visible:outline-divoc-gold focus-visible:outline-offset-[-3px] ${item.id === vehicle.id ? 'border-divoc-gold text-white' : 'border-white/25 text-white/70 hover:text-white'}`}>
                      {vehiclePublicName(item)}<span className="mt-1 block text-xs text-white/75">{item.year}{item.color ? ' · ' + translateColor(item.color, t) : ''}</span>
                    </button>
                  ))}
                </div>
                <div className="flex shrink-0 gap-3">
                  <button type="button" onClick={() => move(-1)} disabled={filtered.length < 2} aria-label={t('Unidad anterior')} className="divoc-fleet__arrow"><ChevronLeft aria-hidden="true" className="h-5 w-5" /></button>
                  <button type="button" onClick={() => move(1)} disabled={filtered.length < 2} aria-label={t('Siguiente unidad')} className="divoc-fleet__arrow"><ChevronRight aria-hidden="true" className="h-5 w-5" /></button>
                </div>
              </div>
            </>
          ) : (
            <div className="relative z-10 col-span-full flex min-h-[480px] flex-col items-center justify-center gap-5 px-6 text-center" role="status">
              {state === 'loading' ? <><Loader2 className="h-7 w-7 animate-spin motion-reduce:animate-none" aria-hidden="true" /><p>{t('Cargando flotilla…')}</p></>
                : <><p>{t(state === 'error' ? 'No pudimos cargar las unidades.' : 'Consulte las opciones de esta categoría con nuestro equipo.')}</p>
                  {state === 'error' && <button className="underline underline-offset-4" onClick={() => setAttempt(value => value + 1)}>{t('Volver a intentar')}</button>}
                  <a className="rounded-cdivoc-btn bg-divoc-gold px-6 py-3 font-semibold text-divoc-navy" href="#reservar">{t('Solicitar servicio')}</a></>}
            </div>
          )}
        </div>
        <div aria-hidden="true" className="divoc-fleet__edge divoc-fleet__edge--blue" />
        <div aria-hidden="true" className="divoc-fleet__edge divoc-fleet__edge--gold" />
      </div>
      <a href="#reservar" className="relative z-10 mx-auto -mt-1 flex w-fit flex-col items-center gap-2 px-6 pb-6 pt-3 text-[10px] uppercase tracking-[0.15em] text-content-secondary-on-tint">
        {t('Solicitar servicio')}<ArrowDown aria-hidden="true" className="h-5 w-5 text-divoc-navy" />
      </a>
    </section>
  )
}
