import { prisma } from '@divoc/db'
import {
  resolveServiceType,
  resolveWaitingServiceType,
  type RateVehicleClass,
  type TripCategory,
} from '@divoc/shared-types'

export type ClientCountryCode = 'MX' | 'US'

export interface ClientRequestPricingInput {
  rateGroupId: string | null
  requestedVehicleClass?: RateVehicleClass
  pickupCountryCode?: ClientCountryCode
  pickupPlaceId?: string
  dropoffCountryCode?: ClientCountryCode
  dropoffPlaceId?: string
  requestedCategory?: TripCategory
  dispositionHours?: 8 | 12 | null
  waitingHours?: number | null
}

export interface ClientRequestPricingResult {
  category: TripCategory | undefined
  budgetAmount: number | undefined
  metadata: {
    status: 'calculated' | 'missing_pricing_data' | 'missing_base_rate' | 'missing_waiting_rate'
    categorySource: 'geography' | 'explicit_override' | 'unresolved'
    requestedVehicleClass: RateVehicleClass | null
    pickupCountryCode: ClientCountryCode | null
    pickupPlaceId: string | null
    dropoffCountryCode: ClientCountryCode | null
    dropoffPlaceId: string | null
    rateGroupId: string | null
    serviceType: string | null
    baseTariffRateId: string | null
    baseAmount: number | null
    baseRateUpdatedAt: string | null
    waitingTariffRateId: string | null
    waitingRate: number | null
    waitingRateUpdatedAt: string | null
    waitingHours: number
    currency: 'MXN'
    calculatedAt: string
  }
}

export function deriveClientTripCategory(input: Pick<
  ClientRequestPricingInput,
  'requestedCategory' | 'pickupCountryCode' | 'dropoffCountryCode'
>): { category: TripCategory | undefined; source: ClientRequestPricingResult['metadata']['categorySource'] } {
  if (input.requestedCategory === 'foraneo') return { category: 'foraneo', source: 'explicit_override' }
  if (input.requestedCategory === 'disposicion') return { category: 'disposicion', source: 'explicit_override' }
  if (!input.pickupCountryCode || !input.dropoffCountryCode) {
    return input.requestedCategory
      ? { category: input.requestedCategory, source: 'explicit_override' }
      : { category: undefined, source: 'unresolved' }
  }
  if (input.pickupCountryCode === 'MX' && input.dropoffCountryCode === 'MX') {
    return { category: 'local', source: 'geography' }
  }
  if (input.pickupCountryCode === 'US' && input.dropoffCountryCode === 'US') {
    return { category: 'local_el_paso', source: 'geography' }
  }
  return { category: input.requestedCategory === 'cruce_express' ? 'cruce_express' : 'cruce', source: 'geography' }
}

export async function priceClientRequestSegment(
  input: ClientRequestPricingInput,
): Promise<ClientRequestPricingResult> {
  const derived = deriveClientTripCategory(input)
  const waitingHours = input.waitingHours ?? 0
  const metadata: ClientRequestPricingResult['metadata'] = {
    status: 'missing_pricing_data',
    categorySource: derived.source,
    requestedVehicleClass: input.requestedVehicleClass ?? null,
    pickupCountryCode: input.pickupCountryCode ?? null,
    pickupPlaceId: input.pickupPlaceId ?? null,
    dropoffCountryCode: input.dropoffCountryCode ?? null,
    dropoffPlaceId: input.dropoffPlaceId ?? null,
    rateGroupId: input.rateGroupId,
    serviceType: null,
    baseTariffRateId: null,
    baseAmount: null,
    baseRateUpdatedAt: null,
    waitingTariffRateId: null,
    waitingRate: null,
    waitingRateUpdatedAt: null,
    waitingHours,
    currency: 'MXN',
    calculatedAt: new Date().toISOString(),
  }

  const serviceType = resolveServiceType(derived.category, input.dispositionHours)
  if (!input.rateGroupId || !input.requestedVehicleClass || !serviceType) {
    return { category: derived.category, budgetAmount: undefined, metadata }
  }
  metadata.serviceType = serviceType

  const baseRate = await prisma.tariffRate.findUnique({
    where: {
      rateGroupId_vehicleClass_serviceType_currency: {
        rateGroupId: input.rateGroupId,
        vehicleClass: input.requestedVehicleClass,
        serviceType,
        currency: 'MXN',
      },
    },
    select: { id: true, amount: true, updatedAt: true },
  })
  if (!baseRate) {
    metadata.status = 'missing_base_rate'
    return { category: derived.category, budgetAmount: undefined, metadata }
  }

  metadata.baseTariffRateId = baseRate.id
  metadata.baseAmount = Number(baseRate.amount)
  metadata.baseRateUpdatedAt = baseRate.updatedAt.toISOString()
  let total = Number(baseRate.amount)
  if (waitingHours > 0) {
    const waitingRate = await prisma.tariffRate.findUnique({
      where: {
        rateGroupId_vehicleClass_serviceType_currency: {
          rateGroupId: input.rateGroupId,
          vehicleClass: input.requestedVehicleClass,
          serviceType: resolveWaitingServiceType(derived.category),
          currency: 'MXN',
        },
      },
      select: { id: true, amount: true, updatedAt: true },
    })
    if (!waitingRate) {
      metadata.status = 'missing_waiting_rate'
      return { category: derived.category, budgetAmount: undefined, metadata }
    }
    metadata.waitingTariffRateId = waitingRate.id
    metadata.waitingRate = Number(waitingRate.amount)
    metadata.waitingRateUpdatedAt = waitingRate.updatedAt.toISOString()
    total += Number(waitingRate.amount) * waitingHours
  }

  metadata.status = 'calculated'
  return { category: derived.category, budgetAmount: Number(total.toFixed(2)), metadata }
}
