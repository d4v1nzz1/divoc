import { useCallback, useEffect, useRef, useState } from 'react'
import { useOpsSocket } from '@/contexts/RealtimeContext'
import { api } from '@/lib/api'
import {
  parseCoordinates,
  sortOperations,
  type DriverLocation,
} from '@/lib/operations'
import type { Paginated, ReservationStatus, ReservationSummary } from '@/types'

const PAGE_LIMIT = 100
const OFFLINE_POLL_INTERVAL_MS = 15_000
const CLOCK_INTERVAL_MS = 15_000
const BOARD_STATUSES = ['assigned', 'in_progress'] as const satisfies readonly ReservationStatus[]

const RESERVATION_REFRESH_EVENTS = [
  'reservation:created',
  'reservation:updated',
  'reservation:status_changed',
  'reservation:operational_status_changed',
  'reservation:stop_updated',
  'reservation:first_passenger_contact',
  'reservation:driver_confirmed',
  'reservation:waiting_time_registered',
  'reservation:authorized_amount_set',
  'reservation:financial_closed',
  'reservation:payment_collected',
] as const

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
  const firstPage = await api.reservations.list({ status, page: 1, limit: PAGE_LIMIT })
  if (firstPage.meta.totalPages <= 1) return firstPage.data

  const remainingRequests: Array<Promise<Paginated<ReservationSummary>>> = []
  for (let page = 2; page <= firstPage.meta.totalPages; page += 1) {
    remainingRequests.push(api.reservations.list({ status, page, limit: PAGE_LIMIT }))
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
    const interval = window.setInterval(() => { void refresh() }, OFFLINE_POLL_INTERVAL_MS)
    return () => window.clearInterval(interval)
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
    const onReservationChanged = () => { void refresh() }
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
    for (const event of RESERVATION_REFRESH_EVENTS) socket.on(event, onReservationChanged)
    socket.on('driver:location', onDriverLocation)

    return () => {
      socket.off('connect', onConnect)
      socket.off('disconnect', onDisconnect)
      for (const event of RESERVATION_REFRESH_EVENTS) socket.off(event, onReservationChanged)
      socket.off('driver:location', onDriverLocation)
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
