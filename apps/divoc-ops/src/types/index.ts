// Auth
export interface AuthUser {
  id: string
  email: string
  name: string
  role: 'admin' | 'ops' | 'driver' | 'client'
}

// Dashboard
export interface KPIData {
  reservations: {
    scheduledToday: number
    pending: number
    confirmed: number
    assigned: number
    inProgress: number
    completedToday: number
    cancelledToday: number
    upcoming: UpcomingReservation[]
  }
  fleet: { available: number; inService: number; maintenance: number; inactive: number; total: number }
  drivers: { available: number; busy: number; offDuty: number; vacation: number; total: number }
  revenue: { today: string; thisWeek: string; thisMonth: string }
  generatedAt: string
}

export interface UpcomingReservation {
  id: string
  folio: string
  passengerName: string
  pickup: string
  dropoff: string
  scheduledAt: string
  status: string
  passengers: number
  driver: { id: string; name: string } | null
  vehicle: { id: string; plate: string; brand: string; model: string } | null
}

// Reservations
export type ReservationStatus =
  | 'pending' | 'confirmed' | 'assigned' | 'in_progress'
  | 'completed' | 'cancelled' | 'no_show'

export type OperationalStatus =
  | 'assigned' | 'en_route_pickup' | 'passenger_on_board' | 'in_transit'
  | 'waiting' | 'finishing' | 'completed' | 'cancelled'

export interface ReservationSummary {
  id: string
  folio: string
  status: ReservationStatus
  operationalStatus: OperationalStatus | null
  channel: string
  passengerName: string
  passengerPhone: string | null
  scheduledAt: string
  pickup: string
  dropoff: string
  passengers: number
  luggage: number
  createdAt: string
  driver: { id: string; name: string } | null
  vehicle: { id: string; plate: string; brand: string; model: string } | null
  client: { id: string; name: string } | null
  service: { id: string } | null
}

export interface ReservationDetail extends ReservationSummary {
  passengerEmail: string | null
  notes: string | null
  internalNotes: string | null
  confirmedAt: string | null
  startedAt: string | null
  completedAt: string | null
  cancelledAt: string | null
  cancellationReason: string | null
  passengerToken: string | null
}

export interface ReservationEvent {
  id: string
  type: string
  source: 'ops' | 'driver' | 'public' | 'client' | 'system'
  actorUserId: string | null
  actorName: string | null
  previousValue: string | null
  newValue: string | null
  reason: string | null
  metadata: unknown
  createdAt: string
}

// Vehicles
export type VehicleStatus = 'available' | 'in_service' | 'maintenance' | 'inactive'

export interface VehicleSummary {
  id: string
  plate: string
  econNumber: string | null
  brand: string
  model: string
  year: number
  color: string | null
  capacity: number
  status: VehicleStatus
  lastService: string | null
  nextService: string | null
  createdAt: string
}

export interface VehicleDetail extends VehicleSummary {
  vin: string | null
  notes: string | null
  insurance: { policyNumber?: string; provider?: string; expiresAt?: string } | null
}

// Patrimonial
export type PatrimonialType =
  | 'preventive_maintenance' | 'corrective_maintenance'
  | 'interior_cleaning' | 'exterior_cleaning' | 'full_wash'
  | 'detailing' | 'mechanical_review' | 'verification' | 'other'

export type PatrimonialStatus =
  | 'scheduled' | 'in_maintenance' | 'in_cleaning' | 'in_review'
  | 'ready_for_release' | 'released' | 'cancelled'

export type PatrimonialPriority = 'low' | 'medium' | 'high' | 'urgent'

export interface PatrimonialRecord {
  id: string
  type: PatrimonialType
  status: PatrimonialStatus
  priority: PatrimonialPriority
  startedAt: string
  estimatedEndAt: string | null
  completedAt: string | null
  provider: string | null
  responsible: string | null
  estimatedCost: string | null
  finalCost: string | null
  notes: string | null
  createdAt: string
  updatedAt: string
  vehicle: {
    id: string
    plate: string
    econNumber: string | null
    brand: string
    model: string
    year: number
    status: VehicleStatus
  }
}

// Drivers
export type DriverStatus = 'available' | 'busy' | 'off_duty' | 'vacation' | 'inactive'
export type DriverModality = 'commission' | 'salary' | 'mixed'

export interface DriverSummary {
  id: string
  name: string
  phone: string | null
  license: string
  licenseExpiry: string | null
  status: DriverStatus
  modality: DriverModality
  rating: string | null
  createdAt: string
}

export interface DriverDetail extends DriverSummary {
  email: string | null
  commissionPct: string | null
  baseSalary: string | null
  documents: {
    ine?: { expiresAt?: string }
    medicalCert?: { expiresAt?: string }
    nss?: string
  } | null
  notes: string | null
}

// Clients
export interface ClientSummary {
  id: string
  rfc: string
  name: string
  commercialName: string | null
  phone: string | null
  email: string | null
  contactName: string | null
  creditDays: number
  creditLimit: string | null
  active: boolean
  createdAt: string
}

export interface ClientDetail extends ClientSummary {
  address: string | null
  contactRole: string | null
  paymentTerms: string | null
}

export interface ClientStatement {
  balance: string
  totalInvoiced: string
  totalPaid: string
  overdueCount: number
  reservationCount: number
}

// Audit logs
export interface AuditLog {
  id: string
  action: string
  resource: string
  resourceId: string | null
  payload: unknown
  ip: string | null
  userAgent: string | null
  timestamp: string
  userId: string | null
  userEmail: string | null
  user: { name: string; email: string; role: string } | null
}

// Driver availability
export interface DriverNextReservation {
  id: string
  folio: string
  passengerName: string
  pickup: string
  dropoff: string
  scheduledAt: string
  status: string
}

export interface DriverAvailability {
  driverId: string
  name: string
  status: DriverStatus
  licenseExpired: boolean
  available: boolean
  upcomingCount: number
  nextReservation: DriverNextReservation | null
  upcomingReservations: ReservationSummary[]
}

// Paginated response
export interface Paginated<T> {
  data: T[]
  meta: { page: number; limit: number; total: number; totalPages: number }
}
