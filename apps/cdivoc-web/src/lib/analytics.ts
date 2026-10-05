import { useEffect } from 'react'
import { useI18n } from '@/i18n'

type PublicEvent = 'contact_phone' | 'contact_email' | 'request_start' | 'request_success'
// Fixed event names and locale only. No identifiers, URLs, form values or cookies.
export function trackPublicEvent(event: PublicEvent, locale: string): void {
  if (navigator.doNotTrack === '1') return
  void fetch('/api/public/analytics', {
    method: 'POST', credentials: 'omit', keepalive: true,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ event, locale }),
  }).catch(() => { /* Measurement must never interrupt a request. */ })
}

export function usePublicAnalytics(): void {
  const { locale } = useI18n()
  useEffect(() => {
    let started = false
    const start = () => { if (!started) { started = true; trackPublicEvent('request_start', locale) } }
    const click = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest('a') : null
      const href = link?.getAttribute('href') ?? ''
      if (href === '#reservar') start()
      if (href.startsWith('tel:')) trackPublicEvent('contact_phone', locale)
      if (href.startsWith('mailto:') && !href.includes('?')) trackPublicEvent('contact_email', locale)
    }
    const change = (event: Event) => {
      if (event.target instanceof Element && event.target.closest('#reservar form')) start()
    }
    document.addEventListener('click', click)
    document.addEventListener('change', change)
    return () => { document.removeEventListener('click', click); document.removeEventListener('change', change) }
  }, [locale])
}
