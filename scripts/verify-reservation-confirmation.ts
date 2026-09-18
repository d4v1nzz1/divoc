// From apps/divoc-api: pnpm exec tsx --env-file=../../.env ../../scripts/verify-reservation-confirmation.ts
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { prisma } from '../packages/db/src'
import { confirmItineraryDesign } from '../apps/divoc-api/src/services/itineraries.service'
import { publishServiceQuote } from '../apps/divoc-api/src/services/service-quotes.service'
import { getMyTrip } from '../apps/divoc-api/src/services/driver-portal.service'

async function main() {
  const url = new URL(process.env.DATABASE_URL ?? '')
  assert(['localhost', '127.0.0.1', '[::1]'].includes(url.hostname), 'Local database required')
  const ops = await prisma.user.findFirstOrThrow({ where: { role: { in: ['admin', 'ops'] } } })
  const driver = await prisma.user.findFirstOrThrow({ where: { role: 'driver', driverId: { not: null } } })
  const itineraryIds: string[] = []
  const reservationIds: string[] = []
  try {
    for (const scenario of ['new', 'published', 'legacy', 'missing_payment_method']) {
      const itinerary = await prisma.itinerary.create({ data: {
        folio: `VERIFY-CONFIRM-${randomUUID()}`,
        designStatus: scenario === 'legacy' ? 'confirmed' : 'in_design',
        quotePricing: {
          servicePercent: 0, tolls: 0, floorFee: 0, pets: 0, additionalPurchases: 0,
          waitingTime: 0, vatPercent: 16, updatedAt: new Date().toISOString(), updatedByName: 'Verification',
        },
      } })
      itineraryIds.push(itinerary.id)
      const reservation = await prisma.reservation.create({ data: {
        itineraryId: itinerary.id, folio: `RSV-VERIFY-${randomUUID()}`,
        passengerName: 'Local confirmation verification', pickup: 'A', dropoff: 'B',
        scheduledAt: new Date(), channel: 'phone', paymentType: 'direct', category: 'local',
        budgetAmount: 450, authorizedPaymentMethod: scenario === 'missing_payment_method' ? null : 'card_zettle',
        driverId: driver.driverId, status: scenario === 'legacy' ? 'in_progress' : 'pending',
        operationalStatus: scenario === 'legacy' ? 'finishing' : null,
        confirmedAt: scenario === 'legacy' ? new Date('2026-09-18T14:10:55Z') : null,
      } })
      reservationIds.push(reservation.id)
      const published = scenario === 'published' ? await publishServiceQuote(itinerary.id, ops.id, null) : null
      if (scenario === 'missing_payment_method') {
        await assert.rejects(confirmItineraryDesign(itinerary.id, ops.id, null), { statusCode: 422 })
        const unchanged = await prisma.reservation.findUniqueOrThrow({ where: { id: reservation.id } })
        assert.equal(unchanged.status, 'pending')
        assert.equal(await prisma.serviceQuote.count({ where: { itineraryId: itinerary.id } }), 0)
      } else {
        const result = await confirmItineraryDesign(itinerary.id, ops.id, null)
        assert.equal(result.designStatus, 'confirmed')
        const quotes = await prisma.serviceQuote.findMany({ where: { itineraryId: itinerary.id } })
        assert.equal(quotes.length, 1)
        const quote = quotes[0]!
        assert.equal(quote.status, 'accepted')
        assert.equal(quote.acceptanceSource, 'ops_manual')
        assert.equal(quote.acceptedById, ops.id)
        assert(quote.acceptedPdfData?.length)
        if (published) assert.equal(quote.id, published.id)
        const confirmed = await prisma.reservation.findUniqueOrThrow({ where: { id: reservation.id } })
        assert.equal(confirmed.status, scenario === 'legacy' ? 'in_progress' : 'confirmed')
        if (scenario === 'legacy') {
          assert.equal(confirmed.operationalStatus, 'finishing')
          assert.equal(confirmed.confirmedAt?.toISOString(), reservation.confirmedAt?.toISOString())
        } else {
          await prisma.reservation.update({ where: { id: reservation.id }, data: { status: 'in_progress', operationalStatus: 'finishing' } })
        }
        const trip = await getMyTrip(driver.id, reservation.id)
        assert(trip)
        assert.equal(trip.directCollectionBlockReason, null)
        assert.equal(trip.directCollection?.quotedAmount, '450.00')
        assert.equal(trip.directCollection?.paymentMethod, 'card_zettle')
        await confirmItineraryDesign(itinerary.id, ops.id, null)
        assert.equal(await prisma.serviceQuote.count({ where: { itineraryId: itinerary.id } }), 1)
      }
      console.log(`PASS ${scenario}`)
    }
  } finally {
    const quotes = await prisma.serviceQuote.findMany({ where: { itineraryId: { in: itineraryIds } }, select: { id: true } })
    const quoteIds = quotes.map(quote => quote.id)
    await prisma.notification.deleteMany({ where: { reservationId: { in: reservationIds } } })
    await prisma.auditLog.deleteMany({ where: { resourceId: { in: [...itineraryIds, ...reservationIds, ...quoteIds] } } })
    await prisma.serviceQuote.deleteMany({ where: { id: { in: quoteIds } } })
    await prisma.reservation.deleteMany({ where: { id: { in: reservationIds } } })
    await prisma.itinerary.deleteMany({ where: { id: { in: itineraryIds } } })
  }
}

main().catch(error => { console.error(error); process.exitCode = 1 }).finally(() => prisma.$disconnect())
