import { isDeepStrictEqual } from 'node:util'
import { Prisma, prisma } from '@divoc/db'
import { ORDINARY_QUOTE_VERSION, quotationDraftSchema, type QuotationDraft, type QuotationDetail, type QuotationState, type SaveQuotationPayload, type QuotePricingBreakdownView } from '@divoc/shared-types'
import { calculateQuotePricing, getQuoteCalculationVersion } from './quote-pricing.service'
import { getLatestQuoteForItinerary } from './service-quotes.service'

const fail = (message: string, statusCode = 409) => Object.assign(new Error(message), { statusCode })
const activeQuote = { status: { in: ['published', 'accepted'] as Array<'published' | 'accepted'> } }
const select = {
  id: true, folio: true, commercialRevision: true, commercialDraft: true, quotationRejectionReason: true,
  customerName: true, customerCompany: true, updatedAt: true, quotePricing: true,
  client: { select: { name: true } },
  reservations: { where: { archivedAt: null, status: { not: 'cancelled' as const } }, orderBy: { itinerarySequence: 'asc' as const }, select: { id: true, requestDraft: true } },
  serviceQuotes: { where: activeQuote, orderBy: { version: 'desc' as const }, take: 1, select: {
    id: true, status: true, validUntil: true, budgetTotal: true, snapshot: true,
    deliveries: { where: { status: 'sent' as const }, take: 1, select: { id: true } },
  } },
} satisfies Prisma.ItinerarySelect

export function quotationPricing(draft: QuotationDraft, actor = 'DIVOC', version: typeof ORDINARY_QUOTE_VERSION | null = ORDINARY_QUOTE_VERSION) {
  return calculateQuotePricing(draft.segments.reduce((sum, segment) => sum.add(segment.amount), new Prisma.Decimal(0)), {
    ...draft, calculationVersion: version ?? undefined, waitingTime: 0, updatedAt: new Date().toISOString(), updatedByName: actor,
  }, draft.segments.map((segment, index) => ({ amount: String(segment.amount), scheduledAt: segment.scheduledAt,
    category: draft.serviceDesign?.reservations[index]?.category })))
}

function savedPricing(row: Prisma.ItineraryGetPayload<{ select: typeof select }>, draft: QuotationDraft) {
  const calculated = quotationPricing(draft, 'DIVOC', getQuoteCalculationVersion(row.quotePricing))
  const frozen = (row.serviceQuotes[0]?.snapshot as { totals?: { financialBreakdown?: Partial<QuotePricingBreakdownView> } } | undefined)?.totals?.financialBreakdown
  return frozen ? { ...calculated, ...frozen } : calculated
}

function summary(row: Prisma.ItineraryGetPayload<{ select: typeof select }>) {
  const draft = quotationDraftSchema.parse(row.commercialDraft)
  const quote = row.serviceQuotes[0]
  const state: QuotationState = row.quotationRejectionReason ? 'rejected'
    : quote?.status === 'accepted' ? 'accepted'
    : quote && quote.validUntil <= new Date() ? 'expired'
    : quote?.deliveries.length ? 'sent' : quote ? 'published' : 'draft'
  return {
    id: row.id, folio: row.folio, revision: row.commercialRevision, state,
    customerName: row.customerName ?? draft.customerName, customerCompany: row.customerCompany,
    clientName: row.client?.name ?? null, scheduledAt: draft.segments[0]?.scheduledAt ?? null,
    route: `${draft.segments[0]?.pickup ?? ''} → ${draft.segments.at(-1)?.dropoff ?? ''}`,
    segmentCount: draft.segments.length, total: quote?.budgetTotal.toFixed(2) ?? savedPricing(row, draft).invoiceTotal,
    validUntil: quote?.validUntil.toISOString() ?? draft.validUntil, updatedAt: row.updatedAt.toISOString(),
    reservationId: row.reservations.find(r => !r.requestDraft)?.id ?? null,
  }
}

export async function listQuotations(filters: { state?: QuotationState; search?: string; page: number; limit: number }) {
  const now = new Date()
  const published: Prisma.ServiceQuoteWhereInput = { status: 'published', validUntil: { gt: now } }
  const stateWhere: Partial<Record<QuotationState, Prisma.ItineraryWhereInput>> = {
    draft: { serviceQuotes: { none: activeQuote }, quotationRejectionReason: null },
    published: { serviceQuotes: { some: { ...published, deliveries: { none: { status: 'sent' } } } }, quotationRejectionReason: null },
    sent: { serviceQuotes: { some: { ...published, deliveries: { some: { status: 'sent' } } } }, quotationRejectionReason: null },
    accepted: { serviceQuotes: { some: { status: 'accepted' } } },
    expired: { serviceQuotes: { some: { status: 'published', validUntil: { lte: now } } }, quotationRejectionReason: null },
    rejected: { quotationRejectionReason: { not: null } },
  }
  const where: Prisma.ItineraryWhereInput = {
    commercialDraft: { not: Prisma.DbNull }, ...(filters.state ? stateWhere[filters.state] : {}),
    ...(filters.search ? { OR: [{ folio: { contains: filters.search, mode: 'insensitive' } }, { customerName: { contains: filters.search, mode: 'insensitive' } }, { customerCompany: { contains: filters.search, mode: 'insensitive' } }, { client: { name: { contains: filters.search, mode: 'insensitive' } } }] } : {}),
  }
  const [rows, total] = await prisma.$transaction([
    prisma.itinerary.findMany({ where, select, orderBy: { updatedAt: 'desc' }, skip: (filters.page - 1) * filters.limit, take: filters.limit }),
    prisma.itinerary.count({ where }),
  ])
  return { data: rows.map(summary), meta: { page: filters.page, limit: filters.limit, total, totalPages: Math.ceil(total / filters.limit) } }
}

export async function getQuotation(id: string): Promise<QuotationDetail> {
  const row = await prisma.itinerary.findFirst({ where: { id, commercialDraft: { not: Prisma.DbNull } }, select })
  if (!row) throw fail('Cotización no encontrada', 404)
  const draft = quotationDraftSchema.parse(row.commercialDraft)
  const [quote, history] = await Promise.all([
    getLatestQuoteForItinerary(id),
    prisma.serviceQuote.findMany({ where: { itineraryId: id }, orderBy: { version: 'desc' }, select: { id: true, folio: true, version: true, status: true, publishedAt: true } }),
  ])
  return { ...summary(row), draft, rejectionReason: row.quotationRejectionReason, pricing: savedPricing(row, draft), quote,
    history: history.map(row => ({ ...row, publishedAt: row.publishedAt.toISOString() })) }
}

export async function saveQuotation(input: SaveQuotationPayload, userId: string, ip: string | null) {
  const { id, revision, draft } = input
  const actor = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { name: true } })
  const pricing = quotationPricing(draft, actor.name)
  // All draft materialization stays in one transaction; there are no operational RSVs yet.
  await prisma.$transaction(async tx => {
    const previous = await tx.itinerary.findUnique({ where: { id }, select: {
      commercialDraft: true, commercialRevision: true, quotationRejectionReason: true, quotePricing: true,
      serviceQuotes: { where: { status: 'accepted' }, take: 1, select: { id: true } },
    } })
    if (previous && (!previous.commercialDraft || previous.serviceQuotes.length || previous.quotationRejectionReason)) throw fail('La cotización está cerrada; duplíquela para preparar otra propuesta')
    const previousDraft = previous?.commercialDraft ? quotationDraftSchema.parse(previous.commercialDraft) : null
    if (previousDraft?.sourceRequestId !== draft.sourceRequestId && previousDraft) throw fail('La solicitud de origen no puede cambiar', 422)
    if (draft.sourceRequestId && !await tx.reservationRequest.findFirst({ where: { id: draft.sourceRequestId, itineraryId: id, status: { notIn: ['cancelled', 'rejected', 'converted'] } }, select: { id: true } })) throw fail('La solicitud está cerrada o no corresponde a esta cotización', 422)
    // Retrying creation with the same command ID never creates another proposal.
    if (previous && (revision === 0 || revision === previous.commercialRevision) && isDeepStrictEqual(previous.commercialDraft, draft)
      && getQuoteCalculationVersion(previous.quotePricing) === ORDINARY_QUOTE_VERSION) return
    if ((previous?.commercialRevision ?? 0) !== revision || (!previous && revision !== 0)) throw fail('La cotización cambió. Recargue antes de guardar')
    const client = draft.clientId ? await tx.client.findUnique({ where: { id: draft.clientId }, select: { id: true, rateGroupId: true, contractType: true, vatRate: true, tipAllowed: true } }) : null
    if (draft.clientId && !client) throw fail('Cliente no encontrado', 422)
    const design = draft.serviceDesign
    const rateGroupId = design?.rateGroupId ?? client?.rateGroupId ?? null
    if (rateGroupId && !await tx.rateGroup.findUnique({ where: { id: rateGroupId }, select: { id: true } })) throw fail('El CORP seleccionado no existe', 422)
    if (design?.directCollectionMode === 'at_end' && draft.paymentType !== 'direct') throw fail('Todo al final requiere cobro directo', 422)
    if (design) {
      const passengerIds = [...new Set(design.passengers.flatMap(p => p.passengerId ? [p.passengerId] : []))]
      if (await tx.passenger.count({ where: { id: { in: passengerIds } } }) !== passengerIds.length) throw fail('Pasajero no encontrado', 422)
    }
    const quotePricing = { calculationVersion: ORDINARY_QUOTE_VERSION, servicePercent: draft.servicePercent, vatPercent: draft.vatPercent, tolls: draft.tolls, floorFee: draft.floorFee,
      pets: draft.pets, additionalPurchases: draft.additionalPurchases, waitingTime: 0, discount: draft.discount,
      updatedAt: pricing.updatedAt, updatedByName: actor.name }
    const data = {
      commercialDraft: draft as unknown as Prisma.InputJsonObject, commercialRevision: revision + 1,
      clientId: draft.clientId, customerName: draft.customerName, customerEmail: draft.customerEmail || null,
      customerPhone: draft.customerPhone || null, customerCompany: draft.customerCompany || null,
      rateGroupId, quotePricing, directCollectionMode: design?.directCollectionMode ?? 'per_segment' as const,
      quoteTermsAddendum: { inclusions: draft.inclusions.split('\n').filter(Boolean), exclusions: draft.exclusions.split('\n').filter(Boolean),
        ...(draft.cancellationPolicy ? { cancellationPolicy: draft.cancellationPolicy } : {}),
        ...(draft.additionalCharges ? { additionalCharges: draft.additionalCharges } : {}) },
    }
    if (previous) {
      const claimed = await tx.itinerary.updateMany({ where: { id, commercialRevision: revision, quotationRejectionReason: null }, data })
      if (claimed.count !== 1) throw fail('La cotización cambió. Recargue antes de guardar')
    } else {
      const month = new Date().toISOString().slice(0, 7).replace('-', '')
      const sequence = await tx.folioSequence.upsert({ where: { key: `commercial-quote:${month}` }, create: { key: `commercial-quote:${month}`, lastValue: 1 }, update: { lastValue: { increment: 1 } } })
      await tx.itinerary.create({ data: { id, folio: `COT-${month}-${String(sequence.lastValue).padStart(6, '0')}`, createdById: userId, ...data } })
    }
    await tx.quoteDelivery.updateMany({ where: { quote: { itineraryId: id }, acceptanceTokenUsedAt: null, acceptanceTokenRevokedAt: null }, data: { acceptanceTokenRevokedAt: new Date() } })
    await tx.serviceQuote.updateMany({ where: { itineraryId: id, status: 'published' }, data: { status: 'cancelled', cancelledAt: new Date(), cancelledById: userId, cancellationReason: 'Propuesta modificada; requiere una nueva publicación' } })
    const priorRows = await tx.reservation.findMany({ where: { itineraryId: id }, select: { id: true, itinerarySequence: true, requestDraft: true } })
    if (priorRows.some(row => !row.requestDraft)) throw fail('El servicio ya fue convertido a reservación')
    const roster = new Map<string, { id: string; name: string; passengerId: string | null; phone: string | null; email: string | null }>()
    if (design) {
      await tx.reservationPassenger.deleteMany({ where: { reservation: { itineraryId: id } } })
      await tx.itineraryPassenger.deleteMany({ where: { itineraryId: id } })
      for (const [sequence, passenger] of design.passengers.entries()) {
        const { key, ...details } = passenger
        roster.set(key, await tx.itineraryPassenger.create({ data: { ...details, itineraryId: id, sequence: sequence + 1 } }))
      }
    }
    await tx.reservation.updateMany({ where: { itineraryId: id }, data: { status: 'cancelled', archivedAt: new Date(), archiveReason: 'Tramo retirado de la propuesta' } })
    // Free sequence positions so moving/removing a segment cannot swap its foráneo budget.
    const retiredSequence = Math.min(0, ...priorRows.map(row => row.itinerarySequence)) - priorRows.length - 1
    for (const [index, row] of priorRows.entries()) await tx.reservation.update({ where: { id: row.id }, data: { itinerarySequence: retiredSequence - index } })
    for (const [index, segment] of draft.segments.entries()) {
      const priorIndex = previousDraft?.serviceDesign ? previousDraft.segments.findIndex(row => row.key === segment.key) : index
      const segmentId = priorIndex >= 0 ? priorRows.find(row => row.itinerarySequence === priorIndex + 1)?.id : undefined
      const full = design?.reservations[index]
      const assigned = full?.passengerKeys.map(key => roster.get(key)!) ?? []
      const primary = assigned[0]
      const values = {
        itineraryId: id, itinerarySequence: index + 1, passengerName: primary?.name ?? 'Pasajeros por confirmar',
        ...(full ? {
          passengerId: primary?.passengerId, passengerPhone: primary?.phone, passengerEmail: primary?.email,
          category: full.category, dispositionHours: full.dispositionHours ?? null, waitingHours: full.waitingHours ?? null,
          luggage: full.luggage, notes: full.notes ?? null, internalNotes: full.internalNotes ?? null,
          pickupLat: full.pickupLat ?? null, pickupLng: full.pickupLng ?? null, pickupPlaceId: full.pickupPlaceId ?? null, pickupCountryCode: full.pickupCountryCode ?? null,
          dropoffLat: full.dropoffLat ?? null, dropoffLng: full.dropoffLng ?? null, dropoffPlaceId: full.dropoffPlaceId ?? null, dropoffCountryCode: full.dropoffCountryCode ?? null,
          scheduledEndAt: full.scheduledEndAt ? new Date(full.scheduledEndAt) : null, isMultiDay: full.isMultiDay ?? false,
          pricingSnapshot: { rateGroupId, source: 'quotation_designer' },
          ...(full.category !== 'foraneo' ? { foraneoPricing: Prisma.DbNull } : {}),
        } : {}),
        pickup: segment.pickup, dropoff: segment.dropoff, scheduledAt: new Date(segment.scheduledAt),
        passengers: segment.passengers, requestedVehicleClass: segment.vehicleClass, budgetAmount: new Prisma.Decimal(segment.amount),
        paymentType: draft.paymentType, authorizedPaymentMethod: draft.paymentType === 'direct' ? draft.paymentMethod : null,
        channel: draft.channel, clientId: draft.clientId, status: 'pending' as const, requestDraft: true,
        sourceRequestId: draft.sourceRequestId,
        archivedAt: null, archiveReason: null, pricingStatus: 'manual_override' as const,
        vatRateSnapshot: draft.vatPercent === 8 ? 'reduced_8' as const : 'standard_16' as const,
        contractTypeSnapshot: draft.servicePercent === 10 ? 'service_included' as const : 'without_service' as const,
        tipAllowedSnapshot: client?.tipAllowed ?? true,
      }
      const row = segmentId ? await tx.reservation.update({ where: { id: segmentId }, data: values })
        : await tx.reservation.create({ data: { ...values, folio: `DRF-COT-${id}-${segment.key}`, createdById: userId } })
      await tx.reservationStop.deleteMany({ where: { reservationId: row.id } })
      const pickupStop = await tx.reservationStop.create({ data: {
        reservationId: row.id, sequence: 1, address: segment.pickup, plannedAt: new Date(segment.scheduledAt),
        lat: full?.pickupLat, lng: full?.pickupLng, placeId: full?.pickupPlaceId, countryCode: full?.pickupCountryCode,
      } })
      const dropoffStop = await tx.reservationStop.create({ data: {
        reservationId: row.id, sequence: 2, address: segment.dropoff,
        plannedAt: full?.scheduledEndAt ? new Date(full.scheduledEndAt) : new Date(new Date(segment.scheduledAt).getTime() + 75 * 60000),
        lat: full?.dropoffLat, lng: full?.dropoffLng, placeId: full?.dropoffPlaceId, countryCode: full?.dropoffCountryCode,
      } })
      if (assigned.length) await tx.reservationPassenger.createMany({ data: assigned.map(passenger => ({
        reservationId: row.id, itineraryPassengerId: passenger.id, pickupStopId: pickupStop.id, dropoffStopId: dropoffStop.id,
      })) })
      await tx.auditLog.create({ data: { resource: 'reservation', resourceId: row.id, action: segmentId ? 'UPDATE' : 'CREATE', userId, ip: ip ?? undefined, payload: { operation: 'commercial_draft', itineraryId: id, revision: revision + 1 } } })
    }
    await tx.auditLog.create({ data: { resource: 'quotation', resourceId: id, action: previous ? 'UPDATE' : 'CREATE', userId, ip: ip ?? undefined, payload: { revision: revision + 1, draft: draft as unknown as Prisma.InputJsonObject, total: pricing.invoiceTotal } } })
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 20000 })
  return getQuotation(id)
}

export async function rejectQuotation(id: string, revision: number, reason: string, userId: string, ip: string | null) {
  await prisma.$transaction(async tx => {
    const changed = await tx.itinerary.updateMany({ where: { id, commercialDraft: { not: Prisma.DbNull }, commercialRevision: revision, quotationRejectionReason: null, serviceQuotes: { none: { status: 'accepted' } } }, data: { quotationRejectionReason: reason, commercialRevision: { increment: 1 } } })
    if (changed.count !== 1) throw fail('La cotización cambió o ya fue aceptada. Recargue la bandeja')
    await tx.serviceQuote.updateMany({ where: { itineraryId: id, status: 'published' }, data: { status: 'cancelled', cancelledAt: new Date(), cancelledById: userId, cancellationReason: reason } })
    await tx.quoteDelivery.updateMany({ where: { quote: { itineraryId: id }, acceptanceTokenUsedAt: null, acceptanceTokenRevokedAt: null }, data: { acceptanceTokenRevokedAt: new Date() } })
    await tx.reservation.updateMany({ where: { itineraryId: id, requestDraft: true }, data: { status: 'cancelled' } })
    await tx.reservationRequest.updateMany({ where: { itineraryId: id, status: { in: ['in_design', 'quote_sent', 'quote_approved'] } }, data: { status: 'rejected', rejectedAt: new Date(), rejectionReason: reason } })
    await tx.auditLog.create({ data: { resource: 'quotation', resourceId: id, action: 'UPDATE', userId, ip: ip ?? undefined, payload: { operation: 'reject', reason } } })
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
  return getQuotation(id)
}
