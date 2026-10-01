import { escapeHtml } from './microsoft-graph-email.service'

export const QUOTE_EMAIL_LOGO_CID = 'divoc-quote-logo'

interface QuoteEmailInput {
  clientName: string
  folio: string
  total: string
  currency: string
  validUntil: Date
  timeZone: string
  acceptanceUrl: string
  replyTo: string
}

// Presentation only: expiration and acceptance remain enforced by the quote service.
export function renderQuoteEmail(input: QuoteEmailInput): { subject: string; html: string } {
  const amount = new Intl.NumberFormat('es-MX', {
    style: 'currency', currency: input.currency, currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: 2, maximumFractionDigits: 2,
  }).format(Number(input.total))
  const shortDate = new Intl.DateTimeFormat('es-MX', {
    timeZone: input.timeZone, day: '2-digit', month: 'short', year: 'numeric',
  }).format(input.validUntil).replace(/\./g, '').toLocaleUpperCase('es-MX')
  const longDate = new Intl.DateTimeFormat('es-MX', {
    timeZone: input.timeZone, day: 'numeric', month: 'long', year: 'numeric',
  }).format(input.validUntil)
  const name = escapeHtml(input.clientName.trim())
  const url = escapeHtml(input.acceptanceUrl)
  const replyTo = escapeHtml(input.replyTo)
  const label = 'font-size:11px;line-height:16px;letter-spacing:1.4px;color:#526176;font-weight:bold;'
  return {
    subject: `DIVOC · Cotización ${input.folio} · ${amount} ${input.currency}`,
    html: `<!DOCTYPE html>
<html lang="es" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting"><title>Tu cotización DIVOC está lista</title>
<!--[if mso]><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml><![endif]-->
<style>
body,table,td,a{-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%}table{border-collapse:collapse;mso-table-lspace:0;mso-table-rspace:0}a[x-apple-data-detectors]{color:inherit!important;text-decoration:none!important}
@media screen and (max-width:480px){.outer{padding:16px 8px!important}.content{padding:24px 20px!important}.card{padding:22px 18px!important}.amount{font-size:30px!important}.step{display:block!important;width:100%!important;padding:7px 0!important;border-top:0!important}.heading{font-size:23px!important}}
</style></head>
<body style="margin:0;padding:0;background-color:#f2f4f7;font-family:Arial,Helvetica,sans-serif;color:#142b45;">
<div style="display:none;font-size:1px;line-height:1px;color:#f2f4f7;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">Tu cotización DIVOC está lista. Revisa los detalles y confirma tu servicio.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#f2f4f7"><tr><td class="outer" align="center" style="padding:32px 16px;">
<!--[if mso]><table role="presentation" width="640" align="center"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="width:100%;max-width:640px;border:1px solid #e1e6ec;border-radius:12px;border-collapse:separate;">
<tr><td class="content" style="padding:32px 40px;border-bottom:1px solid #e8ecf1;">
<img src="cid:${QUOTE_EMAIL_LOGO_CID}" width="154" height="39" alt="DIVOC" style="display:block;width:154px;height:39px;border:0;">
<p style="margin:14px 0 0;font-size:10px;line-height:16px;letter-spacing:2px;color:#526176;">TRANSPORTE EJECUTIVO</p>
</td></tr>
<tr><td class="content" style="padding:32px 40px 36px;">
<h1 class="heading" style="margin:0 0 24px;font-size:26px;line-height:1.25;letter-spacing:-0.5px;color:#142b45;">TU COTIZACIÓN ESTÁ LISTA</h1>
<p style="margin:0 0 10px;font-size:16px;line-height:24px;">${name ? `Hola, ${name}` : 'Hola,'}</p>
<p style="margin:0 0 26px;font-size:15px;line-height:24px;color:#526176;">Preparamos la cotización correspondiente a tu solicitud de servicio.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#f4f7fb" style="border:1px solid #dce4ee;border-radius:8px;border-collapse:separate;"><tr><td class="card" style="padding:26px 28px;">
<p style="margin:0 0 5px;${label}">COTIZACIÓN</p>
<p style="margin:0 0 24px;font-size:17px;line-height:25px;font-weight:bold;overflow-wrap:anywhere;word-break:break-word;">${escapeHtml(input.folio)}</p>
<p style="margin:0 0 6px;${label}">TOTAL</p>
<p style="margin:0 0 24px;line-height:1.25;"><strong class="amount" style="font-size:36px;letter-spacing:-1px;white-space:nowrap;">${escapeHtml(amount)}</strong> <span style="font-size:14px;font-weight:bold;color:#526176;white-space:nowrap;">${escapeHtml(input.currency)}</span></p>
<p style="margin:0 0 5px;${label}">VIGENCIA</p>
<p style="margin:0 0 20px;font-size:16px;line-height:24px;font-weight:bold;">${escapeHtml(shortDate)}</p>
<p style="margin:0 0 5px;${label}">CLIENTE</p>
<p style="margin:0;font-size:15px;line-height:23px;overflow-wrap:anywhere;word-break:break-word;">${name || 'Cliente DIVOC'}</p>
</td></tr></table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:28px;table-layout:fixed;word-break:break-word;"><tr>
<td class="step" width="25%" valign="top" style="padding:10px 4px 0 0;border-top:2px solid #526176;font-size:11px;line-height:18px;color:#526176;">SOLICITUD<br><span style="font-size:11px;">Completada</span></td>
<td class="step" width="25%" valign="top" style="padding:10px 4px 0 0;border-top:2px solid #1565c0;font-size:11px;line-height:18px;color:#1565c0;"><strong>COTIZACIÓN</strong><br><strong style="font-size:11px;">Actual</strong></td>
<td class="step" width="25%" valign="top" style="padding:10px 4px 0 0;border-top:2px solid #dce4ee;font-size:11px;line-height:18px;color:#526176;">CONFIRMACIÓN<br><span style="font-size:11px;">Pendiente</span></td>
<td class="step" width="25%" valign="top" style="padding:10px 0 0;border-top:2px solid #dce4ee;font-size:11px;line-height:18px;color:#526176;">RESERVACIÓN<br><span style="font-size:11px;">Pendiente</span></td>
</tr></table>
<p style="margin:24px 0 5px;${label}">ESTADO ACTUAL</p>
<p style="margin:0 0 24px;font-size:14px;line-height:22px;">Cotización emitida · <strong>Pendiente de aceptación</strong></p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" bgcolor="#1565c0" style="border-radius:6px;mso-padding-alt:18px 12px;">
<a href="${url}" style="display:block;padding:18px 12px;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:22px;font-weight:bold;text-align:center;color:#ffffff;text-decoration:none;border:1px solid #1565c0;border-radius:6px;">REVISAR Y ACEPTAR COTIZACIÓN</a>
</td></tr></table>
<p style="margin:14px 0 10px;font-size:14px;line-height:22px;color:#526176;">Consulta los detalles del servicio y confirma tu aceptación desde el enlace.</p>
<p style="margin:0 0 18px;font-size:14px;line-height:22px;">Enlace disponible hasta el ${escapeHtml(longDate)}.</p>
<p style="margin:0 0 24px;font-size:14px;line-height:22px;color:#526176;">Después de aceptar, continuaremos con la confirmación de tu servicio y la reservación.</p>
<p style="margin:0 0 24px;font-size:12px;line-height:20px;color:#526176;">¿El botón no funciona?<br><a href="${url}" style="color:#1565c0;text-decoration:underline;">Abrir cotización desde este enlace</a></p>
<p style="margin:0 0 26px;font-size:14px;line-height:22px;color:#526176;">También adjuntamos una copia PDF de la cotización para tu archivo.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="padding-top:24px;border-top:1px solid #e8ecf1;">
<p style="margin:0 0 8px;font-size:15px;line-height:23px;font-weight:bold;">¿Necesitas realizar algún ajuste?</p>
<p style="margin:0;font-size:14px;line-height:22px;color:#526176;">Responde directamente a este correo y nuestro equipo de Reservaciones podrá ayudarte.</p>
</td></tr></table>
</td></tr>
<tr><td class="content" style="padding:24px 40px;border-top:1px solid #e8ecf1;">
<p style="margin:0 0 4px;font-size:14px;line-height:20px;font-weight:bold;letter-spacing:1px;">DIVOC</p>
<p style="margin:0 0 16px;font-size:12px;line-height:20px;color:#526176;">Transporte Ejecutivo</p>
<p style="margin:0;font-size:12px;line-height:21px;color:#526176;">Reservaciones<br><a href="mailto:${replyTo}" style="color:#1565c0;text-decoration:underline;">${replyTo}</a><br><a href="https://cdivoc.com" style="color:#526176;text-decoration:underline;">cdivoc.com</a></p>
</td></tr></table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table></body></html>`,
  }
}
