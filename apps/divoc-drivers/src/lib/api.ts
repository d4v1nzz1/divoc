const BASE = '/api'
import { announceAuthTokenChanged, clearServerQueryCache, completeServerMutation, fetchServerQuery } from '@divoc/realtime-client'

/**
 * Carries the HTTP status so callers can tell "this trip is gone / not yours"
 * (404/403 — navigate away) apart from "the network failed" (status 0 — stay
 * put and offer a retry). Without it every failure looked identical.
 */
export class ApiError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

/** A failure that is worth retrying in place: no response, or a server fault. */
export function isRetryableError(error: unknown): boolean {
  if (error instanceof ApiError) return error.status === 0 || error.status >= 500
  return true
}

function getToken(): string | null {
  return localStorage.getItem('divoc_driver_token')
}

function setToken(token: string): void {
  localStorage.setItem('divoc_driver_token', token)
  announceAuthTokenChanged()
}

function clearToken(): void {
  localStorage.removeItem('divoc_driver_token')
  clearServerQueryCache()
}

async function performRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken()
  let res: Response
  try {
    res = await fetch(`${BASE}${path}`, {
      ...options,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
    })
  } catch {
    // No response at all (offline, DNS, TLS, aborted): status 0.
    throw new ApiError('NETWORK', 0)
  }

  if (res.status === 401) {
    // Attempt silent refresh
    const refreshed = await tryRefresh()
    if (refreshed) {
      let retryRes: Response
      try {
        retryRes = await fetch(`${BASE}${path}`, {
          ...options,
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${refreshed}`,
            ...options.headers,
          },
        })
      } catch {
        throw new ApiError('NETWORK', 0)
      }
      if (!retryRes.ok) throw new ApiError(`HTTP ${retryRes.status}`, retryRes.status)
      return retryRes.json() as Promise<T>
    }
    clearToken()
    throw new ApiError('UNAUTHORIZED', 401)
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({})) as { error?: string }
    throw new ApiError(body.error ?? `HTTP ${res.status}`, res.status)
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

  async getEarlyCollectionPreview(id: string) {
    return request<{ trip: import('../types').Trip }>(`/driver/me/trips/${id}/early-collection`)
  },

  async updateTripStatus(
    id: string,
    status: import('../types').OperationalStatus,
    location?: { lat: number; lng: number },
    reason?: string,
  ) {
    return request<{ trip: import('../types').Trip }>(`/driver/me/trips/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, location, reason }),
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

  async collectPayment(id: string, data: import('@divoc/shared-types').DriverCollectPaymentPayload) {
    return request<{ trip: import('../types').Trip }>(`/driver/me/trips/${id}/collect-payment`, {
      method: 'POST',
      body: JSON.stringify(data),
    })
  },

  async getMyProfile() {
    return request<{ profile: import('../types').DriverProfile | null; onboardingStatus: 'pending' | 'complete' }>('/driver/me/profile')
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
  const options: PositionOptions = { enableHighAccuracy: false, maximumAge: 10_000 }
  const sendPosition = (pos: GeolocationPosition) => {
    const now = Date.now()
    if (now - lastSentAt < LOCATION_UPDATE_INTERVAL_MS) return
    lastSentAt = now
    api.updateMyLocation(pos.coords.latitude, pos.coords.longitude).catch(() => {})
  }
  const ignoreError = () => {}

  // `watchPosition` is allowed to stay silent while the device is stationary.
  // Send immediately and keep a heartbeat so Ops/Passenger do not discard an
  // otherwise valid location as stale after five minutes without movement.
  navigator.geolocation.getCurrentPosition(sendPosition, ignoreError, options)
  const watchId = navigator.geolocation.watchPosition(sendPosition, ignoreError, options)
  const heartbeatId = window.setInterval(() => {
    navigator.geolocation.getCurrentPosition(sendPosition, ignoreError, options)
  }, LOCATION_UPDATE_INTERVAL_MS)

  return () => {
    navigator.geolocation.clearWatch(watchId)
    window.clearInterval(heartbeatId)
  }
}
