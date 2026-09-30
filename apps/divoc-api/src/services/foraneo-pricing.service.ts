import { prisma, Prisma } from '@divoc/db'
import { foraneoPricingSchema, quoteDiscountSchema, readForaneoPricing, type ForaneoPricingInput, type ForaneoPricingView, type SaveForaneoPricingPayload } from '@divoc/shared-types'
import { emitDashboardUpdate, emitToOps } from '../realtime/socket'
import { calculateQuotePricing } from './quote-pricing.service'
import { syncCommercialDraft } from './quotation-draft-sync'

const fail = (message: string, statusCode = 422) => Object.assign(new Error(message), { statusCode })

export function calculateForaneoPricing(input: ForaneoPricingInput, userId: string, reason?: string): ForaneoPricingView {
  const parsed = foraneoPricingSchema.safeParse(input)
  if (!parsed.success) throw fail('Revise kilómetros, importe por km y conceptos del servicio foráneo')
  const data = parsed.data
  const distance = new Prisma.Decimal(data.distanceKm).mul(data.ratePerKm).toDecimalPlaces(2, Prisma.Decimal.ROUND_DOWN)
  const concepts = data.concepts.reduce((sum, line) => sum.add(line.amount), new Prisma.Decimal(0))
  const subtotal = distance.add(concepts)
  if (subtotal.greaterThan('99999999.99')) throw fail('El importe foráneo excede el máximo por tramo')
  return { ...data, distanceAmount: distance.toFixed(2), conceptsTotal: concepts.toFixed(2), subtotal: subtotal.toFixed(2),
    updatedAt: new Date().toISOString(), updatedById: userId, ...(reason ? { reason } : {}) }
}

export async function saveForaneoPricing(reservationId: string, data: SaveForaneoPricingPayload, userId: string, ip: string | null) {
  const pricing = calculateForaneoPricing(data.pricing, userId, data.reason)
  const itineraryId = await prisma.$transaction(async tx => {
    const reference = await tx.reservation.findUnique({ where: { id: reservationId }, select: { itineraryId: true } })
    if (!reference) throw fail('Tramo no encontrado', 404)
    // Same lock order as quote acceptance and direct collection.
    await tx.itinerary.update({ where: { id: reference.itineraryId }, data: { updatedAt: new Date() } })
    const row = await tx.reservation.findUniqueOrThrow({ where: { id: reservationId }, select: {
      category: true, status: true, foraneoPricing: true, foraneoFinalPricing: true,
      service: { select: { id: true } }, itinerary: { select: { commercialDraft: true, serviceQuotes: { where: { status: 'accepted' }, take: 1, select: { id: true } } } },
    } })
    if (row.category !== 'foraneo') throw fail('El tramo debe tener categoría Foráneo')
    if (row.service || ['cancelled', 'no_show', 'merged'].includes(row.status)) throw fail('El tramo ya no admite cambios de importes', 409)
    if (data.phase === 'quote' && row.itinerary.serviceQuotes.length) throw fail('La COT aceptada está bloqueada; capture el importe definitivo', 409)
    if (data.phase === 'final' && !readForaneoPricing(row.foraneoPricing)) throw fail('Capture primero el presupuesto foráneo')
    if (data.phase === 'final' && !data.reason?.trim()) throw fail('Capture el motivo o confirmación del importe definitivo')
    await tx.reservation.update({ where: { id: reservationId }, data: data.phase === 'quote'
      ? { foraneoPricing: pricing as unknown as Prisma.InputJsonObject, budgetAmount: pricing.subtotal,
        pricingStatus: 'manual_override', pricingSnapshot: { mode: 'foraneo', pricing: pricing as unknown as Prisma.InputJsonObject },
        foraneoFinalPricing: Prisma.DbNull }
      : { foraneoFinalPricing: pricing as unknown as Prisma.InputJsonObject } })
    if (data.phase === 'quote' && row.itinerary.commercialDraft) await syncCommercialDraft(tx, reference.itineraryId, userId)
    await tx.auditLog.create({ data: { action: 'UPDATE', resource: 'foraneo_pricing', resourceId: reservationId, userId, ip: ip ?? undefined,
      payload: { phase: data.phase, previous: data.phase === 'quote' ? row.foraneoPricing : row.foraneoFinalPricing,
        pricing } as unknown as Prisma.InputJsonObject } })
    return reference.itineraryId
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }).catch(error => {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') throw fail('El servicio cambió durante el guardado; recargue y vuelva a intentar', 409)
    throw error
  })
  emitToOps('itinerary:quote_pricing_updated', { itineraryId, updatedAt: pricing.updatedAt })
  emitDashboardUpdate('itinerary:quote_pricing_updated')
  return itineraryId
}

/** Read confirmed operational amounts without replacing the accepted quotation. */
export async function getForaneoClosePricing(reservationId: string, db: Pick<Prisma.TransactionClient, 'reservation'> = prisma) {
  const row = await db.reservation.findUnique({ where: { id: reservationId }, select: {
    category: true, vatRateSnapshot: true, contractTypeSnapshot: true, foraneoPricing: true, foraneoFinalPricing: true,
    itinerary: { select: {
      quotePricing: true,
      reservations: { where: { status: { notIn: ['cancelled', 'no_show', 'merged'] } }, orderBy: { itinerarySequence: 'asc' }, select: { id: true, budgetAmount: true } },
      serviceQuotes: { where: { status: 'accepted' }, orderBy: { version: 'desc' }, take: 1, select: { snapshot: true, lines: { orderBy: { sequence: 'asc' }, select: { reservationId: true, budgetAmount: true } } } },
    } },
  } })
  if (row?.category !== 'foraneo') return null
  const pricing = readForaneoPricing(row.foraneoFinalPricing) ?? readForaneoPricing(row.foraneoPricing)
  if (!pricing) throw fail('Capture el desglose foráneo antes del cierre financiero')
  const accepted = row.itinerary.serviceQuotes[0]
  const document = accepted?.snapshot as unknown as { totals?: { financialBreakdown?: Record<string, unknown> } } | undefined
  const terms = document?.totals?.financialBreakdown ?? row.itinerary.quotePricing as Record<string, unknown> | null
  if (!terms) return { ...pricing, chargeSubtotal: pricing.subtotal, settlement: {
    tolls: 0, floorFee: 0, pets: 0, additionalPurchases: 0, servicePercent: row.contractTypeSnapshot === 'service_included' ? 10 : 0,
    vatPercent: row.vatRateSnapshot === 'reduced_8' ? 8 : 16, discount: { type: 'none' as const, value: 0, reason: '' },
  } }
  const lines = accepted?.lines.map(line => ({ id: line.reservationId, amount: line.budgetAmount }))
    ?? row.itinerary.reservations.map(line => ({ id: line.id, amount: line.budgetAmount ?? new Prisma.Decimal(0) }))
  const index = lines.findIndex(line => line.id === reservationId)
  if (index < 0) throw fail('El tramo no pertenece a la cotización vigente')
  const total = lines.reduce((sum, line) => sum.add(line.amount), new Prisma.Decimal(0))
  // Prefix differences preserve all cents and a stable allocation across closes.
  const before = lines.slice(0, index).reduce((sum, line) => sum.add(line.amount), new Prisma.Decimal(0))
  const share = (value: unknown) => {
    const amount = new Prisma.Decimal(String(value ?? 0))
    if (total.isZero()) return index === 0 ? Number(amount) : 0
    const prefix = (weight: Prisma.Decimal) => amount.mul(weight).div(total).toDecimalPlaces(2, Prisma.Decimal.ROUND_DOWN)
    return Number(prefix(before.add(lines[index]!.amount)).sub(prefix(before)))
  }
  const discount = terms.discount as { type?: 'none' | 'percentage' | 'fixed'; value?: string | number; reason?: string } | undefined
  const settlement: NonNullable<ForaneoPricingView['settlement']> = {
    tolls: share(terms.tolls), floorFee: share(terms.floorFee), pets: share(terms.pets), additionalPurchases: share(terms.additionalPurchases),
    servicePercent: Number(terms.servicePercent ?? 0), vatPercent: Number(terms.vatPercent ?? 16),
    discount: { type: discount?.type ?? 'none', value: discount?.type === 'fixed' ? share(discount.value) : Number(discount?.value ?? 0), reason: discount?.reason ?? '' },
  }
  const chargeSubtotal = new Prisma.Decimal(pricing.subtotal).add(settlement.tolls).add(settlement.floorFee).add(settlement.pets).add(settlement.additionalPurchases).toFixed(2)
  return { ...pricing, settlement, chargeSubtotal }
}

export function calculateForaneoFinancials(pricing: ForaneoPricingView, tip = new Prisma.Decimal(0), tipPercent: Prisma.Decimal | null = null) {
  const terms = pricing.settlement ?? { tolls: 0, floorFee: 0, pets: 0, additionalPurchases: 0, servicePercent: 0, vatPercent: 16, discount: { type: 'none' as const, value: 0, reason: '' } }
  if (terms.servicePercent > 0 && tip.greaterThan(0)) throw fail('La cotización incluye servicio y no admite propina adicional')
  const result = calculateQuotePricing(new Prisma.Decimal(pricing.subtotal).add(tip), {
    ...terms, discount: quoteDiscountSchema.parse(terms.discount), waitingTime: 0, updatedAt: pricing.updatedAt, updatedByName: pricing.updatedById,
  })
  return {
    tip, tipPercent,
    baseAmount: new Prisma.Decimal(pricing.chargeSubtotal ?? pricing.subtotal).add(tip),
    servicePercent: new Prisma.Decimal(terms.servicePercent), serviceAmount: new Prisma.Decimal(result.serviceAmount),
    nightPercent: new Prisma.Decimal(0), nightAmount: new Prisma.Decimal(0),
    taxBase: new Prisma.Decimal(result.preTaxSubtotal), vatRate: terms.vatPercent === 8 ? 'reduced_8' as const : 'standard_16' as const,
    vatAmount: new Prisma.Decimal(result.vatAmount), total: new Prisma.Decimal(result.invoiceTotal),
    discountAmount: new Prisma.Decimal(result.discount.amount),
  }
}
