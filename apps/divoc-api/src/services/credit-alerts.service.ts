import { prisma, Prisma } from '@divoc/db'
import { emitToOps } from '../realtime/socket'
import { notificationSelect } from './notifications.service'

export interface CreditExposure {
  invoiceBalance: Prisma.Decimal
  unbilledBalance: Prisma.Decimal
  openBudgetBalance: Prisma.Decimal
  total: Prisma.Decimal
}

export async function calculateCreditExposure(clientId: string): Promise<CreditExposure> {
  const zero = new Prisma.Decimal(0)
  const [invoices, unbilledCharges, legacyUnbilledServices, openReservations] = await Promise.all([
    prisma.invoice.findMany({
      where: { clientId, purpose: { in: ['standard', 'final'] }, status: { in: ['draft', 'emitted', 'overdue'] } },
      select: { amount: true, amountPaid: true },
    }),
    prisma.passengerCharge.findMany({
      where: {
        activeInvoiceId: null,
        allocation: { service: { reservation: { clientId, paymentType: 'cxc' } } },
      },
      select: { total: true, paymentApplications: { select: { amount: true } } },
    }),
    // Compatibility for financial closes created before the granular ledger.
    prisma.service.findMany({
      where: {
        paidAt: null,
        invoiceId: null,
        reservation: { clientId, paymentType: 'cxc' },
        passengerAllocations: { none: {} },
      },
      select: { total: true },
    }),
    prisma.reservation.findMany({
      where: {
        requestDraft: false,
        archivedAt: null,
        clientId,
        paymentType: 'cxc',
        consolidationId: null,
        OR: [{ operationOnly: false }, { operatedConsolidation: { status: 'active' } }],
        budgetAmount: { not: null },
        service: null,
        status: { notIn: ['cancelled', 'no_show', 'merged'] },
      },
      select: { budgetAmount: true, operatedConsolidation: { select: { total: true } } },
    }),
  ])
  const invoiceBalance = invoices.reduce(
    (sum, invoice) => sum.add(invoice.amount.sub(invoice.amountPaid)),
    zero,
  )
  const unbilledBalance = unbilledCharges.reduce((sum, charge) => sum.add(charge.total).sub((charge.paymentApplications ?? []).reduce((paid, a) => paid.add(a.amount), zero)), zero)
    .add(legacyUnbilledServices.reduce((sum, service) => sum.add(service.total), zero))
  const openBudgetBalance = openReservations.reduce(
    (sum, reservation) => sum.add(reservation.operatedConsolidation?.total ?? reservation.budgetAmount ?? zero),
    zero,
  )
  return {
    invoiceBalance,
    unbilledBalance,
    openBudgetBalance,
    total: invoiceBalance.add(unbilledBalance).add(openBudgetBalance),
  }
}

export async function evaluateCreditForReservations(reservationIds: string[]): Promise<void> {
  if (reservationIds.length === 0) return
  const zero = new Prisma.Decimal(0)
  const targets = await prisma.reservation.findMany({
    where: { id: { in: reservationIds }, requestDraft: false, archivedAt: null },
    select: {
      id: true,
      folio: true,
      itinerarySequence: true,
      budgetAmount: true,
      paymentType: true,
      status: true,
      service: { select: { total: true } },
      client: {
        select: {
          id: true,
          name: true,
          commercialName: true,
          creditLimit: true,
        },
      },
    },
    orderBy: { itinerarySequence: 'asc' },
  })

  const byClient = new Map<string, typeof targets>()
  for (const target of targets) {
    if (!target.client || target.client.creditLimit === null || target.paymentType !== 'cxc') continue
    if (['cancelled', 'no_show', 'merged'].includes(target.status)) continue
    const current = byClient.get(target.client.id) ?? []
    current.push(target)
    byClient.set(target.client.id, current)
  }

  for (const [clientId, clientTargets] of byClient) {
    const exposure = await calculateCreditExposure(clientId)
    const targetAmounts = clientTargets.map(target => target.service?.total ?? target.budgetAmount ?? zero)
    let running = exposure.total.sub(targetAmounts.reduce((sum, amount) => sum.add(amount), zero))

    for (let index = 0; index < clientTargets.length; index += 1) {
      const target = clientTargets[index]!
      const amount = targetAmounts[index]!
      running = running.add(amount)
      const limit = target.client!.creditLimit!
      const dedupeKey = `credit-limit:${target.id}`
      const existing = await prisma.notification.findUnique({
        where: { dedupeKey },
        select: { id: true, status: true },
      })
      if (amount.lte(0) && !existing) continue
      const data = {
        currency: 'MXN',
        creditLimit: limit.toFixed(2),
        exposure: running.toFixed(2),
        exceededBy: running.gt(limit) ? running.sub(limit).toFixed(2) : '0.00',
        segmentAmount: amount.toFixed(2),
        invoiceBalance: exposure.invoiceBalance.toFixed(2),
        unbilledBalance: exposure.unbilledBalance.toFixed(2),
        openBudgetBalance: exposure.openBudgetBalance.toFixed(2),
      } satisfies Prisma.InputJsonObject
      if (running.lte(limit)) {
        if (existing && existing.status !== 'resolved') {
          const clientName = target.client!.commercialName ?? target.client!.name
          const notification = await prisma.notification.update({
            where: { id: existing.id },
            data: {
              severity: 'info',
              title: 'Exposición de crédito ajustada',
              message: `${clientName} ya está dentro de su límite después de ajustar ${target.folio}`,
              data,
            },
            select: notificationSelect,
          })
          emitToOps('notification:updated', notification)
        }
        continue
      }
      if (existing?.status === 'resolved') continue

      const clientName = target.client!.commercialName ?? target.client!.name
      const notification = existing
        ? await prisma.notification.update({
            where: { id: existing.id },
            data: {
              severity: 'urgent',
              title: 'Límite de crédito excedido',
              message: `${clientName} supera su límite con el tramo ${target.folio}`,
              data,
            },
            select: notificationSelect,
          })
        : await prisma.notification.create({
            data: {
              type: 'credit_limit_exceeded',
              severity: 'urgent',
              title: 'Límite de crédito excedido',
              message: `${clientName} supera su límite con el tramo ${target.folio}`,
              data,
              dedupeKey,
              reservationId: target.id,
              clientId,
            },
            select: notificationSelect,
          })
      emitToOps(existing ? 'notification:updated' : 'notification:created', notification)
    }
  }
}
