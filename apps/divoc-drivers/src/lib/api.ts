const BASE = '/api'

function getToken(): string | null {
  return localStorage.getItem('divoc_driver_token')
}

function setToken(token: string): void {
  localStorage.setItem('divoc_driver_token', token)
}

function clearToken(): void {
  localStorage.removeItem('divoc_driver_token')
}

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

  if (res.status === 401) {
    // Attempt silent refresh
    const refreshed = await tryRefresh()
    if (refreshed) {
      const retryRes = await fetch(`${BASE}${path}`, {
        ...options,
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${refreshed}`,
          ...options.headers,
        },
      })
      if (!retryRes.ok) throw new Error(`HTTP ${retryRes.status}`)
      return retryRes.json() as Promise<T>
    }
    clearToken()
    throw new Error('UNAUTHORIZED')
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({})) as { error?: string }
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
  } catch {
    return null
  }
}

export const api = {
  setToken,
  clearToken,
  getToken,

  async login(email: string, password: string) {
    const data = await request<{ accessToken: string; user: { id: string; name: string; email: string; role: string } }>(
      '/auth/login',
      { method: 'POST', body: JSON.stringify({ email, password }) },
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

  async getMyTrips() {
    return request<{ trips: import('../types').Trip[] }>('/driver/me/trips')
  },

  async getMyTrip(id: string) {
    return request<{ trip: import('../types').Trip }>(`/driver/me/trips/${id}`)
  },

  async updateTripStatus(
    id: string,
    status: import('../types').OperationalStatus,
    location?: { lat: number; lng: number },
  ) {
    return request<{ trip: import('../types').Trip }>(`/driver/me/trips/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, location }),
    })
  },

  async updateTripStop(id: string, stopId: string, status: 'arrived' | 'completed') {
    return request<{ trip: import('../types').Trip }>(`/driver/me/trips/${id}/stops/${stopId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    })
  },

  async recordPassengerContact(id: string, location?: { lat: number; lng: number }) {
    return request<{ event: { id: string; createdAt: string } }>(`/driver/me/trips/${id}/contact`, {
      method: 'POST',
      body: JSON.stringify({ location }),
    })
  },

  async confirmTrip(id: string) {
    return request<{ trip: import('../types').Trip }>(`/driver/me/trips/${id}/confirm`, {
      method: 'POST',
      body: '{}',
    })
  },

  async collectPayment(id: string, data: { tip: number; paymentMethod: string; notes?: string }) {
    return request<{ trip: import('../types').Trip }>(`/driver/me/trips/${id}/collect-payment`, {
      method: 'POST',
      body: JSON.stringify(data),
    })
  },

  async getMyProfile() {
    return request<{ profile: import('../types').DriverProfile }>('/driver/me/profile')
  },

  async updateMyLocation(lat: number, lng: number) {
    await request<void>('/driver/me/location', {
      method: 'PATCH',
      body: JSON.stringify({ lat, lng }),
    })
  },
}

/**
 * Best-effort geolocation for waiting-time/first-contact events. Resolves to
 * undefined (never rejects) when permission is denied or unavailable — the
 * client's notes ask for location "when possible", not as a hard requirement.
 */
export function getCurrentLocation(): Promise<{ lat: number; lng: number } | undefined> {
  return new Promise(resolve => {
    if (!navigator.geolocation) return resolve(undefined)
    navigator.geolocation.getCurrentPosition(
      pos => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => resolve(undefined),
      { timeout: 5_000, maximumAge: 30_000 },
    )
  })
}

const LOCATION_UPDATE_INTERVAL_MS = 15_000

/**
 * Streams the driver's position to the ops map while a trip is actively
 * underway. `watchPosition` can fire far more often than we want to hit the
 * API, so updates are throttled client-side. Best-effort: a denied/unavailable
 * permission just means no live marker, same posture as `getCurrentLocation`.
 * Returns a cleanup function to stop watching (call on trip end / unmount).
 */
export function watchMyLocation(): () => void {
  if (!navigator.geolocation) return () => {}

  let lastSentAt = 0
  const watchId = navigator.geolocation.watchPosition(
    pos => {
      const now = Date.now()
      if (now - lastSentAt < LOCATION_UPDATE_INTERVAL_MS) return
      lastSentAt = now
      api.updateMyLocation(pos.coords.latitude, pos.coords.longitude).catch(() => {})
    },
    () => {},
    { enableHighAccuracy: false, maximumAge: 10_000 },
  )

  return () => navigator.geolocation.clearWatch(watchId)
}
