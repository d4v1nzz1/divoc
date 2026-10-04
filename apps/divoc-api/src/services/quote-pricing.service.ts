import { readForaneoPricing, calculateOrdinaryQuote, ORDINARY_QUOTE_VERSION, type OrdinaryQuoteSegment } from '@divoc/shared-types'
import { syncCommercialDraft } from './quotation-draft-sync'
import { prisma, Prisma } from '@divoc/db'
import { quoteDiscountSchema } from '@divoc/shared-types'
import type {
  ClientContractType,
  QuoteContractTermsView,
  QuotePricingBreakdownView,
  UpdateQuotePricingPayload,
  VatRate,
  QuoteDiscount,
} from '@divoc/shared-types'
import { emitDashboardUpdate, emitToOps } from '../realtime/socket'

type StoredQuotePricing = {
  calculationVersion?: typeof ORDINARY_QUOTE_VERSION
  servicePercent: number
  tolls: number
  floorFee: number
  pets: number
  additionalPurchases: number
  waitingTime: number
  vatPercent: number
  discount?: QuoteDiscount
  updatedAt: string
  updatedByName: string
}

type QuoteContractClient = {
  contractType: ClientContractType
  vatRate: VatRate
}

type RegisteredWaitingReservation = {
  id: string
  folio: string
  // Only existence of a financial close is needed; callers select different fields.
  service?: object | null
  events?: Array<{ metadata: Prisma.JsonValue | null }>
}

export type RegisteredWaitingTimeBreakdown = {
  total: Prisma.Decimal
  segments: Array<{
    reservationId: string
    folio: string
    amount: string | null
  }>
}

/**
 * Returns only Waiting Time amounts frozen by a tramo's financial close.
 * Open-tramo estimates must never become invoice income, and a legacy close
 * without a snapshot is surfaced as `null` instead of being guessed.
 */
export function resolveRegisteredWaitingTime(
  reservations: RegisteredWaitingReservation[],
): RegisteredWaitingTimeBreakdown {
  const segments = reservations
    .filter(row => row.service != null)
    .map(row => {
      const metadata = row.events?.[0]?.metadata
      const candidate = metadata && typeof metadata === 'object' && !Array.isArray(metadata)
        ? (metadata as Record<string, unknown>).waitingCostAtClose
        : null
      if (typeof candidate !== 'string' && typeof candidate !== 'number') {
        return { reservationId: row.id, folio: row.folio, amount: null }
      }
      try {
        const amount = new Prisma.Decimal(candidate)
        const numericAmount = Number(amount.toString())
        if (!Number.isFinite(numericAmount) || numericAmount < 0) {
          return { reservationId: row.id, folio: row.folio, amount: null }
        }
        return { reservationId: row.id, folio: row.folio, amount: amount.toFixed(2) }
      } catch {
        return { reservationId: row.id, folio: row.folio, amount: null }
      }
    })
  const total = segments.reduce(
    (sum, segment) => sum.add(segment.amount ?? 0),
    new Prisma.Decimal(0),
  )
  return { total, segments }
}

export function resolveQuoteContractTerms(client: QuoteContractClient | null): QuoteContractTermsView {
  const contractType = client?.contractType ?? 'without_service'
  const vatRate = client?.vatRate ?? 'standard_16'
  return {
    contractType,
    vatRate,
    servicePercent: contractType === 'service_included' ? '10.00' : '0.00',
    vatPercent: vatRate === 'reduced_8' ? '8.00' : '16.00',
    source: client ? 'client_contract_live' : 'system_default',
  }
}

function money(value: Prisma.Decimal): Prisma.Decimal {
  return value.toDecimalPlaces(2, Prisma.Decimal.ROUND_DOWN)
}

function decimal(value: number): Prisma.Decimal {
  return new Prisma.Decimal(value)
}

function storedPricing(value: Prisma.JsonValue | null): StoredQuotePricing | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const candidate = value as Record<string, unknown>
  if (candidate.calculationVersion !== undefined && candidate.calculationVersion !== ORDINARY_QUOTE_VERSION) {
    throw Object.assign(new Error('Versión de cálculo de cotización no soportada'), { statusCode: 422 })
  }
  const numericKeys = [
    'servicePercent', 'tolls', 'floorFee', 'pets', 'additionalPurchases', 'waitingTime', 'vatPercent',
  ] as const
  if (!numericKeys.every(key => typeof candidate[key] === 'number')) return null
  if (typeof candidate.updatedAt !== 'string' || typeof candidate.updatedByName !== 'string') return null
  return candidate as StoredQuotePricing
}

export function getQuoteCalculationVersion(value: Prisma.JsonValue | null) {
  return storedPricing(value)?.calculationVersion ?? null
}

export function calculateQuotePricing(
  baseTariffCost: Prisma.Decimal,
  input: StoredQuotePricing,
  segments?: OrdinaryQuoteSegment[],
): QuotePricingBreakdownView {
  if (input.calculationVersion === ORDINARY_QUOTE_VERSION) {
    const discount = quoteDiscountSchema.parse(input.discount ?? { type: 'none', value: 0, reason: '' })
    return { ...calculateOrdinaryQuote({
      baseTariffCost: baseTariffCost.toFixed(2), servicePercent: String(input.servicePercent), vatPercent: String(input.vatPercent),
      tolls: String(input.tolls), floorFee: String(input.floorFee), pets: String(input.pets), additionalPurchases: String(input.additionalPurchases),
      waitingTime: String(input.waitingTime), discount: { ...discount, value: String(discount.value) }, segments: segments ?? [],
    }), updatedAt: input.updatedAt, updatedByName: input.updatedByName }
  }
  const servicePercent = decimal(input.servicePercent)
  const vatPercent = decimal(input.vatPercent)
  const tolls = decimal(input.tolls)
  const floorFee = decimal(input.floorFee)
  const pets = decimal(input.pets)
  const additionalPurchases = decimal(input.additionalPurchases)
  const waitingTime = decimal(input.waitingTime)
  const additionalCostsSubtotal = baseTariffCost
    .add(tolls)
    .add(floorFee)
    .add(pets)
    .add(additionalPurchases)
  const serviceAmount = money(additionalCostsSubtotal.mul(servicePercent).div(100))
  const serviceSubtotal = additionalCostsSubtotal.add(serviceAmount)
  const preDiscountSubtotal = serviceSubtotal.add(waitingTime)
  const parsedDiscount = quoteDiscountSchema.safeParse(input.discount ?? { type: 'none', value: 0, reason: '' })
  if (!parsedDiscount.success) {
    throw Object.assign(new Error('Descuento inválido: revise el tipo, valor y motivo'), { statusCode: 422 })
  }
  const discount = parsedDiscount.data
  const discountAmount = discount.type === 'percentage'
    ? money(preDiscountSubtotal.mul(discount.value).div(100))
    : decimal(discount.value)
  if (discountAmount.greaterThan(preDiscountSubtotal)) {
    throw Object.assign(new Error('El descuento no puede exceder el subtotal antes del descuento'), { statusCode: 422 })
  }
  const preTaxSubtotal = preDiscountSubtotal.sub(discountAmount)
  const vatAmount = money(preTaxSubtotal.mul(vatPercent).div(100))

  return {
    baseTariffCost: baseTariffCost.toFixed(2),
    servicePercent: servicePercent.toFixed(2),
    serviceAmount: serviceAmount.toFixed(2),
    serviceSubtotal: serviceSubtotal.toFixed(2),
    tolls: tolls.toFixed(2),
    floorFee: floorFee.toFixed(2),
    pets: pets.toFixed(2),
    additionalPurchases: additionalPurchases.toFixed(2),
    additionalCostsSubtotal: additionalCostsSubtotal.toFixed(2),
    waitingTime: waitingTime.toFixed(2),
    preDiscountSubtotal: preDiscountSubtotal.toFixed(2),
    discount: { ...discount, value: decimal(discount.value).toFixed(2), amount: discountAmount.toFixed(2) },
    preTaxSubtotal: preTaxSubtotal.toFixed(2),
    vatPercent: vatPercent.toFixed(2),
    vatAmount: vatAmount.toFixed(2),
    invoiceTotal: preTaxSubtotal.add(vatAmount).toFixed(2),
    updatedAt: input.updatedAt,
    updatedByName: input.updatedByName,
  }
}

type PricingReservation = RegisteredWaitingReservation & {
  category?: string | null; foraneoPricing?: unknown; budgetAmount?: Prisma.Decimal | null; scheduledAt?: Date
  registeredWaitingAmount?: string | null
}
export function quotePricingSegments(reservations: PricingReservation[]): OrdinaryQuoteSegment[] {
  const waits = resolveRegisteredWaitingTime(reservations)
  return reservations.map(row => ({ amount: row.budgetAmount?.toFixed(2) ?? '0.00', scheduledAt: row.scheduledAt?.toISOString() ?? '',
    category: row.category, waitingAmount: row.registeredWaitingAmount ?? waits.segments.find(wait => wait.reservationId === row.id)?.amount ?? '0.00' }))
}

export function resolveQuotePricing(
  baseTariffCost: Prisma.Decimal,
  value: Prisma.JsonValue | null,
  contractTerms: QuoteContractTermsView,
  registeredWaitingTime?: Prisma.Decimal,
  reservations?: PricingReservation[],
): QuotePricingBreakdownView | null {
  const stored = storedPricing(value)
  if (!stored) return null
  const validServicePercent = stored.servicePercent === 0 || stored.servicePercent === 10
  const validVatPercent = stored.vatPercent === 8 || stored.vatPercent === 16
  const result = calculateQuotePricing(baseTariffCost, {
    ...stored,
    // Pricing saved by earlier releases could contain unrestricted values.
    // Preserve valid explicit selections; safely repair legacy percentages.
    servicePercent: validServicePercent ? stored.servicePercent : Number(contractTerms.servicePercent),
    vatPercent: validVatPercent ? stored.vatPercent : Number(contractTerms.vatPercent),
    // Waiting Time is operational data, not a free-form quote adjustment.
    waitingTime: registeredWaitingTime == null
      ? stored.waitingTime
      : Number(registeredWaitingTime.toFixed(2)),
  }, quotePricingSegments(reservations ?? []))
  const foraneoSegments = (reservations ?? []).filter(row => row.category === 'foraneo').map(row => {
    const pricing = readForaneoPricing(row.foraneoPricing)
    if (!pricing) throw Object.assign(new Error(`Capture distancia y conceptos del tramo ${row.folio}`), { statusCode: 422 })
    return { reservationId: row.id, folio: row.folio, pricing }
  })
  if (foraneoSegments.length) {
    const sum = (key: 'distanceAmount' | 'conceptsTotal' | 'subtotal') => foraneoSegments.reduce((total, row) => total.add(row.pricing[key]), new Prisma.Decimal(0))
    result.foraneoSegments = foraneoSegments
    result.distanceTotal = sum('distanceAmount').toFixed(2)
    result.foraneoConceptsTotal = sum('conceptsTotal').toFixed(2)
    result.tariffOnlyCost = baseTariffCost.sub(sum('subtotal')).toFixed(2)
  }
  return result
}

export async function updateItineraryQuotePricing(
  itineraryId: string,
  data: UpdateQuotePricingPayload,
  userId: string,
  ip: string | null,
) {
  const actor = await prisma.user.findUnique({ where: { id: userId }, select: { name: true } })
  const updatedAt = new Date()

  await prisma.$transaction(async tx => {
    const itinerary = await tx.itinerary.findUnique({
      where: { id: itineraryId },
      select: {
        id: true,
        quotePricing: true,
        commercialDraft: true,
        client: { select: { contractType: true, vatRate: true } },
        serviceQuotes: { where: { status: 'accepted' }, take: 1, select: { id: true } },
        reservations: {
          where: { status: { notIn: ['cancelled', 'no_show', 'merged'] } },
          orderBy: { itinerarySequence: 'asc' },
          select: {
            id: true,
            folio: true,
            budgetAmount: true,
            scheduledAt: true,
            category: true,
            service: { select: { id: true } },
            events: {
              where: { type: 'financial_closed' },
              orderBy: { createdAt: 'desc' },
              take: 1,
              select: { metadata: true },
            },
          },
        },
      },
    })
    if (!itinerary) throw Object.assign(new Error('Servicio no encontrado'), { statusCode: 404 })
    if (itinerary.serviceQuotes.length > 0) {
      throw Object.assign(new Error('La cotización aceptada ya no permite modificar su estructura financiera'), { statusCode: 409 })
    }
    const missing = itinerary.reservations.find(row => row.budgetAmount == null)
    if (missing) {
      throw Object.assign(new Error(`El tramo ${missing.folio} no tiene costo tarifario capturado`), { statusCode: 422 })
    }
    const contractTerms = resolveQuoteContractTerms(itinerary.client)
    const registeredWaitingTime = resolveRegisteredWaitingTime(itinerary.reservations)
    const stored: StoredQuotePricing = {
      calculationVersion: ORDINARY_QUOTE_VERSION,
      servicePercent: data.servicePercent ?? Number(contractTerms.servicePercent),
      tolls: data.tolls,
      floorFee: data.floorFee,
      pets: data.pets,
      additionalPurchases: data.additionalPurchases,
      waitingTime: Number(registeredWaitingTime.total.toFixed(2)),
      vatPercent: data.vatPercent ?? Number(contractTerms.vatPercent),
      discount: data.discount ?? storedPricing(itinerary.quotePricing)?.discount ?? { type: 'none', value: 0, reason: '' },
      updatedAt: updatedAt.toISOString(),
      updatedByName: actor?.name ?? 'DIVOC Operaciones',
    }
    const baseTariffCost = itinerary.reservations.reduce(
      (sum, row) => sum.add(row.budgetAmount ?? 0),
      new Prisma.Decimal(0),
    )
    const calculated = calculateQuotePricing(baseTariffCost, stored, quotePricingSegments(itinerary.reservations))
    if (new Prisma.Decimal(calculated.invoiceTotal).greaterThan('9999999999.99')) {
      throw Object.assign(new Error('El total neto excede el máximo permitido para una cotización'), { statusCode: 422 })
    }
    await tx.itinerary.update({
      where: { id: itineraryId },
      data: { quotePricing: stored as unknown as Prisma.InputJsonObject },
    })
    if (itinerary.commercialDraft) await syncCommercialDraft(tx, itineraryId, userId)
    await tx.auditLog.create({
      data: {
        action: 'UPDATE',
        resource: 'itinerary_quote_pricing',
        resourceId: itineraryId,
        userId,
        ip: ip ?? undefined,
        payload: {
          ...stored,
          contractTerms,
          contractComparison: {
            serviceOverridden: stored.servicePercent !== Number(contractTerms.servicePercent),
            vatOverridden: stored.vatPercent !== Number(contractTerms.vatPercent),
          },
          waitingTimeSource: 'financial_close_snapshots',
          registeredWaitingTime: {
            total: registeredWaitingTime.total.toFixed(2),
            segments: registeredWaitingTime.segments,
          },
          calculated,
        } as unknown as Prisma.InputJsonObject,
      },
    })
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })

  emitToOps('itinerary:quote_pricing_updated', { itineraryId, updatedAt: updatedAt.toISOString() })
  emitDashboardUpdate('itinerary:quote_pricing_updated')
}
