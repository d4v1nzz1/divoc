import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { GoogleRouteMap, type GoogleRouteMarker, type GoogleRoutePath } from '@divoc/ui'
import type {
  MapsRuntimeConfig,
  RouteCoordinate,
  RouteOption,
  RouteView,
} from '@divoc/shared-types'
import {
  AlertTriangle,
  Loader2,
  MapPinned,
  MousePointer2,
  Route,
  RotateCcw,
  Save,
  Undo2,
  X,
} from 'lucide-react'
import { api } from '@/lib/api'
import {
  getLocationFreshness,
  parseCoordinates,
  type DriverLocation,
} from '@/lib/operations'
import type { ReservationSummary } from '@/types'

interface Props {
  reservations: ReservationSummary[]
  selectedId: string | null
  onSelect: (id: string) => void
  driverLocations: Record<string, DriverLocation>
  now: number
  layoutKey: string
}

function asPoint(value: [number, number] | null): RouteCoordinate | null {
  return value ? { lat: value[0], lng: value[1] } : null
}

function phaseLabel(phase: RouteView['phase']): string {
  if (phase === 'to_pickup') return 'Vehículo → origen'
  if (phase === 'to_dropoff') return 'Vehículo → destino'
  return 'Origen → destino'
}

function routeMetrics(route: Pick<RouteView, 'distanceMeters' | 'durationSeconds'>): string {
  const distance = route.distanceMeters >= 1_000
    ? `${(route.distanceMeters / 1_000).toFixed(1)} km`
    : `${route.distanceMeters} m`
  const minutes = Math.max(1, Math.round(route.durationSeconds / 60))
  return `${distance} · ${minutes} min aprox.`
}

function routeSummary(route: RouteView): string {
  return `${phaseLabel(route.phase)} · ${routeMetrics(route)}`
}

function optionRoute(option: RouteOption | null, route: RouteView | null): RouteCoordinate[] {
  return option?.path ?? route?.path ?? []
}

export default function OperationsMap({
  reservations,
  selectedId,
  onSelect,
  driverLocations,
  now,
  layoutKey,
}: Props) {
  const [config, setConfig] = useState<MapsRuntimeConfig | null>(null)
  const [route, setRoute] = useState<RouteView | null>(null)
  const [routeLoading, setRouteLoading] = useState(false)
  const [mapError, setMapError] = useState('')
  const [routeError, setRouteError] = useState('')
  const [editing, setEditing] = useState(false)
  const [manualMode, setManualMode] = useState(false)
  const [options, setOptions] = useState<RouteOption[]>([])
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null)
  const [draftWaypoints, setDraftWaypoints] = useState<RouteCoordinate[]>([])
  const [preview, setPreview] = useState<RouteOption | null>(null)
  const [optionsLoading, setOptionsLoading] = useState(false)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [editorError, setEditorError] = useState('')
  const editorRequestId = useRef(0)

  const selected = reservations.find(reservation => reservation.id === selectedId) ?? null
  const endpointsKey = selected ? [selected.pickupLat, selected.pickupLng, selected.dropoffLat, selected.dropoffLng].join(':') : ''
  const selectedDriverLocation = selected?.driver?.id
    ? driverLocations[selected.driver.id]
    : undefined
  const routeRefreshBucket = selectedDriverLocation
    ? Math.floor(Date.parse(selectedDriverLocation.reportedAt) / 60_000)
    : 0

  const fetchRoute = useCallback((id: string) => api.maps.reservationRoute(id), [])

  useEffect(() => {
    let active = true
    api.maps.config()
      .then(value => {
        if (!active) return
        setConfig(value)
        if (!value.available) setMapError('La llave web de Google Maps no está configurada.')
      })
      .catch(() => {
        if (active) setMapError('No se pudo cargar la configuración del mapa.')
      })
    return () => { active = false }
  }, [])

  useEffect(() => {
    editorRequestId.current += 1
    setEditing(false)
    setOptions([])
    setDraftWaypoints([])
    setPreview(null)
    setEditorError('')
  }, [selectedId, endpointsKey])

  const closeEditor = useCallback(() => {
    editorRequestId.current += 1
    setEditing(false)
    setOptionsLoading(false)
    setPreviewLoading(false)
  }, [])

  useEffect(() => {
    if (!selectedId) {
      setRoute(null)
      setRouteError('')
      setRouteLoading(false)
      return
    }
    let active = true
    setRouteLoading(true)
    setRoute(null)
    setRouteError('')
    fetchRoute(selectedId)
      .then(value => {
        if (!active) return
        setRoute(value)
        setRouteError('')
      })
      .catch((error: unknown) => {
        if (!active) return
        setRoute(null)
        setRouteError(error instanceof Error ? error.message : 'No se pudo calcular la ruta vial.')
      })
      .finally(() => {
        if (active) setRouteLoading(false)
      })
    return () => { active = false }
  }, [fetchRoute, routeRefreshBucket, selectedId, endpointsKey])

  useEffect(() => {
    if (!editing || draftWaypoints.length === 0 || !selectedId) {
      setPreviewLoading(false)
      return
    }
    let active = true
    const timeout = window.setTimeout(() => {
      setPreviewLoading(true)
      api.maps.previewRoute(selectedId, { waypoints: draftWaypoints })
        .then(value => {
          if (active) {
            setPreview(value)
            setEditorError('')
          }
        })
        .catch((error: unknown) => {
          if (active) setEditorError(error instanceof Error ? error.message : 'No se pudo calcular la ruta personalizada.')
        })
        .finally(() => {
          if (active) setPreviewLoading(false)
        })
    }, 250)
    return () => {
      active = false
      window.clearTimeout(timeout)
    }
  }, [draftWaypoints, editing, selectedId])

  const startEditing = useCallback(() => {
    if (!selectedId || !route) return
    const requestId = ++editorRequestId.current
    const existingWaypoints = route.routePlan?.waypoints ?? []
    setEditing(true)
    setManualMode(existingWaypoints.length > 0)
    setSelectedOptionId(existingWaypoints.length > 0 ? null : 'default')
    setDraftWaypoints(existingWaypoints)
    setPreview(existingWaypoints.length > 0 ? {
      id: 'custom',
      kind: 'custom',
      label: route.routePlan?.label ?? 'Ruta personalizada',
      path: route.path,
      distanceMeters: route.distanceMeters,
      durationSeconds: route.durationSeconds,
      suggestedWaypoints: [],
    } : null)
    setOptionsLoading(true)
    setEditorError('')
    api.maps.routeOptions(selectedId)
      .then(result => {
        if (editorRequestId.current !== requestId) return
        setOptions(result.options)
        if (existingWaypoints.length === 0) {
          setPreview(result.options[0] ?? null)
          setSelectedOptionId(result.options[0]?.id ?? null)
        }
      })
      .catch((error: unknown) => {
        if (editorRequestId.current !== requestId) return
        setEditorError(error instanceof Error ? error.message : 'No se pudieron cargar las rutas sugeridas.')
      })
      .finally(() => {
        if (editorRequestId.current === requestId) setOptionsLoading(false)
      })
  }, [route, selectedId])

  const selectOption = useCallback((id: string) => {
    const option = options.find(candidate => candidate.id === id)
    if (!option) return
    setSelectedOptionId(id)
    setManualMode(false)
    setDraftWaypoints(option.suggestedWaypoints)
    setPreview(option)
    setEditorError('')
  }, [options])

  const addWaypoint = useCallback((position: RouteCoordinate) => {
    if (!editing || !manualMode) return
    setDraftWaypoints(current => {
      if (current.length >= 10) {
        setEditorError('Puedes fijar un máximo de 10 puntos de paso.')
        return current
      }
      setSelectedOptionId(null)
      return [...current, position]
    })
  }, [editing, manualMode])

  const moveWaypoint = useCallback((index: number, position: RouteCoordinate) => {
    if (!editing || !manualMode) return
    setSelectedOptionId(null)
    setDraftWaypoints(current => current.map((point, pointIndex) => pointIndex === index ? position : point))
  }, [editing, manualMode])

  const enableManualMode = useCallback(() => {
    setManualMode(true)
    setSelectedOptionId(null)
    setEditorError('')
  }, [])

  const undoWaypoint = useCallback(() => {
    setSelectedOptionId(null)
    setDraftWaypoints(current => current.slice(0, -1))
    if (draftWaypoints.length <= 1) setPreview(options[0] ?? null)
  }, [draftWaypoints.length, options])

  const savePlan = useCallback(async () => {
    if (!selectedId) return
    setSaving(true)
    setEditorError('')
    try {
      if (draftWaypoints.length === 0) {
        await api.maps.resetRoutePlan(selectedId)
      } else {
        const selectedOption = options.find(option => option.id === selectedOptionId)
        await api.maps.saveRoutePlan(selectedId, {
          source: selectedOption?.kind === 'alternative' && !manualMode ? 'suggested' : 'custom',
          label: selectedOption?.kind === 'alternative' && !manualMode
            ? selectedOption.label
            : 'Ruta personalizada',
          waypoints: draftWaypoints,
        })
      }
      const updatedRoute = await fetchRoute(selectedId)
      setRoute(updatedRoute)
      setRouteError('')
      closeEditor()
    } catch (error) {
      setEditorError(error instanceof Error ? error.message : 'No se pudo guardar el plan de ruta.')
    } finally {
      setSaving(false)
    }
  }, [closeEditor, draftWaypoints, fetchRoute, manualMode, options, selectedId, selectedOptionId])

  const markers = useMemo<GoogleRouteMarker[]>(() => {
    const result: GoogleRouteMarker[] = []
    for (const reservation of reservations) {
      const driverId = reservation.driver?.id
      if (!driverId) continue
      const location = driverLocations[driverId]
      if (!location || getLocationFreshness(location, now) === 'expired') continue
      const position = asPoint(parseCoordinates(location.lat, location.lng))
      if (!position) continue
      result.push({
        id: `driver-${driverId}`,
        position,
        title: `${reservation.folio} · ${reservation.driver?.name ?? 'Chofer'}`,
        kind: 'driver',
        onClick: () => onSelect(reservation.id),
      })
    }

    if (selected) {
      const pickup = asPoint(parseCoordinates(selected.pickupLat, selected.pickupLng))
      const dropoff = asPoint(parseCoordinates(selected.dropoffLat, selected.dropoffLng))
      if (pickup) result.push({
        id: `pickup-${selected.id}`,
        position: pickup,
        title: `Origen · ${selected.pickup}`,
        kind: 'pickup',
      })
      if (dropoff) result.push({
        id: `dropoff-${selected.id}`,
        position: dropoff,
        title: `Destino · ${selected.dropoff}`,
        kind: 'dropoff',
      })
    }
    return result
  }, [driverLocations, now, onSelect, reservations, selected])

  const trail = useMemo(() => {
    if (!route) return []
    const points = [...route.trail]
    if (selectedDriverLocation && getLocationFreshness(selectedDriverLocation, now) !== 'expired') {
      const current = asPoint(parseCoordinates(selectedDriverLocation.lat, selectedDriverLocation.lng))
      if (current) points.push(current)
    }
    return points
  }, [now, route, selectedDriverLocation])

  const editorRoute = editing ? preview : null
  const displayedPath = optionRoute(editorRoute, route)
  const alternativePaths = useMemo<GoogleRoutePath[]>(() => {
    if (!editing) return []
    return options
      .filter(option => option.id !== selectedOptionId && option.path !== displayedPath)
      .map(option => ({ id: option.id, path: option.path }))
  }, [displayedPath, editing, options, selectedOptionId])

  return (
    <div
      className="relative h-full min-h-[22rem] w-full bg-slate-200"
      aria-describedby="operations-map-description"
    >
      <p id="operations-map-description" className="sr-only">
        Mapa de Google con la ruta vial planeada, la traza recorrida y ubicaciones GPS recientes.
      </p>

      {config?.available && (
        <GoogleRouteMap
          apiKey={config.browserKey}
          mapId={config.mapId}
          routePath={displayedPath}
          alternativeRoutes={alternativePaths}
          trail={trail}
          markers={markers}
          waypoints={editing ? draftWaypoints : []}
          editMode={editing && manualMode}
          viewportKey={`${selectedId ?? 'operations-overview'}:${endpointsKey}:${editing ? 'editor' : 'view'}:${layoutKey}`}
          className="h-full w-full"
          ariaLabel="Mapa operativo de servicios en Ciudad Juárez y El Paso"
          onError={() => setMapError('Google Maps no pudo inicializarse.')}
          onMapClick={addWaypoint}
          onWaypointMove={moveWaypoint}
          onAlternativeRouteClick={manualMode ? undefined : selectOption}
        />
      )}

      {!config && !mapError && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-100 text-sm text-slate-600">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
          Cargando Google Maps…
        </div>
      )}

      {(mapError || routeError) && !editing && (
        <div role="alert" className="absolute left-1/2 top-3 z-10 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900 shadow-md">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {mapError || routeError}
        </div>
      )}

      {editing && (
        <aside className="absolute left-3 top-3 z-20 max-h-[calc(100%-1.5rem)] w-[min(24rem,calc(100%-1.5rem))] overflow-y-auto rounded-xl border border-slate-200 bg-white/95 p-3 text-sm text-slate-700 shadow-xl backdrop-blur-sm">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-bold text-divoc-navy">Modificar ruta</p>
              <p className="mt-0.5 text-xs text-slate-500">{selected?.folio}</p>
            </div>
            <button type="button" className="rounded-md p-1 text-slate-500 hover:bg-slate-100" onClick={closeEditor} aria-label="Cerrar editor">
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3 space-y-2">
            {optionsLoading && (
              <p className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Calculando rutas sugeridas…
              </p>
            )}
            {options.map(option => {
              const active = selectedOptionId === option.id
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => selectOption(option.id)}
                  className={`w-full rounded-lg border px-3 py-2 text-left transition ${active ? 'border-divoc-gold bg-amber-50 ring-1 ring-divoc-gold' : 'border-slate-200 bg-white hover:border-slate-400'}`}
                >
                  <span className="block font-semibold text-divoc-navy">{option.label}</span>
                  <span className="mt-0.5 block text-xs text-slate-500">{routeMetrics(option)}</span>
                </button>
              )
            })}
          </div>

          <div className="mt-3 rounded-lg border border-dashed border-slate-300 bg-slate-50 p-3">
            <button
              type="button"
              onClick={enableManualMode}
              className={`flex w-full items-center gap-2 font-semibold ${manualMode ? 'text-divoc-gold' : 'text-divoc-navy'}`}
            >
              <MousePointer2 className="h-4 w-4" />
              Personalizar con puntos de paso
            </button>
            <p className="mt-1 text-xs leading-5 text-slate-500">
              {manualMode
                ? 'Haz clic sobre una avenida para agregar un punto. Los puntos numerados también se pueden arrastrar.'
                : 'Fija el recorrido por las avenidas que prefieras.'}
            </p>
            {manualMode && (
              <div className="mt-2 flex items-center justify-between gap-2">
                <span className="text-xs font-medium">{draftWaypoints.length}/10 puntos</span>
                <button
                  type="button"
                  disabled={draftWaypoints.length === 0}
                  onClick={undoWaypoint}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-semibold disabled:opacity-40"
                >
                  <Undo2 className="h-3.5 w-3.5" /> Deshacer
                </button>
              </div>
            )}
          </div>

          {(previewLoading || preview) && (
            <p className="mt-3 flex items-center gap-2 text-xs font-semibold text-divoc-navy">
              {previewLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <MapPinned className="h-3.5 w-3.5" />}
              {preview ? routeMetrics(preview) : 'Recalculando…'}
            </p>
          )}

          {editorError && (
            <p role="alert" className="mt-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
              {editorError}
            </p>
          )}

          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => selectOption('default')}
              disabled={saving || options.length === 0}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Restablecer
            </button>
            <button
              type="button"
              onClick={savePlan}
              disabled={saving || previewLoading || Boolean(editorError)}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-divoc-navy px-3 py-2 text-xs font-bold text-white shadow-sm disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              Guardar ruta
            </button>
          </div>
        </aside>
      )}

      {selected && !editing && (
        <div className="absolute bottom-7 left-3 z-10 max-w-[min(38rem,calc(100%-1.5rem))] rounded-xl border border-slate-200 bg-white/95 px-3 py-2 text-xs text-slate-700 shadow-md backdrop-blur-sm">
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 font-semibold text-divoc-navy">
                {routeLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Route className="h-3.5 w-3.5" aria-hidden="true" />}
                {route ? routeSummary(route) : routeLoading ? `Calculando ruta de ${selected.folio}…` : 'Ruta no disponible. Revisa los puntos en el detalle.'}
              </p>
              <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
                <span>{route?.routePlan?.label ?? 'Ruta recomendada por Google'}</span>
                <span className="text-blue-700">Azul: recorrido registrado</span>
              </div>
            </div>
            <button
              type="button"
              onClick={startEditing}
              disabled={!route || routeLoading}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-divoc-gold bg-amber-50 px-3 py-2 font-bold text-divoc-navy disabled:opacity-50"
            >
              <MapPinned className="h-3.5 w-3.5" /> Modificar ruta
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
