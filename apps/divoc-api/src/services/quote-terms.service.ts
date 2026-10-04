import { prisma, Prisma } from '@divoc/db'
import type { QuoteTermsTemplatePayload, QuoteTermsTemplateView } from '@divoc/shared-types'

const DEFAULT_TERMS: QuoteTermsTemplatePayload = {
  inclusions: ['Traslado en la ruta indicada', 'Unidad de la categoría especificada'],
  exclusions: ['Tiempo de espera adicional', 'Cambios de ruta', 'Propinas y estacionamientos'],
  additionalCharges: 'Los cambios solicitados durante el servicio se documentarán y reflejarán en la nota final.',
  cancellationPolicy: 'Sujeta a las condiciones comerciales acordadas con DIVOC.',
  taxDisclosure: 'Impuestos no desglosados. El tratamiento aplicable se confirmará antes de la aceptación.',
}

function jsonStrings(value: Prisma.JsonValue): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
}

function serialize(row: {
  id: string
  version: number
  active: boolean
  inclusions: Prisma.JsonValue
  exclusions: Prisma.JsonValue
  additionalCharges: string | null
  cancellationPolicy: string | null
  taxDisclosure: string | null
  createdAt: Date
  createdBy: { name: string }
}): QuoteTermsTemplateView {
  return {
    id: row.id,
    version: row.version,
    active: row.active,
    inclusions: jsonStrings(row.inclusions),
    exclusions: jsonStrings(row.exclusions),
    additionalCharges: row.additionalCharges,
    cancellationPolicy: row.cancellationPolicy,
    taxDisclosure: row.taxDisclosure,
    createdAt: row.createdAt.toISOString(),
    createdByName: row.createdBy.name,
  }
}

export async function getActiveQuoteTerms(db: Pick<Prisma.TransactionClient, 'quoteTermsTemplate'> = prisma): Promise<QuoteTermsTemplateView> {
  const row = await db.quoteTermsTemplate.findFirst({
    where: { active: true },
    orderBy: { version: 'desc' },
    include: { createdBy: { select: { name: true } } },
  })
  return row ? serialize(row) : {
    id: 'system-default', version: 0, active: true, createdAt: '', createdByName: 'Sistema', ...DEFAULT_TERMS,
  }
}

export async function getQuoteTermsForSnapshot(db: Pick<Prisma.TransactionClient, 'quoteTermsTemplate'> = prisma) {
  return getActiveQuoteTerms(db)
}

export async function createQuoteTermsVersion(
  data: QuoteTermsTemplatePayload,
  userId: string,
  ip: string | null,
): Promise<QuoteTermsTemplateView> {
  const created = await prisma.$transaction(async tx => {
    const latest = await tx.quoteTermsTemplate.findFirst({ orderBy: { version: 'desc' }, select: { version: true } })
    await tx.quoteTermsTemplate.updateMany({ where: { active: true }, data: { active: false } })
    const row = await tx.quoteTermsTemplate.create({
      data: {
        version: (latest?.version ?? 0) + 1,
        active: true,
        inclusions: data.inclusions,
        exclusions: data.exclusions,
        additionalCharges: data.additionalCharges,
        cancellationPolicy: data.cancellationPolicy,
        taxDisclosure: data.taxDisclosure,
        createdById: userId,
      },
      include: { createdBy: { select: { name: true } } },
    })
    await tx.auditLog.create({
      data: {
        action: 'CREATE',
        resource: 'quote_terms_template',
        resourceId: row.id,
        userId,
        ip: ip ?? undefined,
        payload: { version: row.version } satisfies Prisma.InputJsonObject,
      },
    })
    return row
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
  return serialize(created)
}
