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

interface Props {
  apiKey: string
  mapId: string
  routePath: RouteCoordinate[]
  trail?: RouteCoordinate[]
  markers: GoogleRouteMarker[]
  viewportKey: string
  className?: string
  routeColor?: string
  trailColor?: string
  ariaLabel: string
  onError?: () => void
}

function loadGoogleMaps(apiKey: string): Promise<void> {
  if (window.google?.maps) return Promise.resolve()
  if (mapsLoader && loadedKey === apiKey) return mapsLoader
  loadedKey = apiKey
  const loader = new Promise<void>((resolve, reject) => {
    const mapsWindow = window as GoogleMapsWindow
    const existing = document.querySelector<HTMLScriptElement>('script[data-divoc-google-maps]')
    if (existing) {
      existing.addEventListener('error', () => reject(new Error('Google Maps script failed')), { once: true })
      return
    }
    mapsWindow[GOOGLE_MAPS_CALLBACK] = () => {
      delete mapsWindow[GOOGLE_MAPS_CALLBACK]
      resolve()
    }
    const script = document.createElement('script')
    script.dataset.divocGoogleMaps = 'true'
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&libraries=marker&loading=async&v=weekly&callback=${GOOGLE_MAPS_CALLBACK}`
    script.async = true
    script.defer = true
    script.onerror = () => {
      delete mapsWindow[GOOGLE_MAPS_CALLBACK]
      reject(new Error('Google Maps script failed'))
    }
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

export default function GoogleRouteMap({
  apiKey,
  mapId,
  routePath,
  trail = [],
  markers,
  viewportKey,
  className,
  routeColor = '#9a7b28',
  trailColor = '#0B74D1',
  ariaLabel,
  onError,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<google.maps.Map | null>(null)
  const overlaysRef = useRef<Array<{ setMap(map: google.maps.Map | null): void }>>([])
  const markerOverlaysRef = useRef<google.maps.marker.AdvancedMarkerElement[]>([])
  const lastViewportKeyRef = useRef('')
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let cancelled = false
    loadGoogleMaps(apiKey)
      .then(async () => {
        if (cancelled || !containerRef.current) return
        const { Map } = await google.maps.importLibrary('maps') as google.maps.MapsLibrary
        await google.maps.importLibrary('marker')
        if (cancelled || !containerRef.current) return
        mapRef.current = new Map(containerRef.current, {
          center: routePath[0] ?? markers[0]?.position ?? DEFAULT_CENTER,
          zoom: 11,
          mapId,
          streetViewControl: false,
          mapTypeControl: false,
          fullscreenControl: false,
          clickableIcons: false,
          gestureHandling: 'greedy',
        })
        setReady(true)
      })
      .catch(error => {
        console.error('DIVOC Google Maps initialization failed', error)
        if (!cancelled) onError?.()
      })
    return () => {
      cancelled = true
      mapRef.current = null
      setReady(false)
    }
  }, [apiKey, mapId])

  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return

    for (const overlay of overlaysRef.current) overlay.setMap(null)
    for (const marker of markerOverlaysRef.current) marker.map = null
    overlaysRef.current = []
    markerOverlaysRef.current = []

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

    if (lastViewportKeyRef.current !== viewportKey) {
      lastViewportKeyRef.current = viewportKey
      const bounds = new google.maps.LatLngBounds()
      const fitPoints = routePath.length > 0 ? routePath : markers.map(marker => marker.position)
      for (const point of fitPoints) bounds.extend(point)
      if (!bounds.isEmpty()) map.fitBounds(bounds, 56)
    }

    return () => {
      for (const overlay of overlaysRef.current) overlay.setMap(null)
      for (const marker of markerOverlaysRef.current) marker.map = null
      overlaysRef.current = []
      markerOverlaysRef.current = []
    }
  }, [markers, ready, routeColor, routePath, trail, trailColor, viewportKey])

  return <div ref={containerRef} className={className} role="region" aria-label={ariaLabel} />
}
