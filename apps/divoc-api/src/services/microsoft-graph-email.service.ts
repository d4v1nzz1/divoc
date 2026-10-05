import { X509Certificate } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { ClientCertificateCredential } from '@azure/identity'
import { z } from 'zod'
import type { ReservationRequestEmailPurpose } from '@divoc/shared-types'

const DEFAULT_ADDRESS = 'reservaciones@cdivoc.com'
const DEFAULT_TIME_ZONE = 'America/Ciudad_Juarez'
const REQUEST_TIMEOUT_MS = 10_000
const GRAPH_SCOPE = 'https://graph.microsoft.com/.default'
const CERTIFICATE_PATTERN = /-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/
const PRIVATE_KEY_PATTERN = /-----BEGIN (?:RSA |EC )?PRIVATE KEY-----[\s\S]+?-----END (?:RSA |EC )?PRIVATE KEY-----/

export const reservationEmailSnapshotSchema = z.object({
  folio: z.string().min(1),
  passengerName: z.string().min(1),
  passengerPhone: z.string().nullable(),
  passengerEmail: z.string().nullable(),
  pickup: z.string().min(1),
  dropoff: z.string().min(1),
  scheduledAt: z.string().datetime(),
  passengers: z.number().int().positive(),
  luggage: z.number().int().nonnegative(),
  notes: z.string().nullable(),
})
export type ReservationEmailSnapshot = z.infer<typeof reservationEmailSnapshotSchema>

interface GraphConfig {
  tenantId: string
  clientId: string
  certificatePath: string
  sender: string
  timeZone: string
}

export interface MicrosoftGraphEmailAttachment {
  filename: string
  contentType: string
  content: Buffer
  contentId?: string
}

let cachedCredential: { key: string; value: ClientCertificateCredential } | null = null

function required(name: 'M365_TENANT_ID' | 'M365_CLIENT_ID' | 'M365_CLIENT_CERTIFICATE_PATH'): string {
  const value = process.env[name]?.trim()
  if (!value) throw new Error(`${name} is required when the reservation email worker is enabled`)
  return value
}

function validateClientCertificate(certificatePath: string, now = Date.now()): void {
  let pem: string
  try {
    pem = readFileSync(certificatePath, 'utf8')
  } catch {
    throw new Error('M365_CLIENT_CERTIFICATE_PATH must reference a readable PEM certificate')
  }

  const certificatePem = pem.match(CERTIFICATE_PATTERN)?.[0]
  if (!certificatePem || !PRIVATE_KEY_PATTERN.test(pem)) {
    throw new Error('M365 client certificate PEM must contain an X.509 certificate and private key')
  }

  let certificate: X509Certificate
  try {
    certificate = new X509Certificate(certificatePem)
  } catch {
    throw new Error('M365 client certificate PEM contains an invalid X.509 certificate')
  }

  const validFrom = Date.parse(certificate.validFrom)
  const validTo = Date.parse(certificate.validTo)
  if (!Number.isFinite(validFrom) || !Number.isFinite(validTo)) {
    throw new Error('M365 client certificate has an invalid validity period')
  }
  if (now < validFrom) throw new Error('M365 client certificate is not valid yet')
  if (now >= validTo) throw new Error('M365 client certificate has expired')
}

function configuredEmail(name: 'RESERVATION_EMAIL_FROM' | 'RESERVATION_NOTIFICATION_TO' | 'RESERVATIONS_OPS_EMAIL'): string {
  const value = process.env[name]?.trim() || DEFAULT_ADDRESS
  const parsed = z.string().email().safeParse(value)
  if (!parsed.success) throw new Error(`${name} must be a valid email address`)
  return parsed.data.toLowerCase()
}

export function reservationsTeamEmail(): string {
  if (process.env.RESERVATIONS_OPS_EMAIL?.trim()) return configuredEmail('RESERVATIONS_OPS_EMAIL')
  return configuredEmail('RESERVATION_NOTIFICATION_TO')
}

function config(): GraphConfig {
  const timeZone = process.env.RESERVATION_EMAIL_TIME_ZONE?.trim() || DEFAULT_TIME_ZONE
  try {
    new Intl.DateTimeFormat('es-MX', { timeZone }).format(new Date())
  } catch {
    throw new Error('RESERVATION_EMAIL_TIME_ZONE must be a valid IANA time zone')
  }
  return {
    tenantId: required('M365_TENANT_ID'),
    clientId: required('M365_CLIENT_ID'),
    certificatePath: required('M365_CLIENT_CERTIFICATE_PATH'),
    sender: configuredEmail('RESERVATION_EMAIL_FROM'),
    timeZone,
  }
}

export function reservationEmailWorkerEnabled(): boolean {
  const explicit = process.env.RESERVATION_EMAIL_WORKER_ENABLED?.trim().toLowerCase()
  if (explicit === 'true') return true
  if (explicit === 'false') return false
  return process.env.NODE_ENV === 'production'
}

export function microsoftGraphEmailConfigured(): boolean {
  return Boolean(
    process.env.M365_TENANT_ID?.trim()
    && process.env.M365_CLIENT_ID?.trim()
    && process.env.M365_CLIENT_CERTIFICATE_PATH?.trim(),
  )
}

export function reservationNotificationRecipient(): string {
  return reservationsTeamEmail()
}

export function assertReservationEmailWorkerConfig(): void {
  if (reservationEmailWorkerEnabled()) {
    const settings = config()
    validateClientCertificate(settings.certificatePath)
    reservationsTeamEmail()
  }
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;')
}

function display(value: string | null): string {
  return value ? escapeHtml(value) : 'No proporcionado'
}

export function renderReservationEmail(snapshot: ReservationEmailSnapshot, timeZone: string): { subject: string; html: string } {
  const scheduled = new Intl.DateTimeFormat('es-MX', {
    timeZone,
    dateStyle: 'full',
    timeStyle: 'short',
  }).format(new Date(snapshot.scheduledAt))
  const subject = `Nueva solicitud web ${snapshot.folio} - ${snapshot.passengerName}`
  const rows: Array<[string, string]> = [
    ['Folio', snapshot.folio],
    ['Pasajero', snapshot.passengerName],
    ['Teléfono', snapshot.passengerPhone ?? 'No proporcionado'],
    ['Correo', snapshot.passengerEmail ?? 'No proporcionado'],
    ['Origen', snapshot.pickup],
    ['Destino', snapshot.dropoff],
    ['Fecha y hora', scheduled],
    ['Pasajeros', String(snapshot.passengers)],
    ['Equipaje', String(snapshot.luggage)],
    ['Notas', snapshot.notes ?? 'No proporcionadas'],
  ]
  const htmlRows = rows.map(([label, value]) => (
    `<tr><th style="padding:8px;text-align:left;vertical-align:top">${escapeHtml(label)}</th>`
    + `<td style="padding:8px">${display(value)}</td></tr>`
  )).join('')
  return {
    subject,
    html: `<h1>Nueva solicitud de reservación web</h1><table>${htmlRows}</table>`,
  }
}

export const reservationRequestEmailSnapshotSchema = z.object({
  segments: z.array(z.object({ pickup: z.string(), dropoff: z.string(), scheduledAt: z.string().datetime(), passengers: z.number().int().positive(), luggage: z.number().int().nonnegative(), notes: z.string().nullable().optional() })).min(1).max(20).optional(),
  folio: z.string().min(1),
  passengerName: z.string().min(1),
  passengerPhone: z.string().min(1),
  passengerEmail: z.string().email(),
  pickup: z.string().min(1),
  dropoff: z.string().min(1),
  scheduledAt: z.string().datetime(),
  passengers: z.number().int().positive(),
  luggage: z.number().int().nonnegative(),
  flightNumber: z.string().nullable(),
  company: z.string().nullable(),
  notes: z.string().nullable(),
  locale: z.enum(['es-MX', 'en-US', 'fr-FR', 'de-DE', 'zh-TW', 'zh-CN']),
  receivedAt: z.string().datetime(),
  rejectionReason: z.string().min(1).optional(),
})
export type ReservationRequestEmailSnapshot = z.infer<typeof reservationRequestEmailSnapshotSchema>

const REQUEST_EMAIL_COPY: Record<ReservationRequestEmailSnapshot['locale'], {
  subject: string
  heading: string
  greeting: string
  body: string
  notProvided: string
  labels: string[]
}> = {
  'es-MX': {
    subject: 'Solicitud recibida', heading: 'Solicitud recibida', greeting: 'Hola',
    body: 'DIVOC recibió su solicitud. Este mensaje no confirma el servicio ni genera un cobro. Nuestro equipo le contactará por teléfono o correo con disponibilidad, cotización y los detalles para confirmar.',
    notProvided: 'No proporcionado',
    labels: ['Folio de solicitud', 'Pasajero', 'Teléfono', 'Correo', 'Origen', 'Destino', 'Fecha y hora', 'Pasajeros', 'Equipaje', 'Vuelo', 'Empresa', 'Notas'],
  },
  'en-US': {
    subject: 'Request received', heading: 'Request received', greeting: 'Hello',
    body: 'DIVOC received your request. This message does not confirm a service or incur a charge. Our team will contact you by phone or email with availability, a quote and confirmation details.',
    notProvided: 'Not provided',
    labels: ['Request folio', 'Passenger', 'Phone', 'Email', 'Pickup', 'Destination', 'Date and time', 'Passengers', 'Luggage', 'Flight', 'Company', 'Notes'],
  },
  'fr-FR': {
    subject: 'Demande reçue', heading: 'Demande reçue', greeting: 'Bonjour',
    body: "DIVOC a reçu votre demande. Ce message ne confirme pas le trajet et n’entraîne aucun débit. Notre équipe vous contactera par téléphone ou e-mail avec les disponibilités, un devis et les détails de confirmation.",
    notProvided: 'Non renseigné',
    labels: ['Numéro de demande', 'Passager', 'Téléphone', 'E-mail', 'Départ', 'Destination', 'Date et heure', 'Passagers', 'Bagages', 'Vol', 'Entreprise', 'Notes'],
  },
  'de-DE': {
    subject: 'Anfrage eingegangen', heading: 'Anfrage eingegangen', greeting: 'Hallo',
    body: 'DIVOC hat Ihre Anfrage erhalten. Diese Nachricht bestätigt keine Fahrt und löst keine Zahlung aus. Unser Team meldet sich telefonisch oder per E-Mail mit Verfügbarkeit, Angebot und Bestätigungsdetails.',
    notProvided: 'Nicht angegeben',
    labels: ['Anfragenummer', 'Fahrgast', 'Telefon', 'E-Mail', 'Abholung', 'Ziel', 'Datum und Uhrzeit', 'Fahrgäste', 'Gepäck', 'Flug', 'Unternehmen', 'Notizen'],
  },
  'zh-TW': {
    subject: '已收到申請', heading: '已收到申請', greeting: '您好',
    body: 'DIVOC 已收到您的申請。此郵件不代表服務已確認，也不會產生扣款。我們將透過電話或電子郵件告知供應情況、報價及確認詳情。',
    notProvided: '未提供',
    labels: ['申請編號', '乘客', '電話', '電子郵件', '上車地點', '目的地', '日期與時間', '乘客人數', '行李', '航班', '公司', '備註'],
  },
  'zh-CN': {
    subject: '已收到申请', heading: '已收到申请', greeting: '您好',
    body: 'DIVOC 已收到您的申请。此邮件不代表服务已确认，也不会产生扣款。我们将通过电话或电子邮件告知供应情况、报价及确认详情。',
    notProvided: '未提供',
    labels: ['申请编号', '乘客', '电话', '电子邮件', '上车地点', '目的地', '日期与时间', '乘客人数', '行李', '航班', '公司', '备注'],
  },
}

function requestDetailsTable(
  snapshot: ReservationRequestEmailSnapshot,
  timeZone: string,
  locale: ReservationRequestEmailSnapshot['locale'],
): string {
  const scheduled = new Intl.DateTimeFormat(locale, {
    timeZone,
    dateStyle: 'full',
    timeStyle: 'short',
  }).format(new Date(snapshot.scheduledAt))
  const copy = REQUEST_EMAIL_COPY[locale]
  const first = snapshot.segments?.[0]
  const values = [
    snapshot.folio,
    snapshot.passengerName,
    snapshot.passengerPhone,
    snapshot.passengerEmail,
    first?.pickup ?? snapshot.pickup,
    first?.dropoff ?? snapshot.dropoff,
    scheduled,
    String(snapshot.passengers),
    String(snapshot.luggage),
    snapshot.flightNumber ?? copy.notProvided,
    snapshot.company ?? copy.notProvided,
    snapshot.notes ?? copy.notProvided,
  ]
  const rows = copy.labels.map((label, index) => (
    `<tr><th style="padding:8px;text-align:left;vertical-align:top">${escapeHtml(label)}</th>`
    + `<td style="padding:8px">${escapeHtml(values[index]!)}</td></tr>`
  )).join('')
  const legLabel = { 'es-MX': 'Tramo', 'en-US': 'Leg', 'fr-FR': 'Trajet', 'de-DE': 'Etappe', 'zh-TW': '行程', 'zh-CN': '行程' }[locale]
  const legs = (snapshot.segments ?? []).map((segment, index) => {
    const time = new Intl.DateTimeFormat(locale, { timeZone, dateStyle: 'full', timeStyle: 'short' }).format(new Date(segment.scheduledAt))
    return '<tr><th style="padding:8px;text-align:left;vertical-align:top">' + legLabel + ' ' + (index + 1) + '</th><td style="padding:8px">'
      + escapeHtml(segment.pickup) + ' → ' + escapeHtml(segment.dropoff) + '<br>' + escapeHtml(time) + ' · Ciudad Juárez<br>'
      + escapeHtml(copy.labels[7]!) + ': ' + segment.passengers + ' · ' + escapeHtml(copy.labels[8]!) + ': ' + segment.luggage
      + (segment.notes ? '<br>' + escapeHtml(segment.notes) : '') + '</td></tr>'
  }).join('')
  return rows + legs
}

export function renderReservationRequestEmail(
  purpose: ReservationRequestEmailPurpose,
  snapshot: ReservationRequestEmailSnapshot,
  timeZone: string,
): { subject: string; html: string } {
  if (purpose === 'ops_notification') {
    const table = `<table style="border-collapse:collapse">${requestDetailsTable(snapshot, timeZone, 'es-MX')}</table>`
    return {
      subject: `Nueva solicitud por revisar · ${snapshot.folio}`,
      html: `<h1>Nueva solicitud por revisar</h1><p>Se recibió una nueva solicitud desde cdivoc.com.</p>${table}`,
    }
  }
  if (purpose === 'rejection_notification') {
    const table = `<table style="border-collapse:collapse">${requestDetailsTable(snapshot, timeZone, snapshot.locale)}</table>`
    return {
      subject: `Actualización de tu solicitud · ${snapshot.folio}`,
      html: `<h1>Actualización de tu solicitud</h1><p>Hola ${escapeHtml(snapshot.passengerName)},</p><p>Por el momento no fue posible continuar con tu solicitud de servicio.</p><p><strong>Motivo:</strong> ${escapeHtml(snapshot.rejectionReason ?? 'No especificado')}</p>${table}`,
    }
  }
  const copy = REQUEST_EMAIL_COPY[snapshot.locale]
  const table = `<table style="border-collapse:collapse">${requestDetailsTable(snapshot, timeZone, snapshot.locale)}</table>`
  return {
    subject: `${copy.subject} · ${snapshot.folio}`,
    html: `<h1>${escapeHtml(copy.heading)}</h1><p>${escapeHtml(copy.greeting)} ${escapeHtml(snapshot.passengerName)},</p><p>${escapeHtml(copy.body)}</p>${table}`,
  }
}

async function accessToken(settings: GraphConfig): Promise<string> {
  validateClientCertificate(settings.certificatePath)
  const key = `${settings.tenantId}\u0000${settings.clientId}\u0000${settings.certificatePath}`
  if (!cachedCredential || cachedCredential.key !== key) {
    cachedCredential = {
      key,
      value: new ClientCertificateCredential(
        settings.tenantId,
        settings.clientId,
        settings.certificatePath,
      ),
    }
  }
  const token = await cachedCredential.value.getToken(GRAPH_SCOPE, {
    abortSignal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
  if (!token?.token) throw new Error('Microsoft identity platform returned an invalid access token')
  return token.token
}

export async function sendMicrosoftGraphEmail(input: {
  recipient: string
  subject: string
  html: string
  attachments?: MicrosoftGraphEmailAttachment[]
  replyTo?: string
}): Promise<void> {
  const settings = config()
  const token = await accessToken(settings)
  const response = await fetch(
    `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(settings.sender)}/sendMail`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: {
          subject: input.subject,
          body: { contentType: 'HTML', content: input.html },
          toRecipients: [{ emailAddress: { address: input.recipient } }],
          ...(input.replyTo
            ? { replyTo: [{ emailAddress: { address: input.replyTo } }] }
            : {}),
          ...(input.attachments?.length
            ? {
                attachments: input.attachments.map(attachment => ({
                  '@odata.type': '#microsoft.graph.fileAttachment',
                  name: attachment.filename,
                  contentType: attachment.contentType,
                  contentBytes: attachment.content.toString('base64'),
                  ...(attachment.contentId ? { contentId: attachment.contentId, isInline: true } : {}),
                })),
              }
            : {}),
        },
        saveToSentItems: true,
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    },
  )
  if (!response.ok) throw new Error(`Microsoft Graph sendMail responded ${response.status}`)
}

export async function sendReservationNotificationEmail(
  recipient: string,
  rawSnapshot: unknown,
): Promise<void> {
  const settings = config()
  const snapshot = reservationEmailSnapshotSchema.parse(rawSnapshot)
  const message = renderReservationEmail(snapshot, settings.timeZone)
  const token = await accessToken(settings)
  const response = await fetch(
    `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(settings.sender)}/sendMail`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: {
          subject: message.subject,
          body: { contentType: 'HTML', content: message.html },
          toRecipients: [{ emailAddress: { address: recipient } }],
        },
        saveToSentItems: true,
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    },
  )
  if (!response.ok) throw new Error(`Microsoft Graph sendMail responded ${response.status}`)
}

export async function sendReservationRequestEmail(
  recipient: string,
  purpose: ReservationRequestEmailPurpose,
  rawSnapshot: unknown,
): Promise<void> {
  const settings = config()
  const snapshot = reservationRequestEmailSnapshotSchema.parse(rawSnapshot)
  const message = renderReservationRequestEmail(purpose, snapshot, settings.timeZone)
  const token = await accessToken(settings)
  const response = await fetch(
    `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(settings.sender)}/sendMail`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: {
          subject: message.subject,
          body: { contentType: 'HTML', content: message.html },
          toRecipients: [{ emailAddress: { address: recipient } }],
          replyTo: [{ emailAddress: { address: reservationsTeamEmail() } }],
        },
        saveToSentItems: true,
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    },
  )
  if (!response.ok) throw new Error(`Microsoft Graph sendMail responded ${response.status}`)
}

export function resetMicrosoftGraphCredentialCacheForTests(): void {
  cachedCredential = null
}
