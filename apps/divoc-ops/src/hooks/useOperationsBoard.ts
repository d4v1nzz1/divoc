import { useCallback, useEffect, useRef, useState } from 'react'
import { useOpsSocket } from '@/contexts/RealtimeContext'
import { api } from '@/lib/api'
import {
  parseCoordinates,
  sortOperations,
  type DriverLocation,
} from '@/lib/operations'
import type { Paginated, ReservationStatus, ReservationSummary } from '@/types'
import type { OperationalStatusChangedEvent, RealtimeChangeEvent } from '@divoc/shared-types'
import { invalidateServerTopics } from '@divoc/realtime-client'

const PAGE_LIMIT = 100
const OFFLINE_POLL_INTERVAL_MS = 60_000
const CLOCK_INTERVAL_MS = 15_000
const BOARD_STATUSES = ['assigned', 'in_progress'] as const satisfies readonly ReservationStatus[]

export interface UseOperationsBoardResult {
  reservations: ReservationSummary[]
  loading: boolean
  refreshing: boolean
  error: string
  connected: boolean
  lastSuccessfulSync: string | null
  driverLocations: Record<string, DriverLocation>
  now: number
  refresh: () => Promise<void>
}

async function fetchStatus(status: (typeof BOARD_STATUSES)[number]): Promise<ReservationSummary[]> {
  const firstPage = await api.reservations.list({ status, page: 1, limit: PAGE_LIMIT, operationalOnly: 1 })
  if (firstPage.meta.totalPages <= 1) return firstPage.data

  const remainingRequests: Array<Promise<Paginated<ReservationSummary>>> = []
  for (let page = 2; page <= firstPage.meta.totalPages; page += 1) {
    remainingRequests.push(api.reservations.list({ status, page, limit: PAGE_LIMIT, operationalOnly: 1 }))
  }
  const remainingPages = await Promise.all(remainingRequests)
  return [firstPage, ...remainingPages].flatMap(result => result.data)
}

async function fetchOperations(): Promise<ReservationSummary[]> {
  const groups = await Promise.all(BOARD_STATUSES.map(fetchStatus))
  const unique = new Map<string, ReservationSummary>()
  for (const reservation of groups.flat()) unique.set(reservation.id, reservation)
  return sortOperations([...unique.values()])
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'No se pudieron actualizar las operaciones.'
}

function validReportedAt(value: string | null | undefined): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value))
}

function hydrateDriverLocations(
  reservations: readonly ReservationSummary[],
  current: Record<string, DriverLocation>,
): Record<string, DriverLocation> {
  const hydrated: Record<string, DriverLocation> = {}

  for (const reservation of reservations) {
    const driver = reservation.driver
    if (!driver) continue

    const existing = current[driver.id]
    const coordinates = parseCoordinates(driver.lastLat, driver.lastLng)
    const persisted = coordinates && validReportedAt(driver.lastLocationAt)
      ? { lat: coordinates[0], lng: coordinates[1], reportedAt: driver.lastLocationAt }
      : null

    if (existing && (!persisted || Date.parse(existing.reportedAt) >= Date.parse(persisted.reportedAt))) {
      hydrated[driver.id] = existing
    } else if (persisted) {
      hydrated[driver.id] = persisted
    }
  }

  return hydrated
}

export function useOperationsBoard(): UseOperationsBoardResult {
  const socket = useOpsSocket()
  const [reservations, setReservations] = useState<ReservationSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [connected, setConnected] = useState(socket?.connected ?? false)
  const [lastSuccessfulSync, setLastSuccessfulSync] = useState<string | null>(null)
  const [driverLocations, setDriverLocations] = useState<Record<string, DriverLocation>>({})
  const [now, setNow] = useState(Date.now())

  const mountedRef = useRef(true)
  const generationRef = useRef(0)
  const hasSuccessfulSnapshotRef = useRef(false)
  const inFlightRef = useRef<Promise<void> | null>(null)
  const refreshQueuedRef = useRef(false)

  const runSingleRefresh = useCallback(async () => {
    const generation = ++generationRef.current
    if (hasSuccessfulSnapshotRef.current) setRefreshing(true)
    else setLoading(true)

    try {
      const nextReservations = await fetchOperations()
      if (!mountedRef.current || generation !== generationRef.current) return

      setReservations(nextReservations)
      setDriverLocations(current => hydrateDriverLocations(nextReservations, current))
      setLastSuccessfulSync(new Date().toISOString())
      setError('')
      hasSuccessfulSnapshotRef.current = true
    } catch (caught) {
      if (!mountedRef.current || generation !== generationRef.current) return
      setError(errorMessage(caught))
    } finally {
      if (mountedRef.current && generation === generationRef.current) {
        setLoading(false)
        setRefreshing(false)
      }
    }
  }, [])

  const refresh = useCallback((): Promise<void> => {
    if (inFlightRef.current) {
      refreshQueuedRef.current = true
      return inFlightRef.current
    }

    const task = (async () => {
      do {
        refreshQueuedRef.current = false
        await runSingleRefresh()
      } while (mountedRef.current && refreshQueuedRef.current)
    })().finally(() => {
      inFlightRef.current = null
    })

    inFlightRef.current = task
    return task
  }, [runSingleRefresh])

  useEffect(() => {
    mountedRef.current = true
    void refresh()
    return () => {
      mountedRef.current = false
      generationRef.current += 1
      refreshQueuedRef.current = false
    }
  }, [refresh])

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), CLOCK_INTERVAL_MS)
    return () => window.clearInterval(interval)
  }, [])

  useEffect(() => {
    if (connected) return
    let timer: number | undefined
    let stopped = false
    const schedule = () => {
      const jitter = Math.round(OFFLINE_POLL_INTERVAL_MS * (Math.random() * 0.2 - 0.1))
      timer = window.setTimeout(() => {
        if (!stopped && document.visibilityState === 'visible') void refresh()
        if (!stopped) schedule()
      }, OFFLINE_POLL_INTERVAL_MS + jitter)
    }
    schedule()
    return () => {
      stopped = true
      if (timer) window.clearTimeout(timer)
    }
  }, [connected, refresh])

  useEffect(() => {
    if (!socket) {
      setConnected(false)
      return
    }

    setConnected(socket.connected)

    const onConnect = () => {
      setConnected(true)
      void refresh()
    }
    const onDisconnect = () => setConnected(false)
    let reservationRefreshTimer: number | undefined
    const scheduleReservationRefresh = (topics: readonly RealtimeChangeEvent['topics'][number][]) => {
      void invalidateServerTopics(topics)
      if (reservationRefreshTimer) window.clearTimeout(reservationRefreshTimer)
      reservationRefreshTimer = window.setTimeout(() => { void refresh() }, 400)
    }
    const onEntityChanged = (event: RealtimeChangeEvent) => {
      if (!event.topics.includes('reservations')) return
      scheduleReservationRefresh(event.topics)
    }
    const onOperationalStatusChanged = (payload: OperationalStatusChangedEvent) => {
      setReservations(current => sortOperations(current.map(reservation => (
        reservation.id === payload.id
          ? { ...reservation, operationalStatus: payload.to, status: payload.administrativeStatus }
          : reservation
      ))))
      // The targeted event is emitted after the database transaction commits.
      // Reconcile even if the newer generic event is unavailable or delayed.
      scheduleReservationRefresh(['reservations', 'itineraries', 'dashboard'])
    }
    const onWaitingTimeRegistered = () => {
      scheduleReservationRefresh(['reservations'])
    }
    const onDriverLocation = (payload: {
      driverId: string
      lat: number
      lng: number
      reportedAt: string
    }) => {
      const coordinates = parseCoordinates(payload.lat, payload.lng)
      if (!payload.driverId || !coordinates || !validReportedAt(payload.reportedAt)) return
      setDriverLocations(current => ({
        ...current,
        [payload.driverId]: {
          lat: coordinates[0],
          lng: coordinates[1],
          reportedAt: payload.reportedAt,
        },
      }))
      setNow(Date.now())
    }

    socket.on('connect', onConnect)
    socket.on('disconnect', onDisconnect)
    socket.on('entity:changed', onEntityChanged)
    socket.on('reservation:operational_status_changed', onOperationalStatusChanged)
    socket.on('reservation:waiting_time_registered', onWaitingTimeRegistered)
    socket.on('driver:location', onDriverLocation)

    return () => {
      socket.off('connect', onConnect)
      socket.off('disconnect', onDisconnect)
      socket.off('entity:changed', onEntityChanged)
      socket.off('reservation:operational_status_changed', onOperationalStatusChanged)
      socket.off('reservation:waiting_time_registered', onWaitingTimeRegistered)
      socket.off('driver:location', onDriverLocation)
      if (reservationRefreshTimer) window.clearTimeout(reservationRefreshTimer)
    }
  }, [refresh, socket])

  return {
    reservations,
    loading,
    refreshing,
    error,
    connected,
    lastSuccessfulSync,
    driverLocations,
    now,
    refresh,
  }
}
