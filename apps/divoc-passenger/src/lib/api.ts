import type {
  ChangeRequestPayload,
  MapsRuntimeConfig,
  PassengerTrip,
  RouteView,
} from '@divoc/shared-types'
import { completeServerMutation, fetchServerQuery } from '@divoc/realtime-client'
import { mapsRuntimeConfigSchema } from '@divoc/shared-types'

/**
 * Marks a failure that never reached a valid HTTP response: the passenger is
 * offline, the request timed out, DNS/TLS failed, or the body was unreadable.
 * Always retryable — it says nothing about the validity of the token.
 */
export const NETWORK_ERROR_STATUS = 0

/** Statuses in which the API states that this token no longer grants access. */
const TOKEN_REJECTED_STATUSES = [404, 410]

export interface ApiError extends Error {
  status: number
  details?: unknown
}

function apiError(message: string, status: number, details?: unknown): ApiError {
  return Object.assign(new Error(message), { status, details })
}

/**
 * True only when the server explicitly rejected the token (404/410). Anything
 * else — offline, 5xx, 429, unexpected status — is transient and must be
 * offered as retryable instead of reported as a dead link.
 */
export function isTokenRejected(error: unknown): boolean {
  const status = (error as { status?: number } | null | undefined)?.status
  return typeof status === 'number' && TOKEN_REJECTED_STATUSES.includes(status)
}

export function errorStatus(error: unknown): number {
  const status = (error as { status?: number } | null | undefined)?.status
  return typeof status === 'number' ? status : NETWORK_ERROR_STATUS
}

/** Zod `flatten()` shape sent by the API on a 400. */
interface FieldErrorDetails {
  fieldErrors?: Record<string, string[] | undefined>
  formErrors?: string[]
}

/** First field-level message the API returned, if any. */
export function firstFieldError(error: unknown): string | null {
  const details = (error as { details?: FieldErrorDetails } | null | undefined)?.details
  if (!details || typeof details !== 'object') return null
  for (const messages of Object.values(details.fieldErrors ?? {})) {
    if (messages && messages.length > 0) return messages[0]
  }
  return details.formErrors?.[0] ?? null
}

async function performRequest<T>(url: string, options?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(url, options)
  } catch {
    throw apiError('No pudimos conectar con el servidor.', NETWORK_ERROR_STATUS)
  }

  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string; details?: unknown }
    throw apiError(body.error ?? `HTTP ${res.status}`, res.status, body.details)
  }

  try {
    return (await res.json()) as T
  } catch {
    throw apiError('Recibimos una respuesta inesperada del servidor.', NETWORK_ERROR_STATUS)
  }
}

function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase()
  return method === 'GET'
    ? fetchServerQuery(url, () => performRequest<T>(url, options))
    : completeServerMutation(url, performRequest<T>(url, options))
}

export async function fetchTrip(token: string): Promise<PassengerTrip> {
  return request<PassengerTrip>(`/api/public/passenger/${token}`)
}

export async function fetchMapsConfig(): Promise<MapsRuntimeConfig> {
  // Do not cache an unavailable configuration: a manual retry must hit the API.
  const value = await performRequest<unknown>('/api/public/maps/config', { signal: AbortSignal.timeout(15_000) })
  return mapsRuntimeConfigSchema.parse(value)
}

export async function fetchPassengerRoute(token: string): Promise<RouteView> {
  return request<RouteView>(`/api/public/passenger/${token}/route`)
}

export async function submitChangeRequest(token: string, data: ChangeRequestPayload): Promise<{ ok: boolean; requestId: string }> {
  return request<{ ok: boolean; requestId: string }>(`/api/public/passenger/${token}/change-request`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
}
