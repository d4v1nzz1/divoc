import crypto from 'crypto'
import { prisma, Prisma } from '@divoc/db'
import type { ManualQuoteAcceptancePayload, RateVehicleClass, ReservationStatus, ServiceQuoteView, TripCategory } from '@divoc/shared-types'
import { businessDateKey, resolveVehicleClass } from '@divoc/shared-types'
import { emitDashboardUpdate, emitToOps } from '../realtime/socket'
import { notificationSelect } from './notifications.service'
import { getQuoteTermsForSnapshot } from './quote-terms.service'
import {
  QUOTE_DOCUMENT_SCHEMA_VERSION,
  QUOTE_DOCUMENT_TEMPLATE_VERSION,
  renderQuoteDocument,
  type QuoteDocumentV1,
} from './quote-document-renderer'

const EXCLUDED_STATUSES = ['cancelled', 'no_show', 'merged'] as const
const DEFAULT_EMAIL_FROM = 'divocte@outlook.com'
const QUOTE_SCHEMA_VERSION = 1
const QUOTE_VALIDITY_DAYS = 15
const DEFAULT_TIME_ZONE = 'America/Ciudad_Juarez'

const quoteSelect = {
  id: true,
  folio: true,
  version: true,
  status: true,
  itineraryId: true,
  itinerary: { select: { folio: true, customerName: true } },
  clientId: true,
  client: { select: { name: true } },
  currency: true,
  budgetTotal: true,
  publishedAt: true,
  validUntil: true,
  publishedBy: { select: { name: true } },
  acceptedAt: true,
  acceptedBy: { select: { name: true } },
  acceptanceSource: true,
  acceptanceChannel: true,
  acceptanceNote: true,
  cancelledAt: true,
  cancellationReason: true,
  lines: {
    orderBy: { sequence: 'asc' as const },
    select: {
      id: true,
      reservationId: true,
      sequence: true,
      reservationFolio: true,
      scheduledAt: true,
      passengerName: true,
      pickup: true,
      dropoff: true,
      category: true,
      passengers: true,
      vehicleClass: true,
      vehiclePlate: true,
      terminalStatus: true,
      budgetAmount: true,
    },
  },
  deliveries: {
    orderBy: { createdAt: 'desc' as const },
    select: {
      id: true,
      channel: true,
      status: true,
      recipient: true,
      error: true,
      sentAt: true,
      sentBy: { select: { name: true } },
      createdAt: true,
    },
  },
} as const

type QuoteRow = Prisma.ServiceQuoteGetPayload<{ select: typeof quoteSelect }>

export function serializeServiceQuote(quote: QuoteRow): ServiceQuoteView {
  return {
    id: quote.id,
    folio: quote.folio,
    version: quote.version,
    status: quote.status,
    itineraryId: quote.itineraryId,
    itineraryFolio: quote.itinerary.folio,
    clientId: quote.clientId,
    clientName: quote.client?.name ?? quote.itinerary.customerName ?? 'Público general',
    currency: quote.currency,
    budgetTotal: quote.budgetTotal.toFixed(2),
    publishedAt: quote.publishedAt.toISOString(),
    validUntil: quote.validUntil.toISOString(),
    publishedByName: quote.publishedBy.name,
    acceptedAt: quote.acceptedAt?.toISOString() ?? null,
    acceptedByName: quote.acceptedBy?.name ?? null,
    acceptanceSource: quote.acceptanceSource,
    acceptanceChannel: quote.acceptanceChannel,
    acceptanceNote: quote.acceptanceNote,
    cancelledAt: quote.cancelledAt?.toISOString() ?? null,
    cancellationReason: quote.cancellationReason,
    lines: quote.lines.map(line => ({
      id: line.id,
      reservationId: line.reservationId,
      sequence: line.sequence,
      reservationFolio: line.reservationFolio,
      scheduledAt: line.scheduledAt.toISOString(),
      passengerName: line.passengerName,
      pickup: line.pickup,
      dropoff: line.dropoff,
      category: line.category,
      passengers: line.passengers,
      vehicleClass: line.vehicleClass,
      vehiclePlate: line.vehiclePlate,
      terminalStatus: line.terminalStatus,
      budgetAmount: line.budgetAmount.toFixed(2),
    })),
    deliveries: quote.deliveries.map(delivery => ({
      id: delivery.id,
      channel: delivery.channel,
      status: delivery.status,
      recipient: delivery.recipient,
      error: delivery.error,
      sentAt: delivery.sentAt?.toISOString() ?? null,
      sentByName: delivery.sentBy?.name ?? null,
      createdAt: delivery.createdAt.toISOString(),
    })),
  }
}

type DraftLine = {
  reservationId: string
  sequence: number
  reservationFolio: string
  scheduledAt: Date
  passengerName: string
  pickup: string
  dropoff: string
  category: TripCategory | null
  passengers: number
  vehicleClass: RateVehicleClass | null
  vehiclePlate: string | null
  terminalStatus: ReservationStatus
  budgetAmount: Prisma.Decimal
  waitingHours: Prisma.Decimal | null
  pricingSnapshot: Prisma.JsonValue
}

async function buildDraft(itineraryId: string) {
  const itinerary = await prisma.itinerary.findUnique({
    where: { id: itineraryId },
    select: {
      id: true,
      folio: true,
      designStatus: true,
      clientId: true,
      customerName: true,
      customerEmail: true,
      customerPhone: true,
      customerCompany: true,
      quoteTermsAddendum: true,
      client: {
        select: {
          name: true,
          commercialName: true,
          rfc: true,
          address: true,
          phone: true,
          email: true,
          contactName: true,
          contactRole: true,
          paymentTerms: true,
        },
      },
      reservations: {
        orderBy: { itinerarySequence: 'asc' },
        select: {
          id: true,
          folio: true,
          itinerarySequence: true,
          scheduledAt: true,
          passengerName: true,
          pickup: true,
          dropoff: true,
          status: true,
          category: true,
          passengers: true,
          budgetAmount: true,
          waitingHours: true,
          pricingSnapshot: true,
          requestedVehicleClass: true,
          clientId: true,
          client: {
            select: {
              name: true,
              commercialName: true,
              rfc: true,
              address: true,
              phone: true,
              email: true,
              contactName: true,
              contactRole: true,
              paymentTerms: true,
            },
          },
          vehicle: { select: { plate: true, capacity: true } },
        },
      },
    },
  })
  if (!itinerary) throw Object.assign(new Error('Servicio no encontrado'), { statusCode: 404 })
  const active = itinerary.reservations.filter(row => !EXCLUDED_STATUSES.includes(row.status as never))
  if (active.length === 0) throw Object.assign(new Error('El Servicio no tiene tramos vigentes para cotizar'), { statusCode: 422 })
  const clientIds = new Set(active.map(row => row.clientId).filter(Boolean))
  // Old itineraries created before the design workflow do not have this field
  // in historical/test payloads; infer their single corporate client once.
  const legacyClientId = (itinerary as typeof itinerary & { clientId?: string | null }).clientId === undefined
    ? ([...clientIds][0] as string | undefined) ?? null
    : null
  const effectiveClientId = itinerary.clientId ?? legacyClientId
  if (effectiveClientId) {
    if (clientIds.size !== 1 || active.some(row => row.clientId !== effectiveClientId)) {
      throw Object.assign(new Error('Todos los tramos vigentes requieren el mismo cliente corporativo'), { statusCode: 422 })
    }
  } else if (active.some(row => row.clientId)) {
    throw Object.assign(new Error('Los tramos de público general no deben mezclar clientes corporativos'), { statusCode: 422 })
  }
  const missing = active.find(row => row.budgetAmount == null)
  if (missing) throw Object.assign(new Error(`El tramo ${missing.folio} no tiene presupuesto capturado`), { statusCode: 422 })

  const lines: DraftLine[] = active.map(row => ({
    reservationId: row.id,
    sequence: row.itinerarySequence,
    reservationFolio: row.folio,
    scheduledAt: row.scheduledAt,
    passengerName: row.passengerName,
    pickup: row.pickup,
    dropoff: row.dropoff,
    category: row.category,
    passengers: row.passengers,
    vehicleClass: row.requestedVehicleClass ?? resolveVehicleClass(row.vehicle?.capacity),
    vehiclePlate: row.vehicle?.plate ?? null,
    terminalStatus: row.status,
    budgetAmount: row.budgetAmount!,
    waitingHours: row.waitingHours,
    pricingSnapshot: row.pricingSnapshot,
  }))
  const budgetTotal = lines.reduce((sum, line) => sum.add(line.budgetAmount), new Prisma.Decimal(0))
  const termsTemplate = await getQuoteTermsForSnapshot()
  return {
    itinerary,
    clientId: effectiveClientId,
    client: itinerary.client ?? active.find(row => row.clientId === effectiveClientId)?.client ?? null,
    termsTemplate,
    budgetTotal,
    lines,
  }
}

export async function previewServiceQuote(itineraryId: string) {
  const draft = await buildDraft(itineraryId)
  return {
    itineraryId,
    itineraryFolio: draft.itinerary.folio,
    clientId: draft.clientId,
    currency: 'MXN',
    budgetTotal: draft.budgetTotal.toFixed(2),
    lines: draft.lines.map(line => ({
      ...line,
      scheduledAt: line.scheduledAt.toISOString(),
      budgetAmount: line.budgetAmount.toFixed(2),
    })),
  }
}

function generateQuoteFolio(version: number): string {
  const date = businessDateKey().replace(/-/g, '')
  const suffix = crypto.randomUUID().replace(/-/g, '').slice(0, 6).toUpperCase()
  return `COT-${date}-${suffix}-V${version}`
}

function addDays(value: Date, days: number): Date {
  return new Date(value.getTime() + days * 24 * 60 * 60 * 1000)
}

function quoteValidityDays(): number {
  const configured = Number(process.env.QUOTE_VALIDITY_DAYS ?? QUOTE_VALIDITY_DAYS)
  return Number.isInteger(configured) && configured >= 1 && configured <= 90 ? configured : QUOTE_VALIDITY_DAYS
}

function issuerSnapshot() {
  return {
    legalName: process.env.QUOTE_ISSUER_LEGAL_NAME ?? 'DIVOC',
    commercialName: process.env.QUOTE_ISSUER_COMMERCIAL_NAME ?? null,
    rfc: process.env.QUOTE_ISSUER_RFC ?? null,
    address: process.env.QUOTE_ISSUER_ADDRESS ?? null,
    email: process.env.QUOTE_ISSUER_EMAIL ?? process.env.QUOTE_EMAIL_FROM ?? DEFAULT_EMAIL_FROM,
    phone: process.env.QUOTE_ISSUER_PHONE ?? null,
  }
}

function configuredList(value: string | undefined, fallback: string[]): string[] {
  if (!value) return fallback
  return value.split(';').map(item => item.trim()).filter(Boolean)
}

function lineDescription(line: DraftLine): string {
  const labels: Partial<Record<TripCategory, string>> = {
    local: 'Traslado corporativo local',
    cruce: 'Traslado de cruce fronterizo',
    local_el_paso: 'Traslado local en El Paso',
    disposicion: 'Servicio por disposición',
    patrimonial: 'Servicio con indicación patrimonial',
    cruce_express: 'Cruce fronterizo exprés',
    especial_multidia: 'Servicio especial de varios días',
  }
  return line.category ? labels[line.category] ?? 'Servicio de transporte ejecutivo' : 'Servicio de transporte ejecutivo'
}

function buildDocumentSnapshot(
  draft: Awaited<ReturnType<typeof buildDraft>>,
  input: { id: string; folio: string; version: number; publishedAt: Date; publishedByName: string; validUntil: Date },
): QuoteDocumentV1 {
  const timeZone = process.env.QUOTE_TIME_ZONE ?? DEFAULT_TIME_ZONE
  const verificationBaseUrl = process.env.QUOTE_VERIFY_BASE_URL?.replace(/\/$/, '')
  const addendum = (draft.itinerary.quoteTermsAddendum && typeof draft.itinerary.quoteTermsAddendum === 'object'
    && !Array.isArray(draft.itinerary.quoteTermsAddendum)
    ? draft.itinerary.quoteTermsAddendum
    : {}) as { inclusions?: string[]; exclusions?: string[]; additionalCharges?: string; cancellationPolicy?: string }
  const template = draft.termsTemplate
  return {
    schemaVersion: QUOTE_DOCUMENT_SCHEMA_VERSION,
    templateVersion: QUOTE_DOCUMENT_TEMPLATE_VERSION,
    quote: {
      id: input.id,
      folio: input.folio,
      version: input.version,
      status: 'published',
      issuedAt: input.publishedAt.toISOString(),
      validUntil: input.validUntil.toISOString(),
      currency: 'MXN',
      locale: 'es-MX',
      timeZone,
      itineraryFolio: draft.itinerary.folio,
    },
    issuer: issuerSnapshot(),
    customer: {
      legalName: draft.client?.name ?? draft.itinerary.customerName ?? 'Público general',
      commercialName: draft.client?.commercialName ?? draft.itinerary.customerCompany ?? null,
      rfc: draft.client?.rfc ?? null,
      address: draft.client?.address ?? null,
      contactName: draft.client?.contactName ?? null,
      contactRole: draft.client?.contactRole ?? null,
      email: draft.client?.email ?? draft.itinerary.customerEmail ?? null,
      phone: draft.client?.phone ?? draft.itinerary.customerPhone ?? null,
    },
    lines: draft.lines.map(line => ({
      sequence: line.sequence,
      reservationFolio: line.reservationFolio,
      scheduledAt: line.scheduledAt.toISOString(),
      passengerName: line.passengerName,
      pickup: line.pickup,
      dropoff: line.dropoff,
      category: line.category,
      passengers: line.passengers,
      vehicleClass: line.vehicleClass,
      description: lineDescription(line),
      quantity: '1',
      unit: 'servicio',
      unitPrice: line.budgetAmount.toFixed(2),
      amount: line.budgetAmount.toFixed(2),
      waitingHours: line.waitingHours?.toFixed(2) ?? '0.00',
      pricingSnapshot: line.pricingSnapshot as Record<string, unknown> | null,
    })),
    totals: {
      subtotal: draft.budgetTotal.toFixed(2),
      discount: '0.00',
      taxes: [],
      total: draft.budgetTotal.toFixed(2),
      taxDisclosure: process.env.QUOTE_TAX_DISCLOSURE
        ?? template.taxDisclosure
        ?? 'Impuestos no desglosados. El tratamiento aplicable se confirmará antes de la aceptación.',
    },
    terms: {
      paymentTerms: draft.client?.paymentTerms ?? null,
      inclusions: [...configuredList(process.env.QUOTE_INCLUSIONS, template.inclusions), ...(addendum.inclusions ?? [])],
      exclusions: [...configuredList(process.env.QUOTE_EXCLUSIONS, template.exclusions), ...(addendum.exclusions ?? [])],
      additionalCharges: [process.env.QUOTE_ADDITIONAL_CHARGES ?? template.additionalCharges, addendum.additionalCharges]
        .filter(Boolean).join('\n') || null,
      cancellationPolicy: [process.env.QUOTE_CANCELLATION_POLICY ?? template.cancellationPolicy, addendum.cancellationPolicy]
        .filter(Boolean).join('\n') || null,
      templateVersion: template.version,
    },
    publishedBy: { name: input.publishedByName },
    acceptance: null,
    verification: {
      code: `${input.folio}:${input.version}`,
      url: verificationBaseUrl ? `${verificationBaseUrl}/${encodeURIComponent(input.id)}` : null,
    },
  }
}

function quoteDocumentFromJson(value: Prisma.JsonValue): QuoteDocumentV1 {
  if (!value || typeof value !== 'object' || Array.isArray(value)
    || value.schemaVersion !== QUOTE_DOCUMENT_SCHEMA_VERSION
    || typeof value.templateVersion !== 'string') {
    throw Object.assign(new Error('La cotización no contiene un snapshot documental compatible'), { statusCode: 500 })
  }
  return value as unknown as QuoteDocumentV1
}

function pdfHash(pdf: Buffer): string {
  return crypto.createHash('sha256').update(pdf).digest('hex')
}

async function findSupersedingQuote(itineraryId: string, version: number) {
  return prisma.serviceQuote.findFirst({
    where: { itineraryId, version: { gt: version }, status: { not: 'cancelled' } },
    orderBy: { version: 'desc' },
    select: { id: true, version: true },
  })
}

export async function publishServiceQuote(
  itineraryId: string,
  userId: string,
  ip: string | null,
): Promise<ServiceQuoteView> {
  const draft = await buildDraft(itineraryId)
  const publisher = await prisma.user.findUnique({ where: { id: userId }, select: { name: true } })
  const previous = await prisma.serviceQuote.findFirst({
    where: { itineraryId },
    orderBy: { version: 'desc' },
    select: { version: true },
  })
  const version = (previous?.version ?? 0) + 1
  const quoteId = crypto.randomUUID()
  const folio = generateQuoteFolio(version)
  const publishedAt = new Date()
  const validUntil = addDays(publishedAt, quoteValidityDays())
  const snapshot = buildDocumentSnapshot(draft, {
    id: quoteId,
    folio,
    version,
    publishedAt,
    publishedByName: publisher?.name ?? 'DIVOC Operaciones',
    validUntil,
  })
  const publishedPdf = await renderQuoteDocument(snapshot)
  const publishedPdfSha256 = pdfHash(publishedPdf)
  const quote = await prisma.$transaction(async tx => {
    const created = await tx.serviceQuote.create({
      data: {
        id: quoteId,
        folio,
        version,
        itineraryId,
        clientId: draft.clientId,
        budgetTotal: draft.budgetTotal,
        snapshot: snapshot as unknown as Prisma.InputJsonObject,
        schemaVersion: QUOTE_SCHEMA_VERSION,
        templateVersion: QUOTE_DOCUMENT_TEMPLATE_VERSION,
        validUntil,
        publishedPdfData: publishedPdf,
        publishedPdfSha256,
        publishedAt,
        publishedById: userId,
        lines: {
          create: draft.lines.map(line => ({
            reservationId: line.reservationId,
            sequence: line.sequence,
            reservationFolio: line.reservationFolio,
            scheduledAt: line.scheduledAt,
            passengerName: line.passengerName,
            pickup: line.pickup,
            dropoff: line.dropoff,
            category: line.category,
            passengers: line.passengers,
            vehicleClass: line.vehicleClass,
            vehiclePlate: line.vehiclePlate,
            terminalStatus: line.terminalStatus,
            budgetAmount: line.budgetAmount,
          })),
        },
        deliveries: draft.clientId ? {
          create: {
            channel: 'portal',
            status: 'sent',
            sentAt: publishedAt,
            sentById: userId,
            pdfSha256: publishedPdfSha256,
          },
        } : undefined,
      },
      select: quoteSelect,
    })
    await tx.auditLog.create({
      data: {
        action: 'CREATE',
        resource: 'service_quote',
        resourceId: created.id,
        userId,
        ip: ip ?? undefined,
        payload: {
          folio: created.folio,
          itineraryId,
          version,
          budgetTotal: created.budgetTotal.toString(),
          documentSha256: publishedPdfSha256,
        } satisfies Prisma.InputJsonObject,
      },
    })
    return created
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
  return serializeServiceQuote(quote)
}

export async function getLatestQuoteForItinerary(itineraryId: string): Promise<ServiceQuoteView | null> {
  const quote = await prisma.serviceQuote.findFirst({
    where: { itineraryId, status: { not: 'cancelled' } },
    orderBy: { version: 'desc' },
    select: quoteSelect,
  })
  return quote ? serializeServiceQuote(quote) : null
}

export async function getServiceQuote(quoteId: string): Promise<ServiceQuoteView> {
  const quote = await prisma.serviceQuote.findUnique({ where: { id: quoteId }, select: quoteSelect })
  if (!quote) throw Object.assign(new Error('Cotización no encontrada'), { statusCode: 404 })
  return serializeServiceQuote(quote)
}

export async function getServiceQuotePdf(quoteId: string): Promise<{ filename: string; pdf: Buffer; sha256: string }> {
  const quote = await prisma.serviceQuote.findUnique({
    where: { id: quoteId },
    select: {
      id: true,
      folio: true,
      snapshot: true,
      acceptedAt: true,
      acceptedBy: { select: { name: true } },
      publishedPdfData: true,
      publishedPdfSha256: true,
      acceptedPdfData: true,
      acceptedPdfSha256: true,
    },
  })
  if (!quote) throw Object.assign(new Error('Cotización no encontrada'), { statusCode: 404 })

  const acceptedArtifact = Boolean(quote.acceptedAt && quote.acceptedBy)
  const storedData = acceptedArtifact ? quote.acceptedPdfData : quote.publishedPdfData
  const storedHash = acceptedArtifact ? quote.acceptedPdfSha256 : quote.publishedPdfSha256
  if (storedData && storedHash) {
    return { filename: `cotizacion-${quote.folio}`, pdf: Buffer.from(storedData), sha256: storedHash }
  }

  const document = structuredClone(quoteDocumentFromJson(quote.snapshot))
  if (acceptedArtifact) {
    document.quote.status = 'accepted'
    document.acceptance = {
      acceptedAt: quote.acceptedAt!.toISOString(),
      acceptedByName: quote.acceptedBy!.name,
      channel: 'Portal DIVOC',
    }
  }
  const pdf = await renderQuoteDocument(document)
  const sha256 = pdfHash(pdf)
  await prisma.serviceQuote.update({
    where: { id: quoteId },
    data: acceptedArtifact
      ? { acceptedPdfData: pdf, acceptedPdfSha256: sha256 }
      : { publishedPdfData: pdf, publishedPdfSha256: sha256 },
  })
  return { filename: `cotizacion-${quote.folio}`, pdf, sha256 }
}

export async function currentQuoteHasUnpublishedChanges(itineraryId: string, quote: ServiceQuoteView | null): Promise<boolean> {
  if (!quote || quote.status === 'cancelled') return false
  let preview: Awaited<ReturnType<typeof previewServiceQuote>>
  try {
    preview = await previewServiceQuote(itineraryId)
  } catch {
    return true
  }
  const normalize = (line: { reservationId?: string | null; sequence: number; reservationFolio: string; scheduledAt: string; passengerName: string; pickup: string; dropoff: string; category: unknown; passengers: number; vehicleClass: unknown; vehiclePlate?: string | null; terminalStatus: string; budgetAmount: string }) => ({
    reservationId: line.reservationId ?? null,
    sequence: line.sequence,
    reservationFolio: line.reservationFolio,
    scheduledAt: line.scheduledAt,
    passengerName: line.passengerName,
    pickup: line.pickup,
    dropoff: line.dropoff,
    category: line.category ?? null,
    passengers: line.passengers,
    vehicleClass: line.vehicleClass ?? null,
    vehiclePlate: line.vehiclePlate ?? null,
    terminalStatus: line.terminalStatus,
    budgetAmount: Number(line.budgetAmount).toFixed(2),
  })
  return JSON.stringify(preview.lines.map(normalize)) !== JSON.stringify(quote.lines.map(normalize))
    || Number(preview.budgetTotal).toFixed(2) !== Number(quote.budgetTotal).toFixed(2)
}

export async function acceptServiceQuoteForClient(
  quoteId: string,
  userId: string,
  clientId: string,
  ip: string | null,
): Promise<ServiceQuoteView> {
  const existing = await prisma.serviceQuote.findFirst({
    where: { id: quoteId, clientId },
    select: {
      id: true,
      folio: true,
      status: true,
      itineraryId: true,
      itinerary: { select: { folio: true } },
      clientId: true,
      currency: true,
      budgetTotal: true,
      version: true,
      validUntil: true,
      snapshot: true,
      lines: {
        orderBy: { sequence: 'asc' },
        take: 1,
        select: { reservationId: true },
      },
    },
  })
  if (!existing) throw Object.assign(new Error('Cotización no encontrada'), { statusCode: 404 })
  if (existing.status === 'cancelled') throw Object.assign(new Error('La cotización está cancelada'), { statusCode: 409 })
  if (existing.status === 'accepted') throw Object.assign(new Error('La cotización ya fue aceptada'), { statusCode: 409 })
  if (existing.validUntil && existing.validUntil.getTime() <= Date.now()) {
    throw Object.assign(new Error('La cotización venció'), { statusCode: 409 })
  }
  const superseding = await findSupersedingQuote(existing.itineraryId, existing.version)
  if (superseding && superseding.version > existing.version) {
    throw Object.assign(new Error('La cotización fue reemplazada por una versión posterior'), { statusCode: 409 })
  }
  const acceptingUser = await prisma.user.findUnique({ where: { id: userId }, select: { name: true } })
  const acceptedAt = new Date()
  const acceptedDocument = structuredClone(quoteDocumentFromJson(existing.snapshot))
  acceptedDocument.quote.status = 'accepted'
  acceptedDocument.acceptance = {
    acceptedAt: acceptedAt.toISOString(),
    acceptedByName: acceptingUser?.name ?? 'Cliente autorizado',
    channel: 'Portal DIVOC',
  }
  const acceptedPdf = await renderQuoteDocument(acceptedDocument)
  const acceptedPdfSha256 = pdfHash(acceptedPdf)
  const result = await prisma.$transaction(async tx => {
    const claimed = await tx.serviceQuote.updateMany({
      where: { id: quoteId, status: 'published', acceptedAt: null },
      data: {
        status: 'accepted',
        acceptedAt,
        acceptedById: userId,
        acceptanceSource: 'client_portal',
        acceptanceChannel: 'portal',
        acceptedPdfData: acceptedPdf,
        acceptedPdfSha256,
      },
    })
    if (claimed.count !== 1) {
      throw Object.assign(new Error('La cotización ya no está disponible para aceptación'), { statusCode: 409 })
    }
    await tx.itinerary.update({ where: { id: existing.itineraryId }, data: { designStatus: 'quote_approved' } })
    await tx.auditLog.create({
      data: {
        action: 'UPDATE',
        resource: 'service_quote',
        resourceId: quoteId,
        userId,
        ip: ip ?? undefined,
        payload: { status: 'accepted', documentSha256: acceptedPdfSha256 } satisfies Prisma.InputJsonObject,
      },
    })
    const notification = await tx.notification.create({
      data: {
        type: 'service_quote_accepted',
        status: 'pending',
        severity: 'info',
        title: 'Cotización aceptada',
        message: `El cliente aceptó la cotización ${existing.folio} del servicio ${existing.itinerary.folio}.`,
        dedupeKey: `service-quote-accepted:${quoteId}`,
        reservationId: existing.lines[0]?.reservationId ?? null,
        clientId: existing.clientId,
        data: {
          quoteId,
          quoteFolio: existing.folio,
          quoteVersion: existing.version,
          itineraryId: existing.itineraryId,
          itineraryFolio: existing.itinerary.folio,
          budgetTotal: existing.budgetTotal.toFixed(2),
          currency: existing.currency,
          acceptedAt: acceptedAt.toISOString(),
        } satisfies Prisma.InputJsonObject,
      },
      select: notificationSelect,
    })
    const quote = await tx.serviceQuote.findUniqueOrThrow({ where: { id: quoteId }, select: quoteSelect })
    return { quote, notification }
  })
  emitToOps('notification:created', result.notification)
  emitDashboardUpdate('service_quote:accepted')
  return serializeServiceQuote(result.quote)
}

export async function acceptServiceQuoteManually(
  quoteId: string,
  data: ManualQuoteAcceptancePayload,
  userId: string,
  ip: string | null,
): Promise<ServiceQuoteView> {
  const existing = await prisma.serviceQuote.findUnique({
    where: { id: quoteId },
    select: {
      id: true, folio: true, status: true, itineraryId: true, clientId: true, currency: true,
      budgetTotal: true, version: true, validUntil: true, snapshot: true,
      itinerary: { select: { folio: true, customerName: true } },
      lines: { orderBy: { sequence: 'asc' }, take: 1, select: { reservationId: true } },
    },
  })
  if (!existing) throw Object.assign(new Error('Cotización no encontrada'), { statusCode: 404 })
  if (existing.clientId) throw Object.assign(new Error('La aprobación manual solo aplica a público general'), { statusCode: 409 })
  if (existing.status !== 'published') throw Object.assign(new Error('La cotización ya no está disponible para aceptación'), { statusCode: 409 })
  if (existing.validUntil.getTime() <= Date.now()) throw Object.assign(new Error('La cotización venció'), { statusCode: 409 })
  const superseding = await findSupersedingQuote(existing.itineraryId, existing.version)
  if (superseding) throw Object.assign(new Error('La cotización fue reemplazada por una versión posterior'), { statusCode: 409 })

  const acceptingUser = await prisma.user.findUnique({ where: { id: userId }, select: { name: true } })
  const acceptedAt = new Date()
  const acceptedDocument = structuredClone(quoteDocumentFromJson(existing.snapshot))
  acceptedDocument.quote.status = 'accepted'
  acceptedDocument.acceptance = {
    acceptedAt: acceptedAt.toISOString(),
    acceptedByName: acceptingUser?.name ?? 'DIVOC Reservaciones',
    channel: `Registro manual: ${data.channel}`,
  }
  const acceptedPdf = await renderQuoteDocument(acceptedDocument)
  const acceptedPdfSha256 = pdfHash(acceptedPdf)
  const result = await prisma.$transaction(async tx => {
    const claimed = await tx.serviceQuote.updateMany({
      where: { id: quoteId, status: 'published', acceptedAt: null },
      data: {
        status: 'accepted', acceptedAt, acceptedById: userId,
        acceptanceSource: 'ops_manual', acceptanceChannel: data.channel, acceptanceNote: data.note,
        acceptedPdfData: acceptedPdf, acceptedPdfSha256,
      },
    })
    if (claimed.count !== 1) throw Object.assign(new Error('La cotización ya no está disponible para aceptación'), { statusCode: 409 })
    await tx.itinerary.update({ where: { id: existing.itineraryId }, data: { designStatus: 'quote_approved' } })
    await tx.auditLog.create({
      data: {
        action: 'UPDATE', resource: 'service_quote', resourceId: quoteId, userId, ip: ip ?? undefined,
        payload: { status: 'accepted', source: 'ops_manual', channel: data.channel, note: data.note, documentSha256: acceptedPdfSha256 },
      },
    })
    const notification = await tx.notification.create({
      data: {
        type: 'service_quote_accepted', status: 'pending', severity: 'info',
        title: 'Cotización aprobada manualmente',
        message: `${acceptingUser?.name ?? 'Reservaciones'} registró la aprobación de ${existing.folio} para ${existing.itinerary.customerName ?? 'público general'}.`,
        dedupeKey: `service-quote-accepted:${quoteId}`,
        reservationId: existing.lines[0]?.reservationId ?? null,
        data: {
          quoteId, quoteFolio: existing.folio, quoteVersion: existing.version,
          itineraryId: existing.itineraryId, itineraryFolio: existing.itinerary.folio,
          budgetTotal: existing.budgetTotal.toFixed(2), currency: existing.currency,
          acceptedAt: acceptedAt.toISOString(), source: 'ops_manual', channel: data.channel,
        } satisfies Prisma.InputJsonObject,
      },
      select: notificationSelect,
    })
    const quote = await tx.serviceQuote.findUniqueOrThrow({ where: { id: quoteId }, select: quoteSelect })
    return { quote, notification }
  })
  emitToOps('notification:created', result.notification)
  emitDashboardUpdate('service_quote:accepted_manual')
  return serializeServiceQuote(result.quote)
}

type ProviderResult = { ok: boolean; error?: string }

async function sendViaProvider(input: { to: string; subject: string; html: string; pdf: Buffer; filename: string }): Promise<ProviderResult> {
  const from = process.env.QUOTE_EMAIL_FROM ?? process.env.EMAIL_FROM ?? DEFAULT_EMAIL_FROM
  const provider = process.env.EMAIL_PROVIDER
  const resendKey = process.env.RESEND_API_KEY
  const sendgridKey = process.env.SENDGRID_API_KEY
  if (provider === 'sendgrid' || sendgridKey) {
    if (!sendgridKey) return { ok: false, error: 'Configura SENDGRID_API_KEY para enviar cotizaciones' }
    const response = await fetch('https://api.sendgrid.com/v3/mail/send', {
      method: 'POST',
      headers: { Authorization: `Bearer ${sendgridKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        personalizations: [{ to: [{ email: input.to }] }],
        from: { email: from },
        subject: input.subject,
        content: [{ type: 'text/html', value: input.html }],
        attachments: [{
          content: input.pdf.toString('base64'),
          filename: `${input.filename}.pdf`,
          type: 'application/pdf',
          disposition: 'attachment',
        }],
      }),
    })
    return response.ok ? { ok: true } : { ok: false, error: `SendGrid respondió ${response.status}` }
  }
  if (provider === 'resend' || resendKey) {
    if (!resendKey) return { ok: false, error: 'Configura RESEND_API_KEY para enviar cotizaciones' }
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from,
        to: input.to,
        subject: input.subject,
        html: input.html,
        attachments: [{ filename: `${input.filename}.pdf`, content: input.pdf.toString('base64') }],
      }),
    })
    return response.ok ? { ok: true } : { ok: false, error: `Resend respondió ${response.status}` }
  }
  return { ok: false, error: 'Configura EMAIL_PROVIDER=resend|sendgrid y su API key para enviar cotizaciones' }
}

export async function sendServiceQuoteEmail(
  quoteId: string,
  userId: string,
  ip: string | null,
  recipientOverride?: string,
): Promise<ServiceQuoteView> {
  const quote = await prisma.serviceQuote.findUnique({
    where: { id: quoteId },
    select: {
      id: true,
      folio: true,
      status: true,
      itineraryId: true,
      version: true,
      validUntil: true,
      budgetTotal: true,
      itinerary: { select: { customerEmail: true, customerName: true } },
      client: { select: { email: true, apContactEmail: true, name: true } },
    },
  })
  if (!quote) throw Object.assign(new Error('Cotización no encontrada'), { statusCode: 404 })
  if (quote.status === 'cancelled') throw Object.assign(new Error('La cotización está cancelada'), { statusCode: 409 })
  if (quote.status === 'published' && quote.validUntil && quote.validUntil.getTime() <= Date.now()) {
    throw Object.assign(new Error('La cotización venció'), { statusCode: 409 })
  }
  const superseding = await findSupersedingQuote(quote.itineraryId, quote.version)
  if (quote.status === 'published' && superseding && superseding.version > quote.version) {
    throw Object.assign(new Error('La cotización fue reemplazada por una versión posterior'), { statusCode: 409 })
  }
  const recipient = recipientOverride ?? quote.client?.apContactEmail ?? quote.client?.email ?? quote.itinerary.customerEmail
  if (!recipient) throw Object.assign(new Error('El cliente no tiene correo configurado'), { statusCode: 422 })

  const delivery = await prisma.quoteDelivery.create({
    data: { quoteId, channel: 'email', status: 'queued', recipient, sentById: userId },
    select: { id: true },
  })

  const artifact = await getServiceQuotePdf(quoteId)
  const pdf = artifact.pdf
  const pdfSha256 = artifact.sha256
  const result = await sendViaProvider({
    to: recipient,
    subject: `Cotización ${quote.folio} - DIVOC`,
    html: `<p>Hola ${quote.client?.name ?? quote.itinerary.customerName ?? ''},</p><p>Adjuntamos la cotización ${quote.folio} por ${quote.budgetTotal.toFixed(2)} MXN.</p>${quote.client ? '<p>También está disponible en el portal de cliente.</p>' : '<p>Responde a este correo o comunícate con Reservaciones para registrar tu aprobación.</p>'}`,
    pdf,
    filename: artifact.filename,
  })

  const updated = await prisma.$transaction(async tx => {
    await tx.quoteDelivery.update({
      where: { id: delivery.id },
      data: result.ok
        ? { status: 'sent', sentAt: new Date(), pdfSha256 }
        : { status: 'failed', error: result.error ?? 'No fue posible enviar la cotización', pdfSha256 },
    })
    await tx.auditLog.create({
      data: {
        action: 'UPDATE',
        resource: 'service_quote',
        resourceId: quoteId,
        userId,
        ip: ip ?? undefined,
        payload: { emailRecipient: recipient, sent: result.ok, error: result.error } satisfies Prisma.InputJsonObject,
      },
    })
    if (result.ok) {
      await tx.itinerary.update({ where: { id: quote.itineraryId }, data: { designStatus: 'quote_sent' } })
    }
    return tx.serviceQuote.findUniqueOrThrow({ where: { id: quoteId }, select: quoteSelect })
  })
  if (!result.ok) throw Object.assign(new Error(result.error ?? 'No fue posible enviar la cotización'), { statusCode: 422 })
  return serializeServiceQuote(updated)
}

export async function canClientAccessServiceQuote(userId: string, quoteId: string): Promise<{ clientId: string; quote: ServiceQuoteView } | null> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { clientId: true } })
  if (!user?.clientId) return null
  const quote = await prisma.serviceQuote.findFirst({
    where: { id: quoteId, clientId: user.clientId, status: { not: 'cancelled' } },
    select: quoteSelect,
  })
  return quote ? { clientId: user.clientId, quote: serializeServiceQuote(quote) } : null
}
