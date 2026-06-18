import type {
  AuthUser, KPIData, Paginated,
  ReservationSummary, ReservationDetail,
  ReservationEvent, OperationalStatus,
  VehicleSummary, VehicleDetail,
  DriverSummary, DriverDetail, DriverAvailability,
  ClientSummary, ClientDetail, ClientStatement,
  AuditLog, PatrimonialRecord,
} from '@/types'

class ApiError extends Error {
  constructor(public status: number, message: string) { super(message) }
}

async function req<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem('divoc_token')
  const res = await fetch(`/api${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers ?? {}),
    },
    credentials: 'include',
  })

  // 401 = token expired/invalid, 403 = wrong role (stale token) — both require re-login
  if (res.status === 401 || res.status === 403) {
    localStorage.removeItem('divoc_token')
    localStorage.removeItem('divoc_user')
    window.location.href = '/login'
    throw new ApiError(res.status, 'No autorizado')
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({})) as { error?: string }
    throw new ApiError(res.status, body.error ?? 'Error en la solicitud')
  }

  if (res.status === 204) return undefined as T
  return res.json() as Promise<T>
}

function qs(params: Record<string, string | number | boolean>): string {
  const s = new URLSearchParams(
    Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])),
  ).toString()
  return s ? `?${s}` : ''
}

export const api = {
  auth: {
    login: (email: string, password: string) =>
      req<{ accessToken: string; user: AuthUser }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      }),
    refresh: () =>
      req<{ accessToken: string }>('/auth/refresh', { method: 'POST', body: '{}' }),
    me: () => req<{ user: AuthUser }>('/auth/me'),
    logout: () => req<void>('/auth/logout', { method: 'POST', body: '{}' }),
  },

  dashboard: {
    kpis: () => req<KPIData>('/dashboard/kpis'),
  },

  reservations: {
    list: (params: Record<string, string | number> = {}) =>
      req<Paginated<ReservationSummary>>(`/reservations${qs(params)}`),
    get: (id: string) =>
      req<{ reservation: ReservationDetail }>(`/reservations/${id}`),
    events: (id: string) =>
      req<{ events: ReservationEvent[] }>(`/reservations/${id}/events`),
    create: (data: unknown) =>
      req<{ reservation: ReservationDetail }>('/reservations', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (id: string, data: unknown) =>
      req<{ reservation: ReservationDetail }>(`/reservations/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    confirm: (id: string) =>
      req<{ reservation: ReservationDetail }>(`/reservations/${id}/confirm`, { method: 'POST', body: '{}' }),
    assign: (id: string, driverId: string, vehicleId: string) =>
      req<{ reservation: ReservationDetail }>(`/reservations/${id}/assign`, {
        method: 'POST',
        body: JSON.stringify({ driverId, vehicleId }),
      }),
    start: (id: string) =>
      req<{ reservation: ReservationDetail }>(`/reservations/${id}/start`, { method: 'POST', body: '{}' }),
    operationalStatus: (id: string, status: OperationalStatus, reason?: string) =>
      req<{ reservation: ReservationDetail }>(`/reservations/${id}/operational-status`, {
        method: 'PATCH',
        body: JSON.stringify({ status, reason }),
      }),
    complete: (id: string, data: unknown) =>
      req<{ reservation: ReservationDetail }>(`/reservations/${id}/complete`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    noShow: (id: string) =>
      req<{ reservation: ReservationDetail }>(`/reservations/${id}/no_show`, { method: 'POST', body: '{}' }),
    cancel: (id: string, reason: string) =>
      req<{ reservation: ReservationDetail }>(`/reservations/${id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }),
  },

  vehicles: {
    list: (params: Record<string, string | number> = {}) =>
      req<Paginated<VehicleSummary>>(`/vehicles${qs(params)}`),
    get: (id: string) =>
      req<{ vehicle: VehicleDetail }>(`/vehicles/${id}`),
    create: (data: unknown) =>
      req<{ vehicle: VehicleDetail }>('/vehicles', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (id: string, data: unknown) =>
      req<{ vehicle: VehicleDetail }>(`/vehicles/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
  },

  patrimonial: {
    list: (params: Record<string, string | number | boolean> = {}) =>
      req<Paginated<PatrimonialRecord>>(`/patrimonial-records${qs(params)}`),
    create: (data: unknown) =>
      req<{ record: PatrimonialRecord }>('/patrimonial-records', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (id: string, data: unknown) =>
      req<{ record: PatrimonialRecord }>(`/patrimonial-records/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    release: (id: string, data: unknown = {}) =>
      req<{ record: PatrimonialRecord }>(`/patrimonial-records/${id}/release`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
  },

  drivers: {
    list: (params: Record<string, string | number> = {}) =>
      req<Paginated<DriverSummary>>(`/drivers${qs(params)}`),
    get: (id: string) =>
      req<{ driver: DriverDetail }>(`/drivers/${id}`),
    availability: (id: string) =>
      req<DriverAvailability>(`/drivers/${id}/availability`),
    create: (data: unknown) =>
      req<{ driver: DriverDetail }>('/drivers', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (id: string, data: unknown) =>
      req<{ driver: DriverDetail }>(`/drivers/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
  },

  auditLogs: {
    list: (params: Record<string, string | number> = {}) =>
      req<Paginated<AuditLog>>(`/audit-logs${qs(params)}`),
  },

  clients: {
    list: (params: Record<string, string | number> = {}) =>
      req<Paginated<ClientSummary>>(`/clients${qs(params)}`),
    get: (id: string) =>
      req<{ client: ClientDetail }>(`/clients/${id}`),
    create: (data: unknown) =>
      req<{ client: ClientDetail }>('/clients', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (id: string, data: unknown) =>
      req<{ client: ClientDetail }>(`/clients/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    statement: (id: string) =>
      req<ClientStatement>(`/clients/${id}/statement`),
  },
}
