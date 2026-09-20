import { prisma, Prisma } from '@divoc/db'
import type {
  CreateClientPayload,
  UpdateClientPayload,
  ClientFilters,
} from '@divoc/shared-types'

async function assertCorporateRateGroup(rateGroupId: string | null | undefined): Promise<void> {
  if (rateGroupId === undefined) return
  if (!rateGroupId) {
    throw Object.assign(new Error('El cliente debe tener un tarifario corporativo asignado'), { statusCode: 422 })
  }
  const group = await prisma.rateGroup.findUnique({ where: { id: rateGroupId }, select: { systemKey: true } })
  if (!group) throw Object.assign(new Error('Rate group not found'), { statusCode: 404 })
  if (group.systemKey === 'STANDARD_PUBLIC') {
    throw Object.assign(new Error('El tarifario estándar está reservado para público general'), { statusCode: 422 })
  }
}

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
      resource: 'client',
      resourceId,
      userId,
      ip: ip ?? undefined,
      payload,
    },
  })
}

const clientSummarySelect = {
  id: true,
  logo: true,
  rfc: true,
  name: true,
  commercialName: true,
  phone: true,
  email: true,
  contactName: true,
  creditDays: true,
  creditLimit: true,
  tipAllowed: true,
  vatRate: true,
  contractType: true,
  active: true,
  createdAt: true,
  updatedAt: true,
} as const

const clientDetailSelect = {
  ...clientSummarySelect,
  address: true,
  contactRole: true,
  paymentTerms: true,
  rateGroupId: true,
  rateGroup: { select: { id: true, name: true } },
  apContactName: true,
  apContactPhone: true,
  apContactEmail: true,
  apContactRole: true,
  apContactArea: true,
  apNotes: true,
  invoiceRecipient: true,
  invoiceAuthorizer: true,
  invoicePayer: true,
  receptionDays: true,
} as const

export async function listClients(filters: ClientFilters) {
  const where: Prisma.ClientWhereInput = {
    ...(filters.active !== undefined && { active: filters.active }),
    ...(filters.search && {
      OR: [
        { name: { contains: filters.search, mode: 'insensitive' } },
        { rfc: { contains: filters.search.toUpperCase() } },
        { commercialName: { contains: filters.search, mode: 'insensitive' } },
      ],
    }),
  }

  const [total, data] = await prisma.$transaction([
    prisma.client.count({ where }),
    prisma.client.findMany({
      where,
      select: clientSummarySelect,
      orderBy: [{ active: 'desc' }, { name: 'asc' }],
      skip: (filters.page - 1) * filters.limit,
      take: filters.limit,
    }),
  ])

  return {
    data,
    meta: {
      page: filters.page,
      limit: filters.limit,
      total,
      totalPages: Math.ceil(total / filters.limit),
    },
  }
}

export async function getClient(id: string) {
  const client = await prisma.client.findUnique({
    where: { id },
    select: clientDetailSelect,
  })

  if (!client) {
    throw Object.assign(new Error('Client not found'), { statusCode: 404 })
  }

  return client
}

export async function createClient(
  data: CreateClientPayload,
  userId: string,
  ip: string | null,
) {
  if (!data.rateGroupId) {
    throw Object.assign(new Error('El cliente debe tener un tarifario corporativo asignado'), { statusCode: 422 })
  }
  await assertCorporateRateGroup(data.rateGroupId)
  try {
    const client = await prisma.client.create({
      data: {
        rfc: data.rfc.trim().toUpperCase(),
        name: data.name.trim(),
        logo: data.logo,
        commercialName: data.commercialName?.trim(),
        address: data.address?.trim(),
        phone: data.phone?.trim(),
        email: data.email?.trim().toLowerCase(),
        contactName: data.contactName?.trim(),
        contactRole: data.contactRole?.trim(),
        apContactName: data.apContactName?.trim(),
        apContactPhone: data.apContactPhone?.trim(),
        apContactEmail: data.apContactEmail?.trim().toLowerCase(),
        apContactRole: data.apContactRole?.trim(),
        apContactArea: data.apContactArea?.trim(),
        apNotes: data.apNotes?.trim(),
        invoiceRecipient: data.invoiceRecipient?.trim(),
        invoiceAuthorizer: data.invoiceAuthorizer?.trim(),
        invoicePayer: data.invoicePayer?.trim(),
        receptionDays: data.receptionDays,
        creditDays: data.creditDays ?? 0,
        creditLimit: data.creditLimit !== undefined
          ? new Prisma.Decimal(data.creditLimit)
          : undefined,
        paymentTerms: data.paymentTerms?.trim(),
        tipAllowed: data.tipAllowed ?? true,
        vatRate: data.vatRate ?? 'standard_16',
        contractType: data.contractType ?? 'without_service',
        rateGroupId: data.rateGroupId,
      },
      select: clientDetailSelect,
    })

    await writeAuditLog('CREATE', client.id, userId, ip, {
      rfc: client.rfc,
      name: client.name,
    } satisfies Prisma.InputJsonObject)

    return client
  } catch (err) {
    handleKnownPrismaError(err)
    throw err
  }
}

export async function updateClient(
  id: string,
  data: UpdateClientPayload,
  userId: string,
  ip: string | null,
) {
  await assertCorporateRateGroup(data.rateGroupId)
  const existing = await prisma.client.findUnique({
    where: { id },
    select: { id: true },
  })

  if (!existing) {
    throw Object.assign(new Error('Client not found'), { statusCode: 404 })
  }

  try {
    const client = await prisma.client.update({
      where: { id },
      data: {
        ...(data.rfc !== undefined && { rfc: data.rfc.trim().toUpperCase() }),
        ...(data.name !== undefined && { name: data.name.trim() }),
        ...(data.logo !== undefined && { logo: data.logo }),
        ...(data.commercialName !== undefined && {
          commercialName: data.commercialName?.trim() || null,
        }),
        ...(data.address !== undefined && { address: data.address?.trim() || null }),
        ...(data.phone !== undefined && { phone: data.phone?.trim() || null }),
        ...(data.email !== undefined && {
          email: data.email?.trim().toLowerCase() || null,
        }),
        ...(data.contactName !== undefined && {
          contactName: data.contactName?.trim() || null,
        }),
        ...(data.contactRole !== undefined && {
          contactRole: data.contactRole?.trim() || null,
        }),
        ...(data.apContactName !== undefined && {
          apContactName: data.apContactName?.trim() || null,
        }),
        ...(data.apContactPhone !== undefined && {
          apContactPhone: data.apContactPhone?.trim() || null,
        }),
        ...(data.apContactEmail !== undefined && {
          apContactEmail: data.apContactEmail?.trim().toLowerCase() || null,
        }),
        ...(data.apContactRole !== undefined && {
          apContactRole: data.apContactRole?.trim() || null,
        }),
        ...(data.apContactArea !== undefined && {
          apContactArea: data.apContactArea?.trim() || null,
        }),
        ...(data.apNotes !== undefined && { apNotes: data.apNotes?.trim() || null }),
        ...(data.invoiceRecipient !== undefined && {
          invoiceRecipient: data.invoiceRecipient?.trim() || null,
        }),
        ...(data.invoiceAuthorizer !== undefined && {
          invoiceAuthorizer: data.invoiceAuthorizer?.trim() || null,
        }),
        ...(data.invoicePayer !== undefined && {
          invoicePayer: data.invoicePayer?.trim() || null,
        }),
        ...(data.receptionDays !== undefined && { receptionDays: data.receptionDays }),
        ...(data.creditDays !== undefined && { creditDays: data.creditDays }),
        ...(data.creditLimit !== undefined && {
          creditLimit: data.creditLimit !== null
            ? new Prisma.Decimal(data.creditLimit)
            : null,
        }),
        ...(data.paymentTerms !== undefined && {
          paymentTerms: data.paymentTerms?.trim() || null,
        }),
        ...(data.tipAllowed !== undefined && { tipAllowed: data.tipAllowed }),
        ...(data.vatRate !== undefined && { vatRate: data.vatRate }),
        ...(data.contractType !== undefined && { contractType: data.contractType }),
        ...(data.active !== undefined && { active: data.active }),
        ...(data.rateGroupId !== undefined && { rateGroupId: data.rateGroupId }),
      },
      select: clientDetailSelect,
    })

    await writeAuditLog('UPDATE', id, userId, ip, {
      fields: Object.keys(data),
    } satisfies Prisma.InputJsonObject)

    return client
  } catch (err) {
    handleKnownPrismaError(err)
    throw err
  }
}

export async function getClientStatement(id: string) {
  const client = await prisma.client.findUnique({
    where: { id },
    select: {
      id: true,
      rfc: true,
      name: true,
      commercialName: true,
      creditDays: true,
      creditLimit: true,
      active: true,
    },
  })

  if (!client) {
    throw Object.assign(new Error('Client not found'), { statusCode: 404 })
  }

  const [invoices, reservationCount] = await prisma.$transaction([
    prisma.invoice.findMany({
      where: { clientId: id },
      select: {
        id: true,
        purpose: true,
        folio: true,
        amount: true,
        amountPaid: true,
        currency: true,
        status: true,
        issuedAt: true,
        dueAt: true,
        notes: true,
      },
      orderBy: { issuedAt: 'desc' },
      take: 100,
    }),
    prisma.reservation.count({ where: { clientId: id, requestDraft: false, archivedAt: null } }),
  ])

  const zero = new Prisma.Decimal(0)

  const accountInvoices = invoices.filter(inv => inv.purpose === 'standard' || inv.purpose === 'final')
  const activeInvoices = accountInvoices.filter(
    inv => inv.status === 'emitted' || inv.status === 'overdue',
  )

  const balance = activeInvoices.reduce(
    (sum, inv) => sum.add(inv.amount).minus(inv.amountPaid),
    zero,
  )

  const nonCancelledInvoices = accountInvoices.filter(inv => inv.status !== 'cancelled')
  const totalInvoiced = nonCancelledInvoices.reduce(
    (sum, inv) => sum.add(inv.amount),
    zero,
  )
  const totalPaid = nonCancelledInvoices.reduce(
    (sum, inv) => sum.add(inv.amountPaid),
    zero,
  )

  return {
    client,
    statement: {
      balance,
      totalInvoiced,
      totalPaid,
      invoiceCount: nonCancelledInvoices.length,
      overdueCount: accountInvoices.filter(inv => inv.status === 'overdue').length,
      reservationCount,
    },
    invoices,
  }
}

function handleKnownPrismaError(err: unknown): void {
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
    const fields = Array.isArray(err.meta?.target) ? err.meta.target.join(', ') : 'unique field'
    throw Object.assign(new Error(`Duplicate value for ${fields}`), { statusCode: 409 })
  }
}
