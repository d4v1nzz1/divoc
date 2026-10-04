import { prisma, Prisma } from '@divoc/db'
import { invoiceCreditTerms } from './invoice-credit-date'
import { invoiceAccountCollectionStatus } from './invoice-account-document'
import type { InvoiceFollowUpSummary } from '@divoc/shared-types'
import { prepareInvoicePaymentAllocation } from './invoice-payment-allocation.service'
import type {
  CreateInvoicePayload,
  CreateInvoiceReminderPayload,
  RecordInvoicePaymentPayload,
  UpdateInvoicePayload,
  InvoiceFilters,
} from '@divoc/shared-types'

async function writeAuditLog(
  action: 'CREATE' | 'UPDATE',
  resourceId: string,
  userId: string,
  ip: string | null,
  payload?: Prisma.InputJsonValue,
): Promise<void> {
  await prisma.auditLog.create({
    data: {
      action,
      resource: 'invoice',
      resourceId,
      userId,
      ip: ip ?? undefined,
      payload,
    },
  })
}

const invoiceSummarySelect = {
  id: true,
  documentType: true,
  purpose: true,
  billingScope: true,
  folio: true,
  uuid: true,
  clientId: true,
  client: { select: { id: true, name: true, commercialName: true } },
  responsiblePassenger: { select: { id: true, name: true } },
  recipientType: true,
  recipientClientId: true,
  recipientClient: { select: { id: true, name: true } },
  recipientPassengerId: true,
  recipientPassenger: { select: { id: true, name: true } },
  recipientName: true,
  subjectKey: true,
  subjectPassengerName: true,
  relatedInvoiceId: true,
  amount: true,
  amountPaid: true,
  currency: true,
  issuedAt: true,
  dueAt: true,
  status: true,
  createdAt: true,
} as const

const invoiceDetailSelect = {
  ...invoiceSummarySelect,
  pdfUrl: true,
  xmlUrl: true,
  evidenceNotes: true,
  reminderSentAt: true,
  lastReminderChannel: true,
  notes: true,
  updatedAt: true,
  services: {
    select: {
      id: true,
      total: true,
      foraneoPricing: true,
      consolidationCostCenter: true,
      paidAt: true,
      scheduledCollectionAt: true,
      fare: true,
      tip: true,
      serviceAmount: true,
      nightAmount: true,
      vatAmount: true,
      reservation: { select: { id: true, folio: true, passengerName: true, scheduledAt: true, paymentType: true } },
    },
  },
  lines: {
    orderBy: { scheduledAt: 'asc' as const },
    select: {
      id: true,
      allocationId: true,
      passengerChargeId: true,
      serviceId: true,
      reservationId: true,
      reservationFolio: true,
      itineraryFolio: true,
      scheduledAt: true,
      passengerName: true,
      pickup: true,
      dropoff: true,
      foraneoPricing: true,
      consolidationCostCenter: true,
      quoteSubtotal: true,
      waitingAmount: true,
      adjustmentAmount: true,
      fare: true,
      tip: true,
      serviceAmount: true,
      nightAmount: true,
      vatAmount: true,
      total: true,
    },
  },
  serviceNotes: {
    select: { id: true, folio: true, total: true, status: true, itinerary: { select: { folio: true } } },
    orderBy: { issuedAt: 'asc' },
  },
  reminders: {
    select: {
      id: true,
      channel: true,
      sentAt: true,
      notes: true,
      sentBy: { select: { id: true, name: true } },
    },
    orderBy: { sentAt: 'desc' },
  },
  payments: {
    select: {
      id: true,
      amount: true,
      method: true,
      reference: true,
      receivedAt: true,
      notes: true,
    },
    orderBy: { receivedAt: 'desc' },
  },
  paymentReconciliations: { select: { id: true, actorName: true, reason: true, createdAt: true }, orderBy: { createdAt: 'desc' } },
  paymentApplications: {
    where: { replacements: { none: {} } },
    select: {
      id: true,
      passengerChargeId: true,
      amount: true,
      createdAt: true,
      payment: {
        select: {
          id: true,
          kind: true,
          amount: true,
          method: true,
          reference: true,
          receivedAt: true,
          notes: true,
          paymentRequest: { select: { id: true, folio: true, fiscalTreatment: true } },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  },
} as const

function withComputedStatus<T extends { status: string; dueAt: Date | null }>(invoice: T) {
  const isOverdue = invoice.status === 'emitted' && invoice.dueAt != null && invoice.dueAt < new Date()
  return { ...invoice, isOverdue }
}

export async function listInvoices(filters: InvoiceFilters) {
  const where: Prisma.InvoiceWhereInput = {
    ...(filters.status && { status: filters.status as never }),
    ...(filters.clientId && { clientId: filters.clientId }),
    ...(filters.from || filters.to
      ? {
          issuedAt: {
            ...(filters.from && { gte: new Date(filters.from) }),
            ...(filters.to && { lte: new Date(filters.to) }),
          },
        }
      : {}),
    ...(filters.dueFrom || filters.dueTo
      ? {
          dueAt: {
            ...(filters.dueFrom && { gte: new Date(filters.dueFrom) }),
            ...(filters.dueTo && { lte: new Date(filters.dueTo) }),
          },
        }
      : {}),
  }

  if (filters.followUp) return prisma.$transaction(async tx => {
    const counts: InvoiceFollowUpSummary['counts'] = { draft: 0, overdue: 0, pending: 0, undated: 0 }
    const balances = new Map<string, Prisma.Decimal>()
    const data: Array<Prisma.InvoiceGetPayload<{ select: typeof invoiceSummarySelect }> & { isOverdue: boolean; followUpStatus: keyof typeof counts; followUpBalance: string | null }> = []
    const now = new Date(), offset = (filters.page - 1) * filters.limit
    let total = 0, cursor: string | undefined
    for (;;) {
      const rows = await tx.invoice.findMany({ where, select: invoiceSummarySelect,
        orderBy: [{ dueAt: { sort: 'asc', nulls: 'last' } }, { id: 'asc' }], take: 200,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      })
      if (!rows.length) break
      cursor = rows.at(-1)!.id
      for (const row of rows) {
        const state = invoiceAccountCollectionStatus(row, now)
        if (state !== 'draft' && state !== 'overdue' && state !== 'pending' && state !== 'undated') continue
        counts[state]++
        if (filters.followUp !== 'all' && filters.followUp !== state) continue
        if (state !== 'draft') balances.set(row.currency, (balances.get(row.currency) ?? new Prisma.Decimal(0)).add(row.amount.sub(row.amountPaid)))
        if (total >= offset && data.length < filters.limit) data.push({ ...row, isOverdue: state === 'overdue', followUpStatus: state,
          followUpBalance: state === 'draft' ? null : row.amount.sub(row.amountPaid).toFixed(2) })
        total++
      }
      if (rows.length < 200) break
    }
    return { data, meta: { page: filters.page, limit: filters.limit, total, totalPages: Math.ceil(total / filters.limit) },
      followUpSummary: { counts, balances: [...balances].sort(([a], [b]) => a.localeCompare(b)).map(([currency, outstanding]) => ({ currency, outstanding: outstanding.toFixed(2) })) },
    }
  }, { isolationLevel: 'RepeatableRead', timeout: 30000 })

  const [total, data] = await prisma.$transaction([
    prisma.invoice.count({ where }),
    prisma.invoice.findMany({
      where,
      select: invoiceSummarySelect,
      orderBy: { issuedAt: 'desc' },
      skip: (filters.page - 1) * filters.limit,
      take: filters.limit,
    }),
  ])

  return {
    data: data.map(withComputedStatus),
    meta: {
      page: filters.page,
      limit: filters.limit,
      total,
      totalPages: Math.ceil(total / filters.limit),
    },
  }
}

export async function getInvoice(id: string) {
  const invoice = await prisma.invoice.findUnique({
    where: { id },
    select: invoiceDetailSelect,
  })
  if (!invoice) throw Object.assign(new Error('Invoice not found'), { statusCode: 404 })
  return withComputedStatus(invoice)
}

// Completed, un-invoiced services for a client — the pool an invoice is built from.
export async function listUninvoicedServices(clientId: string) {
  return prisma.service.findMany({
    where: {
      invoiceId: null,
      reservation: { clientId, status: 'completed' },
      noteLines: { none: { note: { status: 'issued' } } },
      passengerAllocations: { none: {} },
    },
    select: {
      id: true,
      total: true,
      scheduledCollectionAt: true,
      foraneoPricing: true,
      consolidationCostCenter: true,
      paidAt: true,
      fare: true,
      tip: true,
      serviceAmount: true,
      nightAmount: true,
      vatAmount: true,
      reservation: { select: { id: true, folio: true, passengerName: true, scheduledAt: true, paymentType: true } },
    },
    orderBy: { createdAt: 'asc' },
  })
}

export async function listUninvoicedNotes(clientId: string) {
  return prisma.serviceNote.findMany({
    where: {
      clientId,
      status: 'issued',
      invoiceId: null,
      // Payment collection and fiscal invoicing are independent. A direct-payment
      // Note is eligible once issued; its paid state is preserved on the invoice.
      lines: { some: { serviceId: { not: null } } },
      passengerCharges: { none: {} },
    },
    select: {
      id: true,
      folio: true,
      total: true,
      issuedAt: true,
      itinerary: { select: { folio: true } },
      lines: {
        where: { serviceId: { not: null } },
        select: {
          serviceId: true,
          reservationFolio: true,
          passengerName: true,
          scheduledAt: true,
          paymentType: true,
          service: { select: { total: true, paidAt: true, scheduledCollectionAt: true } },
        },
      },
    },
    orderBy: { issuedAt: 'asc' },
  })
}

const invoiceAllocationSelect = {
  id: true,
  subjectKey: true,
  passengerId: true,
  passengerName: true,
  service: {
    select: {
      id: true,
      foraneoPricing: true,
      consolidationCostCenter: true,
      paidAt: true,
      scheduledCollectionAt: true,
      reservation: {
        select: {
          id: true,
          folio: true,
          status: true,
          paymentType: true,
          clientId: true,
          scheduledAt: true,
          pickup: true,
          dropoff: true,
          itinerary: { select: { folio: true } },
        },
      },
    },
  },
  charges: {
    where: { activeInvoiceId: null },
    orderBy: { createdAt: 'asc' as const },
    select: {
      id: true,
      quoteSubtotal: true,
      waitingAmount: true,
      adjustmentAmount: true,
      fare: true,
      tip: true,
      serviceAmount: true,
      nightAmount: true,
      vatAmount: true,
      total: true,
    },
  },
} as const

async function createGranularInvoice(data: CreateInvoicePayload, userId: string, ip: string | null) {
  const documentType = data.documentType ?? 'invoice'
  const billingScope = data.billingScope ?? 'passenger'
  const requestedServiceIds = [...new Set(data.serviceIds ?? [])]
  const allocationIds = [...new Set(data.allocationIds ?? [])]
  const allocations = await prisma.passengerServiceAllocation.findMany({
    where: billingScope === 'segment'
      ? { serviceId: { in: requestedServiceIds } }
      : { id: { in: allocationIds } },
    select: invoiceAllocationSelect,
  })
  if (billingScope === 'passenger' && allocations.length !== allocationIds.length) {
    throw Object.assign(new Error('Uno o más cargos no existen'), { statusCode: 404 })
  }
  if (billingScope === 'segment') {
    const foundServiceIds = new Set(allocations.map(row => row.service.id))
    if (foundServiceIds.size !== requestedServiceIds.length || requestedServiceIds.some(id => !foundServiceIds.has(id))) {
      throw Object.assign(new Error('Uno o más tramos no tienen un cierre financiero disponible'), { statusCode: 404 })
    }
    const coveredCharges = await prisma.passengerCharge.count({
      where: { allocation: { serviceId: { in: requestedServiceIds } }, activeInvoiceId: { not: null } },
    })
    if (coveredCharges > 0) {
      throw Object.assign(new Error('Un tramo completo no puede incluir cargos ya cubiertos por otra factura'), { statusCode: 409 })
    }
  }
  if (billingScope === 'passenger' && new Set(allocations.map(row => row.subjectKey)).size !== 1) {
    throw Object.assign(new Error('Cada factura debe corresponder a un solo pasajero'), { statusCode: 422 })
  }
  if (allocations.some(row => row.service.reservation.status !== 'completed' || row.charges.length === 0)) {
    throw Object.assign(new Error('Uno o más cargos ya no están disponibles para facturar'), { statusCode: 409 })
  }
  const first = allocations[0]!
  const recipient = data.recipient!
  const responsible = data.responsible!
  let recipientName: string
  let responsibleClientId: string | null = null
  let responsiblePassengerId: string | null = null
  if (recipient.type === 'client') {
    const client = await prisma.client.findUnique({ where: { id: recipient.id }, select: { id: true, name: true } })
    if (!client || responsible.type !== 'client' || responsible.id !== client.id
      || allocations.some(row => row.service.reservation.clientId !== client.id)) {
      throw Object.assign(new Error('La empresa receptora debe ser también responsable y corresponder a todos los tramos'), { statusCode: 422 })
    }
    recipientName = client.name
    responsibleClientId = client.id
  } else {
    if (billingScope === 'segment') {
      throw Object.assign(new Error('El tramo completo debe facturarse a la empresa'), { statusCode: 422 })
    }
    const passenger = await prisma.passenger.findUnique({
      where: { id: recipient.id }, select: { id: true, name: true, clientId: true },
    })
    if (!passenger || first.passengerId !== passenger.id) {
      throw Object.assign(new Error('El receptor debe ser el pasajero registrado de los cargos'), { statusCode: 422 })
    }
    recipientName = passenger.name
    if (responsible.type === 'passenger') {
      if (responsible.id !== passenger.id) throw Object.assign(new Error('El pasajero responsable debe coincidir con el receptor'), { statusCode: 422 })
      responsiblePassengerId = passenger.id
    } else {
      if (passenger.clientId !== responsible.id || allocations.some(row => row.service.reservation.clientId !== responsible.id)) {
        throw Object.assign(new Error('La empresa responsable debe estar vinculada al pasajero y a todos los tramos'), { statusCode: 422 })
      }
      responsibleClientId = responsible.id
    }
  }
  const entries = allocations.flatMap(allocation => allocation.charges.map(charge => ({ allocation, charge })))
  const amount = entries.reduce((sum, row) => sum.add(row.charge.total), new Prisma.Decimal(0))
  if (amount.equals(0)) throw Object.assign(new Error('La selección no tiene saldo pendiente para facturar'), { statusCode: 422 })
  if (documentType === 'invoice' && amount.lessThanOrEqualTo(0)) {
    throw Object.assign(new Error('Un saldo negativo debe registrarse como nota de crédito'), { statusCode: 422 })
  }
  if (documentType === 'credit_note' && amount.greaterThanOrEqualTo(0)) {
    throw Object.assign(new Error('Una nota de crédito requiere un saldo negativo'), { statusCode: 422 })
  }
  if (documentType === 'credit_note') {
    const related = await prisma.invoice.findUnique({ where: { id: data.relatedInvoiceId! }, select: { id: true, status: true, subjectKey: true } })
    if (!related || related.status === 'cancelled' || (related.subjectKey && related.subjectKey !== first.subjectKey)) {
      throw Object.assign(new Error('La factura relacionada no es válida para este pasajero'), { statusCode: 422 })
    }
  }
  const chargeIds = entries.map(row => row.charge.id)
  const advanceApplications = documentType === 'invoice'
    ? await prisma.paymentApplication.groupBy({
        by: ['passengerChargeId'],
        where: { passengerChargeId: { in: chargeIds }, payment: { kind: { in: ['advance', 'historical'] } } },
        _sum: { amount: true },
      })
    : []
  // Cancellation releases documentary coverage, not the money explicitly
  // applied to a charge. Keep the original receipt/application unchanged.
  const cancelledInvoiceApplications = documentType === 'invoice'
    ? await prisma.paymentApplication.groupBy({
        by: ['passengerChargeId'],
        where: { passengerChargeId: { in: chargeIds }, payment: { kind: 'invoice' }, invoice: { status: 'cancelled' } },
        _sum: { amount: true },
      })
    : []
  const coveredByCharge = new Map<string | null, Prisma.Decimal>()
  for (const row of [...advanceApplications, ...cancelledInvoiceApplications]) {
    coveredByCharge.set(row.passengerChargeId, (coveredByCharge.get(row.passengerChargeId) ?? new Prisma.Decimal(0)).add(row._sum.amount ?? 0))
  }
  const amountPaid = documentType === 'invoice'
    ? entries.reduce((sum, row) => {
        const applied = coveredByCharge.get(row.charge.id)
        if (applied?.greaterThan(0)) return sum.add(applied.greaterThan(row.charge.total) ? row.charge.total : applied)
        return row.allocation.service.paidAt ? sum.add(row.charge.total) : sum
      }, new Prisma.Decimal(0))
    : new Prisma.Decimal(0)
  const fullyPaid = amountPaid.equals(amount)
  const creditTerms = documentType === 'invoice'
    ? invoiceCreditTerms(data.dueAt!, data.dueDateReason, allocations.map(row => row.service)) : null
  const invoice = await prisma.$transaction(async tx => {
    const created = await tx.invoice.create({
      data: {
        documentType,
        purpose: documentType === 'invoice' && advanceApplications.length > 0 && allocations.some(a => a.service.reservation.paymentType?.startsWith('prepaid_')) ? 'final' : 'standard',
        billingScope,
        clientId: responsibleClientId,
        responsiblePassengerId,
        recipientType: recipient.type,
        recipientClientId: recipient.type === 'client' ? recipient.id : null,
        recipientPassengerId: recipient.type === 'passenger' ? recipient.id : null,
        recipientName,
        subjectKey: billingScope === 'passenger' ? first.subjectKey : null,
        subjectPassengerName: billingScope === 'passenger' ? first.passengerName : null,
        relatedInvoiceId: documentType === 'credit_note' ? data.relatedInvoiceId : null,
        folio: data.folio,
        uuid: data.uuid,
        amount,
        amountPaid,
        status: data.uuid
          ? documentType === 'invoice' && fullyPaid ? 'paid' : 'emitted'
          : 'draft',
        issuedAt: new Date(data.issuedAt),
        dueAt: documentType === 'invoice' ? new Date(data.dueAt!) : null,
        pdfUrl: data.pdfUrl,
        xmlUrl: data.xmlUrl,
        notes: data.notes,
        lines: {
          create: entries.map(({ allocation, charge }) => {
            const service = allocation.service
            const reservation = service.reservation
            return {
              passengerChargeId: charge.id,
              allocationId: allocation.id,
              serviceId: service.id,
              foraneoPricing: service.foraneoPricing ?? Prisma.DbNull,
                consolidationCostCenter: service.consolidationCostCenter,
              reservationId: reservation.id,
              reservationFolio: reservation.folio,
              itineraryFolio: reservation.itinerary.folio,
              scheduledAt: reservation.scheduledAt,
              passengerName: service.consolidationCostCenter ? `${allocation.passengerName} ? CC: ${service.consolidationCostCenter}` : allocation.passengerName,
              pickup: reservation.pickup,
              dropoff: reservation.dropoff,
              quoteSubtotal: charge.quoteSubtotal,
              waitingAmount: charge.waitingAmount,
              adjustmentAmount: charge.adjustmentAmount,
              fare: charge.fare,
              tip: charge.tip,
              serviceAmount: charge.serviceAmount,
              nightAmount: charge.nightAmount,
              vatAmount: charge.vatAmount,
              total: charge.total,
            }
          }),
        },
      },
      select: invoiceDetailSelect,
    })
    const claimed = await tx.passengerCharge.updateMany({
      where: { id: { in: entries.map(row => row.charge.id) }, activeInvoiceId: null },
      data: { activeInvoiceId: created.id },
    })
    if (claimed.count !== entries.length) throw Object.assign(new Error('Otro usuario facturó uno de los cargos; actualiza la vista'), { statusCode: 409 })
    if (advanceApplications.length > 0) {
      await tx.paymentApplication.updateMany({
        where: { passengerChargeId: { in: chargeIds }, invoiceId: null, payment: { kind: { in: ['advance', 'historical'] } } },
        data: { invoiceId: created.id },
      })
    }
    await tx.auditLog.create({
      data: {
        action: 'CREATE', resource: 'invoice', resourceId: created.id, userId, ip: ip ?? undefined,
        payload: {
          billingScope,
          allocationIds: billingScope === 'passenger' ? allocationIds : [],
          serviceIds: billingScope === 'segment' ? requestedServiceIds : [],
          subjectKey: billingScope === 'passenger' ? first.subjectKey : null,
          documentType,
          amount: amount.toString(),
          creditTerms,
        },
      },
    })
    return tx.invoice.findUniqueOrThrow({ where: { id: created.id }, select: invoiceDetailSelect })
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
  return withComputedStatus(invoice)
}

export async function createInvoice(
  data: CreateInvoicePayload,
  userId: string,
  ip: string | null,
) {
  if ((data.allocationIds?.length ?? 0) > 0 || data.billingScope === 'segment') {
    return createGranularInvoice(data, userId, ip)
  }
  const serviceIds = data.serviceIds ?? []
  const noteIds = data.noteIds ?? []
  const client = await prisma.client.findUnique({ where: { id: data.clientId! }, select: { id: true, name: true } })
  if (!client) throw Object.assign(new Error('Client not found'), { statusCode: 404 })

  const notes = noteIds.length > 0
    ? await prisma.serviceNote.findMany({
        where: {
          id: { in: noteIds },
          clientId: data.clientId!,
          status: 'issued',
          invoiceId: null,
          lines: { some: { serviceId: { not: null } } },
          passengerCharges: { none: {} },
        },
        select: {
          id: true,
          total: true,
          lines: {
            where: { serviceId: { not: null } },
            select: { serviceId: true, service: { select: { id: true, total: true, paidAt: true, scheduledCollectionAt: true } } },
          },
        },
      })
    : []
  if (notes.length !== noteIds.length) {
    throw Object.assign(new Error('Una o más Notas no son facturables'), { statusCode: 422 })
  }

  const services = await prisma.service.findMany({
    where: {
      id: { in: serviceIds },
      invoiceId: null,
      reservation: { clientId: data.clientId!, status: 'completed' },
      noteLines: { none: { note: { status: 'issued' } } },
      passengerAllocations: { none: {} },
    },
    select: { id: true, total: true, paidAt: true, scheduledCollectionAt: true },
  })
  if (services.length !== serviceIds.length) {
    throw Object.assign(
      new Error('One or more services are not eligible for invoicing (already invoiced, not completed, or belong to another client)'),
      { statusCode: 422 },
    )
  }

  const amount = notes.reduce((sum, note) => sum.add(note.total), new Prisma.Decimal(0))
    .add(services.reduce((sum, s) => sum.add(s.total), new Prisma.Decimal(0)))
  const noteServiceIds = notes.flatMap(note => note.lines.map(line => line.serviceId).filter((id): id is string => id != null))
  const allServiceIds = [...new Set([...serviceIds, ...noteServiceIds])]
  const amountPaid = services.reduce(
    (sum, service) => service.paidAt ? sum.add(service.total) : sum,
    new Prisma.Decimal(0),
  ).add(notes.reduce(
    (sum, note) => note.lines.reduce(
      (noteSum, line) => line.service?.paidAt ? noteSum.add(line.service.total) : noteSum,
      sum,
    ),
    new Prisma.Decimal(0),
  ))
  const fullyPaid = !amount.equals(0) && amountPaid.equals(amount)
  const creditTerms = invoiceCreditTerms(data.dueAt!, data.dueDateReason,
    [...services, ...notes.flatMap(note => note.lines.flatMap(line => line.service ? [line.service] : []))])

  const invoice = await prisma.$transaction(async tx => {
    const created = await tx.invoice.create({
      data: {
        documentType: 'invoice',
        billingScope: 'segment',
        clientId: data.clientId!,
        recipientType: 'client',
        recipientClientId: data.clientId!,
        recipientName: client.name,
        folio: data.folio,
        uuid: data.uuid,
        amount,
        amountPaid,
        status: data.uuid ? fullyPaid ? 'paid' : 'emitted' : 'draft',
        issuedAt: new Date(data.issuedAt),
        dueAt: new Date(data.dueAt!),
        pdfUrl: data.pdfUrl,
        xmlUrl: data.xmlUrl,
        notes: data.notes,
      },
      select: invoiceDetailSelect,
    })

    await tx.service.updateMany({
      where: { id: { in: allServiceIds } },
      data: { invoiceId: created.id },
    })
    await tx.payment.updateMany({
      where: { serviceId: { in: allServiceIds }, invoiceId: null },
      data: { invoiceId: created.id },
    })
    if (noteIds.length > 0) {
      await tx.serviceNote.updateMany({
        where: { id: { in: noteIds } },
        data: { invoiceId: created.id },
      })
    }

    await tx.auditLog.create({
      data: {
        action: 'CREATE',
        resource: 'invoice',
        resourceId: created.id,
        userId,
        ip: ip ?? undefined,
        payload: {
          clientId: data.clientId,
          creditTerms,
          serviceIds: allServiceIds,
          noteIds,
          amount: amount.toString(),
          amountPaid: amountPaid.toString(),
          status: data.uuid ? fullyPaid ? 'paid' : 'emitted' : 'draft',
        } satisfies Prisma.InputJsonObject,
      },
    })

    return tx.invoice.findUniqueOrThrow({ where: { id: created.id }, select: invoiceDetailSelect })
  })

  return withComputedStatus(invoice)
}

export async function updateInvoice(
  id: string,
  data: UpdateInvoicePayload,
  userId: string,
  ip: string | null,
) {
  const existing = await prisma.invoice.findUnique({
    where: { id },
    select: { id: true, status: true, documentType: true, amount: true, amountPaid: true, uuid: true, dueAt: true },
  })
  if (!existing) throw Object.assign(new Error('Invoice not found'), { statusCode: 404 })
  if (existing.status === 'cancelled') {
    throw Object.assign(new Error('Cancelled invoices cannot be modified'), { statusCode: 422 })
  }
  if (existing.documentType === 'credit_note' && data.status && !['emitted', 'cancelled'].includes(data.status)) {
    throw Object.assign(new Error('Las notas de crédito solo pueden permanecer emitidas o cancelarse'), { statusCode: 422 })
  }
  if (existing.documentType === 'credit_note' && data.dueAt !== undefined) {
    throw Object.assign(new Error('Las notas de crédito no tienen fecha de vencimiento'), { statusCode: 422 })
  }
  if (data.status && ['emitted', 'paid', 'overdue'].includes(data.status) && !(data.uuid || existing.uuid)) {
    throw Object.assign(new Error('Capture el UUID fiscal antes de emitir el CFDI'), { statusCode: 422 })
  }

  const markingPaid = data.status === 'paid' && existing.status !== 'paid'
  const dueChanged = data.dueAt !== undefined && new Date(data.dueAt).getTime() !== existing.dueAt?.getTime()
  if (dueChanged && (!data.dueDateReason || data.dueDateReason.trim().length < 5)) {
    throw Object.assign(new Error('Indique el motivo o acuerdo para cambiar el vencimiento.'), { statusCode: 422 })
  }
  if (markingPaid && !existing.amountPaid.equals(existing.amount)) {
    throw Object.assign(
      new Error('Registre los pagos de la factura; el estado pagado se asigna automáticamente al liquidar el saldo'),
      { statusCode: 422 },
    )
  }

  const invoice = await prisma.$transaction(async tx => {
    const updated = await tx.invoice.update({
      where: { id, ...(data.dueAt !== undefined && { dueAt: existing.dueAt }) },
      data: {
      ...(data.status !== undefined && { status: data.status as never }),
      ...(data.folio !== undefined && { folio: data.folio }),
      ...(data.uuid !== undefined && { uuid: data.uuid }),
      ...(data.dueAt !== undefined && { dueAt: new Date(data.dueAt) }),
      ...(data.pdfUrl !== undefined && { pdfUrl: data.pdfUrl }),
      ...(data.xmlUrl !== undefined && { xmlUrl: data.xmlUrl }),
      ...(data.evidenceNotes !== undefined && { evidenceNotes: data.evidenceNotes }),
      ...(data.notes !== undefined && { notes: data.notes }),
      },
      select: invoiceDetailSelect,
    })
    if (markingPaid) {
      const paidAt = new Date()
      await tx.service.updateMany({
        where: { invoiceId: id, paidAt: null },
        data: { paidAt },
      })
      const granularLines = await tx.invoiceLine.findMany({
        where: { invoiceId: id }, select: { serviceId: true }, distinct: ['serviceId'],
      })
      for (const { serviceId } of granularLines) {
        const unsettledCharges = await tx.passengerCharge.count({
          where: {
            allocation: { serviceId },
            OR: [
              { activeInvoiceId: null },
              { activeInvoice: { documentType: 'invoice', status: { not: 'paid' } } },
            ],
          },
        })
        if (unsettledCharges === 0) {
          await tx.service.updateMany({ where: { id: serviceId, paidAt: null }, data: { paidAt } })
        }
      }
    }
    if (data.status === 'cancelled') {
      await tx.service.updateMany({ where: { invoiceId: id }, data: { invoiceId: null } })
      await tx.serviceNote.updateMany({ where: { invoiceId: id }, data: { invoiceId: null } })
      await tx.passengerCharge.updateMany({ where: { activeInvoiceId: id }, data: { activeInvoiceId: null } })
      await tx.paymentApplication.updateMany({
        where: { invoiceId: id, payment: { kind: { in: ['advance', 'historical'] } } },
        data: { invoiceId: null },
      })
    }
    if (dueChanged) await tx.auditLog.create({ data: {
      action: 'UPDATE', resource: 'invoice', resourceId: id, userId, ip: ip ?? undefined,
      payload: { dueDateChange: { previous: existing.dueAt?.toISOString() ?? null, dueAt: data.dueAt!, reason: data.dueDateReason!.trim() } },
    } })
    return updated
  }).catch(error => {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      throw Object.assign(new Error('El vencimiento cambió durante la edición. Recargue antes de confirmar.'), { statusCode: 409 })
    }
    throw error
  })

  await writeAuditLog('UPDATE', id, userId, ip, {
    fields: Object.keys(data),
  } satisfies Prisma.InputJsonObject)

  return withComputedStatus(invoice)
}

export async function recordInvoicePayment(
  invoiceId: string,
  data: RecordInvoicePaymentPayload,
  userId: string,
  ip: string | null,
) {
  const amount = new Prisma.Decimal(data.amount)
  const receivedAt = new Date(data.receivedAt)

  const invoice = await prisma.$transaction(async tx => {
    const existing = await tx.invoice.findUnique({
      where: { id: invoiceId },
      select: {
        id: true,
        status: true,
        documentType: true,
        amount: true,
        amountPaid: true,
        dueAt: true,
      },
    })
    if (!existing) throw Object.assign(new Error('Factura no encontrada'), { statusCode: 404 })
    const replay = await tx.payment.findFirst({
      where: { invoiceId, idempotencyKey: data.idempotencyKey },
      select: { amount: true, method: true, reference: true, receivedAt: true, notes: true,
        applications: { where: { sourceApplicationId: null }, select: { passengerChargeId: true, amount: true } } },
    })
    if (replay) {
      const savedAllocation = (replay.applications ?? []).filter(a => a.passengerChargeId)
        .map(a => `${a.passengerChargeId}:${a.amount.toFixed(2)}`).sort()
      const requestedAllocation = (data.allocationReview?.allocations ?? []).filter(a => a.amount > 0)
        .map(a => `${a.passengerChargeId}:${new Prisma.Decimal(a.amount).toFixed(2)}`).sort()
      const sameRequest = replay.amount.equals(amount)
        && JSON.stringify(savedAllocation) === JSON.stringify(requestedAllocation)
        && replay.method === data.method
        && (replay.reference ?? null) === (data.reference ?? null)
        && replay.receivedAt.getTime() === receivedAt.getTime()
        && (replay.notes ?? null) === (data.notes ?? null)
      if (!sameRequest) {
        throw Object.assign(new Error('La clave de reintento ya fue utilizada para otro pago'), { statusCode: 409 })
      }
      return tx.invoice.findUniqueOrThrow({ where: { id: invoiceId }, select: invoiceDetailSelect })
    }
    if (existing.documentType !== 'invoice') {
      throw Object.assign(new Error('Los pagos solo pueden aplicarse a facturas'), { statusCode: 422 })
    }
    if (existing.status === 'cancelled') {
      throw Object.assign(new Error('No se puede pagar una factura cancelada'), { statusCode: 422 })
    }
    if (existing.status === 'draft') {
      throw Object.assign(new Error('Emita el CFDI antes de registrar su pago'), { statusCode: 422 })
    }
    const balance = existing.amount.sub(existing.amountPaid)
    if (balance.lessThanOrEqualTo(0)) {
      throw Object.assign(new Error('La factura ya está liquidada'), { statusCode: 409 })
    }
    if (amount.greaterThan(balance)) {
      throw Object.assign(new Error(`El pago excede el saldo pendiente de ${balance.toFixed(2)}`), { statusCode: 422 })
    }

    const allocation = data.allocationReview ? await prepareInvoicePaymentAllocation(invoiceId, {
      amount: data.amount, allocations: data.allocationReview.allocations,
    }, tx) : null
    if (allocation && allocation.previewHash !== data.allocationReview!.previewHash) {
      throw Object.assign(new Error('Los saldos cambiaron. Revise de nuevo el reparto antes de confirmar.'), { statusCode: 409 })
    }
    const payment = await tx.payment.create({
      data: {
        invoiceId,
        kind: 'invoice',
        idempotencyKey: data.idempotencyKey,
        amount,
        method: data.method,
        reference: data.reference,
        receivedAt,
        recordedById: userId,
        notes: data.notes,
      },
    })
    if (allocation) {
      for (const line of allocation.lines.filter(l => Number(l.amount) > 0)) await tx.paymentApplication.create({ data: {
        paymentId: payment.id, invoiceId, passengerChargeId: line.passengerChargeId, amount: new Prisma.Decimal(line.amount), createdById: userId,
      } })
    } else await tx.paymentApplication.create({
      data: {
        paymentId: payment.id,
        invoiceId,
        amount,
        createdById: userId,
      },
    })
    const nextPaid = existing.amountPaid.add(amount)
    const paidInFull = nextPaid.equals(existing.amount)
    const updated = await tx.invoice.update({
      where: { id: invoiceId },
      data: {
        amountPaid: nextPaid,
        status: paidInFull
          ? 'paid'
          : existing.status === 'overdue' || (existing.dueAt != null && existing.dueAt < receivedAt)
            ? 'overdue'
            : 'emitted',
      },
      select: invoiceDetailSelect,
    })

    if (allocation) {
      for (const serviceId of new Set(allocation.lines.filter(l => Number(l.amount) > 0).map(l => l.serviceId))) {
        const charges = await tx.passengerCharge.findMany({ where: { allocation: { serviceId } }, include: { paymentApplications: { include: { payment: { select: { kind: true } } } } } })
        if (charges.length && charges.every(c => c.paymentApplications.reduce((n, a) => n.add(a.payment.kind === 'refund' ? a.amount.neg() : a.amount), new Prisma.Decimal(0)).gte(c.total))) {
          await tx.service.updateMany({ where: { id: serviceId, paidAt: null }, data: { paidAt: receivedAt } })
        }
      }
    }
    if (paidInFull) {
      await tx.service.updateMany({
        where: { invoiceId, paidAt: null },
        data: { paidAt: receivedAt },
      })
      const granularLines = await tx.invoiceLine.findMany({
        where: { invoiceId }, select: { serviceId: true }, distinct: ['serviceId'],
      })
      for (const { serviceId } of granularLines) {
        const unsettledCharges = await tx.passengerCharge.count({
          where: {
            allocation: { serviceId },
            OR: [
              { activeInvoiceId: null },
              { activeInvoice: { documentType: 'invoice', status: { not: 'paid' } } },
            ],
          },
        })
        if (unsettledCharges === 0) {
          await tx.service.updateMany({ where: { id: serviceId, paidAt: null }, data: { paidAt: receivedAt } })
        }
      }
    }

    await tx.auditLog.create({
      data: {
        action: 'CREATE',
        resource: 'payment',
        resourceId: invoiceId,
        userId,
        ip: ip ?? undefined,
        payload: {
          invoiceId,
          amount: amount.toFixed(2),
          method: data.method,
          reference: data.reference ?? null,
          receivedAt: receivedAt.toISOString(),
          ...(allocation ? { paymentId: payment.id, allocationReview: { ...allocation } } : {}),
        },
      },
    })
    return updated
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }).catch(error => {
    if (error instanceof Prisma.PrismaClientKnownRequestError && ['P2034', 'P2002'].includes(error.code)) {
      throw Object.assign(new Error('El pago o saldo cambió. Reintente el mismo pago o revise nuevamente el reparto.'), { statusCode: 409 })
    }
    throw error
  })

  return withComputedStatus(invoice)
}

export async function addInvoiceReminder(
  invoiceId: string,
  data: CreateInvoiceReminderPayload,
  userId: string,
  ip: string | null,
) {
  const existing = await prisma.invoice.findUnique({ where: { id: invoiceId }, select: { id: true } })
  if (!existing) throw Object.assign(new Error('Invoice not found'), { statusCode: 404 })

  const reminder = await prisma.$transaction(async tx => {
    const created = await tx.invoiceReminder.create({
      data: {
        invoiceId,
        channel: data.channel,
        sentAt: new Date(data.sentAt),
        sentById: userId,
        notes: data.notes,
      },
      select: {
        id: true,
        channel: true,
        sentAt: true,
        notes: true,
        sentBy: { select: { id: true, name: true } },
      },
    })

    await tx.invoice.update({
      where: { id: invoiceId },
      data: { reminderSentAt: new Date(data.sentAt), lastReminderChannel: data.channel },
    })

    return created
  })

  await writeAuditLog('UPDATE', invoiceId, userId, ip, {
    reminderChannel: data.channel,
  } satisfies Prisma.InputJsonObject)

  return reminder
}
