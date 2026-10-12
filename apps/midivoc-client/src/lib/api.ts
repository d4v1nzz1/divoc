const BASE = '/api'
export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message) }
}
import { announceAuthTokenChanged, clearServerQueryCache, completeServerMutation, fetchServerQuery } from '@divoc/realtime-client'

function getToken() { return localStorage.getItem('divoc_client_token') }
function setToken(t: string) {
  localStorage.setItem('divoc_client_token', t)
  announceAuthTokenChanged()
}
function clearToken() {
  localStorage.removeItem('divoc_client_token')
  clearServerQueryCache()
}

async function performRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken()
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  })

  const isLoginRequest = path === '/auth/login'

  if (res.status === 401 && !isLoginRequest) {
    const refreshed = await tryRefresh()
    if (refreshed) {
      const retry = await fetch(`${BASE}${path}`, {
        ...options,
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${refreshed}`, ...options.headers },
      })
      if (!retry.ok) throw new Error('UNAUTHORIZED')
      return retry.json() as Promise<T>
    }
    clearToken()
    throw new Error('UNAUTHORIZED')
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({})) as { error?: string }
    if (res.status === 401) {
      clearToken()
      throw new Error('Credenciales inválidas')
    }
    if (res.status === 429) {
      throw new Error('Demasiados intentos. Espere un minuto e intente de nuevo.')
    }
    throw new ApiError(res.status, body.error ?? `HTTP ${res.status}`)
  }
  return res.json() as Promise<T>
}

function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase()
  return method === 'GET'
    ? fetchServerQuery(path, () => performRequest<T>(path, options))
    : completeServerMutation(path, performRequest<T>(path, options))
}

async function tryRefresh(): Promise<string | null> {
  try {
    const res = await fetch(`${BASE}/auth/refresh`, { method: 'POST', credentials: 'include' })
    if (!res.ok) return null
    const data = await res.json() as { accessToken: string }
    setToken(data.accessToken)
    return data.accessToken
  } catch { return null }
}

async function download(path: string, filename: string) {
  const token = getToken()
  const res = await fetch(`${BASE}${path}`, {
    credentials: 'include',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
  if (!res.ok) throw new Error('No se pudo descargar el documento')
  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}

async function publicQuoteRequest<T>(path: string, secret: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'x-quote-acceptance-secret': secret,
      ...options.headers,
    },
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({})) as { error?: string }
    if (res.status === 429) throw new Error('Demasiados intentos. Espere un minuto e intente de nuevo.')
    throw new Error(body.error ?? 'No fue posible consultar la cotización')
  }
  return res.json() as Promise<T>
}

async function downloadPublicQuote(path: string, secret: string, filename: string) {
  const res = await fetch(`${BASE}${path}`, { headers: { 'x-quote-acceptance-secret': secret } })
  if (!res.ok) {
    const body = await res.json().catch(() => ({})) as { error?: string }
    throw new Error(body.error ?? 'No se pudo descargar la cotización')
  }
  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}

export const api = {
  setToken, clearToken, getToken,

  async getPublicQuoteAcceptance(selector: string, secret: string) {
    return publicQuoteRequest<{ quote: import('@divoc/shared-types').PublicQuoteAcceptanceView }>(
      `/public/service-quotes/acceptance/${encodeURIComponent(selector)}`,
      secret,
    )
  },

  async acceptPublicQuote(selector: string, secret: string) {
    return publicQuoteRequest<{ quote: import('@divoc/shared-types').PublicQuoteAcceptanceView }>(
      `/public/service-quotes/acceptance/${encodeURIComponent(selector)}/accept`,
      secret,
      { method: 'POST', body: JSON.stringify({ consent: true }) },
    )
  },

  async downloadPublicQuote(selector: string, secret: string, folio: string) {
    return downloadPublicQuote(
      `/public/service-quotes/acceptance/${encodeURIComponent(selector)}/pdf`,
      secret,
      `cotizacion-${folio}.pdf`,
    )
  },

  async login(email: string, password: string) {
    const data = await request<{ accessToken: string; user: { id: string; name: string; email: string; role: string } }>(
      '/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) },
    )
    setToken(data.accessToken)
    return data
  },

  async logout() {
    await request('/auth/logout', { method: 'POST' }).catch(() => {})
    clearToken()
  },

  async me() {
    return request<{ user: { id: string; name: string; email: string; role: string } }>('/auth/me')
  },

  async getMyReservations(page = 1, limit = 20, active = false) {
    return request<{ reservations: import('../types').ReservationSummary[]; total: number; page: number; limit: number }>(
      `/client/me/reservations?page=${page}&limit=${limit}${active ? '&active=true' : ''}`,
    )
  },

  async getMyItineraries(page = 1, limit = 20, filters: { search?: string; view?: string } = {}) {
    return request<{
      itineraries: import('../types').ClientItinerarySummary[]
      total: number
      page: number
      limit: number
    }>(`/client/me/itineraries?${new URLSearchParams({ page: String(page), limit: String(limit), ...(filters.search ? { search: filters.search } : {}), ...(filters.view ? { view: filters.view } : {}) })}`)
  },

  async getMyServiceRequests() {
    return request<{ requests: import('../types').ClientServiceRequest[] }>('/client/me/service-requests')
  },

  async getClientTutorial() {
    return performRequest<{ progress: import('../types').ClientTutorialProgress }>('/client/me/tutorial')
  },
  async claimClientTutorial() {
    return request<{ claimed: boolean; progress: import('../types').ClientTutorialProgress }>('/client/me/tutorial/claim', { method: 'POST', body: JSON.stringify({}) })
  },
  async updateClientTutorial(data: { action: 'start' | 'resume' | 'advance' | 'complete' | 'skip'; step: number; revision: number }) {
    return request<{ progress: import('../types').ClientTutorialProgress }>('/client/me/tutorial', { method: 'PATCH', body: JSON.stringify(data) })
  },

  async getMyServiceRequest(id: string, bySubmission = false) {
    return request<{ request: import('../types').ClientServiceRequestDetail }>(`/client/me/service-requests/${bySubmission ? 'submissions/' : ''}${id}`)
  },

  async getMyRepeatTemplate(id: string) {
    return request<{ template: import('../types').ClientRepeatTemplate }>(`/client/me/itineraries/${id}/repeat-template`)
  },

  async getMyItinerary(id: string) {
    return request<{ itinerary: import('../types').ClientItineraryDetail }>(`/client/me/itineraries/${id}`)
  },

  async downloadMyServiceNote(id: string, folio: string) {
    return download(`/client/me/service-notes/${id}/pdf`, `nota-${folio}.pdf`)
  },

  async acceptMyServiceQuote(id: string) {
    return request<{ quote: import('../types').ClientItineraryDetail['quote'] }>(`/client/me/service-quotes/${id}/accept`, {
      method: 'POST',
      body: '{}',
    })
  },

  async downloadMyServiceQuote(id: string, folio: string) {
    return download(`/client/me/service-quotes/${id}/pdf`, `cotizacion-${folio}.pdf`)
  },

  async getMyReservation(id: string) {
    return request<{ reservation: import('../types').ReservationSummary }>(`/client/me/reservations/${id}`)
  },

  async getMyStatement() {
    return request<{
      client: import('../types').ClientProfile
      summary: import('../types').StatementSummary
      invoices: import('../types').Invoice[]
      unbilledNotes: import('../types').UnbilledNote[]
      paymentRequests: import('../types').ClientPaymentRequest[]
    }>('/client/me/statement')
  },

  async downloadInvoiceDocument(id: string, kind: 'pdf' | 'xml', filename: string) {
    return download(`/client/me/invoices/${id}/documents/${kind}`, filename)
  },
  async getMyInvoice(id: string) {
    return request<{ invoice: import('../types').InvoiceDetail }>(`/client/me/invoices/${id}`)
  },

  async getMyProfile() {
    return request<{ profile: import('../types').ClientProfile }>('/client/me/profile')
  },

  async createBooking(data: {
    passengerId?: string
    passengerName: string
    passengerPhone?: string
    passengerEmail?: string
    pickup: string
    pickupLat?: number | null
    pickupLng?: number | null
    dropoff: string
    dropoffLat?: number | null
    dropoffLng?: number | null
    scheduledAt: string
    passengers: number
    luggage?: number
    notes?: string
  }) {
    return request<{ request: { id: string; folio: string; status: string } }>(
      '/client/me/booking', { method: 'POST', body: JSON.stringify(data) },
    )
  },

  async createServiceRequest(data: {
    submissionId?: string
    passengers: {
      key: string
      passengerId?: string
      name: string
      phone?: string
      email?: string
    }[]
    reservations: {
      passengerKeys: string[]
      pickup: string
      pickupLat?: number | null
      pickupLng?: number | null
      pickupCountryCode?: 'MX' | 'US' | null
      pickupPlaceId?: string | null
      pickupVerificationToken?: string | null
      dropoff: string
      dropoffLat?: number | null
      dropoffLng?: number | null
      dropoffCountryCode?: 'MX' | 'US' | null
      dropoffPlaceId?: string | null
      dropoffVerificationToken?: string | null
      scheduledAt: string
      passengers: number
      luggage?: number
      notes?: string
      category?: string
      requestedVehicleClass?: 'sedan' | 'suv' | 'suv_blindada' | 'van_s' | 'van_m' | 'van_l'
      dispositionHours?: 8 | 12 | null
      waitingHours?: number | null
    }[]
  }) {
    return request<{ request: { id: string; folio: string; status: string; receivedAt: string } }>(
      '/client/me/service-requests', { method: 'POST', body: JSON.stringify(data) },
    )
  },

  async getMyPassengers(params: Record<string, string | number> = {}) {
    const qs = new URLSearchParams(params as Record<string, string>).toString()
    return request<import('../types').Paginated<import('../types').PassengerSummary>>(
      `/client/me/passengers${qs ? `?${qs}` : ''}`,
    )
  },

  async getMyCostCenters() {
    return request<{ costCenters: import('../types').CostCenterSummary[] }>('/client/me/cost-centers')
  },

  async createMyCostCenter(data: { code: string; name: string; description?: string; color: string }) {
    return request<{ costCenter: import('../types').CostCenterSummary }>(
      '/client/me/cost-centers', { method: 'POST', body: JSON.stringify(data) },
    )
  },

  async updateMyCostCenter(id: string, data: Partial<{ code: string; name: string; description: string; color: string; active: boolean }>) {
    return request<{ costCenter: import('../types').CostCenterSummary }>(
      `/client/me/cost-centers/${id}`, { method: 'PATCH', body: JSON.stringify(data) },
    )
  },

  async getMyPassenger(id: string) {
    return request<{ passenger: import('../types').PassengerDetail }>(`/client/me/passengers/${id}`)
  },

  async createMyPassenger(data: Partial<import('../types').PassengerDetail> & { name: string }) {
    return request<{ passenger: import('../types').PassengerDetail }>(
      '/client/me/passengers', { method: 'POST', body: JSON.stringify(data) },
    )
  },

  async updateMyPassenger(id: string, data: Partial<import('../types').PassengerDetail>) {
    return request<{ passenger: import('../types').PassengerDetail }>(
      `/client/me/passengers/${id}`, { method: 'PATCH', body: JSON.stringify(data) },
    )
  },
}
