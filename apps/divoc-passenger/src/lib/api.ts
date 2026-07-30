import type { PassengerTrip, ChangeRequestPayload } from '@divoc/shared-types'

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, options)
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw Object.assign(new Error((body as { error?: string }).error ?? `HTTP ${res.status}`), { status: res.status })
  }
  return res.json() as Promise<T>
}

export async function fetchTrip(token: string): Promise<PassengerTrip> {
  return request<PassengerTrip>(`/api/public/passenger/${token}`)
}

export async function submitChangeRequest(token: string, data: ChangeRequestPayload): Promise<{ ok: boolean; requestId: string }> {
  return request<{ ok: boolean; requestId: string }>(`/api/public/passenger/${token}/change-request`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
}
