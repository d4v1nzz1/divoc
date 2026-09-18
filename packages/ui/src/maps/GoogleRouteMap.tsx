/// <reference types="google.maps" />

import { useEffect, useRef, useState } from 'react'
import type { RouteCoordinate } from '@divoc/shared-types'

const DEFAULT_CENTER = { lat: 31.755, lng: -106.485 }
const GOOGLE_MAPS_CALLBACK = '__divocGoogleMapsReady'
let mapsLoader: Promise<void> | null = null
let loadedKey: string | null = null

type GoogleMapsWindow = Window & {
  __divocGoogleMapsReady?: () => void
}

export interface GoogleRouteMarker {
  id: string
  position: RouteCoordinate
  title: string
  kind: 'pickup' | 'dropoff' | 'driver'
  onClick?: () => void
}

export interface GoogleRoutePath {
  id: string
  path: RouteCoordinate[]
}

interface Props {
  apiKey: string
  mapId: string
  routePath: RouteCoordinate[]
  alternativeRoutes?: GoogleRoutePath[]
  trail?: RouteCoordinate[]
  markers: GoogleRouteMarker[]
  waypoints?: RouteCoordinate[]
  editMode?: boolean
  viewportKey: string
  className?: string
  routeColor?: string
  trailColor?: string
  ariaLabel: string
  gestureHandling?: google.maps.MapOptions['gestureHandling']
  colorScheme?: 'LIGHT' | 'DARK'
  onReady?: () => void
  onError?: () => void
  onMapClick?: (position: RouteCoordinate) => void
  onWaypointMove?: (index: number, position: RouteCoordinate) => void
  onAlternativeRouteClick?: (id: string) => void
}

function loadGoogleMaps(apiKey: string): Promise<void> {
  if (window.google?.maps) return Promise.resolve()
  if (mapsLoader && loadedKey === apiKey) return mapsLoader
  loadedKey = apiKey
  const loader = new Promise<void>((resolve, reject) => {
    const mapsWindow = window as GoogleMapsWindow
    // A failed script must be removed so the next mount can actually retry.
    document.querySelector<HTMLScriptElement>('script[data-divoc-google-maps]')?.remove()
    const timeout = window.setTimeout(() => fail(), 15_000)
    const fail = () => {
      window.clearTimeout(timeout)
      delete mapsWindow[GOOGLE_MAPS_CALLBACK]
      script.remove()
      reject(new Error('Google Maps script failed'))
    }
    mapsWindow[GOOGLE_MAPS_CALLBACK] = () => {
      window.clearTimeout(timeout)
      delete mapsWindow[GOOGLE_MAPS_CALLBACK]
      resolve()
    }
    const script = document.createElement('script')
    script.dataset.divocGoogleMaps = 'true'
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&libraries=marker&loading=async&v=weekly&callback=${GOOGLE_MAPS_CALLBACK}`
    script.async = true
    script.defer = true
    script.onerror = fail
    document.head.appendChild(script)
  }).catch(error => {
    mapsLoader = null
    loadedKey = null
    throw error
  })
  mapsLoader = loader
  return loader
}

function markerElement(kind: GoogleRouteMarker['kind']): HTMLElement {
  const colors = {
    pickup: { fill: '#059669', ring: '#ffffff', size: 16 },
    dropoff: { fill: '#dc2626', ring: '#ffffff', size: 16 },
    driver: { fill: '#0B74D1', ring: '#0B1B2B', size: 20 },
  } as const
  const style = colors[kind]
  const element = document.createElement('div')
  element.style.cssText = [
    `width:${style.size}px`,
    `height:${style.size}px`,
    'border-radius:9999px',
    `background:${style.fill}`,
    `border:3px solid ${style.ring}`,
    'box-shadow:0 2px 8px rgba(15,23,42,.45)',
  ].join(';')
  return element
}

function waypointElement(index: number): HTMLElement {
  const element = document.createElement('div')
  element.textContent = String(index + 1)
  element.style.cssText = [
    'width:24px',
    'height:24px',
    'border-radius:9999px',
    'display:flex',
    'align-items:center',
    'justify-content:center',
    'background:#9a7b28',
    'border:3px solid #ffffff',
    'box-shadow:0 2px 8px rgba(15,23,42,.5)',
    'color:#ffffff',
    'font:700 11px/1 system-ui,sans-serif',
    'cursor:grab',
  ].join(';')
  return element
}

function advancedMarkerPosition(
  value: google.maps.LatLng | google.maps.LatLngLiteral | google.maps.LatLngAltitudeLiteral | google.maps.LatLngAltitude | null | undefined,
): RouteCoordinate | null {
  if (!value) return null
  const latitude = typeof value.lat === 'function' ? value.lat() : value.lat
  const longitude = typeof value.lng === 'function' ? value.lng() : value.lng
  return Number.isFinite(latitude) && Number.isFinite(longitude)
    ? { lat: latitude, lng: longitude }
    : null
}

export default function GoogleRouteMap({
  apiKey,
  mapId,
  routePath,
  alternativeRoutes = [],
  trail = [],
  markers,
  waypoints = [],
  editMode = false,
  viewportKey,
  className,
  routeColor = '#9a7b28',
  trailColor = '#0B74D1',
  ariaLabel,
  gestureHandling = 'greedy',
  colorScheme = 'LIGHT',
  onReady,
  onError,
  onMapClick,
  onWaypointMove,
  onAlternativeRouteClick,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<google.maps.Map | null>(null)
  const overlaysRef = useRef<Array<{ setMap(map: google.maps.Map | null): void }>>([])
  const markerOverlaysRef = useRef<google.maps.marker.AdvancedMarkerElement[]>([])
  const lastViewportKeyRef = useRef('')
  const [ready, setReady] = useState(false)
  const callbacksRef = useRef({ onError, onReady })
  callbacksRef.current = { onError, onReady }

  useEffect(() => {
    let cancelled = false
    let tilesListener: google.maps.MapsEventListener | undefined
    let readyTimeout: ReturnType<typeof setTimeout> | undefined
    lastViewportKeyRef.current = ''
    loadGoogleMaps(apiKey)
      .then(async () => {
        if (cancelled || !containerRef.current) return
        const { Map } = await google.maps.importLibrary('maps') as google.maps.MapsLibrary
        const { ColorScheme } = await google.maps.importLibrary('core') as google.maps.CoreLibrary
        await google.maps.importLibrary('marker')
        if (cancelled || !containerRef.current) return
        mapRef.current = new Map(containerRef.current, {
          center: routePath[0] ?? markers[0]?.position ?? DEFAULT_CENTER,
          zoom: 11,
          mapId,
          colorScheme: ColorScheme[colorScheme],
          streetViewControl: false,
          mapTypeControl: false,
          fullscreenControl: false,
          clickableIcons: false,
          gestureHandling,
        })
        tilesListener = google.maps.event.addListenerOnce(mapRef.current, 'tilesloaded', () => {
          clearTimeout(readyTimeout)
          if (!cancelled) callbacksRef.current.onReady?.()
        })
        readyTimeout = setTimeout(() => {
          if (!cancelled) callbacksRef.current.onError?.()
        }, 20_000)
        setReady(true)
      })
      .catch(error => {
        console.error('DIVOC Google Maps initialization failed', error)
        if (!cancelled) callbacksRef.current.onError?.()
      })
    return () => {
      cancelled = true
      clearTimeout(readyTimeout)
      tilesListener?.remove()
      mapRef.current = null
      setReady(false)
    }
  }, [apiKey, mapId, gestureHandling, colorScheme])

  useEffect(() => {
    mapRef.current?.setOptions({ draggableCursor: editMode ? 'crosshair' : null })
  }, [editMode])

  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return

    for (const overlay of overlaysRef.current) overlay.setMap(null)
    for (const marker of markerOverlaysRef.current) marker.map = null
    overlaysRef.current = []
    markerOverlaysRef.current = []

    for (const candidate of alternativeRoutes) {
      if (candidate.path.length < 2) continue
      const alternative = new google.maps.Polyline({
        map,
        path: candidate.path,
        strokeColor: '#64748b',
        strokeOpacity: 0.72,
        strokeWeight: 5,
        zIndex: 1,
        clickable: Boolean(onAlternativeRouteClick),
      })
      if (onAlternativeRouteClick) {
        alternative.addListener('click', () => onAlternativeRouteClick(candidate.id))
      }
      overlaysRef.current.push(alternative)
    }

    if (routePath.length >= 2) {
      const route = new google.maps.Polyline({
        map,
        path: routePath,
        strokeColor: routeColor,
        strokeOpacity: 0.95,
        strokeWeight: 5,
        zIndex: 2,
      })
      overlaysRef.current.push(route)
    }
    if (trail.length >= 2) {
      const actualTrail = new google.maps.Polyline({
        map,
        path: trail,
        strokeColor: trailColor,
        strokeOpacity: 0.8,
        strokeWeight: 4,
        zIndex: 3,
      })
      overlaysRef.current.push(actualTrail)
    }
    markerOverlaysRef.current = markers.map(marker => {
      const overlay = new google.maps.marker.AdvancedMarkerElement({
        map,
        position: marker.position,
        title: marker.title,
        content: markerElement(marker.kind),
        zIndex: marker.kind === 'driver' ? 10 : 5,
      })
      if (marker.onClick) overlay.addListener('click', marker.onClick)
      return overlay
    })
    for (const [index, waypoint] of waypoints.entries()) {
      const overlay = new google.maps.marker.AdvancedMarkerElement({
        map,
        position: waypoint,
        title: `Punto de paso ${index + 1}`,
        content: waypointElement(index),
        gmpDraggable: editMode,
        zIndex: 20,
      })
      if (editMode && onWaypointMove) {
        overlay.addListener('dragend', () => {
          const position = advancedMarkerPosition(overlay.position)
          if (position) onWaypointMove(index, position)
        })
      }
      markerOverlaysRef.current.push(overlay)
    }

    const mapClickListener = editMode && onMapClick
      ? map.addListener('click', (event: google.maps.MapMouseEvent) => {
          const latLng = event.latLng
          if (latLng) onMapClick({ lat: latLng.lat(), lng: latLng.lng() })
        })
      : null

    if (lastViewportKeyRef.current !== viewportKey) {
      const bounds = new google.maps.LatLngBounds()
      const fitPoints = (routePath.length > 0
        ? routePath
        : alternativeRoutes.flatMap(candidate => candidate.path)).concat(markers.map(marker => marker.position))
      for (const point of fitPoints) bounds.extend(point)
      if (!bounds.isEmpty()) {
        lastViewportKeyRef.current = viewportKey
        map.fitBounds(bounds, 56)
      }
    }

    return () => {
      for (const overlay of overlaysRef.current) overlay.setMap(null)
      for (const marker of markerOverlaysRef.current) marker.map = null
      overlaysRef.current = []
      markerOverlaysRef.current = []
      mapClickListener?.remove()
    }
  }, [
    alternativeRoutes,
    editMode,
    markers,
    onAlternativeRouteClick,
    onMapClick,
    onWaypointMove,
    ready,
    routeColor,
    routePath,
    trail,
    trailColor,
    viewportKey,
    waypoints,
  ])

  return <div ref={containerRef} className={className} role="region" aria-label={ariaLabel} />
}
