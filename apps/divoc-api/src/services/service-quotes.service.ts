import { commercialDocumentEmail } from './commercial-document-contact'
import { DIVOC_EMAIL_LOGO } from '../assets/divoc-email-logo'
import { QUOTE_EMAIL_LOGO_CID, renderQuoteEmail } from './quote-email-renderer'
import { convertCommercialQuotation } from './quotation-conversion.service'
import { quotationDraftSchema } from '@divoc/shared-types'
import { readForaneoPricing } from '@divoc/shared-types'
import crypto from 'crypto'
import { prisma, Prisma } from '@divoc/db'
import type {
  DirectPaymentMethod,
  ManualQuoteAcceptancePayload,
  PublicQuoteAcceptanceState,
  PublicQuoteAcceptanceView,
  RateVehicleClass,
  ReservationStatus,
  ServiceQuoteView,
  TripCategory,
} from '@divoc/shared-types'
import { businessDateKey, DIRECT_PAYMENT_METHODS, resolveVehicleClass } from '@divoc/shared-types'
import { emitDashboardUpdate, emitToOps } from '../realtime/socket'
import { notificationSelect } from './notifications.service'
import { getQuoteTermsForSnapshot } from './quote-terms.service'
import {
  QUOTE_DOCUMENT_SCHEMA_VERSION,
  QUOTE_DOCUMENT_TEMPLATE_VERSION,
  renderQuoteDocument,
  type QuoteDocumentV1,
} from './quote-document-renderer'
import { convertApprovedRequestToReservations } from './reservations.service'
import { syncPaymentRequestForReservation, syncPaymentRequestInTransaction } from './advance-payments.service'
import { advanceBasisPaymentTerms, assertQuoteAdvanceRequestsPositive, buildQuoteAdvanceBasis, readQuoteAdvanceBasis } from './quote-advance-basis'
import {
  microsoftGraphEmailConfigured,
  reservationsTeamEmail,
  sendMicrosoftGraphEmail,
} from './microsoft-graph-email.service'
import {
  resolveQuoteContractTerms,
  resolveQuotePricing,
  resolveRegisteredWaitingTime,
} from './quote-pricing.service'

const EXCLUDED_STATUSES = ['cancelled', 'no_show', 'merged'] as const
const DEFAULT_EMAIL_FROM = 'divocte@outlook.com'
const QUOTE_SCHEMA_VERSION = 2
const QUOTE_VALIDITY_DAYS = 15
const DEFAULT_TIME_ZONE = 'America/Ciudad_Juarez'

function asDirectPaymentMethod(value: string | null): DirectPaymentMethod | null {
  return value && DIRECT_PAYMENT_METHODS.includes(value as DirectPaymentMethod)
    ? value as DirectPaymentMethod
    : null
}

function foraneoSegmentsFromSnapshot(snapshot: unknown): NonNullable<ServiceQuoteView['foraneoSegments']> {
  const document = snapshot as { totals?: { financialBreakdown?: { foraneoSegments?: NonNullable<ServiceQuoteView['foraneoSegments']> } } } | null
  return (document?.totals?.financialBreakdown?.foraneoSegments ?? []).filter(row => readForaneoPricing(row.pricing))
}

const quoteSelect = {
  snapshot: true,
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
  acceptanceRecipient: true,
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
      paymentMethod: true,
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
      acceptanceTokenExpiresAt: true,
      acceptanceTokenUsedAt: true,
      acceptanceTokenRevokedAt: true,
    },
  },
} as const

type QuoteRow = Prisma.ServiceQuoteGetPayload<{ select: typeof quoteSelect }>

export function serializeServiceQuote(quote: Omit<QuoteRow, 'snapshot'> & { snapshot?: Prisma.JsonValue }): ServiceQuoteView {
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
    foraneoSegments: foraneoSegmentsFromSnapshot(quote.snapshot),
    publishedAt: quote.publishedAt.toISOString(),
    validUntil: quote.validUntil.toISOString(),
    publishedByName: quote.publishedBy.name,
    acceptedAt: quote.acceptedAt?.toISOString() ?? null,
    acceptedByName: quote.acceptedBy?.name ?? null,
    acceptanceSource: quote.acceptanceSource,
    acceptanceChannel: quote.acceptanceChannel,
    acceptanceNote: quote.acceptanceNote,
    acceptanceRecipient: quote.acceptanceRecipient,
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
      paymentMethod: asDirectPaymentMethod(line.paymentMethod),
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
      acceptanceLinkExpiresAt: delivery.acceptanceTokenExpiresAt?.toISOString() ?? null,
      acceptanceLinkUsedAt: delivery.acceptanceTokenUsedAt?.toISOString() ?? null,
      acceptanceLinkRevokedAt: delivery.acceptanceTokenRevokedAt?.toISOString() ?? null,
    })),
  }
}

type DraftLine = {
  reservationId: string
  requestSegmentId: string | null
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
  paymentType: string
  paymentMethod: DirectPaymentMethod | null
  waitingHours: Prisma.Decimal | null
  pricingSnapshot: Prisma.JsonValue
  stops: Array<{
    sequence: number
    address: string
    lat: Prisma.Decimal | null
    lng: Prisma.Decimal | null
    placeId: string | null
    countryCode: string | null
    plannedAt: Date
  }>
  passengerAssignments: Array<{
    itineraryPassenger: { sequence: number; name: string; phone: string | null; email: string | null }
    pickupStop: { sequence: number } | null
    dropoffStop: { sequence: number } | null
  }>
}

type QuoteDraftDb = Pick<Prisma.TransactionClient, 'itinerary' | 'quoteTermsTemplate'>

async function buildDraft(itineraryId: string, db: QuoteDraftDb = prisma) {
  const itinerary = await db.itinerary.findUnique({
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
      commercialDraft: true, commercialRevision: true, quotationRejectionReason: true,
      quotePricing: true,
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
          contractType: true,
          vatRate: true,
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
          foraneoPricing: true,
          passengers: true,
          budgetAmount: true,
          paymentType: true,
          authorizedPaymentMethod: true,
          waitingHours: true,
          pricingSnapshot: true,
          requestedVehicleClass: true,
          service: { select: { id: true } },
          events: {
            where: { type: 'financial_closed' },
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: { metadata: true },
          },
          sourceRequest: { select: { folio: true } },
          requestSegment: { select: { id: true, sequence: true } },
          stops: {
            orderBy: { sequence: 'asc' },
            select: {
              sequence: true, address: true, lat: true, lng: true, placeId: true,
              countryCode: true, plannedAt: true,
            },
          },
          passengerAssignments: {
            orderBy: { itineraryPassenger: { sequence: 'asc' } },
            select: {
              itineraryPassenger: { select: { sequence: true, name: true, phone: true, email: true } },
              pickupStop: { select: { sequence: true } },
              dropoffStop: { select: { sequence: true } },
            },
          },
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
  const incompleteForaneo = active.find(row => row.category === 'foraneo' && !readForaneoPricing(row.foraneoPricing))
  if (incompleteForaneo) throw Object.assign(new Error(`Capture distancia y conceptos del tramo ${incompleteForaneo.folio}`), { statusCode: 422 })
  const missing = active.find(row => row.budgetAmount == null)
  if (missing) throw Object.assign(new Error(`El tramo ${missing.folio} no tiene presupuesto capturado`), { statusCode: 422 })

  const lines: DraftLine[] = active.map(row => ({
    reservationId: row.id,
    requestSegmentId: row.requestSegment?.id ?? null,
    sequence: row.itinerarySequence,
    reservationFolio: itinerary.commercialDraft ? `${itinerary.folio}/T${String(row.itinerarySequence).padStart(2, '0')}` : row.sourceRequest && row.requestSegment
      ? `${row.sourceRequest.folio}/T${String(row.requestSegment.sequence).padStart(2, '0')}`
      : row.folio,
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
    paymentType: row.paymentType,
    paymentMethod: row.paymentType === 'direct'
      ? asDirectPaymentMethod(row.authorizedPaymentMethod)
      : null,
    waitingHours: row.waitingHours,
    pricingSnapshot: row.pricingSnapshot,
    stops: row.stops ?? [],
    passengerAssignments: row.passengerAssignments ?? [],
  }))
  const baseTariffTotal = lines.reduce((sum, line) => sum.add(line.budgetAmount), new Prisma.Decimal(0))
  const contractTerms = resolveQuoteContractTerms(itinerary.client)
  const registeredWaitingTime = resolveRegisteredWaitingTime(active)
  const quotePricing = resolveQuotePricing(
    baseTariffTotal,
    itinerary.quotePricing,
    contractTerms,
    registeredWaitingTime.total,
    active,
  )
  const budgetTotal = quotePricing ? new Prisma.Decimal(quotePricing.invoiceTotal) : baseTariffTotal
  const termsTemplate = await getQuoteTermsForSnapshot(db)
  return {
    itinerary,
    clientId: effectiveClientId,
    client: itinerary.client ?? active.find(row => row.clientId === effectiveClientId)?.client ?? null,
    termsTemplate,
    baseTariffTotal,
    quotePricing,
    registeredWaitingTime,
    budgetTotal,
    lines,
  }
}

type FingerprintLine = {
  sequence: number
  reservationFolio: string
  scheduledAt: Date | string
  passengerName: string
  pickup: string
  dropoff: string
  category: TripCategory | null
  passengers: number
  vehicleClass: RateVehicleClass | null
  vehiclePlate: string | null
  terminalStatus: ReservationStatus
  budgetAmount: Prisma.Decimal | string
  paymentMethod: DirectPaymentMethod | null
  stops?: DraftLine['stops']
  passengerAssignments?: DraftLine['passengerAssignments']
}

function fingerprintDesign(
  lines: FingerprintLine[],
  budgetTotal: Prisma.Decimal | string,
  includeDetails = true,
  quotePricing?: Awaited<ReturnType<typeof buildDraft>>['quotePricing'],
  includePaymentMethod = true,
): string {
  const normalized = {
    budgetTotal: new Prisma.Decimal(budgetTotal).toFixed(2),
    quotePricing: quotePricing ? {
      ...(quotePricing.calculationVersion ? { calculationVersion: quotePricing.calculationVersion,
        serviceBaseAmount: quotePricing.serviceBaseAmount, nightBaseAmount: quotePricing.nightBaseAmount,
        nightAmount: quotePricing.nightAmount, nightPercent: quotePricing.nightPercent } : {}),
      baseTariffCost: quotePricing.baseTariffCost,
      ...(quotePricing.foraneoSegments?.length ? { foraneoSegments: quotePricing.foraneoSegments.map(row => ({ reservationId: row.reservationId, distanceKm: row.pricing.distanceKm, ratePerKm: row.pricing.ratePerKm, concepts: row.pricing.concepts })) } : {}),
      servicePercent: quotePricing.servicePercent,
      serviceAmount: quotePricing.serviceAmount,
      tolls: quotePricing.tolls,
      floorFee: quotePricing.floorFee,
      pets: quotePricing.pets,
      additionalPurchases: quotePricing.additionalPurchases,
      waitingTime: quotePricing.waitingTime,
      vatPercent: quotePricing.vatPercent,
      vatAmount: quotePricing.vatAmount,
      invoiceTotal: quotePricing.invoiceTotal,
      ...(quotePricing.discount.type !== 'none' ? { discount: quotePricing.discount } : {}),
    } : null,
    lines: lines.map(line => ({
      sequence: line.sequence,
      reservationFolio: line.reservationFolio,
      scheduledAt: line.scheduledAt instanceof Date ? line.scheduledAt.toISOString() : line.scheduledAt,
      passengerName: line.passengerName,
      pickup: line.pickup,
      dropoff: line.dropoff,
      category: line.category,
      passengers: line.passengers,
      vehicleClass: line.vehicleClass,
      vehiclePlate: line.vehiclePlate,
      terminalStatus: line.terminalStatus,
      budgetAmount: new Prisma.Decimal(line.budgetAmount).toFixed(2),
      ...(includePaymentMethod ? { paymentMethod: line.paymentMethod } : {}),
      ...(includeDetails ? {
        stops: (line.stops ?? []).map(stop => ({
          sequence: stop.sequence,
          address: stop.address,
          lat: stop.lat?.toString() ?? null,
          lng: stop.lng?.toString() ?? null,
          placeId: stop.placeId,
          countryCode: stop.countryCode,
          plannedAt: stop.plannedAt.toISOString(),
        })),
        passengerAssignments: (line.passengerAssignments ?? []).map(assignment => ({
          sequence: assignment.itineraryPassenger.sequence,
          name: assignment.itineraryPassenger.name,
          phone: assignment.itineraryPassenger.phone,
          email: assignment.itineraryPassenger.email,
          pickupStopSequence: assignment.pickupStop?.sequence ?? null,
          dropoffStopSequence: assignment.dropoffStop?.sequence ?? null,
        })),
      } : {}),
    })),
  }
  return crypto.createHash('sha256').update(JSON.stringify(normalized)).digest('hex')
}

export async function previewServiceQuote(itineraryId: string, db: QuoteDraftDb = prisma) {
  const draft = await buildDraft(itineraryId, db)
  return {
    itineraryId,
    itineraryFolio: draft.itinerary.folio,
    clientId: draft.clientId,
    currency: 'MXN',
    budgetTotal: draft.budgetTotal.toFixed(2),
    pricingBreakdown: draft.quotePricing,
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
    email: commercialDocumentEmail(),
    phone: process.env.QUOTE_ISSUER_PHONE ?? null,
  }
}

function configuredList(value: string | undefined, fallback: string[]): string[] {
  if (!value) return fallback
  return value.split(';').map(item => item.trim()).filter(Boolean)
}

function lineDescription(line: DraftLine): string {
  const labels: Partial<Record<TripCategory, string>> = {
    foraneo: 'Servicio foráneo',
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
  const commercial = draft.itinerary.commercialDraft ? quotationDraftSchema.parse(draft.itinerary.commercialDraft) : null
  const advancePaymentBasis = buildQuoteAdvanceBasis(draft.budgetTotal.toFixed(2), draft.lines.map(line => ({
    sequence: line.sequence, budgetAmount: line.budgetAmount.toFixed(2), paymentType: line.paymentType,
  })))
  assertQuoteAdvanceRequestsPositive(advancePaymentBasis)
  return {
    advancePaymentBasis,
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
      contactName: commercial?.customerName ?? draft.client?.contactName ?? null,
      contactRole: draft.client?.contactRole ?? null,
      email: commercial?.customerEmail || draft.client?.email || draft.itinerary.customerEmail || null,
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
      quotedWaiting: {
        version: 'registered-waiting.v1',
        amount: draft.registeredWaitingTime.segments.find(row => row.reservationId === line.reservationId)?.amount
          ?? (draft.registeredWaitingTime.segments.some(row => row.reservationId === line.reservationId) ? null : '0.00'),
      },
      pricingSnapshot: line.pricingSnapshot as Record<string, unknown> | null,
    })),
    totals: {
      subtotal: draft.quotePricing?.preDiscountSubtotal ?? draft.budgetTotal.toFixed(2),
      discount: draft.quotePricing?.discount.amount ?? '0.00',
      taxes: draft.quotePricing ? [{
        label: 'IVA',
        rate: `${draft.quotePricing.vatPercent}%`,
        amount: draft.quotePricing.vatAmount,
      }] : [],
      total: draft.budgetTotal.toFixed(2),
      financialBreakdown: draft.quotePricing ? {
        ...(draft.quotePricing.calculationVersion ? { calculationVersion: draft.quotePricing.calculationVersion,
          serviceBaseAmount: draft.quotePricing.serviceBaseAmount, nightBaseAmount: draft.quotePricing.nightBaseAmount,
          nightAmount: draft.quotePricing.nightAmount, nightPercent: draft.quotePricing.nightPercent } : {}),
        baseTariffCost: draft.quotePricing.baseTariffCost,
        foraneoSegments: draft.quotePricing.foraneoSegments,
        distanceTotal: draft.quotePricing.distanceTotal,
        foraneoConceptsTotal: draft.quotePricing.foraneoConceptsTotal,
        tariffOnlyCost: draft.quotePricing.tariffOnlyCost,
        servicePercent: draft.quotePricing.servicePercent,
        serviceAmount: draft.quotePricing.serviceAmount,
        serviceSubtotal: draft.quotePricing.serviceSubtotal,
        tolls: draft.quotePricing.tolls,
        floorFee: draft.quotePricing.floorFee,
        pets: draft.quotePricing.pets,
        additionalPurchases: draft.quotePricing.additionalPurchases,
        additionalCostsSubtotal: draft.quotePricing.additionalCostsSubtotal,
        waitingTime: draft.quotePricing.waitingTime,
        preDiscountSubtotal: draft.quotePricing.preDiscountSubtotal,
        discount: draft.quotePricing.discount,
        preTaxSubtotal: draft.quotePricing.preTaxSubtotal,
        vatPercent: draft.quotePricing.vatPercent,
        vatAmount: draft.quotePricing.vatAmount,
        invoiceTotal: draft.quotePricing.invoiceTotal,
      } : null,
      taxDisclosure: process.env.QUOTE_TAX_DISCLOSURE?.trim()
        || template.taxDisclosure
        || 'Impuestos no desglosados. El tratamiento aplicable se confirmará antes de la aceptación.',
    },
    terms: {
      paymentTerms: [commercial?.paymentConditions || draft.client?.paymentTerms, advanceBasisPaymentTerms(advancePaymentBasis)].filter(Boolean).join('\n') || null,
      inclusions: [...configuredList(process.env.QUOTE_INCLUSIONS, template.inclusions), ...(addendum.inclusions ?? [])],
      exclusions: [...configuredList(process.env.QUOTE_EXCLUSIONS, template.exclusions), ...(addendum.exclusions ?? [])],
      additionalCharges: [process.env.QUOTE_ADDITIONAL_CHARGES?.trim() || template.additionalCharges, addendum.additionalCharges]
        .filter(Boolean).join('\n') || null,
      cancellationPolicy: [process.env.QUOTE_CANCELLATION_POLICY?.trim() || template.cancellationPolicy, addendum.cancellationPolicy]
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
  const commercial = draft.itinerary.commercialDraft ? quotationDraftSchema.parse(draft.itinerary.commercialDraft) : null
  if (draft.itinerary.quotationRejectionReason) throw Object.assign(new Error('La cotización fue rechazada'), { statusCode: 409 })
  if (commercial && new Date(commercial.validUntil) <= new Date()) throw Object.assign(new Error('Actualice la vigencia antes de publicar'), { statusCode: 422 })
  if (commercial) {
    const current = await getLatestQuoteForItinerary(itineraryId)
    if (current) return current
  }
  const missingPaymentMethod = draft.lines.find(line => line.paymentType === 'direct' && !line.paymentMethod)
  if (missingPaymentMethod) {
    throw Object.assign(
      new Error(`Defina la forma de pago del tramo ${missingPaymentMethod.reservationFolio} antes de publicar la cotización`),
      { statusCode: 422 },
    )
  }
  if (!draft.quotePricing) {
    throw Object.assign(new Error('Guarde la estructura financiera antes de publicar la cotización'), { statusCode: 422 })
  }
  const publisher = await prisma.user.findUnique({ where: { id: userId }, select: { name: true } })
  const previous = await prisma.serviceQuote.findFirst({
    where: { itineraryId },
    orderBy: { version: 'desc' },
    select: { version: true, status: true },
  })
  if (previous?.status === 'accepted') {
    throw Object.assign(new Error('La cotización ya fue aceptada; no se puede publicar otra versión'), { statusCode: 409 })
  }
  const version = (previous?.version ?? 0) + 1
  const quoteId = crypto.randomUUID()
  const folio = generateQuoteFolio(version)
  const publishedAt = new Date()
  const validUntil = commercial ? new Date(commercial.validUntil) : addDays(publishedAt, quoteValidityDays())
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
  const designFingerprint = fingerprintDesign(draft.lines, draft.budgetTotal, true, draft.quotePricing)
  const quote = await prisma.$transaction(async tx => {
    if (commercial) {
      const locked = await tx.itinerary.updateMany({ where: { id: itineraryId, commercialRevision: draft.itinerary.commercialRevision, quotationRejectionReason: null, serviceQuotes: { none: { status: { in: ['published', 'accepted'] } } } }, data: { updatedAt: new Date() } })
      if (locked.count !== 1) throw Object.assign(new Error('La cotización cambió. Recargue antes de publicar'), { statusCode: 409 })
    }
    await tx.quoteDelivery.updateMany({
      where: {
        quote: { itineraryId },
        acceptanceTokenHash: { not: null },
        acceptanceTokenUsedAt: null,
        acceptanceTokenRevokedAt: null,
      },
      data: { acceptanceTokenRevokedAt: publishedAt },
    })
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
        designFingerprint,
        publishedAt,
        publishedById: userId,
        lines: {
          create: draft.lines.map(line => ({
            reservationId: line.reservationId,
            requestSegmentId: line.requestSegmentId,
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
            paymentMethod: line.paymentMethod,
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
    await tx.reservationRequest.updateMany({
      where: { itineraryId, status: { in: ['in_design', 'quote_sent'] } },
      data: { status: 'quote_sent' },
    })
    return created
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
  return serializeServiceQuote(quote)
}

export async function getLatestQuoteForItinerary(itineraryId: string, db: Pick<Prisma.TransactionClient, 'serviceQuote'> = prisma): Promise<ServiceQuoteView | null> {
  const quote = await db.serviceQuote.findFirst({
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
      acceptanceRecipient: true,
      acceptanceChannel: true,
      publishedPdfData: true,
      publishedPdfSha256: true,
      acceptedPdfData: true,
      acceptedPdfSha256: true,
    },
  })
  if (!quote) throw Object.assign(new Error('Cotización no encontrada'), { statusCode: 404 })

  const acceptedArtifact = Boolean(quote.acceptedAt)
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
      acceptedByName: quote.acceptedBy?.name ?? quote.acceptanceRecipient ?? 'Cliente autorizado',
      channel: quote.acceptanceChannel ?? 'DIVOC',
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

export async function currentQuoteHasUnpublishedChanges(itineraryId: string, quote: ServiceQuoteView | null, db: QuoteDraftDb & Pick<Prisma.TransactionClient, 'serviceQuote'> = prisma): Promise<boolean> {
  if (!quote || quote.status === 'cancelled') return false
  const stored = await db.serviceQuote.findUnique({
    where: { id: quote.id },
    select: { designFingerprint: true, schemaVersion: true },
  })
  if (stored?.designFingerprint) {
    try {
      const draft = await buildDraft(itineraryId, db)
      return fingerprintDesign(
        draft.lines,
        draft.budgetTotal,
        true,
        draft.quotePricing,
        stored.schemaVersion >= QUOTE_SCHEMA_VERSION,
      ) !== stored.designFingerprint
    } catch {
      return true
    }
  }
  let preview: Awaited<ReturnType<typeof previewServiceQuote>>
  try {
    preview = await previewServiceQuote(itineraryId, db)
  } catch {
    return true
  }
  const normalize = (line: { reservationId?: string | null; sequence: number; reservationFolio: string; scheduledAt: string; passengerName: string; pickup: string; dropoff: string; category: unknown; passengers: number; vehicleClass: unknown; vehiclePlate?: string | null; terminalStatus: string; budgetAmount: string; paymentMethod?: DirectPaymentMethod | null }) => ({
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
    paymentMethod: line.paymentMethod ?? null,
  })
  return JSON.stringify(preview.lines.map(normalize)) !== JSON.stringify(quote.lines.map(normalize))
    || Number(preview.budgetTotal).toFixed(2) !== Number(quote.budgetTotal).toFixed(2)
}

const acceptanceQuoteSelect = {
  id: true,
  folio: true,
  status: true,
  itineraryId: true,
  itinerary: { select: { folio: true, customerName: true } },
  clientId: true,
  currency: true,
  budgetTotal: true,
  version: true,
  publishedAt: true,
  validUntil: true,
  snapshot: true,
  designFingerprint: true,
  schemaVersion: true,
  lines: {
    orderBy: { sequence: 'asc' as const },
    select: {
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
      paymentMethod: true,
    },
  },
} as const

type AcceptanceCommand = {
  quoteId: string
  acceptedAt: Date
  acceptedByName: string
  actorUserId: string | null
  expectedClientId?: string
  source: 'client_portal' | 'email_link' | 'ops_manual'
  channel: string
  note?: string | null
  recipient?: string | null
  deliveryId?: string
  tokenHash?: string
  ip: string | null
}

function validateAcceptanceTime(publishedAt: Date, acceptedAt: Date): void {
  if (!Number.isFinite(acceptedAt.getTime()) || acceptedAt < publishedAt || acceptedAt.getTime() > Date.now() + 60_000) {
    throw Object.assign(new Error('La fecha de aceptación debe estar entre la publicación y el momento actual'), { statusCode: 422 })
  }
}

async function confirmQuotedManualReservations(
  tx: Prisma.TransactionClient,
  quote: {
    id: string
    itineraryId: string
    lines: Array<{
      reservationId: string | null
      reservationFolio: string
      terminalStatus: ReservationStatus
    }>
  },
  command: AcceptanceCommand,
): Promise<Array<{ id: string; folio: string }>> {
  const pendingReservations = quote.lines.flatMap(line => (
    line.terminalStatus === 'pending' && line.reservationId
      ? [{ id: line.reservationId, folio: line.reservationFolio }]
      : []
  ))

  if (pendingReservations.length > 0) {
    const claimed = await tx.reservation.updateMany({
      where: {
        id: { in: pendingReservations.map(reservation => reservation.id) },
        itineraryId: quote.itineraryId,
        requestDraft: false,
        archivedAt: null,
        status: 'pending',
      },
      data: { status: 'confirmed', confirmedAt: command.acceptedAt },
    })
    if (claimed.count !== pendingReservations.length) {
      throw Object.assign(new Error('Los tramos cambiaron mientras se aceptaba la cotización'), { statusCode: 409 })
    }

    for (const reservation of pendingReservations) {
      await tx.auditLog.create({
        data: {
          action: 'UPDATE',
          resource: 'reservation',
          resourceId: reservation.id,
          userId: command.actorUserId,
          ip: command.ip ?? undefined,
          payload: {
            status: 'confirmed',
            previousStatus: 'pending',
            folio: reservation.folio,
            itineraryConfirmation: true,
            itineraryId: quote.itineraryId,
            quoteId: quote.id,
            acceptanceSource: command.source,
          } satisfies Prisma.InputJsonObject,
        },
      })
    }
  }

  await tx.itinerary.update({
    where: { id: quote.itineraryId },
    data: { designStatus: 'confirmed' },
  })
  await tx.auditLog.create({
    data: {
      action: 'UPDATE',
      resource: 'itinerary',
      resourceId: quote.itineraryId,
      userId: command.actorUserId,
      ip: command.ip ?? undefined,
      payload: {
        operation: 'confirm_after_quote_acceptance',
        quoteId: quote.id,
        acceptanceSource: command.source,
        confirmedSegmentCount: pendingReservations.length,
      } satisfies Prisma.InputJsonObject,
    },
  })

  return pendingReservations
}

async function acceptPublishedQuote(command: AcceptanceCommand): Promise<ServiceQuoteView> {
  const preliminary = await prisma.serviceQuote.findFirst({
    where: {
      id: command.quoteId,
      ...(command.expectedClientId ? { clientId: command.expectedClientId } : {}),
    },
    select: acceptanceQuoteSelect,
  })
  if (!preliminary) throw Object.assign(new Error('Cotización no encontrada'), { statusCode: 404 })
  validateAcceptanceTime(preliminary.publishedAt, command.acceptedAt)

  const acceptedDocument = structuredClone(quoteDocumentFromJson(preliminary.snapshot))
  acceptedDocument.quote.status = 'accepted'
  acceptedDocument.acceptance = {
    acceptedAt: command.acceptedAt.toISOString(),
    acceptedByName: command.acceptedByName,
    channel: command.channel,
  }
  const acceptedPdf = await renderQuoteDocument(acceptedDocument)
  const acceptedPdfSha256 = pdfHash(acceptedPdf)

  const result = await prisma.$transaction(async tx => {
    const existing = await tx.serviceQuote.findFirst({
      where: {
        id: command.quoteId,
        ...(command.expectedClientId ? { clientId: command.expectedClientId } : {}),
      },
      select: acceptanceQuoteSelect,
    })
    if (!existing) throw Object.assign(new Error('Cotización no encontrada'), { statusCode: 404 })
    if (existing.status === 'cancelled') throw Object.assign(new Error('La cotización está cancelada'), { statusCode: 409 })
    if (existing.status === 'accepted') throw Object.assign(new Error('La cotización ya fue aceptada'), { statusCode: 409 })
    if (existing.validUntil.getTime() <= Date.now()) throw Object.assign(new Error('La cotización venció; publique una nueva versión'), { statusCode: 409 })
    const superseding = await tx.serviceQuote.findFirst({
      where: { itineraryId: existing.itineraryId, version: { gt: existing.version }, status: { not: 'cancelled' } },
      select: { id: true },
    })
    if (superseding) throw Object.assign(new Error('La cotización fue reemplazada por una versión posterior'), { statusCode: 409 })

    const currentDraft = await buildDraft(existing.itineraryId, tx)
    const currentFingerprint = fingerprintDesign(
      currentDraft.lines,
      currentDraft.budgetTotal,
      existing.designFingerprint != null,
      currentDraft.quotePricing,
      existing.schemaVersion >= QUOTE_SCHEMA_VERSION,
    )
    const publishedFingerprint = existing.designFingerprint
      ?? fingerprintDesign(existing.lines.map(line => ({
        ...line,
        paymentMethod: asDirectPaymentMethod(line.paymentMethod),
      })), existing.budgetTotal, false, undefined, existing.schemaVersion >= QUOTE_SCHEMA_VERSION)
    if (currentFingerprint !== publishedFingerprint) {
      throw Object.assign(new Error('El diseño cambió después de publicar; publique una nueva versión antes de aceptar'), { statusCode: 409 })
    }
    const advanceBasis = readQuoteAdvanceBasis(existing.snapshot)
    if (advanceBasis) {
      const currentBasis = buildQuoteAdvanceBasis(currentDraft.budgetTotal.toFixed(2), currentDraft.lines.map(line => ({
        sequence: line.sequence, budgetAmount: line.budgetAmount.toFixed(2), paymentType: line.paymentType,
      })))
      if (JSON.stringify(currentBasis) !== JSON.stringify(advanceBasis)) {
        throw Object.assign(new Error('Las condiciones de anticipo cambiaron; publique una nueva cotización antes de aceptar'), { statusCode: 409 })
      }
    }

    if (command.deliveryId && command.tokenHash) {
      const tokenClaim = await tx.quoteDelivery.updateMany({
        where: {
          id: command.deliveryId,
          quoteId: existing.id,
          status: 'sent',
          acceptanceTokenHash: command.tokenHash,
          acceptanceTokenUsedAt: null,
          acceptanceTokenRevokedAt: null,
          acceptanceTokenExpiresAt: { gt: new Date() },
        },
        data: { acceptanceTokenUsedAt: command.acceptedAt },
      })
      if (tokenClaim.count !== 1) {
        throw Object.assign(new Error('El enlace de aceptación ya no está disponible'), { statusCode: 409 })
      }
    }

    const claimed = await tx.serviceQuote.updateMany({
      where: { id: existing.id, status: 'published', acceptedAt: null },
      data: {
        status: 'accepted',
        acceptedAt: command.acceptedAt,
        acceptedById: command.actorUserId,
        acceptanceSource: command.source,
        acceptanceChannel: command.channel,
        acceptanceNote: command.note,
        acceptanceRecipient: command.recipient,
        acceptedPdfData: acceptedPdf,
        acceptedPdfSha256,
      },
    })
    if (claimed.count !== 1) throw Object.assign(new Error('La cotización ya no está disponible para aceptación'), { statusCode: 409 })

    await tx.quoteDelivery.updateMany({
      where: {
        quoteId: existing.id,
        acceptanceTokenHash: { not: null },
        acceptanceTokenUsedAt: null,
        acceptanceTokenRevokedAt: null,
      },
      data: { acceptanceTokenRevokedAt: command.acceptedAt },
    })
    await tx.reservationRequest.updateMany({
      where: { itineraryId: existing.itineraryId, status: { in: ['in_design', 'quote_sent'] } },
      data: { status: 'quote_approved' },
    })
    const commercialConverted = currentDraft.itinerary.commercialDraft ? await convertCommercialQuotation(tx, existing.itineraryId, command.actorUserId, command.ip, command.acceptedAt) : []
    const convertedReservations = commercialConverted.length ? commercialConverted : await convertApprovedRequestToReservations(
      tx, existing.itineraryId, command.actorUserId, command.ip, command.acceptedAt,
    )
    const confirmedReservations = convertedReservations.length === 0
      ? await confirmQuotedManualReservations(tx, existing, command)
      : []
    // New quote terms and their requests are one atomic acceptance. A paid
    // incompatible request aborts acceptance instead of failing after commit.
    if (advanceBasis) {
      for (const line of existing.lines) {
        if (line.reservationId) await syncPaymentRequestInTransaction(tx, line.reservationId, command.actorUserId, command.ip, true)
      }
    }
    await tx.auditLog.create({
      data: {
        action: 'UPDATE',
        resource: 'service_quote',
        resourceId: existing.id,
        userId: command.actorUserId,
        ip: command.ip ?? undefined,
        payload: {
          status: 'accepted',
          source: command.source,
          channel: command.channel,
          note: command.note ?? undefined,
          recipient: command.recipient ?? undefined,
          deliveryId: command.deliveryId ?? undefined,
          acceptedAt: command.acceptedAt.toISOString(),
          documentSha256: acceptedPdfSha256,
        } satisfies Prisma.InputJsonObject,
      },
    })
    const notification = await tx.notification.create({
      data: {
        type: 'service_quote_accepted', status: 'pending', severity: 'info',
        title: command.source === 'ops_manual' ? 'Cotización aprobada manualmente' : 'Cotización aceptada',
        message: `${command.acceptedByName} aceptó ${existing.folio} del servicio ${existing.itinerary.folio}.`,
        dedupeKey: `service-quote-accepted:${existing.id}`,
        reservationId: convertedReservations[0]?.id ?? existing.lines[0]?.reservationId ?? null,
        clientId: existing.clientId,
        data: {
          quoteId: existing.id,
          quoteFolio: existing.folio,
          quoteVersion: existing.version,
          itineraryId: existing.itineraryId,
          itineraryFolio: existing.itinerary.folio,
          budgetTotal: existing.budgetTotal.toFixed(2),
          currency: existing.currency,
          acceptedAt: command.acceptedAt.toISOString(),
          source: command.source,
          channel: command.channel,
        } satisfies Prisma.InputJsonObject,
      },
      select: notificationSelect,
    })
    const quote = await tx.serviceQuote.findUniqueOrThrow({ where: { id: existing.id }, select: quoteSelect })
    return { quote, notification, convertedReservations, confirmedReservations, advanceRequestsSynced: !!advanceBasis }
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })

  for (const reservation of result.convertedReservations) {
    if (!result.advanceRequestsSynced) await syncPaymentRequestForReservation(reservation.id, command.actorUserId, command.ip, false)
    emitToOps('reservation:created', { ...reservation, status: 'confirmed', source: 'request_conversion' })
  }
  for (const reservation of result.confirmedReservations) {
    emitToOps('reservation:status_changed', {
      ...reservation,
      from: 'pending',
      to: 'confirmed',
      source: `quote_acceptance:${command.source}`,
      timestamp: command.acceptedAt.toISOString(),
    })
  }
  if (result.confirmedReservations.length > 0) {
    emitToOps('itinerary:confirmed', {
      id: result.quote.itineraryId,
      folio: result.quote.itinerary.folio,
      reservationFolios: result.confirmedReservations.map(reservation => reservation.folio),
      source: `quote_acceptance:${command.source}`,
    })
  }
  emitToOps('notification:created', result.notification)
  emitDashboardUpdate(`service_quote:accepted:${command.source}`)
  return serializeServiceQuote(result.quote)
}

export async function acceptServiceQuoteForClient(
  quoteId: string,
  userId: string,
  clientId: string,
  ip: string | null,
): Promise<ServiceQuoteView> {
  const acceptingActor = await prisma.user.findUnique({ where: { id: userId }, select: { name: true } })
  return acceptPublishedQuote({
    quoteId,
    acceptedAt: new Date(),
    acceptedByName: acceptingActor?.name ?? 'Cliente autorizado',
    actorUserId: userId,
    expectedClientId: clientId,
    source: 'client_portal',
    channel: 'portal',
    ip,
  })

  /* Legacy implementation retained temporarily below for migration-safe diff review.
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
    await tx.reservationRequest.updateMany({
      where: { itineraryId: existing.itineraryId, status: { in: ['in_design', 'quote_sent'] } },
      data: { status: 'quote_approved' },
    })
    const convertedReservations = await convertApprovedRequestToReservations(
      tx, existing.itineraryId, userId, ip, acceptedAt,
    )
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
        reservationId: convertedReservations[0]?.id ?? existing.lines[0]?.reservationId ?? null,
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
    return { quote, notification, convertedReservations }
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
  for (const reservation of result.convertedReservations) {
    emitToOps('reservation:created', { ...reservation, status: 'confirmed', source: 'request_conversion' })
  }
  emitToOps('notification:created', result.notification)
  emitDashboardUpdate('service_quote:accepted')
  return serializeServiceQuote(result.quote)
  */
}

export async function acceptServiceQuoteManually(
  quoteId: string,
  data: ManualQuoteAcceptancePayload,
  userId: string,
  ip: string | null,
): Promise<ServiceQuoteView> {
  const acceptedAtInput = new Date(data.acceptedAt)
  const acceptingActor = await prisma.user.findUnique({ where: { id: userId }, select: { name: true } })
  return acceptPublishedQuote({
    quoteId,
    acceptedAt: acceptedAtInput,
    acceptedByName: acceptingActor?.name ?? 'DIVOC Reservaciones',
    actorUserId: userId,
    source: 'ops_manual',
    channel: data.channel,
    note: data.note,
    ip,
  })

  /* Legacy implementation retained temporarily below for migration-safe diff review.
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
    await tx.reservationRequest.updateMany({
      where: { itineraryId: existing.itineraryId, status: { in: ['in_design', 'quote_sent'] } },
      data: { status: 'quote_approved' },
    })
    const convertedReservations = await convertApprovedRequestToReservations(
      tx, existing.itineraryId, userId, ip, acceptedAt,
    )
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
        reservationId: convertedReservations[0]?.id ?? existing.lines[0]?.reservationId ?? null,
        clientId: existing.clientId,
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
    return { quote, notification, convertedReservations }
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
  for (const reservation of result.convertedReservations) {
    emitToOps('reservation:created', { ...reservation, status: 'confirmed', source: 'request_conversion' })
  }
  emitToOps('notification:created', result.notification)
  emitDashboardUpdate('service_quote:accepted_manual')
  return serializeServiceQuote(result.quote)
  */
}

function acceptanceTokenHash(selector: string, secret: string): string {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(selector) || !/^[A-Za-z0-9_-]{32,128}$/.test(secret)) {
    throw Object.assign(new Error('Enlace de aceptación inválido'), { statusCode: 404 })
  }
  return crypto.createHash('sha256').update(`${selector}.${secret}`).digest('hex')
}

function publicAcceptanceView(
  delivery: {
    acceptanceTokenExpiresAt: Date | null
    acceptanceTokenUsedAt: Date | null
    acceptanceTokenRevokedAt: Date | null
    status: 'queued' | 'sent' | 'failed'
    quote: {
      folio: string
      version: number
      status: 'published' | 'accepted' | 'cancelled'
      itineraryId: string
      itinerary: { folio: string; customerName: string | null }
      client: { name: string } | null
      currency: string
      snapshot?: Prisma.JsonValue
      budgetTotal: Prisma.Decimal
      publishedAt: Date
      validUntil: Date
      acceptedAt: Date | null
      lines: Array<{
        sequence: number
        scheduledAt: Date
        passengerName: string
        pickup: string
        dropoff: string
        passengers: number
        budgetAmount: Prisma.Decimal
      }>
    }
  },
  state: PublicQuoteAcceptanceState,
): PublicQuoteAcceptanceView {
  return {
    state,
    folio: delivery.quote.folio,
    version: delivery.quote.version,
    itineraryFolio: delivery.quote.itinerary.folio,
    customerName: delivery.quote.client?.name ?? delivery.quote.itinerary.customerName ?? 'Cliente',
    currency: delivery.quote.currency,
    budgetTotal: delivery.quote.budgetTotal.toFixed(2),
    foraneoSegments: foraneoSegmentsFromSnapshot(delivery.quote.snapshot),
    publishedAt: delivery.quote.publishedAt.toISOString(),
    validUntil: delivery.quote.validUntil.toISOString(),
    acceptedAt: delivery.quote.acceptedAt?.toISOString() ?? null,
    lines: delivery.quote.lines.map(line => ({
      sequence: line.sequence,
      scheduledAt: line.scheduledAt.toISOString(),
      passengerName: line.passengerName,
      pickup: line.pickup,
      dropoff: line.dropoff,
      passengers: line.passengers,
      budgetAmount: line.budgetAmount.toFixed(2),
    })),
  }
}

const publicAcceptanceDeliverySelect = {
  id: true,
  recipient: true,
  status: true,
  acceptanceTokenExpiresAt: true,
  acceptanceTokenUsedAt: true,
  acceptanceTokenRevokedAt: true,
  quote: {
    select: {
      id: true,
      folio: true,
      version: true,
      status: true,
      itineraryId: true,
      itinerary: { select: { folio: true, customerName: true } },
      client: { select: { name: true } },
      currency: true,
      budgetTotal: true,
      snapshot: true,
      publishedAt: true,
      validUntil: true,
      acceptedAt: true,
      lines: {
        orderBy: { sequence: 'asc' as const },
        select: {
          sequence: true,
          scheduledAt: true,
          passengerName: true,
          pickup: true,
          dropoff: true,
          passengers: true,
          budgetAmount: true,
        },
      },
    },
  },
} as const

async function resolvePublicAcceptance(selector: string, secret: string) {
  const tokenHash = acceptanceTokenHash(selector, secret)
  const delivery = await prisma.quoteDelivery.findUnique({
    where: { acceptanceTokenHash: tokenHash },
    select: publicAcceptanceDeliverySelect,
  })
  if (!delivery) throw Object.assign(new Error('Enlace de aceptación inválido'), { statusCode: 404 })

  let state: PublicQuoteAcceptanceState = 'available'
  if (delivery.quote.status === 'accepted') state = 'accepted'
  else if (delivery.acceptanceTokenRevokedAt || delivery.status !== 'sent') state = 'revoked'
  else if (!delivery.acceptanceTokenExpiresAt
    || delivery.acceptanceTokenExpiresAt.getTime() <= Date.now()
    || delivery.quote.validUntil.getTime() <= Date.now()) state = 'expired'
  else {
    const superseding = await findSupersedingQuote(delivery.quote.itineraryId, delivery.quote.version)
    if (superseding) state = 'superseded'
    else if (delivery.quote.status !== 'published') state = 'revoked'
  }
  return { delivery, tokenHash, view: publicAcceptanceView(delivery, state) }
}

export async function getPublicQuoteAcceptance(selector: string, secret: string): Promise<PublicQuoteAcceptanceView> {
  return (await resolvePublicAcceptance(selector, secret)).view
}

export async function getPublicQuoteAcceptancePdf(selector: string, secret: string) {
  const resolved = await resolvePublicAcceptance(selector, secret)
  if (resolved.view.state === 'revoked') {
    throw Object.assign(new Error('El enlace fue revocado'), { statusCode: 409 })
  }
  return getServiceQuotePdf(resolved.delivery.quote.id)
}

export async function acceptServiceQuoteFromEmail(
  selector: string,
  secret: string,
  ip: string | null,
): Promise<PublicQuoteAcceptanceView> {
  const resolved = await resolvePublicAcceptance(selector, secret)
  if (resolved.view.state === 'accepted') return resolved.view
  if (resolved.view.state === 'expired') throw Object.assign(new Error('La cotización venció; solicita una nueva versión'), { statusCode: 409 })
  if (resolved.view.state === 'superseded') throw Object.assign(new Error('La cotización fue reemplazada por una versión posterior'), { statusCode: 409 })
  if (resolved.view.state !== 'available') throw Object.assign(new Error('El enlace ya no está disponible'), { statusCode: 409 })

  try {
    await acceptPublishedQuote({
      quoteId: resolved.delivery.quote.id,
      acceptedAt: new Date(),
      acceptedByName: 'Cliente mediante enlace seguro',
      actorUserId: null,
      source: 'email_link',
      channel: 'email',
      recipient: resolved.delivery.recipient,
      deliveryId: resolved.delivery.id,
      tokenHash: resolved.tokenHash,
      ip,
    })
  } catch (error) {
    if ((error as { statusCode?: number }).statusCode === 409) {
      const current = await resolvePublicAcceptance(selector, secret)
      if (current.view.state === 'accepted') return current.view
    }
    throw error
  }
  return (await resolvePublicAcceptance(selector, secret)).view
}

type ProviderResult = { ok: boolean; error?: string }

async function sendViaProvider(input: { to: string; subject: string; html: string; pdf: Buffer; filename: string }): Promise<ProviderResult> {
  const from = process.env.QUOTE_EMAIL_FROM ?? process.env.EMAIL_FROM ?? DEFAULT_EMAIL_FROM
  const configuredProvider = process.env.EMAIL_PROVIDER?.trim().toLowerCase()
  const resendKey = process.env.RESEND_API_KEY
  const sendgridKey = process.env.SENDGRID_API_KEY
  const provider = configuredProvider
    || (sendgridKey ? 'sendgrid' : undefined)
    || (resendKey ? 'resend' : undefined)
    || (microsoftGraphEmailConfigured() ? 'm365' : undefined)
  if (provider === 'sendgrid') {
    if (!sendgridKey) return { ok: false, error: 'Configura SENDGRID_API_KEY para enviar cotizaciones' }
    const response = await fetch('https://api.sendgrid.com/v3/mail/send', {
      method: 'POST',
      headers: { Authorization: `Bearer ${sendgridKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        personalizations: [{ to: [{ email: input.to }] }],
        from: { email: from },
        reply_to: { email: reservationsTeamEmail() },
        subject: input.subject,
        content: [{ type: 'text/html', value: input.html }],
        attachments: [{
          content: input.pdf.toString('base64'),
          filename: `${input.filename}.pdf`,
          type: 'application/pdf',
          disposition: 'attachment',
        }, {
          content: DIVOC_EMAIL_LOGO.toString('base64'), filename: 'divoc.png',
          type: 'image/png', disposition: 'inline', content_id: QUOTE_EMAIL_LOGO_CID,
        }],
      }),
    })
    return response.ok ? { ok: true } : { ok: false, error: `SendGrid respondió ${response.status}` }
  }
  if (provider === 'resend') {
    if (!resendKey) return { ok: false, error: 'Configura RESEND_API_KEY para enviar cotizaciones' }
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from,
        reply_to: reservationsTeamEmail(),
        to: input.to,
        subject: input.subject,
        html: input.html,
        attachments: [
          { filename: `${input.filename}.pdf`, content: input.pdf.toString('base64') },
          { filename: 'divoc.png', content: DIVOC_EMAIL_LOGO.toString('base64'), content_type: 'image/png', content_id: QUOTE_EMAIL_LOGO_CID },
        ],
      }),
    })
    return response.ok ? { ok: true } : { ok: false, error: `Resend respondió ${response.status}` }
  }
  if (provider === 'm365' || provider === 'microsoft_graph') {
    if (!microsoftGraphEmailConfigured()) {
      return { ok: false, error: 'Configura las credenciales M365 para enviar cotizaciones' }
    }
    try {
      await sendMicrosoftGraphEmail({
        recipient: input.to,
        subject: input.subject,
        html: input.html,
        replyTo: reservationsTeamEmail(),
        attachments: [{
          filename: `${input.filename}.pdf`,
          contentType: 'application/pdf',
          content: input.pdf,
        }, {
          filename: 'divoc.png', contentType: 'image/png',
          content: DIVOC_EMAIL_LOGO, contentId: QUOTE_EMAIL_LOGO_CID,
        }],
      })
      return { ok: true }
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : 'Microsoft 365 no pudo enviar la cotizacion',
      }
    }
  }
  return { ok: false, error: 'Configura EMAIL_PROVIDER=m365|resend|sendgrid y las credenciales del proveedor' }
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
      currency: true,
      itinerary: { select: { customerEmail: true, customerName: true } },
      client: { select: { email: true, apContactEmail: true, name: true } },
    },
  })
  if (!quote) throw Object.assign(new Error('Cotización no encontrada'), { statusCode: 404 })
  if (quote.status === 'cancelled') throw Object.assign(new Error('La cotización está cancelada'), { statusCode: 409 })
  if (quote.status === 'accepted') throw Object.assign(new Error('La cotización ya fue aceptada'), { statusCode: 409 })
  if (quote.status === 'published' && quote.validUntil && quote.validUntil.getTime() <= Date.now()) {
    throw Object.assign(new Error('La cotización venció'), { statusCode: 409 })
  }
  const superseding = await findSupersedingQuote(quote.itineraryId, quote.version)
  if (quote.status === 'published' && superseding && superseding.version > quote.version) {
    throw Object.assign(new Error('La cotización fue reemplazada por una versión posterior'), { statusCode: 409 })
  }
  const recipient = recipientOverride ?? quote.client?.apContactEmail ?? quote.client?.email ?? quote.itinerary.customerEmail
  if (!recipient) throw Object.assign(new Error('El cliente no tiene correo configurado'), { statusCode: 422 })

  const selector = crypto.randomBytes(16).toString('base64url')
  const secret = crypto.randomBytes(32).toString('base64url')
  const tokenHash = acceptanceTokenHash(selector, secret)
  const acceptanceBaseUrl = (process.env.QUOTE_ACCEPT_BASE_URL
    ?? 'https://clientes.cdivoc.com/aceptar-cotizacion').replace(/\/$/, '')
  // The secret remains in the URL fragment, which browsers never send to
  // Caddy/API access logs. The API receives it later in a dedicated header.
  const acceptanceUrl = `${acceptanceBaseUrl}/${selector}#${secret}`

  const delivery = await prisma.quoteDelivery.create({
    data: {
      quoteId,
      channel: 'email',
      status: 'queued',
      recipient,
      sentById: userId,
      acceptanceTokenHash: tokenHash,
      acceptanceTokenExpiresAt: quote.validUntil,
    },
    select: { id: true },
  })

  const artifact = await getServiceQuotePdf(quoteId)
  const pdf = artifact.pdf
  const pdfSha256 = artifact.sha256
  const message = renderQuoteEmail({
    clientName: quote.client?.name ?? quote.itinerary.customerName ?? '',
    folio: quote.folio,
    total: quote.budgetTotal.toFixed(2),
    currency: quote.currency,
    validUntil: quote.validUntil,
    timeZone: process.env.QUOTE_TIME_ZONE ?? DEFAULT_TIME_ZONE,
    acceptanceUrl,
    replyTo: reservationsTeamEmail(),
  })
  const result = await sendViaProvider({
    to: recipient,
    ...message,
    pdf,
    filename: artifact.filename,
  })

  const updated = await prisma.$transaction(async tx => {
    await tx.quoteDelivery.update({
      where: { id: delivery.id },
      data: result.ok
        ? { status: 'sent', sentAt: new Date(), pdfSha256 }
        : {
            status: 'failed',
            error: result.error ?? 'No fue posible enviar la cotización',
            pdfSha256,
            acceptanceTokenRevokedAt: new Date(),
          },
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
      await tx.quoteDelivery.updateMany({
        where: {
          quoteId,
          id: { not: delivery.id },
          acceptanceTokenHash: { not: null },
          acceptanceTokenUsedAt: null,
          acceptanceTokenRevokedAt: null,
        },
        data: { acceptanceTokenRevokedAt: new Date() },
      })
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

export async function previewCommercialQuotationPdf(itineraryId: string): Promise<Buffer> {
  const draft = await buildDraft(itineraryId)
  if (!draft.itinerary.commercialDraft) throw Object.assign(new Error('Cotización no encontrada'), { statusCode: 404 })
  const commercial = quotationDraftSchema.parse(draft.itinerary.commercialDraft)
  const document = buildDocumentSnapshot(draft, { id: itineraryId, folio: `${draft.itinerary.folio} · BORRADOR`, version: draft.itinerary.commercialRevision, publishedAt: new Date(), publishedByName: 'DIVOC · Vista previa sin publicar', validUntil: new Date(commercial.validUntil) })
  return renderQuoteDocument(document)
}
