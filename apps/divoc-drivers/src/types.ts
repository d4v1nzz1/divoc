import type {
  DriverStatus,
  OperationalStatus,
  ReservationStatus as TripStatus,
  ReservationChannel as TripChannel,
} from '@divoc/shared-types'

export type { DriverStatus, OperationalStatus, TripStatus, TripChannel }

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
  vehicle: Vehicle | null
  client: TripClient | null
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
