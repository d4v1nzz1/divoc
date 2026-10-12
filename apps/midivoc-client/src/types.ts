export interface AuthUser {
  id: string
  name: string
  email: string
  role: 'client'
}

export interface ClientTutorialProgress {
  version: number
  status: 'pending' | 'presented' | 'in_progress' | 'completed' | 'skipped'
  step: number
  revision: number
  presentedAt: string | null
  completedAt: string | null
}

export interface ReservationSummary {
  id: string
  itineraryId: string
  folio: string
  passengerName: string
  pickup: string
  dropoff: string
  scheduledAt: string
  passengers: number
  status: string
  channel: string
  service: { fare: string; total: string; paymentMethod: string | null } | null
  driver: { id: string; name: string; phone: string | null } | null
  vehicle: { id: string; plate: string; brand: string; model: string; year: number } | null
}

export interface Invoice {
  currency: string
  id: string
  documentType?: 'invoice' | 'credit_note'
  purpose: 'standard' | 'advance' | 'final' | 'payment_receipt'
  folio: string | null
  amount: string
  amountPaid: string
  issuedAt: string
  dueAt: string | null
  status: string
  pdfUrl: string | null
  daysOverdue: number
}

export interface InvoiceDetail extends Invoice {
  documents: Array<{ kind: 'pdf' | 'xml'; filename: string; size: number }>
  uuid: string | null
  currency: string
  xmlUrl: string | null
  notes: string | null
  balance: string
  isOverdue: boolean
  recipientName?: string | null
  subjectPassengerName?: string | null
  lines: Array<{
    id: string
    reservationFolio: string
    itineraryFolio: string
    scheduledAt: string
    passengerName: string
    pickup: string
    dropoff: string
    fare: string
    tip: string
    serviceAmount: string
    nightAmount: string
    vatAmount: string
    total: string
  }>
  services: {
    id: string
    fare: string
    tip: string
    serviceAmount: string
    nightAmount: string
    vatAmount: string
    total: string
    reservation: { id: string; folio: string; passengerName: string; scheduledAt: string }
  }[]
  serviceNotes: {
    id: string
    folio: string
    total: string
    itinerary: { folio: string }
  }[]
  payments: {
    id: string
    amount: string
    method: string
    reference: string | null
    receivedAt: string
    notes: string | null
  }[]
  paymentApplications: {
    id: string
    amount: string
    payment: {
      method: string
      reference: string | null
      receivedAt: string
      paymentRequest: { folio: string } | null
    }
  }[]
}

export interface ClientPaymentRequest {
  currency: string
  id: string
  folio: string
  percentage: number
  requiredAmount: string
  paidAmount: number
  balance: number
  dueAt: string
  fiscalTreatment: 'partial_payment' | 'tax_advance'
  status: 'pending' | 'partially_paid' | 'paid'
  reservation: { id: string; folio: string; passengerName: string; scheduledAt: string }
  payments: Array<{ id: string; amount: string; method: string; reference: string | null; receivedAt: string }>
  fiscalDocuments: Array<{ id: string; purpose: 'advance' | 'payment_receipt'; folio: string | null; uuid: string | null; pdfUrl: string | null; xmlUrl: string | null }>
}

export interface StatementSummary {
  byCurrency?: Array<{ currency: string; totalInvoiced: number; totalPaid: number; balance: number; overdueBalance: number; unbilledNotesTotal: number }>
  totalInvoiced: number
  totalPaid: number
  balance: number
  overdueBalance: number
  reservationCount: number
  unbilledNotesTotal: number
}

export interface UnbilledNote {
  currency: string
  id: string
  folio: string
  total: string
  issuedAt: string
  itinerary: { folio: string }
}

export interface ClientItinerarySummary {
  id: string
  folio: string
  createdAt: string
  segmentCount: number
  scheduledFrom: string
  scheduledTo: string
  reservations: {
    id: string
    folio: string
    itinerarySequence: number
    passengerName: string
    pickup: string
    dropoff: string
    scheduledAt: string
    status: string
    operationalStatus: string | null
    passengers: number
    service: { total: string } | null
  }[]
  note: { id: string; folio: string; version: number; total: string; issuedAt: string; invoiceId: string | null } | null
  notes: Array<{ id: string; folio: string; version: number; total: string; issuedAt: string; invoiceId: string | null }>
  quote: {
    id: string
    folio: string
    version: number
    status: string
    budgetTotal: string
    currency: string
    publishedAt: string
    validUntil: string
    acceptedAt: string | null
  } | null
}

export interface ClientServiceNoteDetail {
  id: string
  folio: string
  version: number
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
  invoiceId: string | null
  subjectPassengerName?: string | null
  passengerName?: string | null
  recipientName?: string | null
  lines: {
    id: string
    sequence: number
    reservationFolio: string
    scheduledAt: string
    passengerName: string
    pickup: string
    dropoff: string
    driverName: string | null
    paymentType: string
    paymentMethod: string | null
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
    vatRate: 'reduced_8' | 'standard_16'
    vatAmount: string
    total: string
    terminalStatus: string
  }[]
}

export interface ClientServiceRequest {
  id: string
  folio: string
  status: 'received' | 'in_review' | 'in_design' | 'quote_sent' | 'quote_approved'
  receivedAt: string
  itineraryId: string | null
  segments: Array<{ id: string; sequence: number; pickup: string; dropoff: string; scheduledAt: string }>
}

export interface ClientServiceRequestDetail extends Omit<ClientServiceRequest, 'status' | 'segments'> {
  status: ClientServiceRequest['status'] | 'converted' | 'rejected' | 'cancelled'
  updatedAt: string
  rejectionReason: string | null
  cancellationReason: string | null
  requestPassengers: Array<{ id: string; key: string; name: string }>
  segments: Array<{ id: string; sequence: number; pickup: string; dropoff: string; scheduledAt: string; passengers: number; luggage: number; notes: string | null; assignments: Array<{ requestPassengerId: string }> }>
  resultReservations: Array<{ id: string; folio: string; status: string; confirmedAt: string | null }>
}

export interface ClientRepeatTemplate {
  sourceId: string
  passengers: Array<{ key: string; name: string; passengerId?: string }>
  segments: Array<{ id: string; pickup: string; dropoff: string; scheduledAt: string; passengerKeys: string[]; luggage: number; category: import('@divoc/shared-types').TripCategory | null; vehicleClass: import('@divoc/shared-types').RateVehicleClass | null; dispositionHours: number | null; waitingHours: number | null; originalPassengerCount: number }>
}

export interface ClientItineraryDetail extends Omit<ClientItinerarySummary, 'scheduledFrom' | 'scheduledTo' | 'segmentCount'> {
  sourceRequestId?: string | null
  reservations: {
    id: string
    folio: string
    itinerarySequence: number
    passengerName: string
    passengerPhone: string | null
    pickup: string
    dropoff: string
    scheduledAt: string
    status: string
    operationalStatus: string | null
    passengers: number
    luggage: number
    driver: { name: string; phone: string | null } | null
    vehicle: { plate: string; brand: string; model: string } | null
    service: {
      fare: string; tip: string; serviceAmount: string; nightAmount: string;
      vatRate: 'reduced_8' | 'standard_16'; vatAmount: string;
      total: string; paymentMethod: string | null; paidAt: string | null
    } | null
  }[]
  note: ClientServiceNoteDetail | null
  notes: ClientServiceNoteDetail[]
  quote: {
    id: string
    folio: string
    version: number
    status: string
    itineraryId: string
    itineraryFolio: string
    clientId: string
    clientName: string
    currency: string
    budgetTotal: string
    publishedAt: string
    validUntil: string
    publishedByName: string
    acceptedAt: string | null
    acceptedByName: string | null
    cancelledAt: string | null
    cancellationReason: string | null
    lines: {
      id: string
      reservationId: string | null
      sequence: number
      reservationFolio: string
      scheduledAt: string
      passengerName: string
      pickup: string
      dropoff: string
      category: string | null
      passengers: number
      vehicleClass: string | null
      vehiclePlate: string | null
      terminalStatus: string
      budgetAmount: string
    }[]
    deliveries: unknown[]
    terms?: { paymentTerms: string | null; inclusions: string[]; exclusions: string[]; additionalCharges: string | null; cancellationPolicy: string | null }
  } | null
}

export type PassengerDocumentType = 'ine' | 'passport' | 'drivers_license' | 'visa' | 'other'

export interface CostCenterSummary {
  id: string
  code: string
  name: string
  description: string | null
  color: string
  active: boolean
  createdAt: string
  updatedAt: string
  _count: { passengers: number }
}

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
  costCenterId: string | null
  costCenterRecord: Pick<CostCenterSummary, 'id' | 'code' | 'name' | 'color' | 'active'> | null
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

export interface Paginated<T> {
  data: T[]
  meta: { page: number; limit: number; total: number; totalPages: number }
}

export interface ClientProfile {
  id: string
  name: string
  commercialName: string | null
  rfc: string
  address: string | null
  phone: string | null
  email: string | null
  contactName: string | null
  contactRole: string | null
  creditDays: number
  creditLimit: string | null
  paymentTerms: string | null
  userEmail: string
  userName: string
}
