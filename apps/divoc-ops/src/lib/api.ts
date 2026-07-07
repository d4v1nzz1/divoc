import type {
  AuthUser, KPIData, Paginated,
  ReservationSummary, ReservationDetail,
  ReservationEvent, OperationalStatus,
  VehicleSummary, VehicleDetail,
  FleetSummary,
  VehicleExpense, VehicleBalance,
  DriverSummary, DriverDetail, DriverAvailability,
  ClientSummary, ClientDetail, ClientStatement,
  AuditLog, PatrimonialRecord,
  PassengerSummary, PassengerDetail, PassengerTrip,
  InvoiceSummary, InvoiceDetail, InvoiceServiceLine, InvoiceReminder,
  FuelLog, TripsReport, RevenueReport, FuelReport, VehicleReport, PassengerReport,
  RateGroupSummary, RateGroupDetail, TariffRate,
  TodaySummary, OperationalAlert,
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

// Fetches a CSV report with the real auth header (not a query-param token hack)
// and triggers a browser download via a blob URL.
async function downloadCSV(path: string, filename: string): Promise<void> {
  const token = localStorage.getItem('divoc_token')
  const res = await fetch(`/api${path}`, {
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    credentials: 'include',
  })
  if (!res.ok) throw new ApiError(res.status, 'No se pudo descargar el reporte')

  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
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
      req<{ reservation: ReservationDetail; warnings: string[] }>(`/reservations/${id}/assign`, {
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
    summary: () =>
      req<FleetSummary>('/vehicles/summary'),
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
    balance: (id: string, params: Record<string, string> = {}) =>
      req<VehicleBalance>(`/vehicles/${id}/balance${qs(params)}`),
  },

  vehicleExpenses: {
    list: (params: Record<string, string | number> = {}) =>
      req<Paginated<VehicleExpense>>(`/vehicle-expenses${qs(params)}`),
    create: (data: unknown) =>
      req<{ expense: VehicleExpense }>('/vehicle-expenses', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (id: string, data: unknown) =>
      req<{ expense: VehicleExpense }>(`/vehicle-expenses/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    delete: (id: string) =>
      req<void>(`/vehicle-expenses/${id}`, { method: 'DELETE' }),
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

  rateGroups: {
    list: () =>
      req<{ data: RateGroupSummary[] }>('/rate-groups'),
    get: (id: string) =>
      req<{ group: RateGroupDetail }>(`/rate-groups/${id}`),
    updateRate: (id: string, amount: number) =>
      req<{ rate: TariffRate }>(`/tariff-rates/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ amount }),
      }),
  },

  dashboardToday: {
    get: () => req<TodaySummary>('/dashboard/today'),
  },

  operationalNotes: {
    list: () => req<{ data: OperationalAlert[] }>('/operational-notes'),
    create: (data: { message: string; severity: string; reservationId?: string }) =>
      req<{ note: OperationalAlert }>('/operational-notes', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    resolve: (id: string) =>
      req<{ note: OperationalAlert }>(`/operational-notes/${id}/resolve`, { method: 'PATCH' }),
  },

  passengers: {
    list: (params: Record<string, string | number> = {}) =>
      req<Paginated<PassengerSummary>>(`/passengers${qs(params)}`),
    get: (id: string) =>
      req<{ passenger: PassengerDetail }>(`/passengers/${id}`),
    trips: (id: string) =>
      req<{ trips: PassengerTrip[] }>(`/passengers/${id}/trips`),
    create: (data: unknown) =>
      req<{ passenger: PassengerDetail }>('/passengers', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (id: string, data: unknown) =>
      req<{ passenger: PassengerDetail }>(`/passengers/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
  },

  invoices: {
    list: (params: Record<string, string | number> = {}) =>
      req<Paginated<InvoiceSummary>>(`/invoices${qs(params)}`),
    get: (id: string) =>
      req<{ invoice: InvoiceDetail }>(`/invoices/${id}`),
    uninvoicedServices: (clientId: string) =>
      req<{ services: InvoiceServiceLine[] }>(`/invoices/uninvoiced-services${qs({ clientId })}`),
    create: (data: unknown) =>
      req<{ invoice: InvoiceDetail }>('/invoices', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (id: string, data: unknown) =>
      req<{ invoice: InvoiceDetail }>(`/invoices/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    addReminder: (id: string, data: unknown) =>
      req<{ reminder: InvoiceReminder }>(`/invoices/${id}/reminders`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
  },

  fuelLogs: {
    list: (params: Record<string, string | number> = {}) =>
      req<Paginated<FuelLog>>(`/fuel-logs${qs(params)}`),
    create: (data: unknown) =>
      req<{ fuelLog: FuelLog }>('/fuel-logs', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    delete: (id: string) =>
      req<void>(`/fuel-logs/${id}`, { method: 'DELETE' }),
  },

  reports: {
    trips: (params: Record<string, string> = {}) =>
      req<TripsReport>(`/reports/trips${qs(params)}`),
    revenue: (params: Record<string, string> = {}) =>
      req<RevenueReport>(`/reports/revenue${qs(params)}`),
    fuel: (params: Record<string, string> = {}) =>
      req<FuelReport>(`/reports/fuel${qs(params)}`),
    byVehicle: (vehicleId: string, params: Record<string, string> = {}) =>
      req<VehicleReport>(`/reports/vehicles/${vehicleId}${qs(params)}`),
    byPassenger: (passengerId: string, params: Record<string, string> = {}) =>
      req<PassengerReport>(`/reports/passengers/${passengerId}${qs(params)}`),
    downloadTripsCSV: (params: Record<string, string>, filename: string) =>
      downloadCSV(`/reports/trips${qs({ ...params, format: 'csv' })}`, filename),
    downloadRevenueCSV: (params: Record<string, string>, filename: string) =>
      downloadCSV(`/reports/revenue${qs({ ...params, format: 'csv' })}`, filename),
  },
}
