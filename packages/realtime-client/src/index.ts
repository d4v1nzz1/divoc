import { useCallback, useEffect, useRef, useState } from 'react'
import { QueryClient, type QueryKey } from '@tanstack/react-query'
import type { RealtimeChangeEvent, RealtimeTopic } from '@divoc/shared-types'

export type RealtimeConnectionState = 'connected' | 'reconnecting' | 'offline'

export const REALTIME_CHANGE_BROWSER_EVENT = 'divoc:realtime-change'
export const AUTH_TOKEN_CHANGED_EVENT = 'divoc:auth-token-changed'

export function announceAuthTokenChanged(): void {
  window.dispatchEvent(new Event(AUTH_TOKEN_CHANGED_EVENT))
}

export function createDivocQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        gcTime: 10 * 60_000,
        retry: 1,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
      },
    },
  })
}

export const divocQueryClient = createDivocQueryClient()

export function clearServerQueryCache(): void {
  divocQueryClient.clear()
}

export function queryTopicForPath(path: string): RealtimeTopic {
  if (/internal-users|driver\/me\/profile/.test(path)) return 'drivers'
  if (/audit-logs?/.test(path)) return 'audit'
  if (/notifications?/.test(path)) return 'notifications'
  if (/operational-notes?/.test(path)) return 'operational-notes'
  if (/service-quotes?|quotes?|quotations?/.test(path)) return 'quotes'
  if (/service-notes?|notes?/.test(path)) return 'service-notes'
  if (/itineraries?|merges?|consolidations?/.test(path)) return 'itineraries'
  if (/historical-services|reservations?|trips?|booking/.test(path)) return 'reservations'
  if (/passengers?/.test(path)) return 'passengers'
  if (/clients?|profile/.test(path)) return 'clients'
  if (/drivers?/.test(path)) return 'drivers'
  if (/patrimonial/.test(path)) return 'patrimonial'
  if (/vehicle-expenses?/.test(path)) return 'vehicle-expenses'
  if (/fuel-logs?/.test(path)) return 'fuel-logs'
  if (/performance/.test(path)) return 'fuel-logs'
  if (/vehicles?|fleet/.test(path)) return 'vehicles'
  if (/rate-groups?|tariffs?/.test(path)) return 'rates'
  if (/invoices?|statement/.test(path)) return 'invoices'
  if (/payments?/.test(path)) return 'payments'
  if (/accounting|tips?/.test(path)) return 'accounting'
  return 'dashboard'
}

/** Cache/dedupe bridge for the existing imperative API clients. */
export function fetchServerQuery<T>(path: string, queryFn: () => Promise<T>): Promise<T> {
  return divocQueryClient.fetchQuery({
    queryKey: [queryTopicForPath(path), path],
    queryFn,
  })
}

const MUTATION_DEPENDENCIES: Partial<Record<RealtimeTopic, RealtimeTopic[]>> = {
  // Claim/release also changes the linked request; refresh it before the next read.
  notifications: ['notifications', 'reservations', 'dashboard'],
  reservations: ['reservations', 'itineraries', 'quotes', 'drivers', 'vehicles', 'dashboard'],
  itineraries: ['itineraries', 'reservations', 'quotes', 'service-notes', 'dashboard'],
  passengers: ['passengers', 'reservations', 'clients'],
  clients: ['clients', 'invoices', 'dashboard'],
  drivers: ['drivers', 'reservations', 'dashboard'],
  vehicles: ['vehicles', 'reservations', 'dashboard'],
  patrimonial: ['patrimonial', 'vehicles', 'drivers', 'reservations', 'dashboard'],
  'vehicle-expenses': ['vehicle-expenses', 'vehicles', 'accounting', 'dashboard'],
  'fuel-logs': ['fuel-logs', 'vehicles', 'accounting', 'dashboard'],
  rates: ['rates', 'quotes'],
  invoices: ['invoices', 'payments', 'clients', 'accounting', 'dashboard'],
  payments: ['payments', 'invoices', 'clients', 'accounting', 'dashboard'],
  accounting: ['accounting', 'payments', 'dashboard'],
  quotes: ['quotes', 'itineraries', 'reservations', 'dashboard'],
  'service-notes': ['service-notes', 'itineraries', 'invoices', 'dashboard'],
}

export async function completeServerMutation<T>(path: string, mutation: Promise<T>): Promise<T> {
  const result = await mutation
  if (path.endsWith('/calculate')) return result
  const root = queryTopicForPath(path)
  const topics = new Set(MUTATION_DEPENDENCIES[root] ?? [root])
  if (path.includes('historical-services') || path.includes('/regularization')) {
    for (const topic of ['payments', 'invoices', 'accounting', 'clients'] as const) topics.add(topic)
  }
  await divocQueryClient.invalidateQueries({
    predicate: query => queryMatchesTopics(query.queryKey, topics),
    refetchType: 'none',
  })
  return result
}

export function invalidateServerTopics(topics: readonly RealtimeTopic[]): Promise<void> {
  const accepted = new Set(topics)
  return divocQueryClient.invalidateQueries({
    predicate: query => queryMatchesTopics(query.queryKey, accepted),
    refetchType: 'none',
  })
}

function queryMatchesTopics(queryKey: QueryKey, topics: Set<RealtimeTopic>): boolean {
  const root = queryKey[0]
  return typeof root === 'string' && topics.has(root as RealtimeTopic)
}

/** Coalesces a burst into one active-query refetch per topic. */
export function createRealtimeInvalidator(queryClient: QueryClient, delayMs = 400) {
  const pendingTopics = new Set<RealtimeTopic>()
  let timer: ReturnType<typeof setTimeout> | undefined

  const flush = () => {
    timer = undefined
    if (pendingTopics.size === 0) return
    const topics = new Set(pendingTopics)
    pendingTopics.clear()
    void queryClient.invalidateQueries({
      predicate: query => queryMatchesTopics(query.queryKey, topics),
      refetchType: 'active',
    })
  }

  return {
    enqueue(event: RealtimeChangeEvent) {
      for (const topic of event.topics) pendingTopics.add(topic)
      const eventTopics = new Set(event.topics)
      // Mark stale before notifying compatibility consumers. Their debounced
      // imperative load will therefore cross the network instead of receiving
      // the still-fresh cached value.
      void queryClient.invalidateQueries({
        predicate: query => queryMatchesTopics(query.queryKey, eventTopics),
        refetchType: 'none',
      })
      window.dispatchEvent(new CustomEvent<RealtimeChangeEvent>(
        REALTIME_CHANGE_BROWSER_EVENT,
        { detail: event },
      ))
      if (timer) clearTimeout(timer)
      timer = setTimeout(flush, delayMs)
    },
    reconcile() {
      void queryClient.refetchQueries({ type: 'active' })
    },
    dispose() {
      if (timer) clearTimeout(timer)
      pendingTopics.clear()
    },
  }
}

export type RealtimeRefreshOptions = {
  dirty?: boolean
  connectionState?: RealtimeConnectionState
  fallbackPollMs?: number
  entityId?: string
}

/**
 * Compatibility hook for screens being migrated from local useEffect state to
 * TanStack Query. It provides identical realtime/fallback semantics without
 * ever discarding a dirty form.
 */
export function useRealtimeRefresh(
  topics: readonly RealtimeTopic[],
  refresh: () => void | Promise<void>,
  options: RealtimeRefreshOptions = {},
) {
  const refreshRef = useRef(refresh)
  refreshRef.current = refresh
  const dirtyRef = useRef(Boolean(options.dirty))
  dirtyRef.current = Boolean(options.dirty)
  const [updateAvailable, setUpdateAvailable] = useState(false)
  const topicKey = [...topics].sort().join('|')
  const entityId = options.entityId

  const reload = useCallback(() => {
    setUpdateAvailable(false)
    void refreshRef.current()
  }, [])

  useEffect(() => {
    setUpdateAvailable(false)
    const accepted = new Set(topicKey.split('|').filter(Boolean))
    let timer: ReturnType<typeof setTimeout> | undefined
    const onChange = (raw: Event) => {
      const event = (raw as CustomEvent<RealtimeChangeEvent>).detail
      if (!event?.topics.some(topic => accepted.has(topic))) return
      if (entityId && event.entityId !== entityId && event.entityId !== 'collection') return
      if (dirtyRef.current) {
        setUpdateAvailable(true)
        return
      }
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => { void refreshRef.current() }, 400)
    }
    window.addEventListener(REALTIME_CHANGE_BROWSER_EVENT, onChange)
    return () => {
      window.removeEventListener(REALTIME_CHANGE_BROWSER_EVENT, onChange)
      if (timer) clearTimeout(timer)
    }
  }, [entityId, topicKey])

  useEffect(() => {
    if (options.connectionState !== 'offline') return
    const base = options.fallbackPollMs ?? 60_000
    let timeout: ReturnType<typeof setTimeout> | undefined
    let stopped = false
    const schedule = () => {
      const jitter = Math.round(base * (Math.random() * 0.2 - 0.1))
      timeout = setTimeout(async () => {
        if (!stopped && document.visibilityState === 'visible' && !dirtyRef.current) {
          await refreshRef.current()
        }
        if (!stopped) schedule()
      }, base + jitter)
    }
    schedule()
    return () => {
      stopped = true
      if (timeout) clearTimeout(timeout)
    }
  }, [options.connectionState, options.fallbackPollMs])

  return { updateAvailable, reload }
}
