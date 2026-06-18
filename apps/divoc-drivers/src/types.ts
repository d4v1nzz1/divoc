export type DriverStatus = 'available' | 'busy' | 'off_duty' | 'vacation' | 'inactive'
export type TripStatus = 'pending' | 'confirmed' | 'assigned' | 'in_progress' | 'completed' | 'cancelled' | 'no_show'
export type OperationalStatus =
  | 'assigned' | 'en_route_pickup' | 'passenger_on_board' | 'in_transit'
  | 'waiting' | 'finishing' | 'completed' | 'cancelled'
export type TripChannel = 'web' | 'whatsapp' | 'phone' | 'email' | 'in_person'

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
