import { useEffect, useState } from 'react'
import { GoogleRouteMap, type GoogleRouteMarker } from '@divoc/ui'
import type { MapsRuntimeConfig, RouteCoordinate, UpdateRouteEndpointsPayload } from '@divoc/shared-types'
import { Loader2, MapPin, Save } from 'lucide-react'
import { api } from '@/lib/api'
import { parseCoordinates } from '@/lib/operations'
import type { ReservationSummary } from '@/types'

type Endpoint = 'pickup' | 'dropoff'
type Draft = { lat: string; lng: string }
const LABELS = { pickup: 'Origen', dropoff: 'Destino' }

function point(draft: Draft): RouteCoordinate | null {
  const parsed = parseCoordinates(draft.lat, draft.lng)
  return parsed ? { lat: parsed[0], lng: parsed[1] } : null
}

function EndpointForm({ reservation, onSaved, onCancel }: {
  reservation: ReservationSummary
  onSaved: () => void
  onCancel: () => void
}) {
  const [draft, setDraft] = useState<Record<Endpoint, Draft>>({
    pickup: { lat: reservation.pickupLat?.toString() ?? '', lng: reservation.pickupLng?.toString() ?? '' },
    dropoff: { lat: reservation.dropoffLat?.toString() ?? '', lng: reservation.dropoffLng?.toString() ?? '' },
  })
  const [changed, setChanged] = useState<Partial<Record<Endpoint, boolean>>>({})
  const [active, setActive] = useState<Endpoint>(point(draft.pickup) ? 'dropoff' : 'pickup')
  const [config, setConfig] = useState<MapsRuntimeConfig | null>(null)
  const [mapError, setMapError] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let mounted = true
    api.maps.config().then(value => {
      if (!mounted) return
      setConfig(value)
      if (!value.available) setMapError('Mapa no disponible. Puedes ingresar las coordenadas abajo.')
    }).catch(() => {
      if (mounted) setMapError('No se pudo cargar el mapa. Puedes ingresar las coordenadas abajo.')
    })
    return () => { mounted = false }
  }, [])

  function update(endpoint: Endpoint, values: Partial<Draft>) {
    if (saving) return
    setDraft(current => ({ ...current, [endpoint]: { ...current[endpoint], ...values } }))
    setChanged(current => ({ ...current, [endpoint]: true }))
    setError('')
  }

  const markers: GoogleRouteMarker[] = (['pickup', 'dropoff'] as const).flatMap(endpoint => {
    const position = point(draft[endpoint])
    return position ? [{ id: endpoint, kind: endpoint, position, title: `${LABELS[endpoint]} · ${reservation[endpoint]}` }] : []
  })
  const validChanges = Object.keys(changed).length > 0
    && (['pickup', 'dropoff'] as const).every(endpoint => !changed[endpoint] || point(draft[endpoint]))

  async function save() {
    if (!validChanges || saving) return
    const payload: UpdateRouteEndpointsPayload = {}
    for (const endpoint of ['pickup', 'dropoff'] as const) {
      if (changed[endpoint]) payload[endpoint] = point(draft[endpoint])!
    }
    setSaving(true)
    setError('')
    try {
      await api.maps.updateRouteEndpoints(reservation.id, payload)
      onSaved()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No se pudieron guardar los puntos.')
      setSaving(false)
    }
  }

  return (
    <div className="mt-3 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
      <p className="text-sm font-bold text-divoc-navy">Asignar puntos manualmente</p>
      <p className="text-xs leading-5 text-slate-600">Selecciona origen o destino y haz clic en el mapa. También puedes pegar sus coordenadas. Las descripciones del viaje se conservan.</p>
      <div className="flex gap-2" aria-label="Punto a ubicar">
        {(['pickup', 'dropoff'] as const).map(endpoint => (
          <button key={endpoint} type="button" aria-pressed={active === endpoint} disabled={saving}
            onClick={() => setActive(endpoint)}
            className={`min-h-10 flex-1 rounded-lg border px-3 text-sm font-semibold ${active === endpoint ? 'border-divoc-navy bg-divoc-navy text-white' : 'border-slate-300 bg-white text-slate-700'}`}>
            {LABELS[endpoint]}
          </button>
        ))}
      </div>
      <p className="text-xs font-semibold text-divoc-navy" aria-live="polite">Ubicando: {LABELS[active]} · {reservation[active]}</p>
      {config?.available && (
        <div className="relative h-64 overflow-hidden rounded-lg border border-slate-300">
          <GoogleRouteMap apiKey={config.browserKey} mapId={config.mapId} routePath={[]} markers={markers}
            viewportKey={`endpoints-${reservation.id}`} className="h-full w-full" editMode={!saving}
            ariaLabel="Mapa para asignar origen y destino"
            onMapClick={position => update(active, { lat: position.lat.toFixed(7), lng: position.lng.toFixed(7) })}
            onError={() => setMapError('No se pudo mostrar el mapa. Puedes ingresar las coordenadas abajo.')} />
        </div>
      )}
      {mapError && <p role="status" className="text-xs text-amber-800">{mapError}</p>}
      {(['pickup', 'dropoff'] as const).map(endpoint => (
        <fieldset key={endpoint} disabled={saving} className="min-w-0 space-y-1.5">
          <legend className="text-xs font-bold text-divoc-navy">{LABELS[endpoint]}</legend>
          <p className="break-words text-xs text-slate-600">{reservation[endpoint]}</p>
          <div className="grid grid-cols-2 gap-2">
            {(['lat', 'lng'] as const).map(axis => (
              <label key={axis} className="text-xs text-slate-600">
                {axis === 'lat' ? 'Latitud' : 'Longitud'}
                <input type="text" inputMode="decimal" aria-label={`${LABELS[endpoint]}: ${axis === 'lat' ? 'latitud' : 'longitud'}`}
                  value={draft[endpoint][axis]} onChange={event => update(endpoint, { [axis]: event.target.value })}
                  placeholder={axis === 'lat' ? '31.7550000' : '-106.4850000'}
                  className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2 font-mono text-xs focus:border-divoc-navy focus:outline-none" />
              </label>
            ))}
          </div>
          {!point(draft[endpoint]) && <p className="text-xs text-amber-800">{changed[endpoint] ? 'Ingresa latitud entre −90 y 90 y longitud entre −180 y 180.' : 'Punto pendiente de asignar.'}</p>}
        </fieldset>
      ))}
      {error && <p role="alert" className="text-xs font-semibold text-red-700">{error}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={onCancel} disabled={saving} className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold disabled:opacity-50">Cancelar</button>
        <button type="button" onClick={() => { void save() }} disabled={saving || !validChanges}
          className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-lg bg-divoc-navy px-3 text-xs font-bold text-white disabled:opacity-50">
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}Guardar puntos
        </button>
      </div>
    </div>
  )
}

export default function RouteEndpointsEditor({ reservation, onSaved }: { reservation: ReservationSummary; onSaved: () => void }) {
  const [editing, setEditing] = useState(false)
  const [saved, setSaved] = useState(false)
  const incomplete = !parseCoordinates(reservation.pickupLat, reservation.pickupLng)
    || !parseCoordinates(reservation.dropoffLat, reservation.dropoffLng)
  if (!['pending', 'confirmed', 'assigned', 'in_progress'].includes(reservation.status)) return null
  return (
    <div className="mt-3">
      {incomplete && <p className="mb-2 text-xs font-semibold text-amber-800">Ubicación incompleta: asigna los puntos faltantes para trazar el recorrido.</p>}
      {saved && <p role="status" className="mb-2 text-xs font-semibold text-emerald-700">Puntos guardados. Las descripciones se conservaron.</p>}
      {editing ? <EndpointForm reservation={reservation} onCancel={() => setEditing(false)} onSaved={() => {
        setEditing(false)
        setSaved(true)
        onSaved()
      }} /> : (
        <button type="button" onClick={() => { setEditing(true); setSaved(false) }}
          className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-divoc-gold bg-amber-50 px-3 text-xs font-bold text-divoc-navy">
          <MapPin className="h-4 w-4" />{incomplete ? 'Asignar puntos manualmente' : 'Ajustar puntos en el mapa'}
        </button>
      )}
    </div>
  )
}
