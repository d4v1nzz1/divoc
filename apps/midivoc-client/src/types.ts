export interface AuthUser {
  id: string
  name: string
  email: string
  role: 'client'
}

export interface ReservationSummary {
  id: string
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
  id: string
  folio: string | null
  amount: string
  amountPaid: string
  issuedAt: string
  dueAt: string
  status: string
  pdfUrl: string | null
  daysOverdue: number
}

export interface StatementSummary {
  totalInvoiced: number
  totalPaid: number
  balance: number
  overdueBalance: number
  reservationCount: number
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
