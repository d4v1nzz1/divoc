import type {
  TripCategory,
  PaymentType,
  PaymentMethod,
  DirectPaymentMethod,
  ReservationStatus,
  OperationalStatus,
  DriverStatus,
  DriverModality,
  VehicleStatus,
  VehicleSentriStatus,
  VehicleExpenseCategory,
  PatrimonialType,
  PatrimonialStatus,
  PatrimonialPriority,
  PatrimonialAvailabilityMode,
  InvoiceStatus,
  ReminderChannel,
  WaitingTimeSessionType,
  AccountingEntryType,
  AccountingEntryCategory,
  ItineraryView,
  ItinerarySegmentView,
  ServiceNoteView,
  ServiceQuoteView,
  GlobalSearchResult,
  GlobalSearchResultType,
  MergePreviewView,
  VatRate,
  ClientContractType,
  InternalUserRole,
  PassengerBillingAllocationView,
  SegmentBillingView,
  BillingScope,
  LocationCountryCode,
} from '@divoc/shared-types'

export type {
  ItineraryView,
  ItinerarySegmentView,
  ServiceNoteView,
  ServiceQuoteView,
  ReservationStatus,
  OperationalStatus,
  DriverStatus,
  DriverModality,
  VehicleStatus,
  VehicleSentriStatus,
  VehicleExpenseCategory,
  PatrimonialType,
  PatrimonialStatus,
  PatrimonialPriority,
  PatrimonialAvailabilityMode,
  InvoiceStatus,
  ReminderChannel,
  WaitingTimeSessionType,
  AccountingEntryType,
  AccountingEntryCategory,
  GlobalSearchResult,
  GlobalSearchResultType,
  MergePreviewView,
  InternalUserRole,
  PassengerBillingAllocationView,
  SegmentBillingView,
  BillingScope,
}

// Auth
export interface AuthUser {
  id: string
  profilePhoto?: string | null
  email: string
  name: string
  role: 'admin' | 'ops' | 'coordinador' | 'driver' | 'client'
  capabilities?: {
    canAcceptQuotesManually: boolean
  }
}

export interface InternalUser {
  id: string
  profilePhoto: string | null
  email: string
  name: string
  role: InternalUserRole
  active: boolean
  lastLogin: string | null
  createdAt: string
  updatedAt: string
  driverId: string | null
  driver: { id: string; name: string; license: string; status: string } | null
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

export interface ReservationSummary {
  consolidationId?: string | null
  operatedConsolidation?: { id: string } | null
  manuallyRegularizedAt?: string | null
  registrationMode?: 'regular' | 'historical'
  historicalReason?: string | null
  id: string
  folio: string
  requestDraft: boolean
  sourceRequest: { id: string; folio: string; origin: 'cdivoc_web' | 'client_portal' | 'legacy_web'; status: string } | null
  status: ReservationStatus
  operationalStatus: OperationalStatus | null
  channel: string
  passengerName: string
  passengerPhone: string | null
  scheduledAt: string
  scheduledEndAt: string | null
  isMultiDay: boolean
  category: TripCategory | null
  paymentType: PaymentType
  pickup: string
  pickupLat: string | null
  pickupLng: string | null
  pickupCountryCode: LocationCountryCode | null
  pickupPlaceId: string | null
  dropoff: string
  dropoffLat: string | null
  dropoffLng: string | null
  dropoffCountryCode: LocationCountryCode | null
  dropoffPlaceId: string | null
  passengers: number
  luggage: number
  createdAt: string
  budgetAmount: string | null
  requestedVehicleClass: RateVehicleClass | null
  itinerarySequence: number
  itinerary: {
    id: string
    folio: string
    directCollectionMode?: 'per_segment' | 'at_end'
    segmentCount: number
    rateGroupId: string | null
    rateGroupName: string | null
    passengerManifest?: Array<{
      id: string
      passengerId: string | null
      name: string
      phone: string | null
      email: string | null
      sequence: number
    }>
  }
  driver: {
    id: string
    name: string
    lastLat?: string | null
    lastLng?: string | null
    lastLocationAt?: string | null
  } | null
  vehicle: { id: string; plate: string; brand: string; model: string } | null
  client: { id: string; name: string; creditDays: number | null } | null
  passenger: { id: string; name: string; frequent: boolean } | null
  service: { id: string } | null
  waitingTimeSessionType: WaitingTimeSessionType | null
  waitingTimeSessionStartedAt: string | null
  waitingTimeMarksCount: number
}

export interface ReservationDetail extends ReservationSummary {
  originalScheduledAt: string
  originalScheduleSource: 'captured' | 'migration_baseline'
  actualServiceAt: string | null
  updatedAt: string
  passengerAssignments: Array<{
    pickupStopId: string | null
    dropoffStopId: string | null
    itineraryPassenger: {
      id: string
      passengerId: string | null
      name: string
      phone: string | null
      email: string | null
      sequence: number
    }
  }>
  dispositionHours: 8 | 12 | null
  waitingHours: string | null
  estimatedWaitingCost: string | null
  waitingTimeTotalMarksCount: number
  suggestedFare: string | null
  passengerEmail: string | null
  notes: string | null
  internalNotes: string | null
  confirmedAt: string | null
  startedAt: string | null
  completedAt: string | null
  creditAgreement?: import('@divoc/shared-types').ServiceCreditAgreement | null
  archivedAt?: string | null
  cancelledAt: string | null
  cancellationReason: string | null
  passengerToken: string | null
  driverConfirmedAt: string | null
  authorizedPaymentMethod: DirectPaymentMethod | null
  authorizedAt: string | null
  authorizedBy: { id: string; name: string } | null
  advanceOverrideAt: string | null
  advanceOverrideReason: string | null
  advanceOverrideBy: { id: string; name: string } | null
  vatRateSnapshot: VatRate
  contractTypeSnapshot: ClientContractType
  tipAllowedSnapshot: boolean
  service: {
    id: string
    fare: string
    tip: string
    tipPercent: string | null
    quoteSubtotal: string | null
    waitingAmount: string
    adjustmentAmount: string
    baseAmount: string
    servicePercent: string
    serviceAmount: string
    nightPercent: string
    nightAmount: string
    taxBase: string
    vatRate: VatRate
    vatAmount: string
    total: string
    paymentMethod: string | null
    paidAt: string | null
    scheduledCollectionAt: string | null
    notes: string | null
  } | null
}

export type ReservationRequestStatus = 'received' | 'in_review' | 'in_design' | 'quote_sent' | 'quote_approved' | 'converted' | 'rejected' | 'cancelled'
export type ReservationRequestOrigin = 'cdivoc_web' | 'client_portal' | 'legacy_web'

export interface ReservationRequestSummary {
  id: string
  folio: string
  status: ReservationRequestStatus
  origin: ReservationRequestOrigin
  passengerName: string
  passengerEmail: string
  company: string | null
  pickup: string
  dropoff: string
  scheduledAt: string
  receivedAt: string
  itineraryId: string | null
  client: { id: string; name: string; commercialName: string | null } | null
  aliases: { folio: string }[]
  _count: { segments: number; resultReservations: number }
}

export interface ReservationRequestDetail extends Omit<ReservationRequestSummary, '_count'> {
  passengerPhone: string
  passengers: number
  luggage: number
  flightNumber: string | null
  notes: string | null
  aliases: { folio: string; reason: string | null }[]
  requestPassengers: Array<{ id: string; key: string; passengerId: string | null; name: string; phone: string | null; email: string | null; sequence: number }>
  segments: Array<{
    id: string; sequence: number; passengerName: string; pickup: string; dropoff: string
    scheduledAt: string; scheduledEndAt: string | null; category: TripCategory | null
    requestedVehicleClass: 'sedan' | 'suv' | 'suv_blindada' | 'van_s' | 'van_m' | 'van_l' | null; dispositionHours: number | null; waitingHours: string | null
    passengers: number; luggage: number; notes: string | null; paymentType: string
    budgetAmount: string | null; pricingStatus: string; draftAuthorizedAmount: string | null
    draftAuthorizedPaymentMethod: string | null; draftReservationId: string | null
    assignments: { requestPassengerId: string }[]
  }>
  resultReservations: Array<{ id: string; folio: string; status: string; confirmedAt: string | null }>
  notifications: Array<{ id: string; status: string; claimedById: string | null }>
  auditTrail: Array<{
    id: string; action: string; timestamp: string; payload: unknown; userEmail: string | null
    user: { id: string; name: string; email: string } | null
  }>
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

export interface VehicleSummary {
  publicName?: string | null
  publicSize?: 'compact' | 'full_size' | null
  luggageCapacity?: number | null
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
  currentOdometerKm: number | null
  photos: VehiclePhoto[]
  createdAt: string
}

export interface VehiclePhoto {
  id: string
  mimeType: string
  originalName: string | null
  sortOrder: number
  createdAt: string
}

export interface VehiclePolicy {
  policyNumber?: string
  provider?: string
  expiresAt?: string
}

export interface VehicleDetail extends VehicleSummary {
  vin: string | null
  notes: string | null
  insurance: { mx?: VehiclePolicy; us?: VehiclePolicy } | null
}

// Vehicle expenses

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

export type FleetPerformanceStatus = 'complete' | 'needs_review'

export interface FleetPerformanceService {
  id: string
  folio: string
  scheduledAt: string
  status: string
  pickup: string
  dropoff: string
  financialServiceId: string | null
}

export interface FleetPerformanceEntry {
  id: string
  vehicleId: string
  driverId: string | null
  driver: { id: string; name: string } | null
  liters: string
  cost: string
  odometer: number | null
  filledAt: string
  fuelLevelEighths: number | null
  requestedAmount: string | null
  previousOdometerKm: number | null
  distanceKm: number | null
  pricePerLiter: string | null
  efficiencyKmL: string | null
  estimatedKm: string | null
  actualOperationalKm: string | null
  varianceKm: string | null
  status: FleetPerformanceStatus
  justification: string | null
  isInitialEntry: boolean
  createdAt: string
  createdBy: { id: string; name: string } | null
  services: FleetPerformanceService[]
  evidence: []
}

export interface FleetPerformanceSummary {
  currentOdometerKm: number | null
  lastMovement: FleetPerformanceEntry | null
  period: {
    movementCount: number
    requestedAmount: string | null
    loadedAmount: string
    litersLoaded: string
    distanceKm: number
    averageEfficiencyKmL: string | null
    varianceKm: string | null
  }
}

export interface FleetPerformanceContext {
  previousOdometerKm: number | null
  previousReadingAt: string | null
  isInitialEntry: boolean
  drivers: Array<{ id: string; name: string; status: string }>
  services: Array<{
    id: string
    folio: string
    scheduledAt: string
    status: string
    pickup: string
    dropoff: string
    actualKm: number | null
  }>
}

export interface FleetPerformanceAnalytics {
  entries: Array<{
    id: string
    filledAt: string
    efficiencyKmL: string | null
    cost: string
    distanceKm: number | null
    estimatedKm: string | null
    actualOperationalKm: string | null
    status: FleetPerformanceStatus
  }>
  fleetAverageEfficiencyKmL: string | null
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
    originalScheduledAt: string; originalScheduleSource: string; actualServiceAt: string | null
    completedAt?: string | null; createdAt?: string; registrationMode?: string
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
    fare: string; tip: string; serviceAmount: string; nightAmount: string; vatAmount: string;
    total: string; paymentMethod: string | null; paidAt: string | null
    reservation: {
      completedAt?: string | null; registrationMode?: string
      folio: string; scheduledAt: string
      client: { id: string; name: string } | null
      driver: { id: string; name: string } | null
    }
  }[]
  summary: { totalRevenue: number; totalFares: number; totalTips: number; totalService: number; totalNight: number; totalVat: number; count: number }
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
export interface PatrimonialRecord {
  id: string
  type: PatrimonialType
  status: PatrimonialStatus
  priority: PatrimonialPriority
  availabilityMode: PatrimonialAvailabilityMode
  startedAt: string
  estimatedEndAt: string | null
  completedAt: string | null
  destination: string | null
  destinationLat: string | null
  destinationLng: string | null
  destinationPlaceId: string | null
  destinationCountryCode: 'MX' | 'US' | null
  dropoffDriverId: string | null
  dropoffDurationMinutes: number
  dropoffDriver: { id: string; name: string; status: DriverStatus } | null
  pickupDriverId: string | null
  pickupDurationMinutes: number
  pickupDriver: { id: string; name: string; status: DriverStatus } | null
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

export interface DriverSummary {
  id: string
  name: string
  profilePhoto: string | null
  phone: string | null
  license: string
  licenseExpiry: string | null
  status: DriverStatus
  modality: DriverModality
  rating: string | null
  createdAt: string
}

export interface DriverDetail extends DriverSummary {
  identityManagedByTalent?: boolean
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
  logo: string | null
  rfc: string
  name: string
  commercialName: string | null
  phone: string | null
  email: string | null
  contactName: string | null
  creditDays: number
  creditLimit: string | null
  tipAllowed: boolean
  vatRate: VatRate
  contractType: ClientContractType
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
  rateGroupId: string | null
  rateGroup: { id: string; name: string } | null
}

// Rate groups / tarifario

export type RateVehicleClass = 'sedan' | 'suv' | 'suv_blindada' | 'van_s' | 'van_m' | 'van_l'
export type RateServiceType =
  | 'local_cd_juarez' | 'local_el_paso' | 'cruce_regular' | 'cruce_express'
  | 'waiting_hour' | 'disposicion_8h' | 'disposicion_12h' | 'disposicion_waiting_hour'

export interface TariffRate {
  id: string
  vehicleClass: RateVehicleClass
  serviceType: RateServiceType
  currency: string
  amount: string
}

export interface RateGroupSummary {
  id: string
  name: string
  notes: string | null
  systemKey: string | null
  _count: { clients: number }
}

export interface RateGroupDetail {
  id: string
  name: string
  notes: string | null
  systemKey: string | null
  rates: TariffRate[]
}

export interface CreateCorporateRateGroupPayload {
  name: string
  notes?: string
  rates: Array<{
    vehicleClass: Exclude<RateVehicleClass, 'suv_blindada'>
    serviceType: RateServiceType
    currency: 'MXN' | 'USD'
    amount: number
  }>
}

// Centro de Control Operativo (dashboard del día)

export interface TodayTripRow {
  id: string
  folio: string
  scheduledAt: string
  scheduledEndAt: string | null
  category: string | null
  passengerName: string
  passengers: number
  pickup: string
  dropoff: string
  status: string
  operationalStatus: OperationalStatus | null
  driverConfirmedAt: string | null
  client: { id: string; name: string; logo: string | null } | null
  driver: { id: string; name: string } | null
  vehicle: { id: string; plate: string; brand: string; model: string } | null
  fare: string | null
  invoiceTreatment: 'unavailable' | 'no_charge' | 'pending' | 'partial' | 'invoiced'
  payment: 'CXC' | 'PAGO DIRECTO' | 'COBRAR' | 'CORTESÍA' | 'ANTICIPO CUBIERTO' | 'ANTICIPO PENDIENTE'
  comments: string | null
}

export interface OperationalAlert {
  id: string
  message: string
  severity: 'info' | 'warning' | 'urgent'
  createdAt?: string
  reservation?: { id: string; folio: string } | null
}

export interface TodaySummary {
  generatedAt: string
  operationalDate: string
  timeZone: 'America/Ciudad_Juarez'
  kpis: {
    totalServices: number
    afterHours: number
    morning: number
    afternoon: number
    cruce: number
    cruceExpress: number
    local: number
    localElPaso: number
    passengers: number
    directPaymentCount: number
    cxcCount: number
    courtesyCount: number
    prepaid50Count: number
    prepaid100Count: number
    completed: number
    active: number
    unitsInService: number
    incidents: number
    pendingCollectionCount: number
  }
  financial: {
    totalRevenue: string
    directPaymentRevenue: string
    cxcRevenue: string
    courtesyRevenue: string
    prepaid50Revenue: string
    prepaid100Revenue: string
    pendingCollectionCount: number
    avgPerTrip: string
    avgPerPassenger: string
  }
  afterHoursTrips: TodayTripRow[]
  morningTrips: TodayTripRow[]
  afternoonTrips: TodayTripRow[]
  revenueByCategory: { category: string; revenue: string }[]
  revenueByVehicle: { vehicleId: string; plate: string; label: string; revenue: string }[]
  topClients: { clientId: string; name: string; revenue: string; count: number }[]
  pendingInvoices: { id: string; client: string; balance: string; dueAt: string; status: string }[]
  upcomingCollections: UpcomingCollection[]
  alerts: {
    auto: OperationalAlert[]
    manual: OperationalAlert[]
  }
}

export interface UpcomingCollection {
  id: string
  serviceId: string
  itineraryId: string
  folio: string
  client: string
  total: string
  scheduledCollectionAt: string
}

// Passengers
export type PassengerDocumentType = 'ine' | 'passport' | 'drivers_license' | 'visa' | 'other'

export interface PassengerSummary {
  id: string
  name: string
  phone: string | null
  email: string | null
  frequent: boolean
  active: boolean
  position: string | null
  department: string | null
  costCenter: string | null
  clientId: string | null
  client: { id: string; name: string } | null
  createdAt: string
}

export interface PassengerDetail extends PassengerSummary {
  documentType: PassengerDocumentType | null
  documentNumber: string | null
  nationality: string | null
  emergencyContactName: string | null
  emergencyContactPhone: string | null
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

export interface InvoiceServiceLine {
  scheduledCollectionAt?: string | null
  id: string
  total: string
  paidAt: string | null
  fare: string
  tip: string
  serviceAmount: string
  nightAmount: string
  vatAmount: string
  reservation: { id: string; folio: string; passengerName: string; scheduledAt: string; paymentType: PaymentType }
}

export interface InvoiceNoteLine {
  id: string
  folio: string
  total: string
  issuedAt: string
  itinerary: { folio: string }
  lines: {
    serviceId: string | null
    reservationFolio: string
    passengerName: string
    scheduledAt: string
    paymentType: PaymentType
    service: { total: string; paidAt: string | null; scheduledCollectionAt?: string | null } | null
  }[]
}

export interface InvoiceSummary {
  followUpStatus?: 'draft' | 'overdue' | 'pending' | 'undated'
  followUpBalance?: string | null
  id: string
  documentType: 'invoice' | 'credit_note'
  purpose: 'standard' | 'advance' | 'final' | 'payment_receipt'
  billingScope: BillingScope
  folio: string | null
  uuid: string | null
  clientId: string
  client: { id: string; name: string; commercialName: string | null } | null
  responsiblePassenger: { id: string; name: string } | null
  recipientType: 'client' | 'passenger'
  recipientClientId: string | null
  recipientClient: { id: string; name: string } | null
  recipientPassengerId: string | null
  recipientPassenger: { id: string; name: string } | null
  recipientName: string | null
  subjectKey: string | null
  subjectPassengerName: string | null
  relatedInvoiceId: string | null
  amount: string
  amountPaid: string
  currency: string
  issuedAt: string
  dueAt: string | null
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

export interface InvoicePayment {
  id: string
  amount: string
  method: string
  reference: string | null
  receivedAt: string
  notes: string | null
}

export interface InvoiceDetail extends InvoiceSummary {
  paymentReconciliations?: Array<{ id: string; actorName: string; reason: string; createdAt: string }>
  pdfUrl: string | null
  xmlUrl: string | null
  evidenceNotes: string | null
  reminderSentAt: string | null
  lastReminderChannel: string | null
  notes: string | null
  updatedAt: string
  services: InvoiceServiceLine[]
  lines: Array<{
    passengerChargeId?: string
    id: string
    foraneoPricing?: import('@divoc/shared-types').ForaneoPricingView | null
    allocationId: string
    serviceId: string
    reservationId: string
    reservationFolio: string
    itineraryFolio: string
    scheduledAt: string
    passengerName: string
    pickup: string
    dropoff: string
    quoteSubtotal: string | null
    waitingAmount: string
    adjustmentAmount: string
    fare: string
    tip: string
    serviceAmount: string
    nightAmount: string
    vatAmount: string
    total: string
  }>
  serviceNotes: { id: string; folio: string; total: string; status: string; itinerary: { folio: string } }[]
  reminders: InvoiceReminder[]
  payments: InvoicePayment[]
  paymentApplications: Array<{
    id: string
    passengerChargeId?: string | null
    amount: string
    createdAt: string
    payment: {
      id: string
      kind: 'invoice' | 'direct' | 'advance' | 'refund' | 'historical'
      amount: string
      method: string
      reference: string | null
      receivedAt: string
      notes: string | null
      paymentRequest: { id: string; folio: string; fiscalTreatment: 'partial_payment' | 'tax_advance' } | null
    }
  }>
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
  upcomingPatrimonialMovements: Array<{
    id: string
    recordId: string
    movement: 'dropoff' | 'pickup'
    scheduledAt: string
    durationMinutes: number
    destination: string | null
    vehicle: { id: string; plate: string }
  }>
}

// Accounting (contabilidad gerencial general)
export interface AccountingEntry {
  id: string
  type: AccountingEntryType
  category: AccountingEntryCategory
  amount: string
  currency: string
  description: string
  occurredAt: string
  paymentMethod: PaymentMethod | null
  receiptUrl: string | null
  vehicleId: string | null
  vehicle: { id: string; plate: string; brand: string; model: string } | null
  driverId: string | null
  driver: { id: string; name: string } | null
  recordedById: string | null
  recordedBy: { id: string; name: string } | null
  createdAt: string
  updatedAt: string
}

export interface PendingTip {
  id: string
  tip: string
  paidAt: string
  reservation: {
    folio: string
    scheduledAt: string
    passengerName: string
    driver: { id: string; name: string } | null
  }
}

export interface IncomeStatement {
  period: { from: string; to: string }
  income: { trips: number; tips: number; other: number; otherByCategory: Record<string, number>; total: number }
  expenses: {
    operating: { vehicleExpenses: number; fuel: number; patrimonial: number; total: number }
    general: { byCategory: Record<string, number>; total: number }
    total: number
  }
  netIncome: number
}

export interface BalanceSheet {
  asOf: string
  assets: { cash: number; accountsReceivable: number; fixedAssets: number; total: number }
  liabilities: { accountsPayable: number; tipsPayable: number; total: number }
  equity: { total: number }
  notes: string[]
}

export interface CashFlowStatement {
  period: { from: string; to: string }
  operating: {
    in: { tripCollections: number; tipCollections: number; otherIncome: number; total: number }
    out: { vehicleExpenses: number; fuel: number; patrimonial: number; generalExpenses: number; tipSettlements: number; total: number }
    net: number
  }
  netCashFlow: number
  note: string
}

// Paginated response
export interface Paginated<T> {
  data: T[]
  meta: { page: number; limit: number; total: number; totalPages: number }
}
