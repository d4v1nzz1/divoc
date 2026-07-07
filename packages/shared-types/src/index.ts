import { z } from 'zod'

export * from './severity'

// ============================================================
// AUTH
// ============================================================

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128),
})
export type LoginPayload = z.infer<typeof loginSchema>

export const authUserDto = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  name: z.string(),
  role: z.enum(['admin', 'ops', 'driver', 'client']),
})
export type AuthUserDto = z.infer<typeof authUserDto>

export type JwtPayload = {
  sub: string
  email: string
  role: 'admin' | 'ops' | 'driver' | 'client'
}

// ============================================================
// RESERVATIONS
// ============================================================

export const RESERVATION_STATUSES = [
  'pending', 'confirmed', 'assigned', 'in_progress', 'completed', 'cancelled', 'no_show',
] as const
export type ReservationStatus = (typeof RESERVATION_STATUSES)[number]

export const OPERATIONAL_STATUSES = [
  'assigned',
  'en_route_pickup',
  'passenger_on_board',
  'in_transit',
  'waiting',
  'finishing',
  'completed',
  'cancelled',
] as const
export type OperationalStatus = (typeof OPERATIONAL_STATUSES)[number]

export const OPERATIONAL_STATUS_LABELS: Record<OperationalStatus, string> = {
  assigned: 'Asignado',
  en_route_pickup: 'En camino al punto',
  passenger_on_board: 'Pasajero a bordo',
  in_transit: 'En tránsito',
  waiting: 'Parada / Waiting Time',
  finishing: 'Finalizando servicio',
  completed: 'Completado',
  cancelled: 'Cancelado',
}

export const OPERATIONAL_FORWARD_TRANSITIONS: Record<OperationalStatus, OperationalStatus[]> = {
  assigned: ['en_route_pickup'],
  en_route_pickup: ['passenger_on_board'],
  passenger_on_board: ['in_transit'],
  in_transit: ['waiting', 'finishing'],
  waiting: ['in_transit'],
  finishing: ['completed'],
  completed: [],
  cancelled: [],
}

export const RESERVATION_EVENT_TYPES = [
  'service_created',
  'driver_assigned',
  'driver_reassigned',
  'vehicle_assigned',
  'vehicle_reassigned',
  'scheduled_at_changed',
  'destination_changed',
  'operational_status_changed',
  'service_cancelled',
  'service_no_show',
  'financial_closed',
  'first_passenger_contact',
] as const
export type ReservationEventType = (typeof RESERVATION_EVENT_TYPES)[number]

export const TRIP_CATEGORIES = [
  'local',
  'cruce',
  'local_el_paso',
  'disposicion',
  'patrimonial',
  'cruce_express',
  'especial_multidia',
] as const
export type TripCategory = (typeof TRIP_CATEGORIES)[number]

export const TRIP_CATEGORY_LABELS: Record<TripCategory, string> = {
  local: 'Local',
  cruce: 'Cruce',
  local_el_paso: 'Local El Paso',
  disposicion: 'Disposición',
  patrimonial: 'Servicio con indicación patrimonial',
  cruce_express: 'Cruce express',
  especial_multidia: 'Especial / multi-día',
}

export const RESERVATION_EVENT_SOURCES = [
  'ops', 'driver', 'public', 'client', 'system',
] as const
export type ReservationEventSource = (typeof RESERVATION_EVENT_SOURCES)[number]

export const RESERVATION_CHANNELS = [
  'web', 'whatsapp', 'phone', 'email', 'in_person',
] as const
export type ReservationChannel = (typeof RESERVATION_CHANNELS)[number]

export const PAYMENT_METHODS = [
  'cash', 'card_zettle', 'transfer', 'check', 'credit',
] as const
export type PaymentMethod = (typeof PAYMENT_METHODS)[number]

// Booking form public (cdivoc.com) — channel always 'web'
export const publicBookingSchema = z.object({
  passengerName: z.string().min(2).max(100),
  passengerPhone: z.string().min(7).max(20).optional(),
  passengerEmail: z.string().email().optional(),
  pickup: z.string().min(3).max(500),
  dropoff: z.string().min(3).max(500),
  scheduledAt: z.string().datetime(),
  passengers: z.number().int().min(1).max(20).default(1),
  luggage: z.number().int().min(0).max(20).default(0),
  notes: z.string().max(1000).optional(),
})
export type PublicBookingPayload = z.infer<typeof publicBookingSchema>

// Ops creation — same fields + channel + clientId + internalNotes
export const createReservationSchema = publicBookingSchema.extend({
  channel: z.enum(RESERVATION_CHANNELS),
  clientId: z.string().uuid().optional(),
  passengerId: z.string().uuid().optional(),
  internalNotes: z.string().max(2000).optional(),
  category: z.enum(TRIP_CATEGORIES).optional(),
  directPayment: z.boolean().default(false),
  scheduledEndAt: z.string().datetime().optional(),
  isMultiDay: z.boolean().default(false),
}).refine(
  (data) => !data.isMultiDay || !!data.scheduledEndAt,
  { message: 'scheduledEndAt es requerido cuando isMultiDay es true', path: ['scheduledEndAt'] },
)
export type CreateReservationPayload = z.infer<typeof createReservationSchema>

// General data update (no status changes)
export const updateReservationSchema = z.object({
  passengerName: z.string().min(2).max(100).optional(),
  passengerPhone: z.string().min(7).max(20).optional(),
  passengerEmail: z.string().email().optional(),
  pickup: z.string().min(3).max(500).optional(),
  dropoff: z.string().min(3).max(500).optional(),
  scheduledAt: z.string().datetime().optional(),
  passengers: z.number().int().min(1).max(20).optional(),
  luggage: z.number().int().min(0).max(20).optional(),
  notes: z.string().max(1000).optional(),
  internalNotes: z.string().max(2000).optional(),
  clientId: z.string().uuid().optional(),
  category: z.enum(TRIP_CATEGORIES).optional(),
  directPayment: z.boolean().optional(),
  scheduledEndAt: z.string().datetime().optional(),
  isMultiDay: z.boolean().optional(),
}).strict()
export type UpdateReservationPayload = z.infer<typeof updateReservationSchema>

// Assign driver + vehicle
export const assignSchema = z.object({
  driverId: z.string().uuid(),
  vehicleId: z.string().uuid(),
})
export type AssignPayload = z.infer<typeof assignSchema>

// Complete trip (creates Service record)
export const completeReservationSchema = z.object({
  fare: z.number().positive(),
  tip: z.number().min(0).default(0),
  paymentMethod: z.enum(PAYMENT_METHODS),
  startOdometer: z.number().int().positive().optional(),
  endOdometer: z.number().int().positive().optional(),
  notes: z.string().max(1000).optional(),
})
export type CompleteReservationPayload = z.infer<typeof completeReservationSchema>

export const eventLocationSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
}).strict()
export type EventLocation = z.infer<typeof eventLocationSchema>

export const operationalTransitionSchema = z.object({
  status: z.enum(OPERATIONAL_STATUSES),
  reason: z.string().min(3).max(500).optional(),
  location: eventLocationSchema.optional(),
}).strict()
export type OperationalTransitionPayload = z.infer<typeof operationalTransitionSchema>

export const passengerContactSchema = z.object({
  location: eventLocationSchema.optional(),
}).strict()
export type PassengerContactPayload = z.infer<typeof passengerContactSchema>

export const driverLocationSchema = eventLocationSchema
export type DriverLocationPayload = z.infer<typeof driverLocationSchema>

// Cancel
export const cancelSchema = z.object({
  reason: z.string().min(3).max(500),
})
export type CancelPayload = z.infer<typeof cancelSchema>

// List query filters
export const reservationFiltersSchema = z.object({
  status: z.enum(RESERVATION_STATUSES).optional(),
  operationalStatus: z.enum(OPERATIONAL_STATUSES).optional(),
  driverId: z.string().uuid().optional(),
  clientId: z.string().uuid().optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
})
export type ReservationFilters = z.infer<typeof reservationFiltersSchema>

// ============================================================
// CLIENTS
// ============================================================

export const createClientSchema = z.object({
  rfc: z.string().regex(/^[A-Z&Ñ]{3,4}\d{6}[A-Z\d]{3}$/, 'RFC format invalid'),
  name: z.string().min(2).max(200),
  commercialName: z.string().max(200).optional(),
  address: z.string().max(500).optional(),
  phone: z.string().min(7).max(20).optional(),
  email: z.string().email().optional(),
  contactName: z.string().max(100).optional(),
  contactRole: z.string().max(100).optional(),
  apContactName: z.string().max(100).optional(),
  apContactPhone: z.string().min(7).max(20).optional(),
  apContactEmail: z.string().email().optional(),
  apContactRole: z.string().max(100).optional(),
  apContactArea: z.string().max(100).optional(),
  apNotes: z.string().max(2000).optional(),
  invoiceRecipient: z.string().max(200).optional(),
  invoiceAuthorizer: z.string().max(200).optional(),
  invoicePayer: z.string().max(200).optional(),
  receptionDays: z.number().int().min(0).max(365).optional(),
  creditDays: z.number().int().min(0).max(365).default(0),
  creditLimit: z.number().min(0).optional(),
  paymentTerms: z.string().max(500).optional(),
  rateGroupId: z.string().uuid().nullable().optional(),
}).strict()
export type CreateClientPayload = z.infer<typeof createClientSchema>

export const updateClientSchema = createClientSchema
  .extend({ active: z.boolean() })
  .partial()
export type UpdateClientPayload = z.infer<typeof updateClientSchema>

export const clientFiltersSchema = z.object({
  active: z.enum(['true', 'false']).transform(v => v === 'true').optional(),
  search: z.string().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
}).strict()
export type ClientFilters = z.infer<typeof clientFiltersSchema>

// ============================================================
// RATE GROUPS / TARIFARIO
// ============================================================

export const RATE_VEHICLE_CLASSES = [
  'sedan', 'suv_compact', 'suv', 'suv_premium', 'van_11', 'van_14', 'van_20',
] as const
export type RateVehicleClass = (typeof RATE_VEHICLE_CLASSES)[number]

export const RATE_SERVICE_TYPES = [
  'local_cd_juarez', 'local_el_paso', 'cruce_regular', 'cruce_express',
  'waiting_hour', 'disposicion_8h', 'disposicion_12h', 'disposicion_waiting_hour',
] as const
export type RateServiceType = (typeof RATE_SERVICE_TYPES)[number]

export const updateTariffRateSchema = z.object({
  amount: z.number().min(0),
}).strict()
export type UpdateTariffRatePayload = z.infer<typeof updateTariffRateSchema>

export const OPERATIONAL_NOTE_SEVERITIES = ['info', 'warning', 'urgent'] as const
export type OperationalNoteSeverity = (typeof OPERATIONAL_NOTE_SEVERITIES)[number]

export const createOperationalNoteSchema = z.object({
  message: z.string().min(3).max(500),
  severity: z.enum(OPERATIONAL_NOTE_SEVERITIES).default('info'),
  reservationId: z.string().uuid().optional(),
}).strict()
export type CreateOperationalNotePayload = z.infer<typeof createOperationalNoteSchema>

// ============================================================
// PASSENGERS
// ============================================================

export const createPassengerSchema = z.object({
  name: z.string().min(2).max(100),
  phone: z.string().min(7).max(20).optional(),
  email: z.string().email().optional(),
  clientId: z.string().uuid().optional(),
  frequent: z.boolean().default(false),
  notes: z.string().max(2000).optional(),
}).strict()
export type CreatePassengerPayload = z.infer<typeof createPassengerSchema>

export const updatePassengerSchema = createPassengerSchema.partial()
export type UpdatePassengerPayload = z.infer<typeof updatePassengerSchema>

export const passengerFiltersSchema = z.object({
  frequent: z.enum(['true', 'false']).transform(v => v === 'true').optional(),
  clientId: z.string().uuid().optional(),
  search: z.string().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
}).strict()
export type PassengerFilters = z.infer<typeof passengerFiltersSchema>

// ============================================================
// DRIVERS
// ============================================================

export const DRIVER_STATUSES = [
  'available', 'busy', 'off_duty', 'vacation', 'inactive',
] as const
export type DriverStatus = (typeof DRIVER_STATUSES)[number]

export const DRIVER_MODALITIES = ['commission', 'salary', 'mixed'] as const
export type DriverModality = (typeof DRIVER_MODALITIES)[number]

export const driverDocumentsSchema = z.object({
  ine: z.object({ expiresAt: z.string().datetime().optional() }).optional(),
  medicalCert: z.object({ expiresAt: z.string().datetime().optional() }).optional(),
  nss: z.string().max(20).optional(),
}).strict()
export type DriverDocuments = z.infer<typeof driverDocumentsSchema>

export const createDriverSchema = z.object({
  name: z.string().min(2).max(100),
  phone: z.string().min(7).max(20).optional(),
  email: z.string().email().optional(),
  license: z.string().min(5).max(50),
  licenseExpiry: z.string().datetime().optional(),
  documents: driverDocumentsSchema.optional(),
  status: z.enum(DRIVER_STATUSES).optional(),
  modality: z.enum(DRIVER_MODALITIES),
  commissionPct: z.number().min(0).max(100).optional(),
  baseSalary: z.number().min(0).optional(),
  notes: z.string().max(2000).optional(),
}).strict()
export type CreateDriverPayload = z.infer<typeof createDriverSchema>

export const updateDriverSchema = createDriverSchema.partial()
export type UpdateDriverPayload = z.infer<typeof updateDriverSchema>

export const driverFiltersSchema = z.object({
  status: z.enum(DRIVER_STATUSES).optional(),
  modality: z.enum(DRIVER_MODALITIES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
}).strict()
export type DriverFilters = z.infer<typeof driverFiltersSchema>

// ============================================================
// AUDIT LOGS
// ============================================================

export const AUDIT_ACTIONS = [
  'LOGIN', 'LOGIN_FAILED', 'LOGOUT', 'CREATE', 'UPDATE', 'DELETE', 'ACCESS', 'EXPORT',
] as const
export type AuditAction = (typeof AUDIT_ACTIONS)[number]

export const auditLogFiltersSchema = z.object({
  action: z.enum(AUDIT_ACTIONS).optional(),
  resource: z.string().max(50).optional(),
  resourceId: z.string().uuid().optional(),
  userId: z.string().uuid().optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
}).strict()
export type AuditLogFilters = z.infer<typeof auditLogFiltersSchema>

// ============================================================
// VEHICLES
// ============================================================

export const VEHICLE_STATUSES = [
  'available', 'in_service', 'maintenance', 'cleaning', 'incident', 'inactive',
] as const
export type VehicleStatus = (typeof VEHICLE_STATUSES)[number]

export const VEHICLE_STATUS_LABELS: Record<VehicleStatus, string> = {
  available: 'Disponible',
  in_service: 'En servicio',
  maintenance: 'Mantenimiento',
  cleaning: 'Limpieza',
  incident: 'Incidencia',
  inactive: 'Inactivo',
}

export const VEHICLE_SENTRI_STATUSES = [
  'pending', 'registered', 'not_registered', 'expired',
] as const
export type VehicleSentriStatus = (typeof VEHICLE_SENTRI_STATUSES)[number]

export const vehiclePolicySchema = z.object({
  policyNumber: z.string().min(1).max(100).optional(),
  provider: z.string().min(1).max(100).optional(),
  expiresAt: z.string().datetime().optional(),
}).strict()
export type VehiclePolicy = z.infer<typeof vehiclePolicySchema>

export const vehicleInsuranceSchema = z.object({
  mx: vehiclePolicySchema.optional(),
  us: vehiclePolicySchema.optional(),
}).strict()
export type VehicleInsurance = z.infer<typeof vehicleInsuranceSchema>

export const createVehicleSchema = z.object({
  plate: z.string().min(5).max(20),
  econNumber: z.string().min(1).max(50).optional(),
  ownerName: z.string().min(1).max(200).optional(),
  vehicleType: z.string().min(1).max(80).optional(),
  brand: z.string().min(2).max(100),
  model: z.string().min(1).max(100),
  year: z.number().int().min(1990).max(2100),
  color: z.string().min(1).max(50).optional(),
  capacity: z.number().int().min(1).max(50),
  vin: z.string().min(11).max(50).optional(),
  insurance: vehicleInsuranceSchema.optional(),
  oilType: z.string().min(1).max(80).optional(),
  aquacarClubAmount: z.number().min(0).optional(),
  sentriStatus: z.enum(VEHICLE_SENTRI_STATUSES).optional(),
  status: z.enum(VEHICLE_STATUSES).optional(),
  notes: z.string().max(2000).optional(),
  lastService: z.string().datetime().optional(),
  nextService: z.string().datetime().optional(),
}).strict()
export type CreateVehiclePayload = z.infer<typeof createVehicleSchema>

export const updateVehicleSchema = createVehicleSchema.partial()
export type UpdateVehiclePayload = z.infer<typeof updateVehicleSchema>

export const vehicleFiltersSchema = z.object({
  status: z.enum(VEHICLE_STATUSES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
}).strict()
export type VehicleFilters = z.infer<typeof vehicleFiltersSchema>

// ============================================================
// VEHICLE EXPENSES (gastos operativos por unidad)
// ============================================================

export const VEHICLE_EXPENSE_CATEGORIES = [
  'parking', 'car_wash', 'tolls', 'supplies', 'light_bulbs', 'tire_repair', 'other',
] as const
export type VehicleExpenseCategory = (typeof VEHICLE_EXPENSE_CATEGORIES)[number]

export const VEHICLE_EXPENSE_CATEGORY_LABELS: Record<VehicleExpenseCategory, string> = {
  parking: 'Estacionamiento',
  car_wash: 'Lavado',
  tolls: 'Casetas',
  supplies: 'Insumos',
  light_bulbs: 'Focos',
  tire_repair: 'Ponchadura / llantas',
  other: 'Otro',
}

export const createVehicleExpenseSchema = z.object({
  vehicleId: z.string().uuid(),
  patrimonialRecordId: z.string().uuid().optional(),
  category: z.enum(VEHICLE_EXPENSE_CATEGORIES),
  amount: z.number().positive(),
  incurredAt: z.string().datetime(),
  description: z.string().max(500).optional(),
  receiptUrl: z.string().url().optional(),
}).strict()
export type CreateVehicleExpensePayload = z.infer<typeof createVehicleExpenseSchema>

export const updateVehicleExpenseSchema = createVehicleExpenseSchema
  .omit({ vehicleId: true })
  .partial()
export type UpdateVehicleExpensePayload = z.infer<typeof updateVehicleExpenseSchema>

export const vehicleExpenseFiltersSchema = z.object({
  vehicleId: z.string().uuid().optional(),
  category: z.enum(VEHICLE_EXPENSE_CATEGORIES).optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
}).strict()
export type VehicleExpenseFilters = z.infer<typeof vehicleExpenseFiltersSchema>

export const vehicleBalanceFiltersSchema = z.object({
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
}).strict()
export type VehicleBalanceFilters = z.infer<typeof vehicleBalanceFiltersSchema>

// ============================================================
// FUEL LOGS (consumo de combustible por unidad)
// ============================================================

export const createFuelLogSchema = z.object({
  vehicleId: z.string().uuid(),
  reservationId: z.string().uuid().optional(),
  driverId: z.string().uuid().optional(),
  liters: z.number().positive(),
  cost: z.number().positive(),
  odometer: z.number().int().positive().optional(),
  filledAt: z.string().datetime(),
  receiptUrl: z.string().url().optional(),
  notes: z.string().max(500).optional(),
}).strict()
export type CreateFuelLogPayload = z.infer<typeof createFuelLogSchema>

export const fuelLogFiltersSchema = z.object({
  vehicleId: z.string().uuid().optional(),
  driverId: z.string().uuid().optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
}).strict()
export type FuelLogFilters = z.infer<typeof fuelLogFiltersSchema>

// ============================================================
// REPORTS
// ============================================================

export const reportFiltersSchema = z.object({
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  clientId: z.string().uuid().optional(),
  driverId: z.string().uuid().optional(),
  vehicleId: z.string().uuid().optional(),
  category: z.enum(TRIP_CATEGORIES).optional(),
  status: z.string().max(30).optional(),
}).strict()
export type ReportQueryFilters = z.infer<typeof reportFiltersSchema>

export const REPORT_PRESETS = ['daily', 'weekly', 'monthly', 'custom'] as const
export type ReportPreset = (typeof REPORT_PRESETS)[number]

// ============================================================
// PATRIMONIAL
// ============================================================

export const PATRIMONIAL_TYPES = [
  'preventive_maintenance',
  'corrective_maintenance',
  'interior_cleaning',
  'exterior_cleaning',
  'full_wash',
  'detailing',
  'mechanical_review',
  'verification',
  'other',
] as const
export type PatrimonialType = (typeof PATRIMONIAL_TYPES)[number]

export const PATRIMONIAL_STATUSES = [
  'scheduled',
  'in_maintenance',
  'in_cleaning',
  'in_review',
  'ready_for_release',
  'released',
  'cancelled',
] as const
export type PatrimonialStatus = (typeof PATRIMONIAL_STATUSES)[number]

export const ACTIVE_PATRIMONIAL_STATUSES = [
  'scheduled',
  'in_maintenance',
  'in_cleaning',
  'in_review',
  'ready_for_release',
] as const

export const PATRIMONIAL_PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const
export type PatrimonialPriority = (typeof PATRIMONIAL_PRIORITIES)[number]

export const createPatrimonialRecordSchema = z.object({
  vehicleId: z.string().uuid(),
  type: z.enum(PATRIMONIAL_TYPES),
  status: z.enum(ACTIVE_PATRIMONIAL_STATUSES).default('scheduled'),
  priority: z.enum(PATRIMONIAL_PRIORITIES).default('medium'),
  startedAt: z.string().datetime(),
  estimatedEndAt: z.string().datetime().optional(),
  provider: z.string().max(200).optional(),
  responsible: z.string().max(200).optional(),
  estimatedCost: z.number().min(0).optional(),
  notes: z.string().max(3000).optional(),
}).strict()
export type CreatePatrimonialRecordPayload = z.infer<typeof createPatrimonialRecordSchema>

export const updatePatrimonialRecordSchema = z.object({
  type: z.enum(PATRIMONIAL_TYPES).optional(),
  status: z.enum(PATRIMONIAL_STATUSES).optional(),
  priority: z.enum(PATRIMONIAL_PRIORITIES).optional(),
  startedAt: z.string().datetime().optional(),
  estimatedEndAt: z.string().datetime().nullable().optional(),
  provider: z.string().max(200).nullable().optional(),
  responsible: z.string().max(200).nullable().optional(),
  estimatedCost: z.number().min(0).nullable().optional(),
  finalCost: z.number().min(0).nullable().optional(),
  notes: z.string().max(3000).nullable().optional(),
}).strict()
export type UpdatePatrimonialRecordPayload = z.infer<typeof updatePatrimonialRecordSchema>

export const releasePatrimonialRecordSchema = z.object({
  finalCost: z.number().min(0).optional(),
  notes: z.string().max(3000).optional(),
}).strict()
export type ReleasePatrimonialRecordPayload = z.infer<typeof releasePatrimonialRecordSchema>

export const patrimonialRecordFiltersSchema = z.object({
  status: z.enum(PATRIMONIAL_STATUSES).optional(),
  type: z.enum(PATRIMONIAL_TYPES).optional(),
  vehicleId: z.string().uuid().optional(),
  active: z.enum(['true', 'false']).transform(value => value === 'true').optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
}).strict()
export type PatrimonialRecordFilters = z.infer<typeof patrimonialRecordFiltersSchema>

// ============================================================
// INVOICES (facturas — CRUD + adjuntos manuales, sin timbrado PAC/SAT real)
// ============================================================

export const INVOICE_STATUSES = ['draft', 'emitted', 'paid', 'overdue', 'cancelled'] as const
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number]

export const INVOICE_STATUS_LABELS: Record<InvoiceStatus, string> = {
  draft: 'Borrador',
  emitted: 'Emitida',
  paid: 'Pagada',
  overdue: 'Vencida',
  cancelled: 'Cancelada',
}

export const REMINDER_CHANNELS = ['email', 'whatsapp', 'phone', 'in_person'] as const
export type ReminderChannel = (typeof REMINDER_CHANNELS)[number]

// Creates an invoice from a set of already-completed, un-invoiced Service records
// for one client — the amount is derived server-side from the sum of those services.
export const createInvoiceSchema = z.object({
  clientId: z.string().uuid(),
  serviceIds: z.array(z.string().uuid()).min(1),
  folio: z.string().max(50).optional(),
  uuid: z.string().max(100).optional(),
  issuedAt: z.string().datetime(),
  dueAt: z.string().datetime(),
  pdfUrl: z.string().url().optional(),
  xmlUrl: z.string().url().optional(),
  notes: z.string().max(2000).optional(),
}).strict()
export type CreateInvoicePayload = z.infer<typeof createInvoiceSchema>

export const updateInvoiceSchema = z.object({
  status: z.enum(INVOICE_STATUSES).optional(),
  folio: z.string().max(50).nullable().optional(),
  uuid: z.string().max(100).nullable().optional(),
  dueAt: z.string().datetime().optional(),
  pdfUrl: z.string().url().nullable().optional(),
  xmlUrl: z.string().url().nullable().optional(),
  evidenceNotes: z.string().max(2000).nullable().optional(),
  notes: z.string().max(2000).nullable().optional(),
}).strict()
export type UpdateInvoicePayload = z.infer<typeof updateInvoiceSchema>

export const invoiceFiltersSchema = z.object({
  status: z.enum(INVOICE_STATUSES).optional(),
  clientId: z.string().uuid().optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
}).strict()
export type InvoiceFilters = z.infer<typeof invoiceFiltersSchema>

export const createInvoiceReminderSchema = z.object({
  channel: z.enum(REMINDER_CHANNELS),
  sentAt: z.string().datetime(),
  notes: z.string().max(1000).optional(),
}).strict()
export type CreateInvoiceReminderPayload = z.infer<typeof createInvoiceReminderSchema>

// ============================================================
// PASSENGER PORTAL
// ============================================================

export const passengerTripSchema = z.object({
  folio: z.string(),
  passengerName: z.string(),
  status: z.enum(RESERVATION_STATUSES),
  scheduledAt: z.string().datetime(),
  passengers: z.number().int(),
  luggage: z.number().int(),
  notes: z.string().nullable(),
  cancellationReason: z.string().nullable(),
  pickup: z.string(),
  pickupLat: z.number().nullable(),
  pickupLng: z.number().nullable(),
  dropoff: z.string(),
  dropoffLat: z.number().nullable(),
  dropoffLng: z.number().nullable(),
  driver: z.object({
    name: z.string(),
  }).nullable(),
  vehicle: z.object({
    brand: z.string(),
    model: z.string(),
    plate: z.string(),
    color: z.string().nullable(),
    capacity: z.number().int(),
  }).nullable(),
})
export type PassengerTrip = z.infer<typeof passengerTripSchema>

export const changeRequestSchema = z.object({
  message: z.string().min(10).max(500),
  newPickup: z.string().max(300).optional(),
  newDropoff: z.string().max(300).optional(),
})
export type ChangeRequestPayload = z.infer<typeof changeRequestSchema>
