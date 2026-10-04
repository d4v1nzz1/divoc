import { prisma, Prisma } from '@divoc/db'
import { invoiceAccountCostFiltersSchema, type InvoiceAccountCosts } from '@divoc/shared-types'
import { invoiceAccountEligibility } from './invoice-accounts.service'

const segment = { id: true, itineraryId: true, folio: true, status: true, archivedAt: true, requestDraft: true } as const

/** Recorded purchases and explicit operational links, not fuel consumption or
 * an allocation of a shared purchase. Both legacy and performance links count. */
export async function getInvoiceAccountCosts(id: string, input: unknown): Promise<InvoiceAccountCosts> {
  const { page, limit } = invoiceAccountCostFiltersSchema.parse(input)
  return prisma.$transaction(async tx => {
    const account = await tx.itinerary.findFirst({ where: { id, AND: [invoiceAccountEligibility] }, select: { id: true } })
    if (!account) throw Object.assign(new Error('Cuenta de servicio no encontrada'), { statusCode: 404 })
    const reservation = { itineraryId: id, archivedAt: null, requestDraft: false }
    const totalSegments = await tx.reservation.count({ where: reservation })
    const data: InvoiceAccountCosts['data'] = [], linked = new Set<string>()
    let total = 0, sharedRecords = 0, reviewRecords = 0, amount = new Prisma.Decimal(0), cursor: string | undefined
    for (;;) {
      const rows = await tx.fuelLog.findMany({
        where: { OR: [{ reservation }, { services: { some: { reservation } } }] },
        orderBy: [{ filledAt: 'desc' }, { id: 'asc' }], take: 200,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        select: { id: true, filledAt: true, liters: true, cost: true, status: true, vehicle: { select: { plate: true } },
          reservation: { select: segment }, services: { select: { reservation: { select: segment } } } },
      })
      for (const row of rows) {
        const refs = new Map([...row.services.map(link => link.reservation), ...(row.reservation ? [row.reservation] : [])].map(r => [r.id, r]))
        const own = [...refs.values()].filter(r => r.itineraryId === id && !r.archivedAt && !r.requestDraft)
        const shared = own.length !== refs.size
        own.forEach(r => linked.add(r.id))
        if (shared) sharedRecords++; else amount = amount.add(row.cost)
        if (row.status === 'needs_review') reviewRecords++
        if (total >= (page - 1) * limit && data.length < limit) data.push({ id: row.id,
          segments: own.map(r => ({ id: r.id, folio: r.folio, status: r.status })).sort((a, b) => a.folio.localeCompare(b.folio)),
          vehiclePlate: row.vehicle.plate, filledAt: row.filledAt.toISOString(), liters: row.liters.toFixed(2), amount: row.cost.toFixed(2),
          shared, needsReview: row.status === 'needs_review' })
        total++
      }
      if (rows.length < 200) break
      cursor = rows.at(-1)!.id
    }
    return { page, limit, total, data, summary: { amount: amount.toFixed(2), currency: 'MXN', totalSegments, linkedSegments: linked.size,
      sharedRecords, reviewRecords, exclusiveRecords: total - sharedRecords } }
  }, { isolationLevel: 'RepeatableRead', timeout: 30000 })
}
