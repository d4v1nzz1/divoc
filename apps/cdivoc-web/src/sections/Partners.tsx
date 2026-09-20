import { useId } from 'react'
import { useI18n } from '@/i18n'

// Fictional logo assets; replace these entries with the client logos when ready.
const PARTNERS = [
  { name: 'Aster', logo: '/partners/aster.svg' },
  { name: 'Nortex', logo: '/partners/nortex.svg' },
  { name: 'Vectra', logo: '/partners/vectra.svg' },
  { name: 'Orbis', logo: '/partners/orbis.svg' },
  { name: 'Altura', logo: '/partners/altura.svg' },
]

export default function Partners() {
  const { t } = useI18n()
  const headingId = useId()

  return (
    <section id="clientes" aria-labelledby={headingId} className="bg-white">
      <div className="mx-auto max-w-cdivoc-page px-6 py-12 lg:px-8 lg:py-14">
        <h2 id={headingId} className="text-center text-sm font-normal leading-6 text-content md:text-base">
          {t('Socios de empresas líderes a nivel mundial')}
        </h2>
        <ul className="mt-7 flex flex-wrap items-center justify-center gap-x-10 gap-y-7 md:justify-between md:gap-x-6">
          {PARTNERS.map(({ name, logo }) => (
            <li key={name} className="flex h-12 w-32 items-center justify-center lg:w-40">
              <img
                src={logo}
                alt={name}
                width={180}
                height={48}
                loading="lazy"
                decoding="async"
                className="h-full w-full object-contain"
              />
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
