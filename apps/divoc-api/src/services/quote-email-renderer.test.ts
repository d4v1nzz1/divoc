import { describe, expect, it } from 'vitest'
import { renderQuoteEmail } from './quote-email-renderer'

const input = {
  clientName: 'María López', folio: 'COT-20261001-0D045B-V1', total: '5220.00', currency: 'MXN',
  validUntil: new Date('2026-10-08T18:34:11.561Z'), timeZone: 'America/Ciudad_Juarez',
  acceptanceUrl: 'https://clientes.cdivoc.com/aceptar-cotizacion/selector#secret',
  replyTo: 'reservaciones@cdivoc.com',
}

describe('quote email presentation', () => {
  it('formats real quote values, hides the preheader and keeps both acceptance links', () => {
    const { subject, html } = renderQuoteEmail(input)
    expect(subject).toBe('DIVOC · Cotización COT-20261001-0D045B-V1 · $5,220.00 MXN')
    expect(html).toContain('Hola, María López')
    expect(html).toContain('8 de octubre de 2026')
    expect(html).toContain('08 OCT 2026')
    expect(html).not.toContain(input.validUntil.toISOString())
    expect(html.split(`href="${input.acceptanceUrl}"`)).toHaveLength(3)
    expect(html).not.toContain(`>${input.acceptanceUrl}`)
    expect(html).toContain('Pendiente de aceptación')
    expect(html).toContain('mso-hide:all')
    expect(html).toContain('cid:divoc-quote-logo')
  })

  it('uses the configured timezone near midnight and the supplied currency', () => {
    const { subject, html } = renderQuoteEmail({ ...input, currency: 'USD', validUntil: new Date('2026-10-09T01:00:00Z') })
    expect(subject).toContain('$5,220.00 USD')
    expect(html).toContain('8 de octubre de 2026')
    expect(html).not.toContain('MXN')
  })

  it('escapes names, folios and link attributes without changing their decoded values', () => {
    const { html } = renderQuoteEmail({
      ...input, clientName: '<img src=x onerror=alert(1)> & "Cliente"', folio: 'COT-<1>',
      acceptanceUrl: 'https://clientes.cdivoc.com/accept?a=1&b=2#secret',
    })
    expect(html).not.toContain('<img src=x')
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt; &amp; &quot;Cliente&quot;')
    expect(html).toContain('COT-&lt;1&gt;')
    expect(html).toContain('href="https://clientes.cdivoc.com/accept?a=1&amp;b=2#secret"')
  })
})
