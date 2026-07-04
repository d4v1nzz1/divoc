import type { TripCategory } from '@divoc/shared-types'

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
  scheduledEndAt: string | null
  isMultiDay: boolean
  category: TripCategory | null
  directPayment: boolean
  pickup: string
  dropoff: string
  passengers: number
  luggage: number
  createdAt: string
  driver: { id: string; name: string } | null
  vehicle: { id: string; plate: string; brand: string; model: string } | null
  client: { id: string; name: string } | null
  passenger: { id: string; name: string; frequent: boolean } | null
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
export type VehicleStatus = 'available' | 'in_service' | 'maintenance' | 'cleaning' | 'incident' | 'inactive'
export type VehicleSentriStatus = 'pending' | 'registered' | 'not_registered' | 'expired'

export interface VehicleSummary {
  id: string
  plate: string
  econNumber: string | null
  ownerName: string | null
  vehicleType: string | null
  brand: string
  model: string
  year: number
  color: string | null
  capacity: number
  status: VehicleStatus
  oilType: string | null
  aquacarClubAmount: string | null
  sentriStatus: VehicleSentriStatus
  lastService: string | null
  nextService: string | null
  createdAt: string
}

export interface VehicleDetail extends VehicleSummary {
  vin: string | null
  notes: string | null
  insurance: { policyNumber?: string; provider?: string; expiresAt?: string } | null
}

// Vehicle expenses
export type VehicleExpenseCategory =
  | 'parking' | 'car_wash' | 'tolls' | 'supplies' | 'light_bulbs' | 'tire_repair' | 'other'

export interface VehicleExpense {
  id: string
  vehicleId: string
  vehicle: { id: string; plate: string; brand: string; model: string }
  patrimonialRecordId: string | null
  category: VehicleExpenseCategory
  amount: string
  incurredAt: string
  description: string | null
  receiptUrl: string | null
  recordedById: string | null
  recordedBy: { id: string; name: string } | null
  createdAt: string
  updatedAt: string
}

export interface VehicleBalance {
  vehicle: { id: string; plate: string }
  pettyCashBalance: string | null
  revenue: number
  costs: number
  expensesCost: number
  patrimonialCost: number
  utility: number
  tripCount: number
  expensesByCategory: Record<string, number>
}

// Fuel logs
export interface FuelLog {
  id: string
  vehicleId: string
  vehicle: { id: string; plate: string; brand: string; model: string }
  reservationId: string | null
  driverId: string | null
  driver: { id: string; name: string } | null
  liters: string
  cost: string
  odometer: number | null
  filledAt: string
  receiptUrl: string | null
  notes: string | null
  createdAt: string
}

// Reports
export interface ReportFilters {
  from?: string
  to?: string
  clientId?: string
  driverId?: string
  vehicleId?: string
  category?: string
  status?: string
}

export interface TripsReport {
  reservations: {
    id: string; folio: string; passengerName: string; pickup: string; dropoff: string
    scheduledAt: string; status: string; channel: string; passengers: number
    category: string | null
    client: { id: string; name: string; commercialName: string | null } | null
    driver: { id: string; name: string } | null
    vehicle: { id: string; plate: string; brand: string; model: string } | null
    service: { fare: string; tip: string; total: string; paymentMethod: string | null } | null
  }[]
  summary: { total: number; completed: number; cancelled: number; revenue: number }
  byCategory: Record<string, number>
}

export interface RevenueReport {
  services: {
    fare: string; tip: string; total: string; paymentMethod: string | null; paidAt: string | null
    reservation: {
      folio: string; scheduledAt: string
      client: { id: string; name: string } | null
      driver: { id: string; name: string } | null
    }
  }[]
  summary: { totalRevenue: number; totalFares: number; totalTips: number; count: number }
  byPaymentMethod: Record<string, number>
  byDriver: { name: string; revenue: number; count: number }[]
}

export interface FuelReport {
  logs: {
    id: string; liters: string; cost: string; odometer: number | null; filledAt: string
    vehicle: { id: string; plate: string; brand: string; model: string }
    driver: { id: string; name: string } | null
  }[]
  summary: { totalLiters: number; totalCost: number; count: number }
  byVehicle: { vehicleId: string; plate: string; liters: number; cost: number; count: number }[]
}

export interface VehicleReport {
  vehicle: { id: string; plate: string }
  revenue: number
  costs: number
  expensesCost: number
  patrimonialCost: number
  fuelCost: number
  utility: number
  tripCount: number
  fuelLiters: number
}

export interface PassengerReport {
  passenger: { id: string; name: string }
  tripCount: number
  totalSpent: number
  trips: {
    id: string; folio: string; scheduledAt: string; status: string
    service: { total: string } | null
  }[]
}

export interface FleetSummary {
  generatedAt: string
  fleet: {
    total: number
    active: number
    available: number
    inService: number
    maintenance: number
    inactive: number
    availabilityPct: number
  }
  interventions: {
    active: number
    overdue: number
  }
  maintenance: {
    upcoming30Days: number
    overdue: number
  }
  economics: {
    monthlyRevenue: number
    completedTripsThisMonth: number
    averageRevenuePerTrip: number
    estimatedIdleOpportunity: number
    aquacarMonthlyCost: number
  }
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
  apContactName: string | null
  apContactPhone: string | null
  apContactEmail: string | null
  apContactRole: string | null
  apContactArea: string | null
  apNotes: string | null
  invoiceRecipient: string | null
  invoiceAuthorizer: string | null
  invoicePayer: string | null
  receptionDays: number | null
}

// Passengers
export interface PassengerSummary {
  id: string
  name: string
  phone: string | null
  email: string | null
  frequent: boolean
  clientId: string | null
  client: { id: string; name: string } | null
  createdAt: string
}

export interface PassengerDetail extends PassengerSummary {
  notes: string | null
  updatedAt: string
}

export interface PassengerTrip {
  id: string
  folio: string
  status: ReservationStatus
  operationalStatus: OperationalStatus | null
  category: string | null
  scheduledAt: string
  pickup: string
  dropoff: string
  driver: { id: string; name: string } | null
  vehicle: { id: string; plate: string } | null
  service: { fare: string; tip: string; total: string } | null
}

export interface ClientStatement {
  balance: string
  totalInvoiced: string
  totalPaid: string
  overdueCount: number
  reservationCount: number
}

// Invoices
export type InvoiceStatus = 'draft' | 'emitted' | 'paid' | 'overdue' | 'cancelled'
export type ReminderChannel = 'email' | 'whatsapp' | 'phone' | 'in_person'

export interface InvoiceServiceLine {
  id: string
  total: string
  fare: string
  tip: string
  reservation: { id: string; folio: string; passengerName: string; scheduledAt: string }
}

export interface InvoiceSummary {
  id: string
  folio: string | null
  uuid: string | null
  clientId: string
  client: { id: string; name: string; commercialName: string | null }
  amount: string
  amountPaid: string
  currency: string
  issuedAt: string
  dueAt: string
  status: InvoiceStatus
  isOverdue: boolean
  createdAt: string
}

export interface InvoiceReminder {
  id: string
  channel: ReminderChannel
  sentAt: string
  notes: string | null
  sentBy: { id: string; name: string } | null
}

export interface InvoiceDetail extends InvoiceSummary {
  pdfUrl: string | null
  xmlUrl: string | null
  evidenceNotes: string | null
  reminderSentAt: string | null
  lastReminderChannel: string | null
  notes: string | null
  updatedAt: string
  services: InvoiceServiceLine[]
  reminders: InvoiceReminder[]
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
