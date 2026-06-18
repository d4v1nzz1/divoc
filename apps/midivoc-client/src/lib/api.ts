const BASE = '/api'

function getToken() { return localStorage.getItem('divoc_client_token') }
function setToken(t: string) { localStorage.setItem('divoc_client_token', t) }
function clearToken() { localStorage.removeItem('divoc_client_token') }

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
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
      throw new Error('Demasiados intentos. Espera un minuto e intenta de nuevo.')
    }
    throw new Error(body.error ?? `HTTP ${res.status}`)
  }
  return res.json() as Promise<T>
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

export const api = {
  setToken, clearToken, getToken,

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

  async getMyReservations(page = 1, limit = 20) {
    return request<{ reservations: import('../types').ReservationSummary[]; total: number; page: number; limit: number }>(
      `/client/me/reservations?page=${page}&limit=${limit}`,
    )
  },

  async getMyReservation(id: string) {
    return request<{ reservation: import('../types').ReservationSummary }>(`/client/me/reservations/${id}`)
  },

  async getMyStatement() {
    return request<{
      client: import('../types').ClientProfile
      summary: import('../types').StatementSummary
      invoices: import('../types').Invoice[]
    }>('/client/me/statement')
  },

  async getMyProfile() {
    return request<{ profile: import('../types').ClientProfile }>('/client/me/profile')
  },

  async createBooking(data: {
    passengerName: string
    passengerPhone?: string
    passengerEmail?: string
    pickup: string
    dropoff: string
    scheduledAt: string
    passengers: number
    luggage?: number
    notes?: string
  }) {
    return request<{ reservation: { id: string; folio: string; status: string } }>(
      '/client/me/booking', { method: 'POST', body: JSON.stringify(data) },
    )
  },
}
