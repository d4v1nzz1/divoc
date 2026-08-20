import { Prisma } from '@divoc/db'
import type { ClientContractType, VatRate } from '@divoc/shared-types'

/** Financial amounts are non-negative. Percentage-derived concepts are
 * truncated (never rounded) to Mexican centavos. */
export function truncateMoney(value: Prisma.Decimal): Prisma.Decimal {
  return value.mul(100).floor().div(100)
}

export function isNightScheduled(scheduledAt: Date): boolean {
  const hour = Number(new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Ciudad_Juarez',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(scheduledAt).find(part => part.type === 'hour')?.value ?? '-1')
  return hour >= 0 && hour < 5
}

export type FinancialCalculationInput = {
  subtotalBeforeTip: Prisma.Decimal
  tip: Prisma.Decimal
  tipPercent?: Prisma.Decimal | null
  contractType: ClientContractType
  vatRate: VatRate
  scheduledAt: Date
}

export function calculateServiceFinancials(input: FinancialCalculationInput) {
  const servicePercent = new Prisma.Decimal(input.contractType === 'service_included' ? 10 : 0)
  const nightPercent = new Prisma.Decimal(isNightScheduled(input.scheduledAt) ? 15 : 0)
  const vatPercent = new Prisma.Decimal(input.vatRate === 'reduced_8' ? 8 : 16)
  const baseAmount = input.subtotalBeforeTip.add(input.tip)
  const serviceAmount = truncateMoney(baseAmount.mul(servicePercent).div(100))
  const subtotalWithService = baseAmount.add(serviceAmount)
  const nightAmount = truncateMoney(subtotalWithService.mul(nightPercent).div(100))
  const taxBase = subtotalWithService.add(nightAmount)
  const vatAmount = truncateMoney(taxBase.mul(vatPercent).div(100))

  return {
    tip: input.tip,
    tipPercent: input.tipPercent ?? null,
    baseAmount,
    servicePercent,
    serviceAmount,
    nightPercent,
    nightAmount,
    taxBase,
    vatRate: input.vatRate,
    vatAmount,
    total: taxBase.add(vatAmount),
  }
}

export function tipFromPercent(subtotal: Prisma.Decimal, percent: number): Prisma.Decimal {
  return truncateMoney(subtotal.mul(percent).div(100))
}

export function resolveTipSelection(input: {
  subtotal: Prisma.Decimal
  submittedTip: number
  tipPercent?: 0 | 10 | 15 | 20
  contractType: ClientContractType
  tipAllowed: boolean
  requiresPercent: boolean
}) {
  if (input.contractType === 'service_included') {
    if (input.submittedTip !== 0 || (input.tipPercent != null && input.tipPercent !== 0)) {
      throw Object.assign(new Error('El contrato ya incluye 10% de servicio y no admite propina adicional'), { statusCode: 422 })
    }
    return { tip: new Prisma.Decimal(0), tipPercent: null }
  }
  if (input.tipPercent != null) {
    if (input.submittedTip !== 0) {
      throw Object.assign(new Error('Envía porcentaje o importe de propina, no ambos'), { statusCode: 422 })
    }
    return {
      tip: tipFromPercent(input.subtotal, input.tipPercent),
      tipPercent: new Prisma.Decimal(input.tipPercent),
    }
  }
  if (input.requiresPercent || !input.tipAllowed) {
    throw Object.assign(new Error('Selecciona un porcentaje de propina: 0%, 10%, 15% o 20%'), { statusCode: 422 })
  }
  return { tip: new Prisma.Decimal(input.submittedTip), tipPercent: null }
}
