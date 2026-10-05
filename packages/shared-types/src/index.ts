export * from './foraneo'
export * from './ordinary-quote-pricing'
export * from './ordinary-quote-allocation'
export * from './invoice-accounts'
import type { ForaneoPricingView } from './foraneo'
import { z } from 'zod'
import { invoicePaymentAllocationsSchema } from './invoice-payment-allocation'
export * from './invoice-payment-allocation'
export * from './invoice-payment-reconciliation'
export * from './regularization'
export * from './historical-services'
export * from './public-fleet'

export * from './business-time'

export * from './severity'
export * from './waiting-time'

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
  role: z.enum(['admin', 'ops', 'coordinador', 'driver', 'client']),
  profilePhoto: z.string().nullable().optional(),
})
export type AuthUserDto = z.infer<typeof authUserDto>

export type JwtPayload = {
  sub: string
  email: string
  role: 'admin' | 'ops' | 'coordinador' | 'driver' | 'client'
}

export function canAccessOpsModule(
  actor: Pick<JwtPayload, 'role'> | null | undefined,
  path: string,
): boolean {
  if (!actor || !['admin', 'ops', 'coordinador'].includes(actor.role)) return false
  if (path.startsWith('/reservaciones/consolidaciones')) return actor.role === 'admin' || actor.role === 'ops'
  const module = path.split('/').filter(Boolean)[0] ?? ''
  if (module === 'talento' || module === 'auditoria') return actor.role === 'admin'
  if (['reportes', 'contabilidad', 'facturacion'].includes(module)) return actor.role !== 'coordinador'
  return true
}

export function canManageOperationalAssignments(
  actor: Pick<JwtPayload, 'email' | 'role'> | null | undefined,
): boolean {
  return actor?.role === 'admin' || actor?.role === 'ops' || actor?.role === 'coordinador'
}

export type OperationalAssignmentState = 'confirmed' | 'sent' | 'unassigned'

export function operationalAssignmentState(
  driverId: string | null | undefined,
  driverConfirmedAt: string | Date | null | undefined,
): OperationalAssignmentState {
  if (!driverId) return 'unassigned'
  return driverConfirmedAt ? 'confirmed' : 'sent'
}

export const INTERNAL_USER_ROLES = ['admin', 'ops', 'coordinador', 'driver'] as const
export type InternalUserRole = (typeof INTERNAL_USER_ROLES)[number]

// Embedded raster image: no public document URLs or third-party image requests.
export const profilePhotoSchema = z.string().max(700_000)
  .regex(/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/, 'Seleccione una fotografía JPG, PNG o WebP válida.')
  .nullable()

const internalUserBaseSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254),
  role: z.enum(INTERNAL_USER_ROLES),
  driverId: z.string().uuid().nullable().optional(),
  profilePhoto: profilePhotoSchema.optional(),
})

function validateDriverAssignment(
  data: { role?: InternalUserRole; driverId?: string | null },
  ctx: z.RefinementCtx,
): void {
  if (data.role && data.role !== 'driver' && data.driverId) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['driverId'],
      message: 'Solo las cuentas de conductor pueden vincularse a un chofer',
    })
  }
}

export const createInternalUserSchema = internalUserBaseSchema.extend({
  password: z.string().min(10).max(128),
}).strict().superRefine(validateDriverAssignment)
export type CreateInternalUserPayload = z.infer<typeof createInternalUserSchema>

export const updateInternalUserSchema = internalUserBaseSchema.extend({
  active: z.boolean(),
  password: z.string().min(10).max(128).optional(),
}).partial().strict().superRefine(validateDriverAssignment)
export type UpdateInternalUserPayload = z.infer<typeof updateInternalUserSchema>

export const internalUserFiltersSchema = z.object({
  search: z.string().trim().max(100).optional(),
  role: z.enum(INTERNAL_USER_ROLES).optional(),
  active: z.enum(['true', 'false']).transform(value => value === 'true').optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
}).strict()
export type InternalUserFilters = z.infer<typeof internalUserFiltersSchema>

export const internalUserParamsSchema = z.object({ id: z.string().uuid() }).strict()

// ============================================================
// REALTIME CACHE INVALIDATION
// ============================================================

export const REALTIME_ENTITIES = [
  'reservation', 'itinerary', 'client', 'passenger', 'driver', 'vehicle',
  'patrimonial-record', 'vehicle-expense', 'rate-group', 'invoice', 'payment',
  'accounting-entry', 'service-quote', 'service-note', 'notification',
  'operational-note', 'fuel-log', 'dashboard',
] as const
export type RealtimeEntity = (typeof REALTIME_ENTITIES)[number]

export const REALTIME_OPERATIONS = ['created', 'updated', 'deleted'] as const
export type RealtimeOperation = (typeof REALTIME_OPERATIONS)[number]

export const REALTIME_TOPICS = [
  'reservations', 'itineraries', 'clients', 'passengers', 'drivers', 'vehicles',
  'patrimonial', 'vehicle-expenses', 'rates', 'invoices', 'payments',
  'accounting', 'quotes', 'service-notes', 'notifications', 'dashboard',
  'operational-notes', 'fuel-logs',
  'audit',
] as const
export type RealtimeTopic = (typeof REALTIME_TOPICS)[number]

/**
 * A deliberately small signal that tells clients which server-state caches are
 * stale. Domain records and sensitive fields continue to travel through REST.
 */
export type RealtimeChangeEvent = {
  eventId: string
  entity: RealtimeEntity
  entityId: string
  operation: RealtimeOperation
  topics: RealtimeTopic[]
  occurredAt: string
  updatedAt?: string
}

// ============================================================
// RESERVATIONS
// ============================================================

export const RESERVATION_STATUSES = [
  'pending', 'confirmed', 'assigned', 'in_progress', 'completed', 'cancelled', 'no_show', 'merged',
] as const
export type ReservationStatus = (typeof RESERVATION_STATUSES)[number]

export const OPERATIONAL_STATUSES = [
  'assigned',
  'en_route_pickup',
  'at_point',
  'passenger_on_board',
  'in_transit',
  'waiting',
  'finishing',
  'completed',
  'cancelled',
] as const
export type OperationalStatus = (typeof OPERATIONAL_STATUSES)[number]

/** Small, non-sensitive payload used for immediate operational UI updates. */
export interface OperationalStatusChangedEvent {
  id: string
  folio: string
  from: OperationalStatus
  to: OperationalStatus
  administrativeStatus: ReservationStatus
  source: ReservationEventSource
  timestamp: string
}

export const OPERATIONAL_STATUS_LABELS: Record<OperationalStatus, string> = {
  assigned: 'Asignado',
  en_route_pickup: 'En camino al punto',
  at_point: 'En punto',
  passenger_on_board: 'Pasajero a bordo',
  in_transit: 'En tránsito',
  waiting: 'Parada / Waiting Time',
  finishing: 'Finalizando servicio',
  completed: 'Completado',
  cancelled: 'Cancelado',
}

export const OPERATIONAL_FORWARD_TRANSITIONS: Record<OperationalStatus, OperationalStatus[]> = {
  assigned: ['en_route_pickup'],
  en_route_pickup: ['at_point'],
  at_point: ['passenger_on_board'],
  passenger_on_board: ['in_transit'],
  in_transit: ['waiting', 'finishing'],
  waiting: ['in_transit'],
  finishing: ['completed'],
  completed: [],
  cancelled: [],
}

export const RESERVATION_EVENT_TYPES = [
  'historical_registered',
  'service_manually_regularized',
  'service_created',
  'driver_assigned',
  'driver_reassigned',
  'vehicle_assigned',
  'vehicle_reassigned',
  'actual_service_at_changed',
  'completed_at_evidenced',
  'credit_agreement_changed',
  'scheduled_at_changed',
  'destination_changed',
  'operational_status_changed',
  'service_cancelled',
  'service_no_show',
  'financial_closed',
  'first_passenger_contact',
  'payment_collected',
  'waiting_time_registered',
  'driver_trip_confirmed',
  'authorized_amount_set',
  'direct_payment_method_set',
  'advance_payment_recorded',
  'advance_requirement_overridden',
  'segment_merged',
  'service_merged',
  'merge_reversed',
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
  'foraneo',
] as const
export type TripCategory = (typeof TRIP_CATEGORIES)[number]

// Categories that may be selected for new bookings. The complete catalog is
// intentionally kept above so historical reservations remain readable.
export const BOOKABLE_TRIP_CATEGORIES = [
  'local',
  'cruce',
  'local_el_paso',
  'disposicion',
  'cruce_express',
  'foraneo',
] as const satisfies readonly TripCategory[]
export type BookableTripCategory = (typeof BOOKABLE_TRIP_CATEGORIES)[number]

export const LOCATION_COUNTRY_CODES = ['MX', 'US'] as const
export type LocationCountryCode = (typeof LOCATION_COUNTRY_CODES)[number]

export function inferGeographicTripCategory(
  pickupCountryCode: LocationCountryCode | null | undefined,
  dropoffCountryCode: LocationCountryCode | null | undefined,
): Extract<TripCategory, 'local' | 'cruce' | 'local_el_paso'> | null {
  if (!pickupCountryCode || !dropoffCountryCode) return null
  if (pickupCountryCode !== dropoffCountryCode) return 'cruce'
  return pickupCountryCode === 'MX' ? 'local' : 'local_el_paso'
}

export const TRIP_CATEGORY_LABELS: Record<TripCategory, string> = {
  foraneo: 'Foráneo',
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

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'Efectivo',
  card_zettle: 'Tarjeta (Zettle)',
  transfer: 'Transferencia',
  check: 'Cheque',
  credit: 'Crédito',
}

// Methods that OPS may authorize for an on-the-spot direct collection. Credit
// remains a valid general payment method for CxC flows, but is not a direct
// collection option.
export const DIRECT_PAYMENT_METHODS = [
  'card_zettle', 'transfer', 'check', 'cash',
] as const satisfies readonly PaymentMethod[]
export type DirectPaymentMethod = (typeof DIRECT_PAYMENT_METHODS)[number]

// How a reservation gets paid — selected at booking time (mutually exclusive).
// 'courtesy' follows the same cxc collection mechanics as 'cxc'; it only changes
// the default billed amount. Prepaid schemes create a separate commercial request
// and cash ledger before the final service charge is known.
export const PAYMENT_TYPES = ['cxc', 'direct', 'courtesy', 'prepaid_50', 'prepaid_100'] as const
export type PaymentType = (typeof PAYMENT_TYPES)[number]

export const PAYMENT_TYPE_LABELS: Record<PaymentType, string> = {
  cxc: 'CxC (cuenta por cobrar)',
  direct: 'Cobro directo',
  courtesy: 'Cortesía',
  prepaid_50: 'Pago anticipado (50%)',
  prepaid_100: 'Pago anticipado (100%)',
}

export const PREPAID_PAYMENT_TYPES = ['prepaid_50', 'prepaid_100'] as const satisfies readonly PaymentType[]
export type PrepaidPaymentType = (typeof PREPAID_PAYMENT_TYPES)[number]

export function isPrepaidPaymentType(value: PaymentType): value is PrepaidPaymentType {
  return PREPAID_PAYMENT_TYPES.includes(value as PrepaidPaymentType)
}

export const PAYMENT_REQUEST_STATUSES = ['pending', 'partially_paid', 'paid', 'cancelled'] as const
export type PaymentRequestStatus = (typeof PAYMENT_REQUEST_STATUSES)[number]
export const PAYMENT_REQUEST_STATUS_LABELS: Record<PaymentRequestStatus, string> = {
  pending: 'Pendiente',
  partially_paid: 'Pago parcial',
  paid: 'Cubierto',
  cancelled: 'Cancelado',
}

export const FISCAL_TREATMENTS = ['partial_payment', 'tax_advance'] as const
export type FiscalTreatment = (typeof FISCAL_TREATMENTS)[number]
export const FISCAL_TREATMENT_LABELS: Record<FiscalTreatment, string> = {
  partial_payment: 'Parcialidad de una operación determinada',
  tax_advance: 'Anticipo fiscal',
}

export const updatePaymentRequestSchema = z.object({
  fiscalTreatment: z.enum(FISCAL_TREATMENTS),
}).strict()
export type UpdatePaymentRequestPayload = z.infer<typeof updatePaymentRequestSchema>

export const recordAdvancePaymentSchema = z.object({
  idempotencyKey: z.string().uuid(),
  amount: z.number().positive().max(999999999.99),
  method: z.enum(DIRECT_PAYMENT_METHODS),
  reference: z.string().trim().max(200).optional(),
  receivedAt: z.string().datetime(),
  notes: z.string().trim().max(1000).optional(),
}).strict()
export type RecordAdvancePaymentPayload = z.infer<typeof recordAdvancePaymentSchema>

export const overrideAdvanceRequirementSchema = z.object({
  reason: z.string().trim().min(5).max(500),
}).strict()
export type OverrideAdvanceRequirementPayload = z.infer<typeof overrideAdvanceRequirementSchema>

export const registerPaymentRequestFiscalDocumentSchema = z.object({
  purpose: z.enum(['advance', 'payment_receipt']),
  folio: z.string().trim().min(1).max(50).optional(),
  uuid: z.string().trim().min(1).max(100),
  issuedAt: z.string().datetime(),
  pdfUrl: z.string().url().optional(),
  xmlUrl: z.string().url().optional(),
  notes: z.string().trim().max(2000).optional(),
}).strict()
export type RegisterPaymentRequestFiscalDocumentPayload = z.infer<typeof registerPaymentRequestFiscalDocumentSchema>

export interface PaymentRequestPaymentView {
  id: string
  amount: string
  method: PaymentMethod
  reference: string | null
  receivedAt: string
  notes: string | null
}

export interface PaymentRequestView {
  id: string
  folio: string
  reservationId: string
  version: number
  percentage: number
  baseAmount: string
  requiredAmount: string
  paidAmount: string
  appliedAmount: string
  unappliedAmount: string
  balance: string
  currency: string
  dueAt: string
  fiscalTreatment: FiscalTreatment
  status: PaymentRequestStatus
  payments: PaymentRequestPaymentView[]
  fiscalDocuments: Array<{
    id: string
    purpose: 'advance' | 'payment_receipt'
    folio: string | null
    uuid: string | null
    issuedAt: string
    pdfUrl: string | null
    xmlUrl: string | null
  }>
  createdAt: string
}

export const VAT_RATES = ['reduced_8', 'standard_16'] as const
export type VatRate = (typeof VAT_RATES)[number]
export const VAT_RATE_LABELS: Record<VatRate, string> = { reduced_8: '8%', standard_16: '16%' }

export const CLIENT_CONTRACT_TYPES = ['without_service', 'service_included'] as const
export type ClientContractType = (typeof CLIENT_CONTRACT_TYPES)[number]
export const CLIENT_CONTRACT_TYPE_LABELS: Record<ClientContractType, string> = {
  without_service: 'Sin servicio incluido',
  service_included: 'Con servicio incluido (10%)',
}

export const TIP_PERCENT_OPTIONS = [0, 10, 15, 20] as const

export const DISPOSITION_HOURS_OPTIONS = [8, 12] as const
export type DispositionHours = (typeof DISPOSITION_HOURS_OPTIONS)[number]

// Booking form public (cdivoc.com) — channel always 'web'
export const publicBookingSchema = z.object({
  passengerName: z.string().min(2).max(100),
  passengerPhone: z.string().min(7).max(20).optional(),
  passengerEmail: z.string().email().optional(),
  pickup: z.string().min(3).max(500),
  pickupLat: z.number().min(-90).max(90).nullable().optional(),
  pickupLng: z.number().min(-180).max(180).nullable().optional(),
  pickupCountryCode: z.enum(LOCATION_COUNTRY_CODES).nullable().optional(),
  pickupPlaceId: z.string().min(1).max(255).nullable().optional(),
  pickupVerificationToken: z.string().min(1).max(4000).nullable().optional(),
  dropoff: z.string().min(3).max(500),
  dropoffLat: z.number().min(-90).max(90).nullable().optional(),
  dropoffLng: z.number().min(-180).max(180).nullable().optional(),
  dropoffCountryCode: z.enum(LOCATION_COUNTRY_CODES).nullable().optional(),
  dropoffPlaceId: z.string().min(1).max(255).nullable().optional(),
  dropoffVerificationToken: z.string().min(1).max(4000).nullable().optional(),
  scheduledAt: z.string().datetime(),
  passengers: z.number().int().min(1).max(20).default(1),
  luggage: z.number().int().min(0).max(20).default(0),
  notes: z.string().max(1000).optional(),
})
export type PublicBookingPayload = z.infer<typeof publicBookingSchema>

export const RESERVATION_REQUEST_LOCALES = ['es-MX', 'en-US', 'fr-FR', 'de-DE', 'zh-TW', 'zh-CN'] as const
export type ReservationRequestLocale = (typeof RESERVATION_REQUEST_LOCALES)[number]

const futureRequestDateSchema = z.string().datetime().refine(value => new Date(value).getTime() > Date.now(), {
  message: 'La fecha y hora deben ser futuras',
})

export const publicReservationRequestSegmentSchema = z.object({
  pickup: z.string().trim().min(3).max(500),
  dropoff: z.string().trim().min(3).max(500),
  scheduledAt: futureRequestDateSchema,
  passengers: z.number().int().min(1).max(20),
  luggage: z.number().int().min(0).max(20),
  notes: z.string().trim().min(1).max(1000).optional(),
}).strict()

// Public website submission. The top-level route fields remain as a rollout
// adapter; new consumers may send segments and still receive one SOL header.
// Contact details are mandatory because this flow always sends an acknowledgement.
export const publicReservationRequestSchema = z.object({
  submissionId: z.string().uuid(),
  passengerName: z.string().trim().min(2).max(100),
  passengerPhone: z.string().trim().min(7).max(20),
  passengerEmail: z.string().trim().email().max(254),
  pickup: z.string().trim().min(3).max(500).optional(),
  dropoff: z.string().trim().min(3).max(500).optional(),
  scheduledAt: futureRequestDateSchema.optional(),
  passengers: z.number().int().min(1).max(20).optional(),
  luggage: z.number().int().min(0).max(20).optional(),
  segments: z.array(publicReservationRequestSegmentSchema).min(1).max(20).optional(),
  flightNumber: z.string().trim().min(1).max(30).optional(),
  company: z.string().trim().min(1).max(200).optional(),
  notes: z.string().trim().min(1).max(1000).optional(),
  locale: z.enum(RESERVATION_REQUEST_LOCALES).default('es-MX'),
}).strict().superRefine((data, ctx) => {
  if (data.segments?.length) return
  for (const field of ['pickup', 'dropoff', 'scheduledAt', 'passengers', 'luggage'] as const) {
    if (data[field] == null) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [field], message: 'Campo requerido' })
  }
})
export type PublicReservationRequestPayload = z.infer<typeof publicReservationRequestSchema>

export const RESERVATION_REQUEST_STATUSES = [
  'received', 'in_review', 'in_design', 'quote_sent', 'quote_approved', 'converted', 'rejected', 'cancelled',
] as const
export type ReservationRequestStatus = (typeof RESERVATION_REQUEST_STATUSES)[number]

export const RESERVATION_REQUEST_ORIGINS = ['cdivoc_web', 'client_portal', 'legacy_web'] as const
export type ReservationRequestOrigin = (typeof RESERVATION_REQUEST_ORIGINS)[number]

export interface PublicReservationRequestResult {
  id: string
  folio: string
  status: ReservationRequestStatus
  receivedAt: string
}

// Ops creation — same fields + channel + clientId + internalNotes
export const createReservationSchema = publicBookingSchema.extend({
  channel: z.enum(RESERVATION_CHANNELS),
  clientId: z.string().uuid().optional(),
  passengerId: z.string().uuid().optional(),
  internalNotes: z.string().max(2000).optional(),
  category: z.enum(TRIP_CATEGORIES).optional(),
  requestedVehicleClass: z.enum(['sedan', 'suv', 'van_s', 'van_m', 'van_l']).optional(),
  dispositionHours: z.union([z.literal(8), z.literal(12)]).nullable().optional(),
  waitingHours: z.number().min(0).max(48).nullable().optional(),
  paymentType: z.enum(PAYMENT_TYPES).default('cxc'),
  scheduledEndAt: z.string().datetime().optional(),
  isMultiDay: z.boolean().default(false),
  // Estimated fare for this tramo against the tariff, captured at creation
  // (itinerary builder) or entered manually by ops. Never set by the public
  // booking form — publicBookingSchema doesn't include it.
  budgetAmount: z.number().min(0).max(999999.99).optional(),
  pricingAdjustmentReason: z.string().trim().min(3).max(500).optional(),
}).refine(
  (data) => !data.isMultiDay || !!data.scheduledEndAt,
  { message: 'scheduledEndAt es requerido cuando isMultiDay es true', path: ['scheduledEndAt'] },
).refine(
  (data) => data.category !== 'disposicion' || !!data.dispositionHours,
  { message: 'dispositionHours (8 o 12) es requerido cuando category es disposicion', path: ['dispositionHours'] },
)
export type CreateReservationPayload = z.infer<typeof createReservationSchema>

// Bulk creation — used by the itinerary builder to confirm N segments (tramos)
// as N reservations in a single atomic transaction.
export const itineraryPassengerInputSchema = z.object({
  key: z.string().min(1).max(100),
  passengerId: z.string().uuid().optional(),
  name: z.string().min(2).max(100),
  phone: z.string().min(7).max(20).optional(),
  email: z.string().email().optional(),
}).strict()
export type ItineraryPassengerInput = z.infer<typeof itineraryPassengerInputSchema>

const bulkReservationSchema = createReservationSchema.and(z.object({
  passengerKeys: z.array(z.string().min(1).max(100)).min(1).max(20),
}))

export const DIRECT_COLLECTION_MODES = ['per_segment', 'at_end'] as const
export type DirectCollectionMode = (typeof DIRECT_COLLECTION_MODES)[number]
export const DIRECT_COLLECTION_MODE_LABELS: Record<DirectCollectionMode, string> = {
  per_segment: 'Tramo x Tramo',
  at_end: 'Todo al Final',
}

export const createReservationsBulkSchema = z.object({
  directCollectionMode: z.enum(DIRECT_COLLECTION_MODES).optional(),
  passengers: z.array(itineraryPassengerInputSchema).min(1).max(20),
  reservations: z.array(bulkReservationSchema).min(1).max(20),
  // Explicit tariff snapshot selected by OPS for the whole Servicio. Optional
  // only for backwards compatibility with older internal callers.
  rateGroupId: z.string().uuid().optional(),
  customerCompany: z.string().trim().min(1).max(200).nullable().optional(),
}).strict().superRefine((data, ctx) => {
  const keys = new Set(data.passengers.map(passenger => passenger.key))
  if (keys.size !== data.passengers.length) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['passengers'], message: 'Las claves de pasajeros deben ser únicas' })
  }
  data.reservations.forEach((reservation, index) => {
    if (new Set(reservation.passengerKeys).size !== reservation.passengerKeys.length
      || reservation.passengerKeys.some(key => !keys.has(key))) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['reservations', index, 'passengerKeys'], message: 'La asignación contiene pasajeros inválidos o duplicados' })
    }
  })
})
export type CreateReservationsBulkPayload = z.infer<typeof createReservationsBulkSchema>

export const quoteTermsAddendumSchema = z.object({
  inclusions: z.array(z.string().trim().min(1).max(300)).max(20).default([]),
  exclusions: z.array(z.string().trim().min(1).max(300)).max(20).default([]),
  additionalCharges: z.string().trim().min(1).max(2000).optional(),
  cancellationPolicy: z.string().trim().min(1).max(2000).optional(),
}).strict()
export type QuoteTermsAddendum = z.infer<typeof quoteTermsAddendumSchema>

export const designReservationRequestSchema = z.object({
  directCollectionMode: z.enum(DIRECT_COLLECTION_MODES).optional(),
  clientId: z.string().uuid().nullable(),
  rateGroupId: z.string().uuid().nullable(),
  customerName: z.string().trim().min(2).max(200),
  customerEmail: z.string().trim().email().max(254),
  customerPhone: z.string().trim().min(7).max(20),
  customerCompany: z.string().trim().min(1).max(200).nullable().optional(),
  quoteTermsAddendum: quoteTermsAddendumSchema.optional(),
  passengers: z.array(itineraryPassengerInputSchema).min(1).max(20),
  reservations: z.array(bulkReservationSchema).min(1).max(20),
}).strict().superRefine((data, ctx) => {
  const keys = new Set(data.passengers.map(passenger => passenger.key))
  if (keys.size !== data.passengers.length) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['passengers'], message: 'Las claves de pasajeros deben ser únicas' })
  }
  data.reservations.forEach((reservation, index) => {
    if (new Set(reservation.passengerKeys).size !== reservation.passengerKeys.length
      || reservation.passengerKeys.some(key => !keys.has(key))) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['reservations', index, 'passengerKeys'], message: 'La asignación contiene pasajeros inválidos o duplicados' })
    }
  })
})
export type DesignReservationRequestPayload = z.infer<typeof designReservationRequestSchema>

export const rejectReservationRequestSchema = z.object({
  reason: z.string().trim().min(3).max(1000),
}).strict()
export type RejectReservationRequestPayload = z.infer<typeof rejectReservationRequestSchema>

export const updateItineraryManifestSchema = z.object({
  passengers: z.array(itineraryPassengerInputSchema).min(1).max(20),
  segments: z.array(z.object({
    reservationId: z.string().uuid(),
    passengerKeys: z.array(z.string().min(1).max(100)).min(1).max(20),
  }).strict()).min(1).max(20),
}).strict().superRefine((data, ctx) => {
  const keys = new Set(data.passengers.map(passenger => passenger.key))
  if (keys.size !== data.passengers.length) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['passengers'], message: 'Las claves de pasajeros deben ser únicas' })
  }
  data.segments.forEach((segment, index) => {
    if (new Set(segment.passengerKeys).size !== segment.passengerKeys.length
      || segment.passengerKeys.some(key => !keys.has(key))) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['segments', index, 'passengerKeys'], message: 'La asignación contiene pasajeros inválidos o duplicados' })
    }
  })
})
export type UpdateItineraryManifestPayload = z.infer<typeof updateItineraryManifestSchema>

export const mergeStopInputSchema = z.object({
  key: z.string().min(1).max(100),
  address: z.string().min(3).max(500),
  plannedAt: z.string().datetime(),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
}).strict()

export const mergePassengerJourneySchema = z.object({
  reservationId: z.string().uuid(),
  itineraryPassengerId: z.string().uuid(),
  pickupStopKey: z.string().min(1).max(100),
  dropoffStopKey: z.string().min(1).max(100),
}).strict()

export const mergePairInputSchema = z.object({
  targetReservationId: z.string().uuid(),
  sourceReservationId: z.string().uuid(),
  vehicleId: z.string().uuid(),
  driverId: z.string().uuid().nullable().optional(),
  budgetAmount: z.number().min(0).max(999999.99),
  category: z.enum(TRIP_CATEGORIES).nullable().optional(),
  stops: z.array(mergeStopInputSchema).min(2).max(40),
  journeys: z.array(mergePassengerJourneySchema).min(2).max(40),
}).strict().superRefine((pair, ctx) => {
  const stopKeys = new Set(pair.stops.map(stop => stop.key))
  if (stopKeys.size !== pair.stops.length) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['stops'], message: 'Las claves de paradas deben ser únicas' })
  }
  pair.journeys.forEach((journey, index) => {
    if (!stopKeys.has(journey.pickupStopKey) || !stopKeys.has(journey.dropoffStopKey)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['journeys', index], message: 'El ascenso o descenso no pertenece a la ruta' })
    }
    const pickup = pair.stops.findIndex(stop => stop.key === journey.pickupStopKey)
    const dropoff = pair.stops.findIndex(stop => stop.key === journey.dropoffStopKey)
    if (pickup >= dropoff) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['journeys', index], message: 'El descenso debe ocurrir después del ascenso' })
    }
  })
  for (let index = 1; index < pair.stops.length; index += 1) {
    if (new Date(pair.stops[index]!.plannedAt) < new Date(pair.stops[index - 1]!.plannedAt)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['stops', index, 'plannedAt'], message: 'Los horarios deben ser cronológicos' })
    }
  }
})

export const mergePreviewSchema = z.object({
  kind: z.enum(['segment', 'service']),
  primaryItineraryId: z.string().uuid(),
  secondaryItineraryId: z.string().uuid(),
  pairs: z.array(mergePairInputSchema).min(1).max(20),
  unpairedSourceReservationIds: z.array(z.string().uuid()).max(20).default([]),
}).strict()
export type MergePreviewPayload = z.infer<typeof mergePreviewSchema>

export const executeMergeSchema = mergePreviewSchema.extend({
  idempotencyKey: z.string().uuid(),
}).strict()
export type ExecuteMergePayload = z.infer<typeof executeMergeSchema>

export interface MergeStopView {
  key: string
  address: string
  plannedAt: string
  pickups: string[]
  dropoffs: string[]
  onboardAfter: number
}

export interface MergePairPreview {
  targetReservationId: string
  sourceReservationId: string
  targetFolio: string
  sourceFolio: string
  passengerCount: number
  peakOccupancy: number
  luggage: number
  vehicle: { id: string; plate: string; capacity: number }
  originalBudgetTotal: string | null
  suggestedBudget: string | null
  configuredBudget: string
  stops: MergeStopView[]
  warnings: string[]
}

export interface MergePreviewView {
  valid: boolean
  kind: 'segment' | 'service'
  primaryItinerary: { id: string; folio: string }
  secondaryItinerary: { id: string; folio: string }
  pairs: MergePairPreview[]
  unpairedSourceReservationIds: string[]
  warnings: string[]
}

// General data update (no status changes)
export const updateReservationSchema = z.object({
  directCollectionMode: z.enum(DIRECT_COLLECTION_MODES).optional(),
  passengerName: z.string().min(2).max(100).optional(),
  passengerPhone: z.string().min(7).max(20).nullable().optional(),
  passengerEmail: z.string().email().nullable().optional(),
  itineraryPassengerIds: z.array(z.string().uuid()).min(1).max(20).optional(),
  pickup: z.string().min(3).max(500).optional(),
  pickupLat: z.number().min(-90).max(90).nullable().optional(),
  pickupLng: z.number().min(-180).max(180).nullable().optional(),
  pickupCountryCode: z.enum(LOCATION_COUNTRY_CODES).nullable().optional(),
  pickupPlaceId: z.string().min(1).max(255).nullable().optional(),
  pickupVerificationToken: z.string().min(1).max(4000).nullable().optional(),
  dropoff: z.string().min(3).max(500).optional(),
  dropoffLat: z.number().min(-90).max(90).nullable().optional(),
  dropoffLng: z.number().min(-180).max(180).nullable().optional(),
  dropoffCountryCode: z.enum(LOCATION_COUNTRY_CODES).nullable().optional(),
  dropoffPlaceId: z.string().min(1).max(255).nullable().optional(),
  dropoffVerificationToken: z.string().min(1).max(4000).nullable().optional(),
  scheduledAt: z.string().datetime().optional(),
  passengers: z.number().int().min(1).max(20).optional(),
  luggage: z.number().int().min(0).max(20).optional(),
  notes: z.string().max(1000).nullable().optional(),
  internalNotes: z.string().max(2000).nullable().optional(),
  clientId: z.string().uuid().nullable().optional(),
  rateGroupId: z.string().uuid().nullable().optional(),
  category: z.enum(TRIP_CATEGORIES).nullable().optional(),
  requestedVehicleClass: z.enum(['sedan', 'suv', 'van_s', 'van_m', 'van_l']).nullable().optional(),
  dispositionHours: z.union([z.literal(8), z.literal(12)]).nullable().optional(),
  waitingHours: z.number().min(0).max(48).nullable().optional(),
  paymentType: z.enum(PAYMENT_TYPES).optional(),
  budgetAmount: z.number().min(0).max(999999.99).nullable().optional(),
  scheduledEndAt: z.string().datetime().nullable().optional(),
  isMultiDay: z.boolean().optional(),
}).strict().superRefine((data, ctx) => {
  if (data.itineraryPassengerIds
    && new Set(data.itineraryPassengerIds).size !== data.itineraryPassengerIds.length) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['itineraryPassengerIds'],
      message: 'La asignación contiene pasajeros duplicados',
    })
  }
})
export type UpdateReservationPayload = z.infer<typeof updateReservationSchema>

// Assign driver + vehicle
export const assignSchema = z.object({
  driverId: z.string().uuid(),
  vehicleId: z.string().uuid(),
})
export type AssignPayload = z.infer<typeof assignSchema>

// Complete trip (creates Service record)
// fare allows 0 — a courtesy trip's default billed amount, editable by ops.
export const completeReservationSchema = z.object({
  fare: z.number().min(0),
  tip: z.number().min(0).default(0),
  tipPercent: z.union([z.literal(0), z.literal(10), z.literal(15), z.literal(20)]).optional(),
  paymentMethod: z.enum(PAYMENT_METHODS),
  startOdometer: z.number().int().positive().optional(),
  endOdometer: z.number().int().positive().optional(),
  notes: z.string().max(1000).optional(),
})
export type CompleteReservationPayload = z.infer<typeof completeReservationSchema>

// Legacy compatibility contract for older browser clients. New clients only send
// the direct-payment method; the amount is derived server-side from quote + WT.
export const authorizeAmountSchema = z.object({
  amount: z.number().min(0),
  paymentMethod: z.enum(DIRECT_PAYMENT_METHODS),
}).strict()
export type AuthorizeAmountPayload = z.infer<typeof authorizeAmountSchema>

// The direct-payment method is selected by Ops before quote publication. The
// quoted amount itself remains server-authoritative and is never entered here.
export const directPaymentMethodSchema = z.object({
  paymentMethod: z.enum(DIRECT_PAYMENT_METHODS),
}).strict()
export type DirectPaymentMethodPayload = z.infer<typeof directPaymentMethodSchema>

// Driver closes the financial record for a direct-payment trip. Fare is not part of
// this payload: the server derives it from the accepted quote line plus registered WT.
export const driverCollectPaymentSchema = z.object({
  paymentMethod: z.enum(DIRECT_PAYMENT_METHODS).optional(),
  paymentMethodChangeReason: z.string().trim().min(3).max(500).optional(),
  earlyClosureReason: z.string().trim().min(3).max(500).optional(),
  tip: z.number().min(0).default(0),
  tipPercent: z.union([z.literal(0), z.literal(10), z.literal(15), z.literal(20)]).optional(),
  experience: z.enum(['bad', 'good', 'excellent']).optional(),
  notes: z.string().max(1000).optional(),
}).strict()
export type DriverCollectPaymentPayload = z.infer<typeof driverCollectPaymentSchema>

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

export const reservationStopTransitionSchema = z.object({
  status: z.enum(['arrived', 'completed']),
}).strict()
export type ReservationStopTransitionPayload = z.infer<typeof reservationStopTransitionSchema>

export const passengerContactSchema = z.object({
  location: eventLocationSchema.optional(),
}).strict()
export type PassengerContactPayload = z.infer<typeof passengerContactSchema>

export const driverLocationSchema = eventLocationSchema
export type DriverLocationPayload = z.infer<typeof driverLocationSchema>

// ============================================================
// ROUTE MONITORING
// ============================================================

export const routeCoordinateSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
})
export type RouteCoordinate = z.infer<typeof routeCoordinateSchema>

export const updateRouteEndpointsSchema = z.object({
  pickup: routeCoordinateSchema.strict().optional(),
  dropoff: routeCoordinateSchema.strict().optional(),
}).strict().refine(value => value.pickup || value.dropoff, {
  message: 'Selecciona al menos un punto',
})
export type UpdateRouteEndpointsPayload = z.infer<typeof updateRouteEndpointsSchema>

export const routePhaseSchema = z.enum(['planned', 'to_pickup', 'to_dropoff'])
export type RoutePhase = z.infer<typeof routePhaseSchema>

export const routePlanSourceSchema = z.enum(['suggested', 'custom'])
export type RoutePlanSource = z.infer<typeof routePlanSourceSchema>

export const routePlanViewSchema = z.object({
  source: routePlanSourceSchema,
  label: z.string().min(1).max(80),
  waypoints: z.array(routeCoordinateSchema).max(10),
  updatedAt: z.string().datetime(),
})
export type RoutePlanView = z.infer<typeof routePlanViewSchema>

export const saveRoutePlanSchema = z.object({
  source: routePlanSourceSchema,
  label: z.string().trim().min(1).max(80),
  waypoints: z.array(routeCoordinateSchema).min(1).max(10),
}).strict()
export type SaveRoutePlanPayload = z.infer<typeof saveRoutePlanSchema>

export const previewRouteSchema = z.object({
  waypoints: z.array(routeCoordinateSchema).max(10),
}).strict()
export type PreviewRoutePayload = z.infer<typeof previewRouteSchema>

export const routeOptionSchema = z.object({
  id: z.string(),
  kind: z.enum(['default', 'alternative', 'custom']),
  label: z.string(),
  path: z.array(routeCoordinateSchema).min(2),
  distanceMeters: z.number().int().nonnegative(),
  durationSeconds: z.number().int().nonnegative(),
  suggestedWaypoints: z.array(routeCoordinateSchema).max(10),
})
export type RouteOption = z.infer<typeof routeOptionSchema>

export const routeOptionsViewSchema = z.object({
  reservationId: z.string().uuid(),
  options: z.array(routeOptionSchema).min(1),
})
export type RouteOptionsView = z.infer<typeof routeOptionsViewSchema>

export const routeViewSchema = z.object({
  reservationId: z.string().uuid(),
  phase: routePhaseSchema,
  origin: routeCoordinateSchema,
  destination: routeCoordinateSchema,
  path: z.array(routeCoordinateSchema).min(2),
  distanceMeters: z.number().int().nonnegative(),
  durationSeconds: z.number().int().nonnegative(),
  computedAt: z.string().datetime(),
  driverLocation: routeCoordinateSchema.nullable(),
  driverLocationReportedAt: z.string().datetime().nullable(),
  trail: z.array(routeCoordinateSchema),
  routePlan: routePlanViewSchema.nullable(),
})
export type RouteView = z.infer<typeof routeViewSchema>

export const mapsRuntimeConfigSchema = z.object({
  available: z.boolean(),
  browserKey: z.string(),
  mapId: z.string(),
})
export type MapsRuntimeConfig = z.infer<typeof mapsRuntimeConfigSchema>

// Cancel
export const cancelSchema = z.object({
  reason: z.string().min(3).max(500),
})
export type CancelPayload = z.infer<typeof cancelSchema>

// List query filters
export const reservationFiltersSchema = z.object({
  operationalOnly: z.coerce.boolean().optional(),
  status: z.enum([...RESERVATION_STATUSES, 'manual_completed']).optional(),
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
// ITINERARIES (Servicios) — groups the tramos (Reservation rows) that make
// up one client-facing service, single-day or multi-day alike. Read-only
// response shapes, not input schemas — no Zod validation needed here, same
// pattern as WaitingTimeState in waiting-time.ts.
// ============================================================

export interface ItinerarySegmentView {
  originalScheduledAt?: string
  originalScheduleSource?: string
  actualServiceAt?: string | null
  foraneoPricing?: ForaneoPricingView | null
  foraneoFinalPricing?: ForaneoPricingView | null
  id: string
  folio: string
  sequence: number
  scheduledAt: string
  status: ReservationStatus
  operationalStatus: OperationalStatus | null
  pickup: string
  dropoff: string
  passengers: number
  luggage: number
  category: TripCategory | null
  paymentType: PaymentType
  directPaymentMethod: DirectPaymentMethod | null
  budgetAmount: string | null
  waitingCost: string | null
  adjustment: string | null
  /** budgetAmount + waitingCost — null when budgetAmount is unset. Estimated
   * for open tramos, the official closed amount (service.fare) once cerrado. */
  finalAmount: string | null
  isClosed: boolean
  service: { fare: string; tip: string; total: string; paidAt: string | null } | null
  manifestComplete: boolean
  passengerAllocations: PassengerAllocationView[]
  stops: ReservationStopView[]
  mergedInto: { id: string; folio: string } | null
  driver: { id: string; name: string } | null
  vehicle: { id: string; plate: string; capacity: number } | null
  manuallyRegularizedAt?: string | null
}

export interface ReservationStopView {
  id: string
  sequence: number
  address: string
  lat: string | null
  lng: string | null
  plannedAt: string
  status: 'planned' | 'arrived' | 'completed'
  pickups: string[]
  dropoffs: string[]
  onboardAfter: number
}

export interface ItineraryPassengerView {
  id: string
  passengerId: string | null
  name: string
  phone: string | null
  email: string | null
  sequence: number
}

export interface PassengerAllocationView {
  itineraryPassengerId: string
  name: string
  budgetAmount: string | null
  finalAmount: string | null
  pickupStopId: string | null
  dropoffStopId: string | null
}

export interface PassengerServiceTotalView {
  itineraryPassengerId: string
  name: string
  segmentCount: number
  budgetTotal: string | null
  finalTotal: string
}

export interface ItineraryView {
  commercialQuotation?: boolean
  directCollectionMode?: DirectCollectionMode
  id: string
  folio: string
  designStatus: ItineraryDesignStatus
  customer: {
    clientId: string | null
    name: string | null
    email: string | null
    phone: string | null
    company: string | null
    rateGroupId: string | null
    rateGroupName: string | null
  }
  quoteTermsAddendum: QuoteTermsAddendum | null
  createdAt: string
  segmentCount: number
  isMultiSegment: boolean
  closedSegmentCount: number
  /** true once every tramo has a financial close — the Servicio's final receipt can be issued. */
  readyForFinalReceipt: boolean
  eligibleForNote: boolean
  noteBlockReason: string | null
  note: ServiceNoteView | null
  notes: ServiceNoteView[]
  billingAllocations: PassengerBillingAllocationView[]
  quote: ServiceQuoteView | null
  /** Current client contract terms used as the suggested quote percentages. */
  quoteContractTerms: QuoteContractTermsView | null
  quoteContractTermsIssue: string | null
  quotePricing: QuotePricingBreakdownView | null
  quoteHasUnpublishedChanges: boolean
  manifestLocked: boolean
  manifestComplete: boolean
  passengerManifest: ItineraryPassengerView[]
  passengerTotals: PassengerServiceTotalView[]
  mergedInto: { id: string; folio: string } | null
  activeMerge: { id: string; kind: 'segment' | 'service'; createdAt: string; canReverse: boolean } | null
  nextPendingSegment: { id: string; folio: string; scheduledAt: string; sequence: number } | null
  totals: {
    /** null when any tramo is missing a budgetAmount — never guessed. */
    budgetTotal: string | null
    waitingCostTotal: string
    adjustmentTotal: string | null
    fareTotal: string
    tipTotal: string
    serviceTotal: string
    nightTotal: string
    vatTotal: string
    noteTotal: string
    /** Sum of finalAmount across closed tramos only. */
    finalAmountAccumulated: string
  }
  segments: ItinerarySegmentView[]
}

export const quoteDiscountSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('none'), value: z.literal(0), reason: z.literal('') }).strict(),
  z.object({
    type: z.literal('percentage'),
    value: z.number().finite().min(0).max(100).multipleOf(0.01),
    reason: z.string().trim().min(1, 'Capture el motivo del descuento').max(1000),
  }).strict(),
  z.object({
    type: z.literal('fixed'),
    value: z.number().finite().min(0).max(9999999999.99).multipleOf(0.01),
    reason: z.string().trim().min(1, 'Capture el motivo del descuento').max(1000),
  }).strict(),
])
export type QuoteDiscount = z.infer<typeof quoteDiscountSchema>

export const updateQuotePricingSchema = z.object({
  // Optional only for transitional compatibility with already-open tabs. When
  // omitted, the server uses the client's current contract as the default.
  servicePercent: z.union([z.literal(0), z.literal(10)]).optional(),
  tolls: z.number().min(0).max(999999999.99),
  floorFee: z.number().min(0).max(999999999.99),
  pets: z.number().min(0).max(999999999.99),
  additionalPurchases: z.number().min(0).max(999999999.99),
  // Transitional only: older browser tabs still submit this value. The API
  // ignores it and links Waiting Time from each tramo's financial close.
  waitingTime: z.number().min(0).max(999999999.99).optional(),
  vatPercent: z.union([z.literal(8), z.literal(16)]).optional(),
  // Older tabs omit this field; preserve the saved discount in that case.
  discount: quoteDiscountSchema.optional(),
}).strict()
export type UpdateQuotePricingPayload = z.infer<typeof updateQuotePricingSchema>

export interface QuoteContractTermsView {
  contractType: ClientContractType
  vatRate: VatRate
  servicePercent: string
  vatPercent: string
  source: 'client_contract_live' | 'system_default'
}

/** Server-calculated quotation structure. Amounts are strings so decimal money
 * never crosses the API boundary as imprecise floating-point data. */
export interface QuotePricingBreakdownView {
  calculationVersion?: 'ordinary-quote.v2'
  serviceBaseAmount?: string
  nightBaseAmount?: string
  nightPercent?: string
  nightAmount?: string
  foraneoSegments?: Array<{ reservationId: string; folio: string; pricing: ForaneoPricingView }>
  tariffOnlyCost?: string
  distanceTotal?: string
  foraneoConceptsTotal?: string
  baseTariffCost: string
  servicePercent: string
  serviceAmount: string
  serviceSubtotal: string
  tolls: string
  floorFee: string
  pets: string
  additionalPurchases: string
  /** Base tariff plus additional costs, before service and Waiting Time. */
  additionalCostsSubtotal: string
  waitingTime: string
  preDiscountSubtotal: string
  discount: { type: QuoteDiscount['type']; value: string; reason: string; amount: string }
  preTaxSubtotal: string
  vatPercent: string
  vatAmount: string
  invoiceTotal: string
  updatedAt: string
  updatedByName: string
}

export const ITINERARY_DESIGN_STATUSES = ['in_design', 'quote_sent', 'quote_approved', 'confirmed'] as const
export type ItineraryDesignStatus = (typeof ITINERARY_DESIGN_STATUSES)[number]

export const SERVICE_NOTE_STATUSES = ['issued', 'cancelled'] as const
export type ServiceNoteStatus = (typeof SERVICE_NOTE_STATUSES)[number]

export const SERVICE_QUOTE_STATUSES = ['published', 'accepted', 'cancelled'] as const
export type ServiceQuoteStatus = (typeof SERVICE_QUOTE_STATUSES)[number]
export const QUOTE_DELIVERY_CHANNELS = ['email', 'portal'] as const
export type QuoteDeliveryChannel = (typeof QUOTE_DELIVERY_CHANNELS)[number]
export const QUOTE_DELIVERY_STATUSES = ['queued', 'sent', 'failed'] as const
export type QuoteDeliveryStatus = (typeof QUOTE_DELIVERY_STATUSES)[number]

export interface QuoteDeliveryView {
  id: string
  channel: QuoteDeliveryChannel
  status: QuoteDeliveryStatus
  recipient: string | null
  error: string | null
  sentAt: string | null
  sentByName: string | null
  createdAt: string
  acceptanceLinkExpiresAt: string | null
  acceptanceLinkUsedAt: string | null
  acceptanceLinkRevokedAt: string | null
}

export interface ServiceQuoteLineView {
  id: string
  reservationId: string | null
  sequence: number
  reservationFolio: string
  scheduledAt: string
  passengerName: string
  pickup: string
  dropoff: string
  category: TripCategory | null
  passengers: number
  vehicleClass: RateVehicleClass | null
  vehiclePlate: string | null
  terminalStatus: ReservationStatus
  budgetAmount: string
  paymentMethod: DirectPaymentMethod | null
}

export interface ServiceQuoteView {
  foraneoSegments?: Array<{ reservationId: string; folio: string; pricing: ForaneoPricingView }>
  id: string
  folio: string
  version: number
  status: ServiceQuoteStatus
  itineraryId: string
  itineraryFolio: string
  clientId: string | null
  clientName: string
  currency: string
  budgetTotal: string
  publishedAt: string
  validUntil: string
  publishedByName: string
  acceptedAt: string | null
  acceptedByName: string | null
  acceptanceSource: string | null
  acceptanceChannel: string | null
  acceptanceNote: string | null
  acceptanceRecipient: string | null
  cancelledAt: string | null
  cancellationReason: string | null
  lines: ServiceQuoteLineView[]
  deliveries: QuoteDeliveryView[]
}

export const manualQuoteAcceptanceSchema = z.object({
  channel: z.enum(['email', 'phone', 'whatsapp', 'in_person', 'other']),
  note: z.string().trim().min(3).max(1000),
  acceptedAt: z.string().datetime(),
}).strict()
export type ManualQuoteAcceptancePayload = z.infer<typeof manualQuoteAcceptanceSchema>

export const publicQuoteAcceptanceSchema = z.object({
  consent: z.literal(true),
}).strict()
export type PublicQuoteAcceptancePayload = z.infer<typeof publicQuoteAcceptanceSchema>

export type PublicQuoteAcceptanceState = 'available' | 'accepted' | 'expired' | 'superseded' | 'revoked'

export interface PublicQuoteAcceptanceView {
  foraneoSegments?: Array<{ reservationId: string; folio: string; pricing: ForaneoPricingView }>
  state: PublicQuoteAcceptanceState
  folio: string
  version: number
  itineraryFolio: string
  customerName: string
  currency: string
  budgetTotal: string
  publishedAt: string
  validUntil: string
  acceptedAt: string | null
  lines: Array<{
    sequence: number
    scheduledAt: string
    passengerName: string
    pickup: string
    dropoff: string
    passengers: number
    budgetAmount: string
  }>
}

export interface ServiceNoteLineView {
  passengerChargeId?: string | null
  foraneoPricing?: ForaneoPricingView | null
  id: string
  reservationId: string
  serviceId: string | null
  sequence: number
  reservationFolio: string
  scheduledAt: string
  passengerName: string
  pickup: string
  dropoff: string
  driverName: string | null
  paymentType: PaymentType
  paymentMethod: PaymentMethod | null
  terminalStatus: ReservationStatus
  budgetAmount: string | null
  waitingCost: string | null
  fare: string
  adjustment: string | null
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
}

export interface ServiceNoteView {
  id: string
  folio: string
  version: number
  status: ServiceNoteStatus
  billingScope: BillingScope
  itineraryId: string
  itineraryFolio: string
  clientId: string | null
  clientName: string | null
  invoiceId: string | null
  currency: string
  budgetTotal: string | null
  waitingTotal: string
  adjustmentTotal: string | null
  fareTotal: string
  tipTotal: string
  baseTotal: string
  serviceTotal: string
  nightTotal: string
  taxBaseTotal: string
  vatTotal: string
  total: string
  issuedAt: string
  issuedByName: string
  cancelledAt: string | null
  cancellationReason: string | null
  lines: ServiceNoteLineView[]
  subjectKey?: string | null
  passengerId?: string | null
  itineraryPassengerId?: string | null
  passengerName?: string | null
  recipient?: BillingParty | null
}

export const BILLING_PARTY_TYPES = ['client', 'passenger'] as const
export type BillingPartyType = (typeof BILLING_PARTY_TYPES)[number]
export const BILLING_SCOPES = ['segment', 'passenger'] as const
export type BillingScope = (typeof BILLING_SCOPES)[number]
export interface BillingParty {
  type: BillingPartyType
  id: string
  name?: string
}

export interface PassengerBillingAllocationView {
  scheduledCollectionAt?: string | null
  id: string
  serviceId: string
  reservationId: string
  reservationFolio: string
  itineraryId: string
  itineraryFolio: string
  sequence: number
  scheduledAt: string
  pickup: string
  dropoff: string
  subjectKey: string
  itineraryPassengerId: string | null
  passengerId: string | null
  passengerName: string
  paymentType: PaymentType
  paidAt: string | null
  total: string
  notePending: string
  invoicePending: string
  hasIssuedNote: boolean
  hasActiveInvoice: boolean
  relatedInvoiceIds: string[]
}

export interface SegmentBillingView {
  scheduledCollectionAt?: string | null
  serviceId: string
  reservationId: string
  reservationFolio: string
  itineraryId: string
  itineraryFolio: string
  sequence: number
  scheduledAt: string
  pickup: string
  dropoff: string
  clientId: string | null
  paymentType: PaymentType
  paidAt: string | null
  passengerCount: number
  total: string
  notePending: string
  invoicePending: string
  noteEligible: boolean
  invoiceEligible: boolean
}

const billingPartySchema = z.object({
  type: z.enum(BILLING_PARTY_TYPES),
  id: z.string().uuid(),
}).strict()

export const updatePassengerAllocationSchema = z.object({
  allocations: z.array(z.object({
    allocationId: z.string().uuid(),
    total: z.number().min(0).max(999999.99),
  }).strict()).min(1).max(20),
  reason: z.string().min(3).max(500),
}).strict()
export type UpdatePassengerAllocationPayload = z.infer<typeof updatePassengerAllocationSchema>

export const issueServiceNoteSchema = z.object({
  billingScope: z.enum(BILLING_SCOPES).default('passenger'),
  allocationIds: z.array(z.string().uuid()).min(1).max(100).optional(),
  serviceIds: z.array(z.string().uuid()).min(1).max(100).optional(),
  recipient: billingPartySchema,
}).strict().superRefine((data, ctx) => {
  if (data.billingScope === 'passenger' && !data.allocationIds?.length) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Selecciona al menos un cargo de pasajero', path: ['allocationIds'] })
  }
  if (data.billingScope === 'segment' && !data.serviceIds?.length) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Selecciona al menos un tramo completo', path: ['serviceIds'] })
  }
  if (data.billingScope === 'segment' && data.recipient.type !== 'client') {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'El tramo completo debe emitirse a la empresa', path: ['recipient'] })
  }
  if (data.billingScope === 'segment' && data.allocationIds?.length) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'No mezcles tramos completos con cargos de pasajero', path: ['allocationIds'] })
  }
  if (data.billingScope === 'passenger' && data.serviceIds?.length) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'No mezcles cargos de pasajero con tramos completos', path: ['serviceIds'] })
  }
})
export type IssueServiceNotePayload = z.input<typeof issueServiceNoteSchema>

export const cancelServiceNoteSchema = z.object({
  reason: z.string().min(3).max(500),
}).strict()
export type CancelServiceNotePayload = z.infer<typeof cancelServiceNoteSchema>

export const sendServiceQuoteEmailSchema = z.object({
  recipient: z.string().email().optional(),
}).strict()
export type SendServiceQuoteEmailPayload = z.infer<typeof sendServiceQuoteEmailSchema>

export const cancelServiceQuoteSchema = z.object({
  reason: z.string().min(3).max(500),
}).strict()
export type CancelServiceQuotePayload = z.infer<typeof cancelServiceQuoteSchema>

export const settleTipSchema = z.object({
  serviceId: z.string().uuid(),
  settledAt: z.string().datetime(),
  notes: z.string().max(1000).optional(),
}).strict()
export type SettleTipPayload = z.infer<typeof settleTipSchema>

// ============================================================
// CLIENTS
// ============================================================

export const CLIENT_LOGO_MAX_LENGTH = 250_000
export const clientLogoSchema = z.string().max(CLIENT_LOGO_MAX_LENGTH)
  .regex(/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/, 'Seleccione un logotipo JPG, PNG o WebP válido.')
  .nullable()

export const createClientSchema = z.object({
  logo: clientLogoSchema.optional(),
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
  tipAllowed: z.boolean().default(true),
  vatRate: z.enum(VAT_RATES).default('standard_16'),
  contractType: z.enum(CLIENT_CONTRACT_TYPES).default('without_service'),
  rateGroupId: z.string().uuid(),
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
  'sedan', 'suv', 'van_s', 'van_m', 'van_l',
] as const
export type ActiveRateVehicleClass = (typeof RATE_VEHICLE_CLASSES)[number]
// Kept in the read model for historical reservations and older CORP rows.
// It is intentionally absent from RATE_VEHICLE_CLASSES, so it cannot be
// selected for new segments or added to newly-created tariff grids.
export type RateVehicleClass = ActiveRateVehicleClass | 'suv_blindada'

export const RATE_VEHICLE_CLASS_LABELS: Record<RateVehicleClass, string> = {
  sedan: 'Sedan (1 a 3 pax)',
  suv: 'SUV (3 a 6 pax)',
  suv_blindada: 'SUV Blindada (histórico)',
  van_s: 'Van(S) (1 a 11 pax)',
  van_m: 'Van(M) (14 pax)',
  van_l: 'Van(L) (14 & 20 pax)',
}

export const RATE_SERVICE_TYPES = [
  'local_cd_juarez', 'local_el_paso', 'cruce_regular', 'cruce_express',
  'waiting_hour', 'disposicion_8h', 'disposicion_12h', 'disposicion_waiting_hour',
] as const
export type RateServiceType = (typeof RATE_SERVICE_TYPES)[number]

// Single source of truth for mapping a vehicle/trip onto a tariff grid cell.
// Used server-side (dashboard-today live estimate) and client-side (itinerary
// builder subtotal estimate) so both stay in sync with the same business rule.
export function resolveVehicleClass(capacity: number | null | undefined): RateVehicleClass | null {
  if (!capacity) return null
  if (capacity <= 3) return 'sedan'
  if (capacity <= 6) return 'suv'
  if (capacity <= 11) return 'van_s'
  if (capacity <= 14) return 'van_m'
  return 'van_l'
}

export function resolveServiceType(
  category: string | null | undefined,
  dispositionHours?: number | null,
): RateServiceType | null {
  switch (category) {
    case 'local': return 'local_cd_juarez'
    case 'local_el_paso': return 'local_el_paso'
    case 'cruce': return 'cruce_regular'
    case 'cruce_express': return 'cruce_express'
    case 'disposicion':
      if (dispositionHours === 8) return 'disposicion_8h'
      if (dispositionHours === 12) return 'disposicion_12h'
      return null // sin duración elegida, no hay celda que resolver
    default: return null // patrimonial/especial_multidia — no lookup en la grilla estándar
  }
}

// Waiting Time is an add-on charged on top of the base fare, not a service type
// of its own — the rate differs depending on whether the wait happened during a
// disposición block or a regular trip.
export function resolveWaitingServiceType(category: string | null | undefined): RateServiceType {
  return category === 'disposicion' ? 'disposicion_waiting_hour' : 'waiting_hour'
}

export const updateTariffRateSchema = z.object({
  amount: z.number().min(0),
}).strict()
export type UpdateTariffRatePayload = z.infer<typeof updateTariffRateSchema>

export const setTariffRateSchema = z.object({
  vehicleClass: z.enum(RATE_VEHICLE_CLASSES),
  serviceType: z.enum(RATE_SERVICE_TYPES),
  currency: z.enum(['MXN', 'USD']),
  amount: z.number().min(0).max(9999999999.99),
}).strict()
export type SetTariffRatePayload = z.infer<typeof setTariffRateSchema>

const createCorporateRateSchema = z.object({
  vehicleClass: z.enum(RATE_VEHICLE_CLASSES),
  serviceType: z.enum(RATE_SERVICE_TYPES),
  currency: z.enum(['MXN', 'USD']).default('MXN'),
  amount: z.number().min(0).max(9999999999.99),
}).strict()

export const createCorporateRateGroupSchema = z.object({
  name: z.string().trim().min(1).max(100),
  notes: z.string().trim().max(1000).optional(),
  rates: z.array(createCorporateRateSchema).min(1).max(RATE_VEHICLE_CLASSES.length * RATE_SERVICE_TYPES.length * 2),
}).strict().superRefine((data, ctx) => {
  const seen = new Set<string>()
  data.rates.forEach((rate, index) => {
    const key = `${rate.currency}:${rate.vehicleClass}:${rate.serviceType}`
    if (seen.has(key)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Cada celda del tarifario debe ser única',
        path: ['rates', index],
      })
    }
    seen.add(key)
  })
})
export type CreateCorporateRateGroupPayload = z.infer<typeof createCorporateRateGroupSchema>

export const quoteTermsTemplateSchema = z.object({
  inclusions: z.array(z.string().trim().min(1).max(300)).min(1).max(20),
  exclusions: z.array(z.string().trim().min(1).max(300)).max(20),
  additionalCharges: z.string().trim().min(1).max(2000).nullable().optional(),
  cancellationPolicy: z.string().trim().min(1).max(2000).nullable().optional(),
  taxDisclosure: z.string().trim().min(1).max(1000).nullable().optional(),
}).strict()
export type QuoteTermsTemplatePayload = z.infer<typeof quoteTermsTemplateSchema>

export interface QuoteTermsTemplateView extends QuoteTermsTemplatePayload {
  id: string
  version: number
  active: boolean
  createdAt: string
  createdByName: string
}

export interface StandardTariffPreviewCell {
  vehicleClass: RateVehicleClass
  serviceType: RateServiceType
  currency: 'MXN'
  sourceCount: number
  currentAmount: string | null
  calculatedAmount: string
}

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

export const PASSENGER_DOCUMENT_TYPES = ['ine', 'passport', 'drivers_license', 'visa', 'other'] as const
export type PassengerDocumentType = (typeof PASSENGER_DOCUMENT_TYPES)[number]

export const createCostCenterSchema = z.object({
  code: z.string().trim().min(1).max(30).transform(value => value.toUpperCase()),
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(300).optional(),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default('#17324D'),
}).strict()
export type CreateCostCenterPayload = z.infer<typeof createCostCenterSchema>

export const updateCostCenterSchema = createCostCenterSchema.partial().extend({
  active: z.boolean().optional(),
})
export type UpdateCostCenterPayload = z.infer<typeof updateCostCenterSchema>

export const createPassengerSchema = z.object({
  name: z.string().min(2).max(100),
  phone: z.string().min(7).max(20).optional(),
  email: z.string().email().optional(),
  clientId: z.string().uuid().optional(),
  frequent: z.boolean().default(false),
  active: z.boolean().default(true),
  position: z.string().max(100).optional(),
  department: z.string().max(100).optional(),
  documentType: z.enum(PASSENGER_DOCUMENT_TYPES).optional(),
  documentNumber: z.string().max(50).optional(),
  nationality: z.string().max(60).optional(),
  costCenter: z.string().max(50).optional(),
  costCenterId: z.string().uuid().nullable().optional(),
  emergencyContactName: z.string().max(100).optional(),
  emergencyContactPhone: z.string().max(20).optional(),
  notes: z.string().max(2000).optional(),
}).strict()
export type CreatePassengerPayload = z.infer<typeof createPassengerSchema>

export const updatePassengerSchema = createPassengerSchema.partial()
export type UpdatePassengerPayload = z.infer<typeof updatePassengerSchema>

export const passengerFiltersSchema = z.object({
  frequent: z.enum(['true', 'false']).transform(v => v === 'true').optional(),
  active: z.enum(['true', 'false']).transform(v => v === 'true').optional(),
  clientId: z.string().uuid().optional(),
  costCenterId: z.string().uuid().optional(),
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

// Identity belongs to Talento. Completing a file only accepts operational data.
export const completeDriverSchema = createDriverSchema.omit({ name: true, email: true })
export type CompleteDriverPayload = z.infer<typeof completeDriverSchema>

export interface PendingDriverAccount {
  id: string
  name: string
  email: string
  profilePhoto: string | null
  active: boolean
}

export const updateDriverSchema = createDriverSchema.partial()
export type UpdateDriverPayload = z.infer<typeof updateDriverSchema>

export const driverFiltersSchema = z.object({
  search: z.string().trim().max(100).optional(),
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
  publicName: z.string().trim().min(1).max(100).nullable().optional(),
  publicSize: z.enum(['compact', 'full_size']).nullable().optional(),
  luggageCapacity: z.number().int().min(0).max(50).nullable().optional(),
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
  currentOdometerKm: z.number().int().nonnegative().optional(),
}).strict()
export type CreateVehiclePayload = z.infer<typeof createVehicleSchema>

export const updateVehicleSchema = createVehicleSchema.partial()
export type UpdateVehiclePayload = z.infer<typeof updateVehicleSchema>

export const createVehiclePhotoSchema = z.object({
  dataUrl: z.string()
    .min(100)
    .max(1_300_000)
    .regex(/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/),
  originalName: z.string().min(1).max(255).optional(),
}).strict()
export type CreateVehiclePhotoPayload = z.infer<typeof createVehiclePhotoSchema>

export const reorderVehiclePhotosSchema = z.object({
  photoIds: z.array(z.string().uuid()).min(1).max(6),
}).strict()
export type ReorderVehiclePhotosPayload = z.infer<typeof reorderVehiclePhotosSchema>

export const vehicleFiltersSchema = z.object({
  search: z.string().trim().max(100).optional(),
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

export const FUEL_LOG_STATUSES = ['complete', 'needs_review'] as const
export type FuelLogStatus = (typeof FUEL_LOG_STATUSES)[number]

export const createFleetPerformanceEntrySchema = z.object({
  driverId: z.string().uuid(),
  occurredAt: z.string().datetime(),
  fuelLevelEighths: z.number().int().min(0).max(8),
  requestedAmount: z.number().nonnegative().optional(),
  loadedAmount: z.number().positive(),
  litersLoaded: z.number().positive(),
  previousOdometerKm: z.number().int().nonnegative(),
  currentOdometerKm: z.number().int().nonnegative(),
  serviceIds: z.array(z.string().uuid()).max(50).default([])
    .refine(ids => new Set(ids).size === ids.length, 'Los servicios no deben repetirse'),
  justification: z.string().trim().max(2000).optional(),
  idempotencyKey: z.string().uuid(),
}).strict().refine(data => data.currentOdometerKm >= data.previousOdometerKm, {
  message: 'El odómetro actual no puede ser menor que el anterior',
  path: ['currentOdometerKm'],
})
export type CreateFleetPerformanceEntryPayload = z.infer<typeof createFleetPerformanceEntrySchema>

export const fleetPerformanceFiltersSchema = z.object({
  from: z.string().datetime(),
  to: z.string().datetime(),
  status: z.enum(FUEL_LOG_STATUSES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
}).strict().refine(data => new Date(data.from) <= new Date(data.to), {
  message: 'La fecha inicial debe ser anterior a la fecha final',
  path: ['from'],
})
export type FleetPerformanceFilters = z.infer<typeof fleetPerformanceFiltersSchema>

export const fleetPerformanceContextSchema = z.object({
  occurredAt: z.string().datetime(),
}).strict()

// ============================================================
// ACCOUNTING (contabilidad gerencial general — ingresos y egresos que no
// pasan por Service/Invoice/VehicleExpense: nómina, renta, honorarios,
// comisión de chofer, ingresos no operativos, etc.)
// ============================================================

export const ACCOUNTING_ENTRY_TYPES = ['income', 'expense'] as const
export type AccountingEntryType = (typeof ACCOUNTING_ENTRY_TYPES)[number]

export const ACCOUNTING_ENTRY_TYPE_LABELS: Record<AccountingEntryType, string> = {
  income: 'Ingreso',
  expense: 'Egreso',
}

export const ACCOUNTING_INCOME_CATEGORIES = [
  'non_operational_income',
  'financial_income',
] as const

export const ACCOUNTING_EXPENSE_CATEGORIES = [
  'payroll',
  'driver_commission',
  'insurance',
  'taxes_and_fees',
  'rent_and_utilities',
  'professional_fees',
  'bank_fees',
  'software_and_subscriptions',
  'marketing',
  'other',
] as const

export const ACCOUNTING_ENTRY_CATEGORIES = [
  ...ACCOUNTING_INCOME_CATEGORIES,
  ...ACCOUNTING_EXPENSE_CATEGORIES,
] as const
export type AccountingEntryCategory = (typeof ACCOUNTING_ENTRY_CATEGORIES)[number]

export const ACCOUNTING_CATEGORIES_BY_TYPE: Record<AccountingEntryType, readonly AccountingEntryCategory[]> = {
  income: ACCOUNTING_INCOME_CATEGORIES,
  expense: ACCOUNTING_EXPENSE_CATEGORIES,
}

export const ACCOUNTING_ENTRY_CATEGORY_LABELS: Record<AccountingEntryCategory, string> = {
  non_operational_income: 'Ingreso no operativo (renta de unidad, publicidad, venta de activo)',
  financial_income: 'Ingreso financiero (intereses, bonificación de proveedor)',
  payroll: 'Nómina (administrativa / sueldo base chofer)',
  driver_commission: 'Comisión de chofer',
  insurance: 'Seguros',
  taxes_and_fees: 'Tenencia, permisos e impuestos',
  rent_and_utilities: 'Renta y servicios (oficina/patio)',
  professional_fees: 'Honorarios profesionales',
  bank_fees: 'Comisiones bancarias',
  software_and_subscriptions: 'Software y suscripciones (GPS, telemetría)',
  marketing: 'Publicidad y mercadotecnia',
  other: 'Otro',
}

export const createAccountingEntrySchema = z.object({
  type: z.enum(ACCOUNTING_ENTRY_TYPES),
  category: z.enum(ACCOUNTING_ENTRY_CATEGORIES),
  amount: z.number().positive(),
  currency: z.string().length(3).optional(),
  description: z.string().min(3).max(500),
  occurredAt: z.string().datetime(),
  paymentMethod: z.enum(PAYMENT_METHODS).optional(),
  receiptUrl: z.string().url().optional(),
  vehicleId: z.string().uuid().optional(),
  driverId: z.string().uuid().optional(),
}).strict().refine(
  data => (ACCOUNTING_CATEGORIES_BY_TYPE[data.type] as readonly string[]).includes(data.category),
  { message: 'La categoría no corresponde al tipo de movimiento', path: ['category'] },
)
export type CreateAccountingEntryPayload = z.infer<typeof createAccountingEntrySchema>

export const updateAccountingEntrySchema = z.object({
  type: z.enum(ACCOUNTING_ENTRY_TYPES).optional(),
  category: z.enum(ACCOUNTING_ENTRY_CATEGORIES).optional(),
  amount: z.number().positive().optional(),
  currency: z.string().length(3).optional(),
  description: z.string().min(3).max(500).optional(),
  occurredAt: z.string().datetime().optional(),
  paymentMethod: z.enum(PAYMENT_METHODS).optional(),
  receiptUrl: z.string().url().optional(),
  vehicleId: z.string().uuid().optional(),
  driverId: z.string().uuid().optional(),
}).strict()
export type UpdateAccountingEntryPayload = z.infer<typeof updateAccountingEntrySchema>

export const accountingEntryFiltersSchema = z.object({
  type: z.enum(ACCOUNTING_ENTRY_TYPES).optional(),
  category: z.enum(ACCOUNTING_ENTRY_CATEGORIES).optional(),
  vehicleId: z.string().uuid().optional(),
  driverId: z.string().uuid().optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
}).strict()
export type AccountingEntryFilters = z.infer<typeof accountingEntryFiltersSchema>

export const accountingStatementFiltersSchema = z.object({
  from: z.string().datetime(),
  to: z.string().datetime(),
}).strict()
export type AccountingStatementFilters = z.infer<typeof accountingStatementFiltersSchema>

export const accountingBalanceSheetFiltersSchema = z.object({
  asOf: z.string().datetime().optional(),
}).strict()
export type AccountingBalanceSheetFilters = z.infer<typeof accountingBalanceSheetFiltersSchema>

// ============================================================
// REPORTS
// ============================================================

export const reportFiltersSchema = z.object({
  dateBasis: z.enum(['scheduled', 'completed']).optional(),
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

export const EXPORT_FORMATS = ['pdf', 'xlsx'] as const
export type ExportFormat = (typeof EXPORT_FORMATS)[number]

export const EXPORT_REPORT_KEYS = [
  'trips',
  'revenue',
  'operational_notes',
  'drivers',
  'passengers',
  'clients',
  'client_statements',
  'vehicles',
  'vehicle_profitability',
  'fuel',
  'vehicle_expenses',
  'patrimonial',
  'invoices',
  'payments',
  'accounting_entries',
  'income_statement',
  'balance_sheet',
  'cash_flow',
  'rate_catalog',
  'audit_logs',
] as const
export type ExportReportKey = (typeof EXPORT_REPORT_KEYS)[number]

export const exportQuerySchema = reportFiltersSchema.omit({ category: true }).extend({
  format: z.enum(EXPORT_FORMATS),
  asOf: z.string().datetime().optional(),
  category: z.string().max(50).optional(),
}).strict()
export type ExportQuery = z.infer<typeof exportQuerySchema>

export interface ExportCatalogItem {
  key: ExportReportKey
  title: string
  description: string
  group: 'operation' | 'people' | 'fleet' | 'finance' | 'configuration' | 'governance'
  adminOnly: boolean
  filters: Array<'from' | 'to' | 'asOf' | 'clientId' | 'driverId' | 'vehicleId' | 'category' | 'status'>
}

export interface BackupFileDto {
  filename: string
  createdAt: string
  size: number
  checksum: string
  integrity: 'verified'
}

// ============================================================
// PATRIMONIAL
// ============================================================

export const PATRIMONIAL_TYPES = [
  'deep_cleaning',
  'cleaning',
  'full_wash',
  'mechanical_review',
  'eco_verification',
  'tires',
  'insurance_policy',
  'sentri_processing',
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

export const PATRIMONIAL_AVAILABILITY_MODES = ['scheduled_window', 'immediate_hold'] as const
export type PatrimonialAvailabilityMode = (typeof PATRIMONIAL_AVAILABILITY_MODES)[number]

const patrimonialLocationFields = {
  destination: z.string().trim().min(3).max(500),
  destinationLat: z.number().min(-90).max(90).nullable().optional(),
  destinationLng: z.number().min(-180).max(180).nullable().optional(),
  destinationCountryCode: z.enum(LOCATION_COUNTRY_CODES).nullable().optional(),
  destinationPlaceId: z.string().min(1).max(255).nullable().optional(),
  destinationVerificationToken: z.string().min(1).max(4000).nullable().optional(),
}

function validatePatrimonialWindow(
  data: {
    availabilityMode?: PatrimonialAvailabilityMode
    startedAt?: string
    estimatedEndAt?: string | null
    pickupDriverId?: string | null
  },
  ctx: z.RefinementCtx,
): void {
  if (data.startedAt && data.estimatedEndAt
    && new Date(data.estimatedEndAt).getTime() <= new Date(data.startedAt).getTime()) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['estimatedEndAt'],
      message: 'La salida debe ser posterior al ingreso',
    })
  }
  if (data.availabilityMode === 'scheduled_window' && !data.estimatedEndAt) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['estimatedEndAt'],
      message: 'La salida es requerida para una intervención programada',
    })
  }
  if (data.availabilityMode === 'scheduled_window' && !data.pickupDriverId) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['pickupDriverId'],
      message: 'Asigne el chofer que recogerá la unidad',
    })
  }
}

function validatePatrimonialChronology(
  data: { startedAt?: string; estimatedEndAt?: string | null },
  ctx: z.RefinementCtx,
): void {
  if (data.startedAt && data.estimatedEndAt
    && new Date(data.estimatedEndAt).getTime() <= new Date(data.startedAt).getTime()) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['estimatedEndAt'],
      message: 'La salida debe ser posterior al ingreso',
    })
  }
}

export const createPatrimonialRecordSchema = z.object({
  vehicleId: z.string().uuid(),
  type: z.enum(PATRIMONIAL_TYPES),
  status: z.enum([...ACTIVE_PATRIMONIAL_STATUSES, 'released']).default('scheduled'),
  priority: z.enum(PATRIMONIAL_PRIORITIES).default('medium'),
  availabilityMode: z.enum(PATRIMONIAL_AVAILABILITY_MODES),
  startedAt: z.string().datetime(),
  estimatedEndAt: z.string().datetime().optional(),
  completedAt: z.string().datetime().optional(),
  ...patrimonialLocationFields,
  dropoffDriverId: z.string().uuid().optional(),
  dropoffDurationMinutes: z.number().int().min(1).max(1440).default(75),
  pickupDriverId: z.string().uuid().nullable().optional(),
  pickupDurationMinutes: z.number().int().min(1).max(1440).default(75),
  provider: z.string().max(200).optional(),
  responsible: z.string().max(200).optional(),
  estimatedCost: z.number().min(0).optional(),
  finalCost: z.number().min(0).optional(),
  notes: z.string().max(3000).optional(),
}).strict().superRefine((data, ctx) => {
  if (data.status === 'released') {
    const now = Date.now()
    if (!data.completedAt) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['completedAt'], message: 'La salida real es requerida para una intervención realizada' })
    } else {
      if (new Date(data.completedAt).getTime() < new Date(data.startedAt).getTime()) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['completedAt'], message: 'La salida real no puede ser anterior al ingreso' })
      }
      if (new Date(data.completedAt).getTime() > now) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['completedAt'], message: 'La salida real no puede estar en el futuro' })
      }
    }
    if (new Date(data.startedAt).getTime() > now) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['startedAt'], message: 'El ingreso real no puede estar en el futuro' })
    }
    return
  }
  validatePatrimonialWindow(data, ctx)
  if (!data.dropoffDriverId) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['dropoffDriverId'], message: 'Asigne el chofer que llevará la unidad' })
  }
  if (data.completedAt !== undefined || data.finalCost !== undefined) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['status'], message: 'La salida real y el costo final requieren el estado Realizado' })
  }
})
export type CreatePatrimonialRecordPayload = z.infer<typeof createPatrimonialRecordSchema>

export const updatePatrimonialRecordSchema = z.object({
  type: z.enum(PATRIMONIAL_TYPES).optional(),
  status: z.enum(PATRIMONIAL_STATUSES).optional(),
  priority: z.enum(PATRIMONIAL_PRIORITIES).optional(),
  availabilityMode: z.enum(PATRIMONIAL_AVAILABILITY_MODES).optional(),
  startedAt: z.string().datetime().optional(),
  estimatedEndAt: z.string().datetime().nullable().optional(),
  destination: z.string().trim().min(3).max(500).optional(),
  destinationLat: z.number().min(-90).max(90).nullable().optional(),
  destinationLng: z.number().min(-180).max(180).nullable().optional(),
  destinationCountryCode: z.enum(LOCATION_COUNTRY_CODES).nullable().optional(),
  destinationPlaceId: z.string().min(1).max(255).nullable().optional(),
  destinationVerificationToken: z.string().min(1).max(4000).nullable().optional(),
  dropoffDriverId: z.string().uuid().nullable().optional(),
  dropoffDurationMinutes: z.number().int().min(1).max(1440).optional(),
  pickupDriverId: z.string().uuid().nullable().optional(),
  pickupDurationMinutes: z.number().int().min(1).max(1440).optional(),
  provider: z.string().max(200).nullable().optional(),
  responsible: z.string().max(200).nullable().optional(),
  estimatedCost: z.number().min(0).nullable().optional(),
  finalCost: z.number().min(0).nullable().optional(),
  notes: z.string().max(3000).nullable().optional(),
}).strict().superRefine(validatePatrimonialChronology)
export type UpdatePatrimonialRecordPayload = z.infer<typeof updatePatrimonialRecordSchema>

export const releasePatrimonialRecordSchema = z.object({
  finalCost: z.number().min(0).optional(),
  notes: z.string().max(3000).optional(),
  pickupDriverId: z.string().uuid().optional(),
  pickupDurationMinutes: z.number().int().min(1).max(1440).optional(),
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
  billingScope: z.enum(BILLING_SCOPES).optional(),
  clientId: z.string().uuid().optional(),
  serviceIds: z.array(z.string().uuid()).optional(),
  noteIds: z.array(z.string().uuid()).optional(),
  allocationIds: z.array(z.string().uuid()).max(200).optional(),
  recipient: billingPartySchema.optional(),
  responsible: billingPartySchema.optional(),
  documentType: z.enum(['invoice', 'credit_note']).default('invoice'),
  relatedInvoiceId: z.string().uuid().optional(),
  folio: z.string().max(50).optional(),
  uuid: z.string().max(100).optional(),
  issuedAt: z.string().datetime(),
  dueAt: z.string().datetime().optional(),
  dueDateReason: z.string().trim().min(5).max(500).optional(),
  pdfUrl: z.string().url().optional(),
  xmlUrl: z.string().url().optional(),
  notes: z.string().max(2000).optional(),
}).strict().superRefine((data, ctx) => {
  const granular = (data.allocationIds?.length ?? 0) > 0
  const segment = data.billingScope === 'segment' && (data.serviceIds?.length ?? 0) > 0
  const legacy = data.billingScope !== 'segment' && ((data.serviceIds?.length ?? 0) > 0 || (data.noteIds?.length ?? 0) > 0)
  if (!granular && !segment && !legacy) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Selecciona al menos un cargo', path: ['allocationIds'] })
  if (granular && (!data.recipient || !data.responsible)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Receptor y responsable son obligatorios', path: ['recipient'] })
  }
  if (segment && (!data.recipient || !data.responsible)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Receptor y responsable son obligatorios', path: ['recipient'] })
  }
  if (segment && (data.recipient?.type !== 'client' || data.responsible?.type !== 'client' || data.recipient.id !== data.responsible.id)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'El tramo completo debe facturarse a una sola empresa responsable', path: ['recipient'] })
  }
  if (segment && ((data.allocationIds?.length ?? 0) > 0 || (data.noteIds?.length ?? 0) > 0)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'No mezcles tramos completos con otros tipos de cargo', path: ['serviceIds'] })
  }
  if (granular && ((data.serviceIds?.length ?? 0) > 0 || (data.noteIds?.length ?? 0) > 0)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'No mezcles cargos por pasajero con registros históricos', path: ['allocationIds'] })
  }
  if (legacy && !data.clientId) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'clientId es obligatorio para registros históricos', path: ['clientId'] })
  if (data.documentType === 'invoice' && !data.dueAt) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'La fecha de vencimiento es obligatoria', path: ['dueAt'] })
  if (data.documentType === 'credit_note' && !data.relatedInvoiceId) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'La factura relacionada es obligatoria', path: ['relatedInvoiceId'] })
})
// Input keeps fields with defaults optional for callers that invoke the service
// directly (the HTTP route still returns the normalized parsed output).
export type CreateInvoicePayload = z.input<typeof createInvoiceSchema>

export const updateInvoiceSchema = z.object({
  dueDateReason: z.string().trim().min(5).max(500).optional(),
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

export const recordInvoicePaymentSchema = z.object({
  idempotencyKey: z.string().uuid(),
  amount: z.number().positive().max(999999999.99).multipleOf(0.01),
  method: z.enum(DIRECT_PAYMENT_METHODS),
  reference: z.string().trim().max(200).optional(),
  receivedAt: z.string().datetime(),
  notes: z.string().trim().max(1000).optional(),
  allocationReview: z.object({ previewHash: z.string().regex(/^[a-f0-9]{64}$/), allocations: invoicePaymentAllocationsSchema }).strict().optional(),
}).strict()
export type RecordInvoicePaymentPayload = z.infer<typeof recordInvoicePaymentSchema>

export const invoiceFiltersSchema = z.object({
  followUp: z.enum(['all', 'draft', 'overdue', 'pending', 'undated']).optional(),
  status: z.enum(INVOICE_STATUSES).optional(),
  clientId: z.string().uuid().optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  // Filter by due date range instead of issuedAt — used by the CxC due-date calendar.
  dueFrom: z.string().datetime().optional(),
  dueTo: z.string().datetime().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
}).strict()
export type InvoiceFilters = z.infer<typeof invoiceFiltersSchema>
export type InvoiceFollowUp = NonNullable<InvoiceFilters['followUp']>
export interface InvoiceFollowUpSummary {
  counts: Record<Exclude<InvoiceFollowUp, 'all'>, number>
  balances: Array<{ currency: string; outstanding: string }>
}

// Date range for the CxC due-date calendar's scheduled-collections query
// (Service.scheduledCollectionAt) — same range-query pattern as invoiceFiltersSchema's
// dueFrom/dueTo, kept separate since it targets a different model.
export const collectionsRangeSchema = z.object({
  from: z.string().datetime(),
  to: z.string().datetime(),
}).strict()
export type CollectionsRangeFilters = z.infer<typeof collectionsRangeSchema>

const businessDateQueryValueSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => {
  const [year, month, day] = value.split('-').map(Number)
  const parsed = new Date(Date.UTC(year!, month! - 1, day!))
  return parsed.getUTCFullYear() === year
    && parsed.getUTCMonth() + 1 === month
    && parsed.getUTCDate() === day
}, { message: 'La fecha debe ser una fecha válida en formato YYYY-MM-DD' })

export const dashboardDayQuerySchema = z.object({
  date: businessDateQueryValueSchema.optional(),
}).strict()
export type DashboardDayQuery = z.infer<typeof dashboardDayQuerySchema>

export const dashboardCalendarRangeSchema = z.object({
  from: businessDateQueryValueSchema,
  to: businessDateQueryValueSchema,
}).strict().superRefine((range, ctx) => {
  const from = new Date(`${range.from}T00:00:00.000Z`)
  const to = new Date(`${range.to}T00:00:00.000Z`)
  const days = Math.round((to.getTime() - from.getTime()) / 86_400_000)
  if (days < 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['to'],
      message: 'La fecha final debe ser igual o posterior a la inicial',
    })
  } else if (days > 62) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['to'],
      message: 'El calendario admite periodos de hasta 63 días',
    })
  }
})
export type DashboardCalendarRange = z.infer<typeof dashboardCalendarRangeSchema>

export const DASHBOARD_CALENDAR_EVENT_KINDS = [
  'reservation',
  'invoice_due',
  'cxc_collection',
  'patrimonial',
] as const
export type DashboardCalendarEventKind = (typeof DASHBOARD_CALENDAR_EVENT_KINDS)[number]

export interface DashboardCalendarEvent {
  id: string
  entityId: string
  kind: DashboardCalendarEventKind
  title: string
  detail: string | null
  startAt: string
  endAt: string | null
  allDay: boolean
  amount: string | null
  currency?: string | null
  status: string
  href: string
}

export interface DashboardCalendarView {
  range: DashboardCalendarRange
  generatedAt: string
  events: DashboardCalendarEvent[]
  counts: Record<DashboardCalendarEventKind, number>
}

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
    profilePhoto: profilePhotoSchema.optional(),
    phone: z.string().nullable().optional(),
  }).nullable(),
  vehicle: z.object({
    brand: z.string(),
    model: z.string(),
    plate: z.string(),
    color: z.string().nullable(),
    capacity: z.number().int(),
    photoUrl: z.string().nullable().optional(),
  }).nullable(),
})
export type PassengerTrip = z.infer<typeof passengerTripSchema>

export const changeRequestSchema = z.object({
  message: z.string().min(10).max(500),
  newPickup: z.string().max(300).optional(),
  newDropoff: z.string().max(300).optional(),
})
export type ChangeRequestPayload = z.infer<typeof changeRequestSchema>

// ============================================================
// OPS NOTIFICATIONS
// ============================================================

export const NOTIFICATION_TYPES = [
  'credit_limit_exceeded',
  'passenger_change_request',
  'client_service_request',
  'service_quote_accepted',
  'reservation_email_failed',
  'public_reservation_request',
  'reservation_request_email_failed',
  'segment_completed',
  'service_completed',
] as const
export type NotificationType = (typeof NOTIFICATION_TYPES)[number]
export const NOTIFICATION_STATUSES = ['pending', 'in_progress', 'resolved'] as const
export type NotificationStatus = (typeof NOTIFICATION_STATUSES)[number]
export const CHANGE_REQUEST_RESOLUTIONS = ['applied', 'not_possible'] as const
export type ChangeRequestResolution = (typeof CHANGE_REQUEST_RESOLUTIONS)[number]

export const notificationFiltersSchema = z.object({
  status: z.enum(NOTIFICATION_STATUSES).optional(),
  type: z.enum(NOTIFICATION_TYPES).optional(),
  reservationId: z.string().uuid().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
}).strict()
export type NotificationFilters = z.infer<typeof notificationFiltersSchema>

export const resolveNotificationSchema = z.object({
  note: z.string().trim().min(3).max(1000),
  outcome: z.enum(CHANGE_REQUEST_RESOLUTIONS).optional(),
}).strict()
export type ResolveNotificationPayload = z.infer<typeof resolveNotificationSchema>

export interface OpsNotification {
  id: string
  type: NotificationType
  status: NotificationStatus
  severity: 'info' | 'warning' | 'urgent'
  title: string
  message: string
  data: Record<string, unknown> | null
  reservation: { id: string; folio: string } | null
  reservationRequest: {
    id: string
    folio: string
    status: ReservationRequestStatus
    passengerName: string
    passengerPhone: string
    passengerEmail: string
    pickup: string
    dropoff: string
    scheduledAt: string
    passengers: number
    luggage: number
    flightNumber: string | null
    company: string | null
    notes: string | null
    locale: ReservationRequestLocale
    receivedAt: string
  } | null
  client: { id: string; name: string; commercialName: string | null } | null
  changeRequest: {
    id: string
    message: string
    newPickup: string | null
    newDropoff: string | null
    status: 'pending' | ChangeRequestResolution
  } | null
  claimedAt: string | null
  claimedBy: { id: string; name: string } | null
  resolvedAt: string | null
  resolvedBy: { id: string; name: string } | null
  resolutionCode: string | null
  resolutionNote: string | null
  createdAt: string
  updatedAt: string
}

export const RESERVATION_EMAIL_DELIVERY_STATUSES = [
  'queued',
  'processing',
  'sent',
  'failed',
] as const
export type ReservationEmailDeliveryStatus = (typeof RESERVATION_EMAIL_DELIVERY_STATUSES)[number]

export const reservationEmailDeliveryParamsSchema = z.object({
  id: z.string().uuid(),
}).strict()

export interface ReservationEmailDeliveryView {
  id: string
  reservationId: string
  recipient: string
  status: ReservationEmailDeliveryStatus
  attempts: number
  nextAttemptAt: string
  lockedAt: string | null
  lastError: string | null
  sentAt: string | null
  createdAt: string
  updatedAt: string
}

export const RESERVATION_REQUEST_EMAIL_PURPOSES = [
  'ops_notification',
  'passenger_acknowledgement',
  'rejection_notification',
] as const
export type ReservationRequestEmailPurpose = (typeof RESERVATION_REQUEST_EMAIL_PURPOSES)[number]

export const reservationRequestEmailDeliveryParamsSchema = z.object({
  id: z.string().uuid(),
  purpose: z.enum(RESERVATION_REQUEST_EMAIL_PURPOSES),
}).strict()

export interface ReservationRequestEmailDeliveryView {
  id: string
  reservationRequestId: string
  purpose: ReservationRequestEmailPurpose
  recipient: string
  status: ReservationEmailDeliveryStatus
  attempts: number
  nextAttemptAt: string
  lockedAt: string | null
  lastError: string | null
  sentAt: string | null
  createdAt: string
  updatedAt: string
}

// ============================================================
// GLOBAL SEARCH
// ============================================================

export const globalSearchSchema = z.object({
  q: z.string().min(1).max(100),
}).strict()
export type GlobalSearchQuery = z.infer<typeof globalSearchSchema>

export const GLOBAL_SEARCH_RESULT_TYPES = [
  'request', 'reservation', 'client', 'passenger', 'driver', 'vehicle',
] as const
export type GlobalSearchResultType = (typeof GLOBAL_SEARCH_RESULT_TYPES)[number]

export interface GlobalSearchResult {
  type: GlobalSearchResultType
  id: string
  title: string
  subtitle: string | null
  route: string
}
export * from './operations-gantt'

export * from './consolidations'

export * from './service-schedules'

// Commercial intake: quantities may be quoted before the passenger manifest exists.
export const quotationSegmentSchema = z.object({
  key: z.string().uuid(),
  pickup: z.string().trim().min(3).max(500),
  dropoff: z.string().trim().min(3).max(500),
  scheduledAt: z.string().datetime(),
  passengers: z.number().int().min(1).max(100),
  vehicleClass: z.enum(RATE_VEHICLE_CLASSES),
  amount: z.number().finite().min(0).max(99999999.99).multipleOf(0.01),
}).strict()
export const quotationDraftSchema = z.object({
  clientId: z.string().uuid().nullable(),
  customerName: z.string().trim().min(2).max(200),
  customerCompany: z.string().trim().max(200),
  customerEmail: z.union([z.string().trim().email().max(254), z.literal('')]),
  customerPhone: z.string().trim().max(40),
  channel: z.enum(['whatsapp', 'phone', 'email', 'in_person', 'web']),
  paymentType: z.enum(PAYMENT_TYPES),
  paymentMethod: z.enum(['cash', 'card_zettle', 'transfer', 'check']),
  validUntil: z.string().datetime(),
  segments: z.array(quotationSegmentSchema).min(1).max(30),
  servicePercent: z.union([z.literal(0), z.literal(10)]),
  vatPercent: z.union([z.literal(8), z.literal(16)]),
  tolls: z.number().finite().min(0).max(99999999.99).multipleOf(0.01),
  floorFee: z.number().finite().min(0).max(99999999.99).multipleOf(0.01),
  pets: z.number().finite().min(0).max(99999999.99).multipleOf(0.01),
  additionalPurchases: z.number().finite().min(0).max(99999999.99).multipleOf(0.01),
  discount: quoteDiscountSchema,
  inclusions: z.string().trim().max(3000),
  exclusions: z.string().trim().max(3000),
  paymentConditions: z.string().trim().max(2000),
  serviceDesign: createReservationsBulkSchema.optional(),
  sourceRequestId: z.string().uuid().optional(),
  cancellationPolicy: z.string().trim().max(3000).optional(),
  additionalCharges: z.string().trim().max(3000).optional(),
}).strict().superRefine((data, ctx) => {
  if (new Set(data.segments.map(s => s.key)).size !== data.segments.length) ctx.addIssue({ code: 'custom', path: ['segments'], message: 'Los tramos deben ser únicos' })
  if (data.paymentType === 'cxc' && !data.clientId) ctx.addIssue({ code: 'custom', path: ['clientId'], message: 'Seleccione un cliente registrado para crédito' })
  if (data.serviceDesign) {
    const rows = data.serviceDesign.reservations
    if (rows.length !== data.segments.length || rows.some((row, index) => {
      const segment = data.segments[index]
      return !segment || row.pickup !== segment.pickup || row.dropoff !== segment.dropoff
        || row.scheduledAt !== segment.scheduledAt || row.passengerKeys.length !== segment.passengers
        || (row.clientId ?? null) !== data.clientId || row.paymentType !== data.paymentType
    })) ctx.addIssue({ code: 'custom', path: ['serviceDesign'], message: 'El diseño y los tramos de la cotización deben coincidir' })
  }
})
export type QuotationDraft = z.infer<typeof quotationDraftSchema>
export const saveQuotationSchema = z.object({ id: z.string().uuid(), revision: z.number().int().min(0), draft: quotationDraftSchema }).strict()
export type SaveQuotationPayload = z.infer<typeof saveQuotationSchema>
export const quotationIdSchema = z.object({ id: z.string().uuid() })
export const rejectQuotationSchema = z.object({ revision: z.number().int().min(1), reason: z.string().trim().min(3).max(1000) }).strict()
export const QUOTATION_STATES = ['draft', 'published', 'sent', 'accepted', 'expired', 'rejected'] as const
export type QuotationState = (typeof QUOTATION_STATES)[number]
export const quotationFiltersSchema = z.object({
  state: z.enum(QUOTATION_STATES).optional(), search: z.string().trim().max(200).optional(),
  page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(25),
})
export interface QuotationSummary {
  id: string; folio: string; revision: number; state: QuotationState;
  customerName: string; customerCompany: string | null; clientName: string | null;
  scheduledAt: string | null; route: string; segmentCount: number; total: string;
  validUntil: string | null; updatedAt: string; reservationId: string | null;
}
export interface QuotationDetail extends QuotationSummary {
  draft: QuotationDraft; rejectionReason: string | null;
  pricing: QuotePricingBreakdownView;
  quote: ServiceQuoteView | null;
  history: Array<{ id: string; folio: string; version: number; status: ServiceQuoteStatus; publishedAt: string }>;
}
export * from './service-invoice'
export * from './service-credit-date'
export * from './service-credit-terms'

export const publicAnalyticsSchema = z.object({
  event: z.enum(['contact_phone', 'contact_email', 'request_start', 'request_success']),
  locale: z.enum(RESERVATION_REQUEST_LOCALES),
}).strict()
