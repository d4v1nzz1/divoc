import type { ConsolidationCandidate, ConsolidationPayload, ConfirmConsolidationPayload, ConsolidationPreview, ConsolidationView } from '@divoc/shared-types'
import type {
  AuthUser, KPIData, Paginated,
  ReservationSummary, ReservationDetail,
  ReservationEvent, OperationalStatus,
  VehicleSummary, VehicleDetail, VehiclePhoto,
  FleetSummary,
  VehicleExpense, VehicleBalance,
  DriverSummary, DriverDetail, DriverAvailability,
  ClientSummary, ClientDetail, ClientStatement,
  AuditLog, PatrimonialRecord,
  PassengerSummary, PassengerDetail, PassengerTrip,
  InvoiceSummary, InvoiceDetail, InvoiceServiceLine, InvoiceNoteLine, InvoiceReminder,
  FuelLog, TripsReport, RevenueReport, FuelReport, VehicleReport, PassengerReport,
  RateGroupSummary, RateGroupDetail, TariffRate, CreateCorporateRateGroupPayload,
  RateVehicleClass, RateServiceType,
  TodaySummary, OperationalAlert, UpcomingCollection,
  AccountingEntry, PendingTip, IncomeStatement, BalanceSheet, CashFlowStatement,
  ItineraryView,
  ServiceNoteView,
  ServiceQuoteView,
  GlobalSearchResult,
  MergePreviewView,
  InternalUser,
  ReservationRequestSummary,
  ReservationRequestDetail,
  PassengerBillingAllocationView,
  SegmentBillingView,
  FleetPerformanceSummary,
  FleetPerformanceContext,
  FleetPerformanceEntry,
  FleetPerformanceAnalytics,
} from '@/types'
import type {
  BackupFileDto,
  ExportCatalogItem,
  ExportFormat,
  ExportReportKey,
  OpsNotification,
  ChangeRequestResolution,
  MapsRuntimeConfig,
  PreviewRoutePayload,
  RouteOption,
  RouteOptionsView,
  RoutePlanView,
  RouteView,
  SaveRoutePlanPayload,
  UpdateRouteEndpointsPayload,
  ReservationEmailDeliveryView,
  ReservationRequestEmailDeliveryView,
  ReservationRequestEmailPurpose,
  StandardTariffPreviewCell,
  QuoteTermsTemplateView,
  PaymentRequestView,
  DashboardCalendarView,
  FiscalTreatment,
  PaymentMethod,
  UpdateQuotePricingPayload,
} from '@divoc/shared-types'
import { completeServerMutation, fetchServerQuery } from '@divoc/realtime-client'

class ApiError extends Error {
  constructor(public status: number, message: string) { super(message) }
}

async function performReq<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem('divoc_token')
  const res = await fetch(`/api${path}`, {
    ...options,
    headers: {
      ...(typeof options.body === 'string' ? { 'Content-Type': 'application/json' } : {}),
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

function req<T>(path: string, options: RequestInit = {}): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase()
  return method === 'GET'
    ? fetchServerQuery(path, () => performReq<T>(path, options))
    : completeServerMutation(path, performReq<T>(path, options))
}

async function fetchBlob(path: string, options: { signal?: AbortSignal; errorMessage?: string } = {}): Promise<Blob> {
  const token = localStorage.getItem('divoc_token')
  const res = await fetch(`/api${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    credentials: 'include',
    signal: options.signal,
  })
  if (res.status === 401 || res.status === 403) {
    localStorage.removeItem('divoc_token')
    localStorage.removeItem('divoc_user')
    window.location.href = '/login'
    throw new ApiError(res.status, 'No autorizado')
  }
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    throw new ApiError(res.status, body?.error || options.errorMessage || 'No se pudo cargar la imagen')
  }
  return res.blob()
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

async function downloadFile(path: string, fallbackFilename: string): Promise<void> {
  const token = localStorage.getItem('divoc_token')
  const res = await fetch(`/api${path}`, {
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    credentials: 'include',
  })
  if (res.status === 401 || res.status === 403) {
    if (res.status === 401) {
      localStorage.removeItem('divoc_token')
      localStorage.removeItem('divoc_user')
      window.location.href = '/login'
    }
    throw new ApiError(res.status, res.status === 403 ? 'No tienes permiso para exportar este reporte' : 'No autorizado')
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({})) as { error?: string }
    throw new ApiError(res.status, body.error ?? 'No se pudo descargar el archivo')
  }
  const disposition = res.headers.get('content-disposition')
  const filename = disposition?.match(/filename="([^"]+)"/)?.[1] ?? fallbackFilename
  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

function qs(params: Record<string, string | number | boolean>): string {
  const s = new URLSearchParams(
    Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])),
  ).toString()
  return s ? `?${s}` : ''
}

export const api = {
  quotations: {
    itinerary: (id: string) => req<{ itinerary: ItineraryView }>(`/quotations/${id}/itinerary`),
    list: (params: Record<string, string | number> = {}) => req<{ data: import('@divoc/shared-types').QuotationSummary[]; meta: { total: number; totalPages: number } }>(`/quotations${qs(params)}`),
    get: (id: string) => req<{ quotation: import('@divoc/shared-types').QuotationDetail }>(`/quotations/${id}`),
    save: (data: import('@divoc/shared-types').SaveQuotationPayload) => req<{ quotation: import('@divoc/shared-types').QuotationDetail }>('/quotations', { method: 'POST', body: JSON.stringify(data) }),
    calculate: (data: import('@divoc/shared-types').QuotationDraft) => req<{ pricing: import('@divoc/shared-types').QuotePricingBreakdownView }>('/quotations/calculate', { method: 'POST', body: JSON.stringify(data) }),
    reject: (id: string, revision: number, reason: string) => req<{ quotation: import('@divoc/shared-types').QuotationDetail }>(`/quotations/${id}/reject`, { method: 'POST', body: JSON.stringify({ revision, reason }) }),
    preview: (id: string) => downloadFile(`/quotations/${id}/preview.pdf`, 'cotizacion-vista-previa.pdf'),
    pdf: (id: string, quoteId?: string, signal?: AbortSignal) => fetchBlob(quoteId ? `/service-quotes/${quoteId}/pdf` : `/quotations/${id}/preview.pdf`, { signal, errorMessage: 'No se pudo cargar el PDF de la cotización' }),
  },

  regularization: {
    context: (id: string) => req<import('@divoc/shared-types').RegularizationContext>(`/reservations/${id}/regularization`),
    preview: (id: string, data: import('@divoc/shared-types').RegularizationProposal) => req<import('@divoc/shared-types').RegularizationPreview>(`/reservations/${id}/regularization/preview`, { method: 'POST', body: JSON.stringify(data) }),
    confirm: (id: string, data: import('@divoc/shared-types').RegularizationCommand) => req<import('@divoc/shared-types').RegularizationResult>(`/reservations/${id}/regularization`, { method: 'POST', body: JSON.stringify(data) }),
    collect: (id: string, data: import('@divoc/shared-types').RegularizationCollection) => req<{ balance: string }>(`/reservations/${id}/regularization/collect`, { method: 'POST', body: JSON.stringify(data) }),
    upload: (data: { name: string; mime: string; content: string }) => req<{ id: string; name: string }>('/regularization-evidence', { method: 'POST', body: JSON.stringify(data) }),
    evidence: (id: string) => fetchBlob(`/regularization-evidence/${id}`),
    commissions: (from: string, to: string) => req<import('@divoc/shared-types').CommissionReport>(`/reports/commissions?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`),
  },
  consolidations: {
    candidates: () => performReq<{ data: ConsolidationCandidate[] }>('/consolidations/candidates'),
    list: () => performReq<{ data: ConsolidationView[] }>('/consolidations'),
    preview: (proposal: ConsolidationPayload) => req<{ preview: ConsolidationPreview }>('/consolidations/preview', { method: 'POST', body: JSON.stringify(proposal) }),
    confirm: (input: ConfirmConsolidationPayload) => req<{ consolidation: ConsolidationView }>('/consolidations', { method: 'POST', body: JSON.stringify(input) }),
    reverse: (id: string) => req(`/consolidations/${id}/reverse`, { method: 'POST' }),
    close: (id: string, paymentMethod: string) => req(`/consolidations/${id}/close`, { method: 'POST', body: JSON.stringify({ paymentMethod }) }),
  },
  historicalServices: {
    preview: (data: import('@divoc/shared-types').HistoricalServicePayload) =>
      req<import('@divoc/shared-types').HistoricalServicePreview>('/historical-services/preview', { method: 'POST', body: JSON.stringify(data) }),
    create: (data: import('@divoc/shared-types').HistoricalServicePayload) =>
      req<import('@divoc/shared-types').HistoricalServiceResult>('/historical-services', { method: 'POST', body: JSON.stringify(data) }),
  },
  maps: {
    config: () => req<MapsRuntimeConfig>('/public/maps/config'),
    reservationRoute: (id: string) => req<RouteView>(`/routes/reservations/${id}`),
    updateRouteEndpoints: (id: string, data: UpdateRouteEndpointsPayload) =>
      req<void>(`/routes/reservations/${id}/endpoints`, { method: 'PATCH', body: JSON.stringify(data) }),
    routeOptions: (id: string) => req<RouteOptionsView>(`/routes/reservations/${id}/options`),
    previewRoute: (id: string, data: PreviewRoutePayload) =>
      req<RouteOption>(`/routes/reservations/${id}/preview`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    saveRoutePlan: (id: string, data: SaveRoutePlanPayload) =>
      req<{ routePlan: RoutePlanView }>(`/routes/reservations/${id}/plan`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    resetRoutePlan: (id: string) =>
      req<void>(`/routes/reservations/${id}/plan`, { method: 'DELETE' }),
  },
  auth: {
    login: (email: string, password: string) =>
      req<{ accessToken: string; user: AuthUser }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      }),
    refresh: () =>
      req<{ accessToken: string }>('/auth/refresh', { method: 'POST', body: '{}' }),
    // The consumer caches this per account; never share a cached /auth/me response.
    me: () => performReq<{ user: AuthUser }>('/auth/me'),
    logout: () => req<void>('/auth/logout', { method: 'POST', body: '{}' }),
  },

  internalUsers: {
    delete: (id: string, confirmationEmail: string) =>
      req<{ deleted: boolean }>(`/internal-users/${id}`, {
        method: 'DELETE', body: JSON.stringify({ confirmationEmail }),
      }),
    list: (params: Record<string, string | number | boolean> = {}) =>
      req<Paginated<InternalUser>>(`/internal-users${qs(params)}`),
    create: (data: unknown) =>
      req<{ user: InternalUser }>('/internal-users', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (id: string, data: unknown) =>
      req<{ user: InternalUser }>(`/internal-users/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
  },

  dashboard: {
    // The Gantt owns an observed query; avoid a second imperative cache layer.
    operationsGantt: (date: string) => performReq<OperationsGanttView>(`/dashboard/operations-gantt${qs({ date })}`),
    kpis: () => req<KPIData>('/dashboard/kpis'),
    calendar: (from: string, to: string) =>
      req<DashboardCalendarView>(`/dashboard/calendar${qs({ from, to })}`),
  },

  search: {
    global: (q: string) =>
      req<{ results: GlobalSearchResult[] }>(`/search${qs({ q })}`),
  },

  notifications: {
    list: (params: Record<string, string | number> = {}) =>
      req<{
        data: OpsNotification[]
        meta: { page: number; limit: number; total: number; totalPages: number; openCount: number; reservationRequestOpenCount: number }
      }>(`/notifications${qs(params)}`),
    claim: (id: string) =>
      req<{ notification: OpsNotification }>(`/notifications/${id}/claim`, {
        method: 'PATCH',
        body: '{}',
      }),
    release: (id: string) =>
      req<{ notification: OpsNotification }>(`/notifications/${id}/release`, {
        method: 'PATCH',
        body: '{}',
      }),
    resolve: (id: string, note: string, outcome?: ChangeRequestResolution) =>
      req<{ notification: OpsNotification }>(`/notifications/${id}/resolve`, {
        method: 'PATCH',
        body: JSON.stringify({ note, ...(outcome && { outcome }) }),
      }),
  },

  reservationRequests: {
    list: (params: Record<string, string | number> = {}) =>
      req<Paginated<ReservationRequestSummary>>(`/reservation-requests${qs(params)}`),
    get: (id: string) =>
      req<{ request: ReservationRequestDetail }>(`/reservation-requests/${id}`),
    design: (id: string, data: unknown) =>
      req<{ itinerary: ItineraryView }>(`/reservation-requests/${id}/design`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    reject: (id: string, reason: string) =>
      req<{ request: unknown }>(`/reservation-requests/${id}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }),
    cancel: (id: string, reason: string) =>
      req<{ request: ReservationRequestDetail }>(`/reservation-requests/${id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }),
    retryEmailDelivery: (id: string, purpose: ReservationRequestEmailPurpose) =>
      req<{ delivery: ReservationRequestEmailDeliveryView }>(`/reservation-requests/${id}/email-deliveries/${purpose}/retry`, {
        method: 'POST',
        body: '{}',
      }),
  },

  reservations: {
    invoiceAccountClients: () => req<{ clients: import('@divoc/shared-types').InvoiceAccountClient[] }>('/invoice-accounts/clients'),
    invoiceAccounts: (params: Partial<import('@divoc/shared-types').InvoiceAccountFilters>) =>
      req<import('@divoc/shared-types').InvoiceAccountList>(`/invoice-accounts${qs(params)}`),
    invoiceAccount: (id: string) => req<import('@divoc/shared-types').InvoiceAccountDetail>(`/invoice-accounts/${id}`),
    invoiceAccountAccess: (id: string) => performReq<{ accountId: string | null }>(`/invoice-accounts/${id}/access`),
    // AccountCosts owns its query cache; refresh must read the current snapshot.
    invoiceAccountCosts: (id: string, page: number) => performReq<import('@divoc/shared-types').InvoiceAccountCosts>(`/invoice-accounts/${id}/costs${qs({ page, limit: 20 })}`),
    updateSchedule: (id: string, body: import('@divoc/shared-types').UpdateServiceSchedulePayload) =>
      req<{ warnings: string[] }>(`/reservations/${id}/schedule`, { method: 'PATCH', body: JSON.stringify(body) }),
    updateCreditTerms: (id: string, body: import('@divoc/shared-types').UpdateServiceCreditTerms) =>
      req<{ changed: boolean }>(`/reservations/${id}/credit-terms`, { method: 'PATCH', body: JSON.stringify(body) }),
    saveForaneoPricing: (id: string, data: import('@divoc/shared-types').SaveForaneoPricingPayload) => req<{ itinerary: ItineraryView }>(`/reservations/${id}/foraneo-pricing`, { method: 'PUT', body: JSON.stringify(data) }),
    list: (params: Record<string, string | number> = {}) =>
      req<Paginated<ReservationSummary>>(`/reservations${qs(params)}`),
    get: (id: string) =>
      req<{ reservation: ReservationDetail }>(`/reservations/${id}`),
    getPaymentRequest: (id: string) =>
      req<{ paymentRequest: PaymentRequestView | null }>(`/reservations/${id}/payment-request`),
    ensurePaymentRequest: (id: string) =>
      req<{ paymentRequest: PaymentRequestView | null }>(`/reservations/${id}/payment-request`, {
        method: 'POST',
        body: '{}',
      }),
    updatePaymentRequest: (requestId: string, data: { fiscalTreatment: FiscalTreatment }) =>
      req<{ paymentRequest: PaymentRequestView }>(`/payment-requests/${requestId}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    recordAdvancePayment: (requestId: string, data: {
      amount: number
      method: PaymentMethod
      reference?: string
      receivedAt: string
      notes?: string
      idempotencyKey: string
    }) => req<{ paymentRequest: PaymentRequestView }>(`/payment-requests/${requestId}/payments`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
    registerAdvanceFiscalDocument: (requestId: string, data: {
      purpose: 'advance' | 'payment_receipt'
      folio?: string
      uuid: string
      issuedAt: string
      pdfUrl?: string
      xmlUrl?: string
      notes?: string
    }) => req<{ paymentRequest: PaymentRequestView }>(`/payment-requests/${requestId}/fiscal-documents`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
    overrideAdvanceRequirement: (id: string, reason: string) =>
      req<{ override: { id: string; advanceOverrideAt: string; advanceOverrideReason: string; advanceOverrideBy: { id: string; name: string } } }>(`/reservations/${id}/payment-request/override`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }),
    getEmailDelivery: (id: string) =>
      req<{ delivery: ReservationEmailDeliveryView }>(`/reservations/${id}/email-delivery`),
    retryEmailDelivery: (id: string) =>
      req<{ delivery: ReservationEmailDeliveryView }>(`/reservations/${id}/email-delivery/retry`, {
        method: 'POST',
        body: '{}',
      }),
    events: (id: string) =>
      req<{ events: ReservationEvent[] }>(`/reservations/${id}/events`),
    previewServiceInvoice: (id: string, data: import('@divoc/shared-types').ServiceInvoicePreviewInput) =>
      req<{ invoice: import('@divoc/shared-types').ServiceInvoiceView }>(`/itineraries/${id}/invoice/preview`, { method: 'POST', body: JSON.stringify(data) }),
    closeServiceInvoice: (id: string, data: import('@divoc/shared-types').CloseServiceInvoiceInput) =>
      req<{ replayed: boolean; closedIds: string[]; cancelledIds: string[] }>(`/itineraries/${id}/invoice/close`, { method: 'POST', body: JSON.stringify(data) }),
    getItinerary: (id: string) =>
      req<{ itinerary: ItineraryView }>(`/reservations/${id}/itinerary`),
    previewNote: (itineraryId: string) =>
      req<{ preview: unknown }>(`/itineraries/${itineraryId}/note-preview`),
    previewQuote: (itineraryId: string) =>
      req<{ preview: unknown }>(`/itineraries/${itineraryId}/quotes/preview`, { method: 'POST', body: '{}' }),
    publishQuote: (itineraryId: string) =>
      req<{ quote: ServiceQuoteView }>(`/itineraries/${itineraryId}/quotes`, { method: 'POST', body: '{}' }),
    updateQuotePricing: (itineraryId: string, data: UpdateQuotePricingPayload) =>
      req<{ itinerary: ItineraryView }>(`/itineraries/${itineraryId}/quote-pricing`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    sendQuoteEmail: (quoteId: string, recipient?: string) =>
      req<{ quote: ServiceQuoteView }>(`/service-quotes/${quoteId}/send-email`, {
        method: 'POST',
        body: JSON.stringify(recipient ? { recipient } : {}),
      }),
    acceptQuoteManually: (quoteId: string, channel: string, note: string, acceptedAt: string) =>
      req<{ quote: ServiceQuoteView }>(`/service-quotes/${quoteId}/accept-manually`, {
        method: 'POST',
        body: JSON.stringify({ channel, note, acceptedAt }),
      }),
    confirmItinerary: (itineraryId: string) =>
      req<{ itinerary: ItineraryView }>(`/itineraries/${itineraryId}/confirm`, {
        method: 'POST',
        body: '{}',
      }),
    downloadQuotePdf: (quoteId: string, folio: string) =>
      downloadFile(`/service-quotes/${quoteId}/pdf`, `cotizacion-${folio}.pdf`),
    billingAllocations: (itineraryId: string) =>
      req<{ allocations: PassengerBillingAllocationView[] }>(`/itineraries/${itineraryId}/billing-allocations`),
    updatePassengerAllocations: (serviceId: string, allocations: Array<{ allocationId: string; total: number }>, reason: string) =>
      req<{ allocations: PassengerBillingAllocationView[] }>(`/services/${serviceId}/passenger-allocations`, {
        method: 'PATCH',
        body: JSON.stringify({ allocations, reason }),
      }),
    issueNote: (itineraryId: string, data?:
      | { billingScope?: 'passenger'; allocationIds: string[]; recipient: { type: 'client' | 'passenger'; id: string } }
      | { billingScope: 'segment'; serviceIds: string[]; recipient: { type: 'client'; id: string } }) =>
      req<{ note: ServiceNoteView }>(`/itineraries/${itineraryId}/notes`, { method: 'POST', body: JSON.stringify(data ?? {}) }),
    cancelNote: (noteId: string, reason: string) =>
      req<{ note: ServiceNoteView }>(`/service-notes/${noteId}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }),
    create: (data: unknown) =>
      req<{ reservation: ReservationDetail }>('/reservations', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    createBulk: (data: { directCollectionMode?: 'per_segment' | 'at_end'; passengers: unknown[]; reservations: unknown[]; rateGroupId?: string; customerCompany?: string | null }) =>
      req<{ reservations: ReservationDetail[] }>('/reservations/bulk', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    updateManifest: (itineraryId: string, data: unknown) =>
      req<{ itinerary: ItineraryView }>(`/itineraries/${itineraryId}/passenger-manifest`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    mergeCandidates: (itineraryId: string) =>
      req<{ candidates: unknown[] }>(`/itineraries/${itineraryId}/merge-candidates`),
    previewMerge: (data: unknown) =>
      req<{ preview: MergePreviewView }>('/merges/preview', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    executeMerge: (data: unknown) =>
      req<{ operationId: string; preview: MergePreviewView; itinerary: ItineraryView }>('/merges', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    reverseMerge: (operationId: string) =>
      req<{ operationId: string; itinerary: ItineraryView }>(`/merges/${operationId}/reverse`, {
        method: 'POST',
        body: '{}',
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
    financialClose: (id: string, data: unknown) =>
      req<{ reservation: ReservationDetail }>(`/reservations/${id}/financial-close`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    markCollected: (id: string) =>
      req<{ reservation: ReservationDetail }>(`/reservations/${id}/mark-collected`, { method: 'POST', body: '{}' }),
    setDirectPaymentMethod: (id: string, paymentMethod: import('@divoc/shared-types').DirectPaymentMethod) =>
      req<{ reservation: ReservationDetail }>(`/reservations/${id}/direct-payment-method`, {
        method: 'PATCH',
        body: JSON.stringify({ paymentMethod }),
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

  vehiclePhotos: {
    content: (photoId: string) => fetchBlob(`/vehicle-photos/${photoId}/content`),
    create: async (vehicleId: string, data: { dataUrl: string; originalName?: string }) =>
      (await req<{ photo: VehiclePhoto }>(`/vehicles/${vehicleId}/photos`, {
        method: 'POST',
        body: JSON.stringify(data),
      })).photo,
    reorder: async (vehicleId: string, photoIds: string[]) =>
      (await req<{ photos: VehiclePhoto[] }>(`/vehicles/${vehicleId}/photos/order`, {
        method: 'PATCH',
        body: JSON.stringify({ photoIds }),
      })).photos,
    delete: (vehicleId: string, photoId: string) =>
      req<void>(`/vehicles/${vehicleId}/photos/${photoId}`, { method: 'DELETE' }),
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

  accounting: {
    list: (params: Record<string, string | number> = {}) =>
      req<Paginated<AccountingEntry>>(`/accounting/entries${qs(params)}`),
    create: (data: unknown) =>
      req<{ entry: AccountingEntry }>('/accounting/entries', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (id: string, data: unknown) =>
      req<{ entry: AccountingEntry }>(`/accounting/entries/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    delete: (id: string) =>
      req<void>(`/accounting/entries/${id}`, { method: 'DELETE' }),
    incomeStatement: (params: Record<string, string>) =>
      req<IncomeStatement>(`/accounting/income-statement${qs(params)}`),
    balanceSheet: (params: Record<string, string> = {}) =>
      req<BalanceSheet>(`/accounting/balance-sheet${qs(params)}`),
    cashFlow: (params: Record<string, string>) =>
      req<CashFlowStatement>(`/accounting/cash-flow${qs(params)}`),
    pendingTips: () => req<{ tips: PendingTip[] }>('/accounting/tips/pending'),
    settleTip: (serviceId: string, notes?: string) =>
      req<{ settlement: unknown }>('/accounting/tips/settlements', {
        method: 'POST',
        body: JSON.stringify({ serviceId, settledAt: new Date().toISOString(), notes }),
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
    pending: (params: Record<string, string | number> = {}) =>
      req<Paginated<import('@divoc/shared-types').PendingDriverAccount>>(`/drivers/pending${qs(params)}`),
    pendingAccount: (id: string) =>
      req<{ account: import('@divoc/shared-types').PendingDriverAccount }>(`/drivers/pending/${id}`),
    complete: (id: string, data: unknown) =>
      req<{ driver: DriverDetail }>(`/drivers/pending/${id}/complete`, { method: 'POST', body: JSON.stringify(data) }),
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
    create: (data: CreateCorporateRateGroupPayload) =>
      req<{ group: RateGroupDetail }>('/rate-groups', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    get: (id: string) =>
      req<{ group: RateGroupDetail }>(`/rate-groups/${id}`),
    updateRate: (id: string, amount: number) =>
      req<{ rate: TariffRate }>(`/tariff-rates/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ amount }),
      }),
    setRate: (groupId: string, data: {
      vehicleClass: RateVehicleClass
      serviceType: RateServiceType
      currency: 'MXN' | 'USD'
      amount: number
    }) =>
      req<{ rate: TariffRate }>(`/rate-groups/${groupId}/rates`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    standardPreview: () =>
      req<{ cells: StandardTariffPreviewCell[] }>('/rate-groups/standard/recalculation-preview'),
    recalculateStandard: () =>
      req<{ group: RateGroupDetail; cells: StandardTariffPreviewCell[] }>('/rate-groups/standard/recalculate', {
        method: 'POST',
        body: '{}',
      }),
  },

  quoteTerms: {
    getActive: () => req<{ template: QuoteTermsTemplateView }>('/quote-terms-template'),
    createVersion: (data: unknown) => req<{ template: QuoteTermsTemplateView }>('/quote-terms-template', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  },

  dashboardToday: {
    get: (date?: string) => req<TodaySummary>(`/dashboard/today${qs(date ? { date } : {})}`),
    collections: (from: string, to: string) =>
      req<{ collections: UpcomingCollection[] }>(`/dashboard/collections${qs({ from, to })}`),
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
    documents: (id: string) => req<{ documents: Array<{ kind: 'pdf' | 'xml'; filename: string; size: number }> }>(`/invoices/${id}/documents`),
    uploadDocument: (id: string, kind: 'pdf' | 'xml', filename: string, base64: string) => req(`/invoices/${id}/documents/${kind}`, { method: 'PUT', body: JSON.stringify({ filename, base64 }) }),
    downloadDocument: (id: string, kind: 'pdf' | 'xml') => downloadFile(`/invoices/${id}/documents/${kind}`, `factura.${kind}`),
    previewReconciliation: (id: string, data: import('@divoc/shared-types').PreviewInvoiceReconciliation) =>
      req<import('@divoc/shared-types').InvoiceReconciliationPreview>(`/invoices/${id}/payment-reconciliation/preview`, { method: 'POST', body: JSON.stringify(data) }),
    confirmReconciliation: (id: string, data: import('@divoc/shared-types').ConfirmInvoiceReconciliation) =>
      req<import('@divoc/shared-types').InvoiceReconciliationResult>(`/invoices/${id}/payment-reconciliation`, { method: 'POST', body: JSON.stringify(data) }),
    previewPayment: (id: string, data: import('@divoc/shared-types').PreviewInvoicePayment) =>
      req<import('@divoc/shared-types').InvoicePaymentAllocationPreview>(`/invoices/${id}/payments/preview`, { method: 'POST', body: JSON.stringify(data) }),
    list: (params: Record<string, string | number> = {}) =>
      req<Paginated<InvoiceSummary> & { followUpSummary?: import('@divoc/shared-types').InvoiceFollowUpSummary }>(`/invoices${qs(params)}`),
    get: (id: string) =>
      req<{ invoice: InvoiceDetail }>(`/invoices/${id}`),
    uninvoicedServices: (clientId: string) =>
      req<{ services: InvoiceServiceLine[] }>(`/invoices/uninvoiced-services${qs({ clientId })}`),
    uninvoicedNotes: (clientId: string) =>
      req<{ notes: InvoiceNoteLine[] }>(`/invoices/uninvoiced-notes${qs({ clientId })}`),
    uninvoicedAllocations: (clientId?: string) =>
      req<{ allocations: PassengerBillingAllocationView[] }>(`/invoices/uninvoiced-allocations${qs(clientId ? { clientId } : {})}`),
    segmentAvailability: (clientId?: string) =>
      req<{ segments: SegmentBillingView[] }>(`/invoices/segment-availability${qs(clientId ? { clientId } : {})}`),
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
    recordPayment: (id: string, data: unknown) =>
      req<{ invoice: InvoiceDetail }>(`/invoices/${id}/payments`, {
        method: 'POST',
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

  fleetPerformance: {
    context: (vehicleId: string, occurredAt: string) =>
      req<FleetPerformanceContext>(`/vehicles/${vehicleId}/performance/context${qs({ occurredAt })}`),
    summary: (vehicleId: string, params: Record<string, string | number>) =>
      req<FleetPerformanceSummary>(`/vehicles/${vehicleId}/performance/summary${qs(params)}`),
    entries: (vehicleId: string, params: Record<string, string | number>) =>
      req<Paginated<FleetPerformanceEntry>>(`/vehicles/${vehicleId}/performance/entries${qs(params)}`),
    analytics: (vehicleId: string, params: Record<string, string | number>) =>
      req<FleetPerformanceAnalytics>(`/vehicles/${vehicleId}/performance/analytics${qs(params)}`),
    create: (vehicleId: string, data: unknown) =>
      req<{ entry: FleetPerformanceEntry }>(`/vehicles/${vehicleId}/performance/entries`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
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

  exports: {
    catalog: () => req<{ data: ExportCatalogItem[] }>('/exports/catalog'),
    download: (reportKey: ExportReportKey, format: ExportFormat, params: Record<string, string> = {}) =>
      downloadFile(`/exports/${reportKey}${qs({ ...params, format })}`, `${reportKey}.${format}`),
    reservationLog: (reservationId: string, format: ExportFormat) =>
      downloadFile(`/exports/reservation-log/${reservationId}${qs({ format })}`, `bitacora.${format}`),
    itineraryLog: (itineraryId: string, format: ExportFormat) =>
      downloadFile(`/exports/itinerary-log/${itineraryId}${qs({ format })}`, `bitacora-servicio.${format}`),
    serviceNote: (noteId: string, format: ExportFormat = 'pdf') =>
      downloadFile(`/exports/service-note/${noteId}${qs({ format })}`, `nota-servicio.${format}`),
  },

  backups: {
    list: () => req<{ data: BackupFileDto[] }>('/backups'),
    download: (filename: string) =>
      downloadFile(`/backups/${encodeURIComponent(filename)}/download`, filename),
  },
}
import type { OperationsGanttView } from '@divoc/shared-types'
