import { prisma, Prisma } from '@divoc/db'
import type {
  CreateInvoicePayload,
  CreateInvoiceReminderPayload,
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
  folio: true,
  uuid: true,
  clientId: true,
  client: { select: { id: true, name: true, commercialName: true } },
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
      paidAt: true,
      fare: true,
      tip: true,
      serviceAmount: true,
      nightAmount: true,
      vatAmount: true,
      reservation: { select: { id: true, folio: true, passengerName: true, scheduledAt: true, paymentType: true } },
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
} as const

function withComputedStatus<T extends { status: string; dueAt: Date }>(invoice: T) {
  const isOverdue = invoice.status === 'emitted' && invoice.dueAt < new Date()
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
    },
    select: {
      id: true,
      total: true,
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
          service: { select: { total: true, paidAt: true } },
        },
      },
    },
    orderBy: { issuedAt: 'asc' },
  })
}

export async function createInvoice(
  data: CreateInvoicePayload,
  userId: string,
  ip: string | null,
) {
  const serviceIds = data.serviceIds ?? []
  const noteIds = data.noteIds ?? []
  const client = await prisma.client.findUnique({ where: { id: data.clientId }, select: { id: true } })
  if (!client) throw Object.assign(new Error('Client not found'), { statusCode: 404 })

  const notes = noteIds.length > 0
    ? await prisma.serviceNote.findMany({
        where: {
          id: { in: noteIds },
          clientId: data.clientId,
          status: 'issued',
          invoiceId: null,
          lines: { some: { serviceId: { not: null } } },
        },
        select: {
          id: true,
          total: true,
          lines: {
            where: { serviceId: { not: null } },
            select: { serviceId: true, service: { select: { total: true, paidAt: true } } },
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
      reservation: { clientId: data.clientId, status: 'completed' },
      noteLines: { none: { note: { status: 'issued' } } },
    },
    select: { id: true, total: true, paidAt: true },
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

  const invoice = await prisma.$transaction(async tx => {
    const created = await tx.invoice.create({
      data: {
        clientId: data.clientId,
        folio: data.folio,
        uuid: data.uuid,
        amount,
        amountPaid,
        status: fullyPaid ? 'paid' : 'emitted',
        issuedAt: new Date(data.issuedAt),
        dueAt: new Date(data.dueAt),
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
          serviceIds: allServiceIds,
          noteIds,
          amount: amount.toString(),
          amountPaid: amountPaid.toString(),
          status: fullyPaid ? 'paid' : 'emitted',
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
    select: { id: true, status: true, amount: true, amountPaid: true },
  })
  if (!existing) throw Object.assign(new Error('Invoice not found'), { statusCode: 404 })
  if (existing.status === 'cancelled') {
    throw Object.assign(new Error('Cancelled invoices cannot be modified'), { statusCode: 422 })
  }

  const markingPaid = data.status === 'paid' && existing.status !== 'paid'

  const invoice = await prisma.$transaction(async tx => {
    const updated = await tx.invoice.update({
      where: { id },
      data: {
      ...(data.status !== undefined && { status: data.status as never }),
      ...(data.folio !== undefined && { folio: data.folio }),
      ...(data.uuid !== undefined && { uuid: data.uuid }),
      ...(data.dueAt !== undefined && { dueAt: new Date(data.dueAt) }),
      ...(data.pdfUrl !== undefined && { pdfUrl: data.pdfUrl }),
      ...(data.xmlUrl !== undefined && { xmlUrl: data.xmlUrl }),
      ...(data.evidenceNotes !== undefined && { evidenceNotes: data.evidenceNotes }),
      ...(data.notes !== undefined && { notes: data.notes }),
      // Marking an invoice paid without a recorded partial-payment ledger simply
      // settles the full amount — matches the MVP scope (no PAC/payment gateway yet).
      ...(markingPaid && existing.amountPaid.equals(0) && { amountPaid: existing.amount }),
      },
      select: invoiceDetailSelect,
    })
    if (markingPaid) {
      await tx.service.updateMany({
        where: { invoiceId: id, paidAt: null },
        data: { paidAt: new Date() },
      })
    }
    if (data.status === 'cancelled') {
      await tx.service.updateMany({ where: { invoiceId: id }, data: { invoiceId: null } })
    }
    return updated
  })

  await writeAuditLog('UPDATE', id, userId, ip, {
    fields: Object.keys(data),
  } satisfies Prisma.InputJsonObject)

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
