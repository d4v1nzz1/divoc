import { Suspense, lazy, useCallback, useEffect, useState } from 'react'
import { io as socketIO } from 'socket.io-client'
import { CloudOff, LockKeyhole, Radio, RotateCw, WifiOff } from 'lucide-react'
import type { PassengerTrip, RouteCoordinate } from '@divoc/shared-types'
import { fetchTrip, isTokenRejected } from './lib/api'
import LoadingScreen from './components/LoadingScreen'
import TripStatus from './components/TripStatus'
import TripDetails from './components/TripDetails'
import DriverCard from './components/DriverCard'
import ChangeRequestForm from './components/ChangeRequestForm'
import LanguageSwitcher from './components/LanguageSwitcher'
import { useI18n } from './i18n'
import { useQueryClient } from '@tanstack/react-query'
import { createRealtimeInvalidator } from '@divoc/realtime-client'
import type { RealtimeChangeEvent } from '@divoc/shared-types'
import { useMemo } from 'react'

/**
 * Google Maps is not needed above the fold. Splitting it out lets the status block, the
 * trip details and the socket connection render on the first payload; the map
 * arrives on a second request (UX-193). The realtime wiring below is unaffected
 * — the socket lives in this component and never touches the map.
 */
const RouteMap = lazy(() => import('./components/RouteMap'))

/**
 * `invalid` is a dead end and must be reserved for a token the API actually
 * rejected. `error` covers every recoverable failure and always offers a retry.
 */
type AppState = 'loading' | 'loaded' | 'invalid' | 'error'
type ConnectionState = 'connecting' | 'connected' | 'offline'

const ACTIVE_STATUSES = ['pending', 'confirmed', 'assigned', 'in_progress']
const DRIVER_STATUSES = ['assigned', 'in_progress']

function extractToken(): string | null {
  const match = window.location.pathname.match(/\/viaje\/([a-f0-9]{64})/)
  return match ? match[1] : null
}

export default function App() {
  const { t } = useI18n()
  const [state, setState] = useState<AppState>('loading')
  const [trip, setTrip] = useState<PassengerTrip | null>(null)
  const [connection, setConnection] = useState<ConnectionState>('connecting')
  const [attempt, setAttempt] = useState(0)
  const [liveDriverLocation, setLiveDriverLocation] = useState<RouteCoordinate | null>(null)
  const [routeRefreshKey, setRouteRefreshKey] = useState(0)
  const token = extractToken()
  const queryClient = useQueryClient()
  const invalidator = useMemo(() => createRealtimeInvalidator(queryClient), [queryClient])

  const retry = useCallback(() => setAttempt(current => current + 1), [])

  useEffect(() => {
    if (!token) {
      setState('invalid')
      return
    }
    let cancelled = false
    setState('loading')
    fetchTrip(token)
      .then(result => {
        if (cancelled) return
        setTrip(result)
        setState('loaded')
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setState(isTokenRejected(err) ? 'invalid' : 'error')
      })
    return () => {
      cancelled = true
    }
  }, [token, attempt])

  useEffect(() => {
    if (!token || state !== 'loaded') return
    const socket = socketIO('/passenger', {
      auth: { token },
      transports: ['websocket', 'polling'],
    })
    let refreshTimer: ReturnType<typeof setTimeout> | undefined
    const scheduleRefresh = () => {
      if (refreshTimer) clearTimeout(refreshTimer)
      refreshTimer = setTimeout(() => {
        fetchTrip(token).then(setTrip).catch(() => undefined)
      }, 400)
    }

    socket.on('connect', () => { setConnection('connected'); invalidator.reconcile() })
    socket.on('disconnect', () => setConnection('offline'))
    socket.on('connect_error', () => setConnection('offline'))
    socket.on('trip:status_changed', (data: { status: PassengerTrip['status']; reason?: string }) => {
      // Apply the transition immediately, then reload the trip so that data
      // which only arrives with the new status (driver, vehicle) shows up too.
      setTrip(previous => previous
        ? {
            ...previous,
            status: data.status,
            ...(data.reason ? { cancellationReason: data.reason } : {}),
          }
        : previous
      )
      scheduleRefresh()
    })
    socket.on('driver:location', (data: { lat: number; lng: number; reportedAt: string }) => {
      if (!Number.isFinite(data.lat) || !Number.isFinite(data.lng)) return
      setLiveDriverLocation({ lat: data.lat, lng: data.lng })
      setRouteRefreshKey(Math.floor(Date.parse(data.reportedAt) / 60_000))
    })
    socket.on('entity:changed', (event: RealtimeChangeEvent) => {
      invalidator.enqueue(event)
      if (!event.topics.some(topic => ['reservations', 'itineraries'].includes(topic))) return
      scheduleRefresh()
    })

    return () => {
      if (refreshTimer) clearTimeout(refreshTimer)
      socket.disconnect()
    }
  }, [invalidator, token, state])

  useEffect(() => () => invalidator.dispose(), [invalidator])

  useEffect(() => {
    if (connection !== 'offline' || state !== 'loaded' || !token) return
    let timer: ReturnType<typeof setTimeout> | undefined
    let stopped = false
    const schedule = () => {
      const jitter = Math.round(60_000 * (Math.random() * 0.2 - 0.1))
      timer = setTimeout(() => {
        if (!stopped && document.visibilityState === 'visible') {
          fetchTrip(token).then(setTrip).catch(() => undefined)
        }
        if (!stopped) schedule()
      }, 60_000 + jitter)
    }
    schedule()
    return () => {
      stopped = true
      if (timer) clearTimeout(timer)
    }
  }, [connection, state, token])

  if (state === 'loading') return <LoadingScreen />

  if (state === 'error') {
    return (
      <NoticeScreen
        icon={CloudOff}
        iconClass="text-amber-300"
        frameClass="border border-amber-400/15 bg-amber-400/5"
        title={t('loadErrorTitle')}
        description={t('loadErrorBody')}
      >
        <button
          type="button"
          onClick={retry}
          className="mt-6 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-divoc-gold px-4 py-3 text-sm font-semibold text-divoc-night transition hover:bg-divoc-gold-2"
        >
          <RotateCw className="h-4 w-4" aria-hidden="true" />
          {t('retry')}
        </button>
      </NoticeScreen>
    )
  }

  if (state === 'invalid' || !trip) {
    return (
      <NoticeScreen
        icon={LockKeyhole}
        iconClass="text-red-300"
        frameClass="border border-red-400/15 bg-red-400/5"
        title={t('invalidTitle')}
        description={t('invalidBody')}
      />
    )
  }

  const showDriver = DRIVER_STATUSES.includes(trip.status) && trip.driver && trip.vehicle
  const showChangeRequest = ACTIVE_STATUSES.includes(trip.status) && trip.status !== 'pending'

  return (
    <div className="cockpit-bg min-h-dvh">
      <header className="relative z-[1000] border-b border-white/[0.07] bg-divoc-night/65 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-4">
            <img src="/divoc-wordmark.svg" alt="DIVOC" width={347} height={88} className="h-auto w-20 shrink-0 brightness-0 invert sm:w-28" />
            <span className="hidden h-5 w-px bg-white/10 sm:block" />
            <span className="hidden text-xs text-dark-passenger-content-secondary sm:block">{t('executiveService')}</span>
          </div>
          <div className="flex items-center gap-2">
            <LanguageSwitcher compact />
            <ConnectionBadge state={connection} />
            <span className="rounded-full border border-white/10 bg-white/[0.035] px-3 py-1.5 font-mono text-[10px] tracking-wide text-white/75 sm:text-xs">
              {trip.folio}
            </span>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-7xl px-4 py-5 sm:px-6 sm:py-8 lg:px-8 lg:py-10">
        <div className={`trip-workspace animate-fade-in-up ${showDriver ? '' : 'without-driver'}`}>
          <div className="workspace-overview">
            <TripStatus status={trip.status} passengerName={trip.passengerName} />
          </div>

          <div className="workspace-route">
            <Suspense fallback={<MapPlaceholder />}>
              <RouteMap
                trip={trip}
                token={token!}
                liveDriverLocation={liveDriverLocation}
                refreshKey={routeRefreshKey}
              />
            </Suspense>
          </div>

          {showDriver && (
            <div className="workspace-driver">
              <DriverCard driver={trip.driver!} vehicle={trip.vehicle!} />
            </div>
          )}

          <div className="workspace-details">
            <TripDetails trip={trip} />
          </div>

          {showChangeRequest && token && (
            <div className="workspace-request">
              <ChangeRequestForm token={token} />
            </div>
          )}
        </div>

        <footer className="flex flex-col items-center justify-between gap-2 pb-3 pt-8 text-center text-[11px] text-dark-passenger-content-secondary sm:flex-row sm:text-left">
          <span>{t('executiveService')} · DIVOC</span>
          <span>{t('privateLink')}</span>
        </footer>
      </main>
    </div>
  )
}

/**
 * Suspense fallback for the lazily loaded map. Reserves the map viewport's own
 * height at each breakpoint so the second payload does not shove the details
 * card down the page, and announces itself so the wait is not silent.
 */
function MapPlaceholder() {
  const { t } = useI18n()
  return (
    <section
      className="glass-card flex min-h-[22rem] items-center justify-center rounded-3xl sm:min-h-[27rem] lg:min-h-[32rem]"
      role="status"
      aria-busy="true"
    >
      <span className="text-sm text-dark-passenger-content-secondary">{t('mapLoading')}</span>
    </section>
  )
}

interface NoticeScreenProps {
  icon: typeof LockKeyhole
  iconClass: string
  frameClass: string
  title: string
  description: string
  children?: React.ReactNode
}

function NoticeScreen({ icon: Icon, iconClass, frameClass, title, description, children }: NoticeScreenProps) {
  return (
    <div className="cockpit-bg relative flex min-h-dvh items-center justify-center px-5 py-10">
      <div className="absolute right-5 top-5"><LanguageSwitcher /></div>
      <main className="glass-card w-full max-w-md rounded-3xl p-7 text-center sm:p-9">
        <img src="/divoc-wordmark.svg" alt="DIVOC" width={347} height={88} className="mx-auto h-auto w-36 brightness-0 invert" />
        <div className={`mx-auto my-6 flex h-14 w-14 items-center justify-center rounded-2xl ${frameClass}`}>
          <Icon className={`h-6 w-6 ${iconClass}`} aria-hidden="true" />
        </div>
        <h1 className="text-base font-semibold text-white">{title}</h1>
        <p className="mx-auto mt-2 max-w-xs text-sm leading-6 text-white/75">{description}</p>
        {children}
      </main>
    </div>
  )
}

function ConnectionBadge({ state }: { state: ConnectionState }) {
  const { t } = useI18n()
  const connected = state === 'connected'
  const Icon = connected ? Radio : WifiOff
  const label = connected ? t('live') : state === 'connecting' ? t('connecting') : t('offline')

  return (
    <div
      className={`hidden items-center gap-1.5 rounded-full border px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] sm:flex ${
        connected
          ? 'border-emerald-400/15 bg-emerald-400/[0.07] text-emerald-300'
          : 'border-white/10 bg-white/[0.035] text-dark-passenger-content-secondary'
      }`}
      title={connected
        ? t('liveTitle')
        : t('connectingTitle')}
    >
      <Icon className={`h-3 w-3 ${connected ? 'animate-pulse-slow' : ''}`} aria-hidden="true" />
      {label}
    </div>
  )
}
