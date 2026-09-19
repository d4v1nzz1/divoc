import { useEffect, useMemo, useRef, useState } from 'react'
import { GoogleRouteMap, type GoogleRouteMarker } from '@divoc/ui'
import type {
  MapsRuntimeConfig,
  PassengerTrip,
  RouteCoordinate,
  RouteView,
} from '@divoc/shared-types'
import { AlertTriangle, ArrowRight, CarFront, Check, ExternalLink, Info, LoaderCircle, LocateFixed, MapPin, RotateCw } from 'lucide-react'
import { fetchMapsConfig, fetchPassengerRoute } from '@/lib/api'
import { useI18n } from '@/i18n'

interface Props {
  trip: PassengerTrip
  token: string
  liveDriverLocation: RouteCoordinate | null
  refreshKey: number
}

function validCoordinate(lat: number | null, lng: number | null): RouteCoordinate | null {
  if (lat === null || lng === null) return null
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null
  return { lat, lng }
}

function routeDistance(route: RouteView): string {
  const distance = route.distanceMeters >= 1_000
    ? `${(route.distanceMeters / 1_000).toFixed(1)} km`
    : `${route.distanceMeters} m`
  return distance
}

export default function RouteMap({ trip, token, liveDriverLocation, refreshKey }: Props) {
  const { t } = useI18n()
  const [config, setConfig] = useState<MapsRuntimeConfig | null>(null)
  const [route, setRoute] = useState<RouteView | null>(null)
  const [configError, setConfigError] = useState('')
  const [routeError, setRouteError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [mapReady, setMapReady] = useState(false)
  const [viewportRevision, setViewportRevision] = useState(0)
  const mapFrame = useRef<HTMLDivElement>(null)
  const pickup = validCoordinate(trip.pickupLat, trip.pickupLng)
  const dropoff = validCoordinate(trip.dropoffLat, trip.dropoffLng)

  useEffect(() => {
    let active = true
    setConfig(null)
    setConfigError('')
    setMapReady(false)
    fetchMapsConfig()
      .then(value => {
        if (!active) return
        setConfig(value)
        if (!value.available) setConfigError(t('mapUnavailable'))
      })
      .catch(() => {
        if (active) setConfigError(t('mapConfigError'))
      })
    return () => { active = false }
  }, [attempt, t])

  useEffect(() => {
    let active = true
    fetchPassengerRoute(token)
      .then(value => {
        if (!active) return
        setRoute(value)
        setRouteError('')
      })
      .catch(() => {
        if (active) setRouteError(t('routeError'))
      })
    return () => { active = false }
  }, [attempt, refreshKey, t, token])

  const currentDriver = liveDriverLocation ?? route?.driverLocation ?? null
  const hasRoute = (route?.path.length ?? 0) > 1
  const externalMapUrl = `https://www.google.com/maps/dir/?${new URLSearchParams({
    api: '1',
    origin: pickup ? `${pickup.lat},${pickup.lng}` : trip.pickup,
    destination: dropoff ? `${dropoff.lat},${dropoff.lng}` : trip.dropoff,
    travelmode: 'driving',
  })}`
  const markers = useMemo<GoogleRouteMarker[]>(() => {
    const result: GoogleRouteMarker[] = []
    if (pickup) result.push({ id: 'pickup', position: pickup, title: `${t('origin')} · ${trip.pickup}`, kind: 'pickup' })
    if (dropoff) result.push({ id: 'dropoff', position: dropoff, title: `${t('destination')} · ${trip.dropoff}`, kind: 'dropoff' })
    if (currentDriver) result.push({ id: 'driver', position: currentDriver, title: t('recentVehicle'), kind: 'driver' })
    return result
  }, [currentDriver, dropoff, pickup, t, trip.dropoff, trip.pickup])

  const trail = useMemo(() => {
    const points = [...(route?.trail ?? [])]
    if (liveDriverLocation) points.push(liveDriverLocation)
    return points
  }, [liveDriverLocation, route?.trail])

  return (
    <section className="journey-section" aria-label={t('routeEyebrow')}>
      <RouteSummary trip={trip} route={route} canFit={mapReady && !configError} onFit={() => {
        setViewportRevision(value => value + 1)
        mapFrame.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' })
      }} />
      <div className="map-panel">
      <div ref={mapFrame} className={`relative w-full ${configError ? '' : 'map-viewport'}`}>
        {config?.available && !configError && (
          <GoogleRouteMap
            key={attempt}
            apiKey={config.browserKey}
            mapId={config.mapId}
            routePath={route?.path ?? []}
            trail={trail}
            markers={markers}
            viewportKey={`${trip.folio}:${hasRoute}:${viewportRevision}`}
            gestureHandling="cooperative"
            colorScheme="DARK"
            className="h-full w-full"
            routeColor="#C9A961"
            trailColor="#38bdf8"
            ariaLabel={t('mapAria')}
            onReady={() => setMapReady(true)}
            onError={() => setConfigError(t('mapsInitError'))}
          />
        )}

        {!mapReady && !configError && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3 bg-divoc-night text-sm text-dark-passenger-content-secondary" role="status">
            <LoaderCircle className="h-6 w-6 animate-spin text-divoc-gold" aria-hidden="true" />
            <span>{t('mapLoading')}</span>
          </div>
        )}

        {configError && (
          <div className="m-4 rounded-2xl border border-divoc-gold/25 bg-divoc-gold/5 p-5 sm:m-5">
            <div className="flex items-start gap-3" role="alert">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-divoc-gold" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-white">{t('mapUnavailable')}</p>
                <p className="mt-1 text-sm leading-6 text-dark-passenger-content-secondary">{t('mapRetryHelp')}</p>
              </div>
            </div>
            <button type="button" onClick={() => setAttempt(value => value + 1)} className="mt-4 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-divoc-gold/40 px-4 py-2 text-sm font-semibold text-divoc-gold transition hover:bg-divoc-gold/10">
              <RotateCw className="h-4 w-4" aria-hidden="true" />{t('retry')}
            </button>
          </div>
        )}
      </div>
      <div className="map-footer">
        <a href={externalMapUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-lg text-xs font-medium text-divoc-gold underline-offset-4 hover:underline">
          {t('openGoogleMaps')}<ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
        {mapReady && !configError && (
          <details className="map-guide">
          <summary><Info className="h-4 w-4" aria-hidden="true" />{t('mapLegend')}</summary>
          <div className="map-guide-content">
          <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-dark-passenger-content-secondary">
            <span className="inline-flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />{t('origin')}</span>
            <span className="inline-flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-red-600" />{t('destination')}</span>
            {currentDriver && <span className="inline-flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-divoc-blue" />{t('recentVehicle')}</span>}
          </div>
          {hasRoute && <p className="mt-2 text-[11px] leading-5 text-dark-passenger-content-secondary">{t(currentDriver ? 'driverMapHelp' : 'routeMapHelp')}</p>}
          </div>
          </details>
        )}
        {routeError && !configError && (
          <div className="col-span-2 flex flex-wrap items-center justify-between gap-2 text-sm text-amber-100" role="status">
            <p>{t('routeError')}</p>
            <button type="button" onClick={() => setAttempt(value => value + 1)} className="min-h-11 rounded-lg px-3 font-semibold text-divoc-gold hover:bg-white/5">{t('retry')}</button>
          </div>
        )}
      </div>
      </div>
    </section>
  )
}

function RouteSummary({ trip, route, canFit, onFit }: { trip: PassengerTrip; route: RouteView | null; canFit: boolean; onFit: () => void }) {
  const { t } = useI18n()
  return (
    <div className="route-summary">
      <div className="route-toolbar">
        <div className="flex min-w-0 items-center gap-3">
          <span className="route-icon"><CarFront className="h-5 w-5" aria-hidden="true" /></span>
          <div className="min-w-0">
          <h2 className="text-sm font-medium text-white sm:text-base">{t('roadRoute')}</h2>
          {route && (
            <p className="mt-1 flex items-center gap-1.5 text-xs font-medium text-divoc-gold">
              {t('approxMinutes', { distance: routeDistance(route), minutes: Math.max(1, Math.round(route.durationSeconds / 60)) })}
            </p>
          )}
          </div>
        </div>
        <button type="button" disabled={!canFit} onClick={onFit} className="passenger-action action-outline route-fit">
          <LocateFixed className="h-5 w-5 shrink-0 text-blue-300" aria-hidden="true" /><span>{t('fitRoute')}</span><ArrowRight className="hidden h-5 w-5 shrink-0 text-blue-300 sm:block" aria-hidden="true" />
        </button>
      </div>

      <div className={`journey-timeline ${trip.status === 'in_progress' ? 'is-travelling' : ''} ${trip.status === 'completed' ? 'is-completed' : ''}`}>
        <div className="journey-line" aria-hidden="true" />
        <div className="journey-origin">
          <span className="journey-node origin-node" aria-hidden="true"><span /></span>
          <p className="journey-label">{t('origin')}</p>
          <p className="journey-address">{trip.pickup}</p>
        </div>
        {(trip.status === 'in_progress' || trip.status === 'completed') && <div className="journey-stage">
          <span className="journey-node stage-node" aria-hidden="true">{trip.status === 'completed' ? <Check className="h-5 w-5" /> : <CarFront className="h-5 w-5" />}</span>
          <p className="mt-2 text-[11px] font-medium text-blue-100">{t(trip.status === 'completed' ? 'completedLabel' : 'enRoute')}</p>
        </div>}
        <div className="journey-destination">
          <span className="journey-node destination-node" aria-hidden="true"><MapPin className="h-4 w-4" /></span>
          <p className="journey-label">{t('destination')}</p>
          <p className="journey-address">{trip.dropoff}</p>
        </div>
      </div>
    </div>
  )
}
