import { prisma } from '@divoc/db'
import type { CreateOperationalNotePayload } from '@divoc/shared-types'

const noteSelect = {
  id: true,
  message: true,
  severity: true,
  reservationId: true,
  reservation: { select: { id: true, folio: true } },
  createdById: true,
  createdBy: { select: { id: true, name: true } },
  resolvedAt: true,
  resolvedById: true,
  resolvedBy: { select: { id: true, name: true } },
  createdAt: true,
} as const

export async function listOpenOperationalNotes() {
  return prisma.operationalNote.findMany({
    where: { resolvedAt: null },
    select: noteSelect,
    orderBy: { createdAt: 'desc' },
  })
}

export async function createOperationalNote(data: CreateOperationalNotePayload, userId: string) {
  return prisma.operationalNote.create({
    data: {
      message: data.message.trim(),
      severity: data.severity,
      reservationId: data.reservationId || undefined,
      createdById: userId,
    },
    select: noteSelect,
  })
}

export async function resolveOperationalNote(id: string, userId: string) {
  const existing = await prisma.operationalNote.findUnique({ where: { id }, select: { id: true } })
  if (!existing) throw Object.assign(new Error('Operational note not found'), { statusCode: 404 })

  return prisma.operationalNote.update({
    where: { id },
    data: { resolvedAt: new Date(), resolvedById: userId },
    select: noteSelect,
  })
}
