import { ArrowUp, ArrowUpRight } from 'lucide-react'
import { useI18n } from '@/i18n'
import { CONTACT } from '@/lib/contact'
import '@/closing.css'
import { DOCUMENTS, documentHref } from '@/lib/documents'

const NAV = [
  { href: '#inicio', label: 'Inicio' },
  { href: '#servicios', label: 'Servicios' },
  { href: '#acerca', label: 'Nosotros' },
  { href: '#porque', label: 'Experiencia DIVOC' },
  { href: '#flotilla', label: 'Flotilla' },
  { href: '#reservar', label: 'Solicitar servicio' },
]
// Replace these mail requests with document URLs when the approved files are available.
const LEGAL = DOCUMENTS

export default function Footer() {
  const { t } = useI18n()
  return (
    <footer className="divoc-footer">
      <div className="divoc-closing-container">
        <div className="divoc-footer__columns">
          <div className="divoc-footer__brand">
            <a href="#inicio" aria-label={t('DIVOC · Inicio')} className="inline-block rounded-sm">
              <img src="/divoc-wordmark.svg" alt="DIVOC" width={347} height={88} loading="lazy" className="h-auto w-[250px] max-w-full brightness-0 invert" />
            </a>
            <p>{t('Mover personas. Proteger agendas.')}</p>
          </div>

          <nav aria-labelledby="footer-explore">
            <h2 id="footer-explore" className="divoc-footer__title">{t('Explorar')}</h2>
            <ul>{NAV.map(link => <li key={link.href}><a href={link.href}>{t(link.label)}</a></li>)}</ul>
          </nav>

          <div>
            <h2 className="divoc-footer__title">{t('Legal')}</h2>
            <p className="divoc-footer__legal-note">{t(LEGAL.every(document => document.url) ? 'Documentos' : 'Solicite por correo:')}</p>
            <ul>{LEGAL.map(document => <li key={document.title}><a href={documentHref(document)} aria-label={document.url ? t(document.title) : t('Solicitar por correo: {documento}', { documento: t(document.title) })} className="inline-flex items-center gap-2">{t(document.title)}<ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5 shrink-0" /></a></li>)}</ul>
          </div>

          <div>
            <h2 className="divoc-footer__title">{t('Contacto')}</h2>
            <address className="flex flex-col items-start not-italic">
              <p className="mb-2">Ciudad Juárez · El Paso</p>
              <a href={CONTACT.emailHref} className="divoc-footer__email">{CONTACT.email}</a>
              <p className="mt-1 text-xs leading-relaxed text-white/75">{t(CONTACT.requestReception)}</p>
              <p className="mt-1 text-xs leading-relaxed text-white/65">{t(CONTACT.responseNotice)}</p>
              <p className="mt-4 text-xs text-white/65">{t('Teléfono de oficina')}</p>
              <a href={CONTACT.phoneHref} className="mt-1 inline-block">{CONTACT.phone}</a>
              <p className="mt-1 text-xs leading-relaxed text-white/75">{t(CONTACT.officeHours)}</p>
            </address>
          </div>
        </div>

        <div className="divoc-footer__bottom">
          <p>© {new Date().getFullYear()} Comercializadora DIVOC, S.A. de C.V.</p>
          <p>{t('Precisión · Presencia · Continuidad')}</p>
          <a href="#inicio" className="divoc-footer__top">{t('Volver arriba')}<ArrowUp aria-hidden="true" className="h-5 w-5" /></a>
        </div>
      </div>
    </footer>
  )
}
