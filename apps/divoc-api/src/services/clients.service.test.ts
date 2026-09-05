import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@divoc/db', () => ({
  prisma: {
    client: {
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      count: vi.fn(),
      findMany: vi.fn(),
    },
    rateGroup: { findUnique: vi.fn() },
    invoice: { findMany: vi.fn() },
    reservation: { count: vi.fn() },
    auditLog: { create: vi.fn() },
    $transaction: vi.fn(),
  },
  Prisma: {
    PrismaClientKnownRequestError: class extends Error {
      code: string
      meta?: { target?: string[] }
      constructor(message: string, options: { code: string; meta?: { target?: string[] } }) {
        super(message)
        this.code = options.code
        this.meta = options.meta
      }
    },
    Decimal: class Decimal {
      constructor(private value: number | string) {}
      add(other: { value?: number | string } | number | string) {
        const otherValue = typeof other === 'object' && other !== null ? Number((other as { value: number }).value ?? 0) : Number(other)
        return new Decimal(Number(this.value) + otherValue)
      }
      minus(other: { value?: number | string } | number | string) {
        const otherValue = typeof other === 'object' && other !== null ? Number((other as { value: number }).value ?? 0) : Number(other)
        return new Decimal(Number(this.value) - otherValue)
      }
      toString() { return String(this.value) }
    },
  },
}))

import { prisma } from '@divoc/db'
import { createClient, getClient, getClientStatement, updateClient } from './clients.service'

const client = {
  id: 'client-1',
  rfc: 'ABC010101AAA',
  name: 'Cliente Corporativo SA',
  commercialName: null,
  phone: null,
  email: null,
  contactName: null,
  contactRole: null,
  creditDays: 0,
  creditLimit: null,
  active: true,
  address: null,
  apContactName: null,
  apContactPhone: null,
  apContactEmail: null,
  apContactRole: null,
  apContactArea: null,
  apNotes: null,
  invoiceRecipient: null,
  invoiceAuthorizer: null,
  invoicePayer: null,
  receptionDays: null,
  createdAt: new Date(),
  updatedAt: new Date(),
}

describe('clients.service', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.auditLog.create).mockResolvedValue({} as never)
    vi.mocked(prisma.rateGroup.findUnique).mockResolvedValue({ systemKey: null } as never)
  })

  it('creates a client and writes an audit log', async () => {
    vi.mocked(prisma.client.create).mockResolvedValue(client as never)

    const result = await createClient(
      { rfc: 'abc010101aaa', name: 'Cliente Corporativo SA', rateGroupId: 'rate-group-1' } as never,
      'user-1',
      null,
    )

    expect(result.rfc).toBe('ABC010101AAA')
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ resource: 'client', resourceId: client.id }),
      }),
    )
  })

  it('turns a P2002 unique violation into a 409 on create', async () => {
    const { Prisma } = await import('@divoc/db')
    vi.mocked(prisma.client.create).mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('duplicate', { code: 'P2002', meta: { target: ['rfc'] } } as never),
    )

    await expect(
      createClient({ rfc: 'ABC010101AAA', name: 'Dup', rateGroupId: 'rate-group-1' } as never, 'user-1', null),
    ).rejects.toMatchObject({ statusCode: 409 })
  })

  it('requires a corporate rate group when creating a client', async () => {
    await expect(
      createClient({ rfc: 'ABC010101AAA', name: 'Sin tarifario' } as never, 'user-1', null),
    ).rejects.toMatchObject({ statusCode: 422 })

    expect(prisma.client.create).not.toHaveBeenCalled()
  })

  it('rejects the standard public rate group', async () => {
    vi.mocked(prisma.rateGroup.findUnique).mockResolvedValue({ systemKey: 'STANDARD_PUBLIC' } as never)

    await expect(
      createClient({ rfc: 'ABC010101AAA', name: 'Cliente', rateGroupId: 'standard-1' } as never, 'user-1', null),
    ).rejects.toMatchObject({ statusCode: 422 })

    expect(prisma.client.create).not.toHaveBeenCalled()
  })

  it('links an existing client to the selected corporate rate group', async () => {
    vi.mocked(prisma.client.findUnique).mockResolvedValue({ id: client.id } as never)
    vi.mocked(prisma.client.update).mockResolvedValue({
      ...client,
      rateGroupId: 'rate-group-2',
      rateGroup: { id: 'rate-group-2', name: 'CORP 2' },
    } as never)

    await updateClient(client.id, { rateGroupId: 'rate-group-2' }, 'user-1', null)

    expect(prisma.client.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: client.id },
      data: expect.objectContaining({ rateGroupId: 'rate-group-2' }),
    }))
  })

  it('throws 404 when the client does not exist', async () => {
    vi.mocked(prisma.client.findUnique).mockResolvedValue(null)

    await expect(getClient('missing')).rejects.toMatchObject({ statusCode: 404 })
  })

  it('throws 404 on updateClient when the client does not exist', async () => {
    vi.mocked(prisma.client.findUnique).mockResolvedValue(null)

    await expect(
      updateClient('missing', { name: 'X' } as never, 'user-1', null),
    ).rejects.toMatchObject({ statusCode: 404 })
  })

  it('computes the account statement balance from active invoices only', async () => {
    vi.mocked(prisma.client.findUnique).mockResolvedValue(client as never)
    vi.mocked(prisma.$transaction).mockResolvedValue([
      [
        { id: 'inv-1', purpose: 'standard', folio: 'F-1', amount: { value: 1000 }, amountPaid: { value: 400 }, currency: 'MXN', status: 'emitted', issuedAt: new Date(), dueAt: new Date(), notes: null },
        { id: 'inv-2', purpose: 'standard', folio: 'F-2', amount: { value: 500 }, amountPaid: { value: 500 }, currency: 'MXN', status: 'paid', issuedAt: new Date(), dueAt: new Date(), notes: null },
      ],
      3,
    ] as never)

    const result = await getClientStatement(client.id)

    expect(result.statement.balance.toString()).toBe('600')
    expect(result.statement.reservationCount).toBe(3)
  })
})
