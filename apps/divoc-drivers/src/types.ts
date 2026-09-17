import type {
  DriverStatus,
  OperationalStatus,
  ReservationStatus as TripStatus,
  ReservationChannel as TripChannel,
  WaitingTimeSessionType,
  PaymentType,
  PaymentMethod,
  DirectPaymentMethod,
  VatRate,
  ClientContractType,
} from '@divoc/shared-types'

export type { DriverStatus, OperationalStatus, TripStatus, TripChannel, WaitingTimeSessionType, PaymentType, PaymentMethod }

export interface AuthUser {
  id: string
  name: string
  email: string
  role: 'driver'
}

export interface Vehicle {
  id: string
  plate: string
  brand: string
  model: string
  year: number
  color: string | null
  capacity: number
}

export interface TripClient {
  id: string
  name: string
  commercialName: string | null
  phone: string | null
  tipAllowed: boolean
}

export interface TripService {
  id: string
  fare: string
  tip: string
  tipPercent: string | null
  baseAmount: string
  servicePercent: string
  serviceAmount: string
  nightPercent: string
  nightAmount: string
  taxBase: string
  vatRate: VatRate
  vatAmount: string
  total: string
  paymentMethod: PaymentMethod | null
  paidAt: string | null
}

export interface Trip {
  id: string
  folio: string
  passengerName: string
  passengerPhone: string | null
  pickup: string
  dropoff: string
  scheduledAt: string
  passengers: number
  luggage: number
  notes: string | null
  status: TripStatus
  operationalStatus: OperationalStatus | null
  channel: TripChannel
  startedAt: string | null
  completedAt: string | null
  paymentType: PaymentType
  directCollectionDeferred?: boolean
  earlyClosure?: { remainingSegments: Array<{ id: string; folio: string; sequence: number }> }
  directCollection?: {
    segments?: Array<{ id: string; folio: string; sequence: number; quotedAmount: string; waitingAmount: string; subtotal: string }>
    segmentCount?: number
    totalsByTipPercent?: Record<number, string>
    paymentBreakdown?: Array<{ paymentMethod: DirectPaymentMethod; totalsByTipPercent: Record<number, string> }>
    allowsTip?: boolean
    quoteId: string
    quoteFolio: string
    quotedAmount: string
    waitingAmount: string
    waitingMarks: number
    subtotal: string
    paymentMethod: DirectPaymentMethod
  } | null
  directCollectionBlockReason?: string | null
  vatRateSnapshot: VatRate
  contractTypeSnapshot: ClientContractType
  tipAllowedSnapshot: boolean
  driverConfirmedAt: string | null
  vehicle: Vehicle | null
  client: TripClient | null
  service: TripService | null
  waitingTimeSessionType: WaitingTimeSessionType | null
  waitingTimeSessionStartedAt: string | null
  waitingTimeMarksCount: number
  stops: Array<{
    id: string
    sequence: number
    address: string
    plannedAt: string
    status: 'planned' | 'arrived' | 'completed'
    pickups: Array<{ itineraryPassenger: { name: string } }>
    dropoffs: Array<{ itineraryPassenger: { name: string } }>
  }>
}

export interface DriverProfile {
  id: string
  name: string
  phone: string | null
  email: string
  license: string
  licenseExpiry: string | null
  status: DriverStatus
  modality: 'commission' | 'salary' | 'mixed'
  rating: string | null
  documents: Record<string, unknown> | null
}
