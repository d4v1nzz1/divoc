import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  readCertificate: vi.fn(),
  credentialConstructor: vi.fn(),
  getToken: vi.fn(),
  validFrom: 'Jan 1 00:00:00 2020 GMT',
  validTo: 'Jan 1 00:00:00 2099 GMT',
}))

vi.mock('node:fs', () => ({ readFileSync: mocks.readCertificate }))
vi.mock('node:crypto', () => ({
  X509Certificate: class {
    validFrom = mocks.validFrom
    validTo = mocks.validTo

    constructor(pem: string) {
      if (pem.includes('INVALID')) throw new Error('invalid certificate')
    }
  },
}))
vi.mock('@azure/identity', () => ({
  ClientCertificateCredential: class {
    constructor(...args: unknown[]) {
      mocks.credentialConstructor(...args)
    }

    getToken(...args: unknown[]) {
      return mocks.getToken(...args)
    }
  },
}))

import {
  assertReservationEmailWorkerConfig,
  renderReservationEmail,
  renderReservationRequestEmail,
  resetMicrosoftGraphCredentialCacheForTests,
  sendMicrosoftGraphEmail,
  sendReservationNotificationEmail,
  sendReservationRequestEmail,
} from './microsoft-graph-email.service'

const VALID_PEM = `-----BEGIN CERTIFICATE-----
VALIDCERTIFICATE
-----END CERTIFICATE-----
-----BEGIN PRIVATE KEY-----
VALIDPRIVATEKEY
-----END PRIVATE KEY-----`

const snapshot = {
  folio: 'DIV-202608-000001',
  passengerName: 'Ana <script>',
  passengerPhone: '6561234567',
  passengerEmail: 'ana@example.com',
  pickup: 'Hotel & Centro',
  dropoff: 'Aeropuerto',
  scheduledAt: '2026-08-21T16:30:00.000Z',
  passengers: 2,
  luggage: 1,
  notes: 'Llevar <silla>',
}

const requestSnapshot = {
  ...snapshot,
  folio: 'SOL-20260823-0001',
  passengerPhone: '6561234567',
  passengerEmail: 'ana@example.com',
  flightNumber: 'AA<script>',
  company: 'ACME & Co',
  notes: 'Chaise <enfant>',
  locale: 'fr-FR' as const,
  receivedAt: '2026-08-23T15:00:00.000Z',
}

describe('Microsoft Graph reservation email', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.validFrom = 'Jan 1 00:00:00 2020 GMT'
    mocks.validTo = 'Jan 1 00:00:00 2099 GMT'
    mocks.readCertificate.mockReturnValue(VALID_PEM)
    mocks.getToken.mockResolvedValue({ token: 'token', expiresOnTimestamp: Date.now() + 3_600_000 })
    process.env.M365_TENANT_ID = 'tenant-id'
    process.env.M365_CLIENT_ID = 'client-id'
    process.env.M365_CLIENT_CERTIFICATE_PATH = '/run/secrets/m365_graph_certificate'
    process.env.RESERVATION_EMAIL_FROM = 'reservaciones@cdivoc.com'
    process.env.RESERVATION_EMAIL_TIME_ZONE = 'America/Ciudad_Juarez'
    process.env.RESERVATION_EMAIL_WORKER_ENABLED = 'true'
    resetMicrosoftGraphCredentialCacheForTests()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    for (const name of [
      'M365_TENANT_ID',
      'M365_CLIENT_ID',
      'M365_CLIENT_CERTIFICATE_PATH',
      'RESERVATION_EMAIL_FROM',
      'RESERVATION_EMAIL_TIME_ZONE',
      'RESERVATION_EMAIL_WORKER_ENABLED',
    ]) delete process.env[name]
  })

  it('renders every booking field in the configured local time and escapes HTML', () => {
    const rendered = renderReservationEmail(snapshot, 'America/Ciudad_Juarez')

    expect(rendered.subject).toContain('DIV-202608-000001')
    expect(rendered.html).toContain('viernes, 21 de agosto de 2026, 10:30 a.m.')
    expect(rendered.html).toContain('Ana &lt;script&gt;')
    expect(rendered.html).toContain('Hotel &amp; Centro')
    expect(rendered.html).toContain('Llevar &lt;silla&gt;')
    expect(rendered.html).toContain('6561234567')
    expect(rendered.html).toContain('ana@example.com')
  })

  it('renders the exact ops subject in Spanish and localizes the passenger acknowledgement', () => {
    const ops = renderReservationRequestEmail('ops_notification', requestSnapshot, 'America/Ciudad_Juarez')
    const passenger = renderReservationRequestEmail('passenger_acknowledgement', requestSnapshot, 'America/Ciudad_Juarez')

    expect(ops.subject).toBe('Nueva solicitud por revisar · SOL-20260823-0001')
    expect(ops.html).toContain('Folio de solicitud')
    expect(passenger.subject).toBe('Demande reçue · SOL-20260823-0001')
    expect(passenger.html).toContain('Ce message ne confirme pas le trajet')
    expect(passenger.html).toContain('AA&lt;script&gt;')
    expect(passenger.html).toContain('ACME &amp; Co')
  })

  it('uses the agreed Spanish passenger subject with the request folio', () => {
    const rendered = renderReservationRequestEmail(
      'passenger_acknowledgement',
      { ...requestSnapshot, locale: 'es-MX' },
      'America/Ciudad_Juarez',
    )

    expect(rendered.subject).toBe('Solicitud recibida · SOL-20260823-0001')
    expect(rendered.html).toContain('no confirma el servicio ni genera un cobro')
  })

  it('includes both legs and escapes instructions in passenger and operations emails', () => {
    const segments = [
      { pickup: 'Hotel A', dropoff: 'Airport B', scheduledAt: '2027-01-15T17:00:00.000Z', passengers: 2, luggage: 3, notes: null },
      { pickup: 'Airport B', dropoff: 'Hotel C', scheduledAt: '2027-01-17T19:00:00.000Z', passengers: 2, luggage: 3, notes: '<script>private</script>' },
    ]
    for (const purpose of ['ops_notification', 'passenger_acknowledgement'] as const) {
      for (const locale of ['es-MX', 'en-US', 'fr-FR', 'de-DE', 'zh-TW', 'zh-CN'] as const) {
        const rendered = renderReservationRequestEmail(purpose, { ...requestSnapshot, locale, segments }, 'America/Ciudad_Juarez')
        expect(rendered.html).toContain('Hotel A')
        expect(rendered.html).toContain('Hotel C')
        expect(rendered.html).toContain('Airport B')
        expect(rendered.html).toContain('Ciudad Juárez')
        expect(rendered.html).toContain('&lt;script&gt;private&lt;/script&gt;')
        expect(rendered.html).not.toContain('<script>')
      }
    }
  })

  it('renders an auditable rejection notice with the required reason', () => {
    const rendered = renderReservationRequestEmail(
      'rejection_notification',
      { ...requestSnapshot, locale: 'es-MX', rejectionReason: 'No contamos con unidad para ese horario.' },
      'America/Ciudad_Juarez',
    )

    expect(rendered.subject).toContain('SOL-20260823-0001')
    expect(rendered.html).toContain('No contamos con unidad para ese horario.')
  })

  it('gets an app token with the certificate credential and sends through the configured mailbox', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 202 }))
    vi.stubGlobal('fetch', fetchMock)

    await sendReservationNotificationEmail('reservaciones@cdivoc.com', snapshot)

    expect(mocks.credentialConstructor).toHaveBeenCalledWith(
      'tenant-id',
      'client-id',
      '/run/secrets/m365_graph_certificate',
    )
    expect(mocks.getToken).toHaveBeenCalledWith(
      'https://graph.microsoft.com/.default',
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    )
    expect(fetchMock).toHaveBeenCalledOnce()
    expect(fetchMock.mock.calls[0]?.[0]).toBe('https://graph.microsoft.com/v1.0/users/reservaciones%40cdivoc.com/sendMail')
    const graphRequest = fetchMock.mock.calls[0]?.[1] as RequestInit
    expect(graphRequest.headers).toEqual(expect.objectContaining({ Authorization: 'Bearer token' }))
    const body = JSON.parse(String(graphRequest.body)) as {
      message: { subject: string; toRecipients: Array<{ emailAddress: { address: string } }> }
      saveToSentItems: boolean
    }
    expect(body.message.subject).toContain(snapshot.folio)
    expect(body.message.toRecipients[0]?.emailAddress.address).toBe('reservaciones@cdivoc.com')
    expect(body.saveToSentItems).toBe(true)
  })

  it('sends the passenger acknowledgement with the reservations mailbox as reply-to', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 202 }))
    vi.stubGlobal('fetch', fetchMock)

    await sendReservationRequestEmail('ana@example.com', 'passenger_acknowledgement', {
      ...requestSnapshot,
      locale: 'es-MX',
    })

    const body = JSON.parse(String((fetchMock.mock.calls[0]?.[1] as RequestInit).body)) as {
      message: {
        subject: string
        toRecipients: Array<{ emailAddress: { address: string } }>
        replyTo: Array<{ emailAddress: { address: string } }>
      }
      saveToSentItems: boolean
    }
    expect(body.message.subject).toBe('Solicitud recibida · SOL-20260823-0001')
    expect(body.message.toRecipients[0]?.emailAddress.address).toBe('ana@example.com')
    expect(body.message.replyTo[0]?.emailAddress.address).toBe('reservaciones@cdivoc.com')
    expect(body.saveToSentItems).toBe(true)
  })

  it('sends a generic message with a PDF attachment through the restricted mailbox', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 202 }))
    vi.stubGlobal('fetch', fetchMock)

    await sendMicrosoftGraphEmail({
      recipient: 'cliente@example.com',
      subject: 'Cotizacion COT-1 - DIVOC',
      html: '<p>Revisa tu cotizacion</p>',
      replyTo: 'reservaciones@cdivoc.com',
      attachments: [{
        filename: 'COT-1.pdf',
        contentType: 'application/pdf',
        content: Buffer.from('%PDF-official'),
      }],
    })

    const body = JSON.parse(String((fetchMock.mock.calls[0]?.[1] as RequestInit).body)) as {
      message: {
        toRecipients: Array<{ emailAddress: { address: string } }>
        replyTo: Array<{ emailAddress: { address: string } }>
        attachments: Array<Record<string, string>>
      }
    }
    expect(body.message.toRecipients[0]?.emailAddress.address).toBe('cliente@example.com')
    expect(body.message.replyTo[0]?.emailAddress.address).toBe('reservaciones@cdivoc.com')
    expect(body.message.attachments[0]).toEqual({
      '@odata.type': '#microsoft.graph.fileAttachment',
      name: 'COT-1.pdf',
      contentType: 'application/pdf',
      contentBytes: Buffer.from('%PDF-official').toString('base64'),
    })
  })

  it('maps inline image content IDs while preserving regular PDF attachments', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 202 }))
    vi.stubGlobal('fetch', fetchMock)
    await sendMicrosoftGraphEmail({
      recipient: 'cliente@example.com', subject: 'Cotización', html: '<img src="cid:divoc-quote-logo">',
      attachments: [
        { filename: 'quote.pdf', contentType: 'application/pdf', content: Buffer.from('%PDF') },
        { filename: 'divoc.png', contentType: 'image/png', content: Buffer.from('logo'), contentId: 'divoc-quote-logo' },
      ],
    })
    const body = JSON.parse(fetchMock.mock.calls[0]![1].body)
    expect(body.message.attachments[0]).not.toHaveProperty('isInline')
    expect(body.message.attachments[1]).toMatchObject({ contentId: 'divoc-quote-logo', isInline: true, contentType: 'image/png' })
  })

  it.each([401, 403, 429, 500, 503])(
    'reports a Graph %s failure without exposing the response body',
    async status => {
      const fetchMock = vi.fn().mockResolvedValue(new Response('sensitive provider details', { status }))
      vi.stubGlobal('fetch', fetchMock)

      await expect(sendReservationNotificationEmail('reservaciones@cdivoc.com', snapshot))
        .rejects.toThrow(`Microsoft Graph sendMail responded ${status}`)
      expect(fetchMock).toHaveBeenCalledOnce()
    },
  )

  it('reuses the certificate credential while asking it for a current token per send', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 202 }))
    vi.stubGlobal('fetch', fetchMock)

    await sendReservationNotificationEmail('reservaciones@cdivoc.com', snapshot)
    await sendReservationNotificationEmail('reservaciones@cdivoc.com', snapshot)

    expect(mocks.credentialConstructor).toHaveBeenCalledOnce()
    expect(mocks.getToken).toHaveBeenCalledTimes(2)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('propagates a provider timeout without including message content', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new DOMException('The operation was aborted', 'TimeoutError'))
    vi.stubGlobal('fetch', fetchMock)

    await expect(sendReservationNotificationEmail('reservaciones@cdivoc.com', snapshot))
      .rejects.toThrow('The operation was aborted')
  })

  it('propagates certificate credential failures without calling Graph', async () => {
    mocks.getToken.mockRejectedValue(new Error('AADSTS700027: certificate validation failed'))
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    await expect(sendReservationNotificationEmail('reservaciones@cdivoc.com', snapshot))
      .rejects.toThrow('AADSTS700027')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('fails startup validation when the certificate path is missing', () => {
    delete process.env.M365_CLIENT_CERTIFICATE_PATH
    expect(() => assertReservationEmailWorkerConfig()).toThrow('M365_CLIENT_CERTIFICATE_PATH is required')
  })

  it('fails startup validation when the certificate cannot be read', () => {
    mocks.readCertificate.mockImplementation(() => { throw new Error('ENOENT') })
    expect(() => assertReservationEmailWorkerConfig()).toThrow('must reference a readable PEM certificate')
  })

  it('fails startup validation when the PEM does not contain both certificate and private key', () => {
    mocks.readCertificate.mockReturnValue('-----BEGIN CERTIFICATE-----\nVALID\n-----END CERTIFICATE-----')
    expect(() => assertReservationEmailWorkerConfig()).toThrow('must contain an X.509 certificate and private key')
  })

  it('fails startup validation when the X.509 certificate is invalid', () => {
    mocks.readCertificate.mockReturnValue(VALID_PEM.replace('VALIDCERTIFICATE', 'INVALID'))
    expect(() => assertReservationEmailWorkerConfig()).toThrow('contains an invalid X.509 certificate')
  })

  it('fails startup validation when the certificate is expired', () => {
    mocks.validTo = 'Jan 1 00:00:00 2020 GMT'
    expect(() => assertReservationEmailWorkerConfig()).toThrow('certificate has expired')
  })

  it('fails startup validation when the certificate is not valid yet', () => {
    mocks.validFrom = 'Jan 1 00:00:00 2099 GMT'
    expect(() => assertReservationEmailWorkerConfig()).toThrow('certificate is not valid yet')
  })

  it('allows startup without Graph credentials when the worker is explicitly disabled', () => {
    process.env.RESERVATION_EMAIL_WORKER_ENABLED = 'false'
    delete process.env.M365_TENANT_ID
    delete process.env.M365_CLIENT_ID
    delete process.env.M365_CLIENT_CERTIFICATE_PATH

    expect(() => assertReservationEmailWorkerConfig()).not.toThrow()
  })
})
