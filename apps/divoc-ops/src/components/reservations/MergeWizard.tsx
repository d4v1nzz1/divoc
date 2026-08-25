import { useMemo, useState, useId } from 'react'
import { ArrowDown, ArrowUp, Loader2, X } from 'lucide-react'
import { api } from '@/lib/api'
import { fmt } from '@/lib/format'
import type {
  DriverSummary,
  ItinerarySegmentView,
  ItineraryView,
  MergePreviewView,
  VehicleSummary,
} from '@/types'
import { businessDateKey, businessDateTimeToInstant, businessTimeValue } from '@divoc/shared-types'

interface CandidateStop {
  id: string
  address: string
  plannedAt: string
  lat: number | string | null
  lng: number | string | null
}

interface CandidateAssignment {
  itineraryPassenger: { id: string; name: string }
  pickupStopId: string | null
  dropoffStopId: string | null
}

interface CandidateReservation {
  id: string
  folio: string
  scheduledAt: string
  pickup: string
  dropoff: string
  budgetAmount: string | null
  passengers: number
  luggage: number
  category: string | null
  driverId: string | null
  vehicleId: string | null
  passengerAssignments: CandidateAssignment[]
  stops: CandidateStop[]
}

export interface MergeCandidate {
  id: string
  folio: string
  reservations: CandidateReservation[]
}

interface StopDraft {
  key: string
  originalId: string
  side: 'target' | 'source'
  address: string
  plannedAt: string
  lat: number | null
  lng: number | null
}

interface PairSettings {
  sourceId: string
  vehicleId: string
  driverId: string
  budgetAmount: string
  stops: StopDraft[]
}

function localDateTime(value: string): string {
  return `${businessDateKey(value)}T${businessTimeValue(value)}`
}

function businessInstant(value: string): string {
  const [date, time] = value.split('T')
  if (!date || !time) throw new RangeError('Fecha y hora incompletas')
  return businessDateTimeToInstant(date, time).toISOString()
}

function toNumber(value: number | string | null): number | null {
  if (value == null || value === '') return null
  const number = Number(value)
  return Number.isFinite(number) ? number : null
}

function defaultStops(target: ItinerarySegmentView, source: CandidateReservation): StopDraft[] {
  const targetStops = target.stops.map(stop => ({
    key: `target-${stop.id}`,
    originalId: stop.id,
    side: 'target' as const,
    address: stop.address,
    plannedAt: stop.plannedAt,
    lat: toNumber(stop.lat),
    lng: toNumber(stop.lng),
  }))
  const sourceStops = source.stops.map(stop => ({
    key: `source-${stop.id}`,
    originalId: stop.id,
    side: 'source' as const,
    address: stop.address,
    plannedAt: stop.plannedAt,
    lat: toNumber(stop.lat),
    lng: toNumber(stop.lng),
  }))
  return [...targetStops, ...sourceStops].sort(
    (a, b) => new Date(a.plannedAt).getTime() - new Date(b.plannedAt).getTime(),
  )
}

function closestPairing(targets: ItinerarySegmentView[], sources: CandidateReservation[]) {
  const available = [...sources]
  const result: Record<string, CandidateReservation> = {}
  for (const target of targets) {
    const best = available.reduce<CandidateReservation | null>((current, source) => {
      if (!current) return source
      const sourceDelta = Math.abs(new Date(source.scheduledAt).getTime() - new Date(target.scheduledAt).getTime())
      const currentDelta = Math.abs(new Date(current.scheduledAt).getTime() - new Date(target.scheduledAt).getTime())
      return sourceDelta < currentDelta ? source : current
    }, null)
    if (best) {
      result[target.id] = best
      available.splice(available.findIndex(source => source.id === best.id), 1)
    }
  }
  return result
}

export default function MergeWizard({
  itinerary,
  candidates,
  vehicles,
  drivers,
  targetSegmentId,
  onClose,
  onMerged,
}: {
  itinerary: ItineraryView
  candidates: MergeCandidate[]
  vehicles: VehicleSummary[]
  drivers: DriverSummary[]
  targetSegmentId: string | null
  onClose: () => void
  onMerged: () => Promise<void>
}) {
  const fieldId = useId()
  const targets = useMemo(
    () => targetSegmentId
      ? itinerary.segments.filter(segment => segment.id === targetSegmentId)
      : itinerary.segments.filter(segment => ['pending', 'confirmed', 'assigned'].includes(segment.status)),
    [itinerary, targetSegmentId],
  )
  const [candidateId, setCandidateId] = useState('')
  const [settings, setSettings] = useState<Record<string, PairSettings>>({})
  const [preview, setPreview] = useState<MergePreviewView | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const candidate = candidates.find(item => item.id === candidateId) ?? null

  function selectCandidate(id: string) {
    setCandidateId(id)
    setPreview(null)
    const nextCandidate = candidates.find(item => item.id === id)
    if (!nextCandidate) { setSettings({}); return }
    const proposed = closestPairing(targets, nextCandidate.reservations)
    const next: Record<string, PairSettings> = {}
    for (const target of targets) {
      const source = proposed[target.id]
      if (!source) continue
      const passengerCount = target.passengerAllocations.length + source.passengerAssignments.length
      const selectedVehicle = target.vehicle?.id
        ?? vehicles.find(vehicle => vehicle.status === 'available' && vehicle.capacity >= passengerCount)?.id
        ?? ''
      next[target.id] = {
        sourceId: source.id,
        vehicleId: selectedVehicle,
        driverId: target.driver?.id ?? '',
        budgetAmount: String(Number(target.budgetAmount ?? 0) + Number(source.budgetAmount ?? 0)),
        stops: defaultStops(target, source),
      }
    }
    setSettings(next)
  }

  function setSource(target: ItinerarySegmentView, sourceId: string) {
    const source = candidate?.reservations.find(item => item.id === sourceId)
    if (!source) {
      setSettings(current => {
        const next = { ...current }
        delete next[target.id]
        return next
      })
      return
    }
    setSettings(current => ({
      ...current,
      [target.id]: {
        sourceId,
        vehicleId: target.vehicle?.id ?? '',
        driverId: target.driver?.id ?? '',
        budgetAmount: String(Number(target.budgetAmount ?? 0) + Number(source.budgetAmount ?? 0)),
        stops: defaultStops(target, source),
      },
    }))
  }

  function updateSetting(targetId: string, patch: Partial<PairSettings>) {
    setSettings(current => current[targetId]
      ? { ...current, [targetId]: { ...current[targetId]!, ...patch } }
      : current)
    setPreview(null)
  }

  function moveStop(targetId: string, index: number, direction: -1 | 1) {
    const current = settings[targetId]
    if (!current) return
    const nextIndex = index + direction
    if (nextIndex < 0 || nextIndex >= current.stops.length) return
    const stops = [...current.stops]
    const [item] = stops.splice(index, 1)
    stops.splice(nextIndex, 0, item!)
    updateSetting(targetId, { stops })
  }

  function buildPayload() {
    if (!candidate) throw new Error('Seleccione el servicio secundario.')
    const pairs = targets.flatMap(target => {
      const config = settings[target.id]
      const source = config && candidate.reservations.find(item => item.id === config.sourceId)
      if (!config || !source) return []
      if (!config.vehicleId) throw new Error(`Seleccione una unidad para ${target.folio}.`)
      const stopKeyById = new Map(config.stops.map(stop => [`${stop.side}:${stop.originalId}`, stop.key]))
      const targetFirst = config.stops.find(stop => stop.side === 'target')?.key
      const targetLast = [...config.stops].reverse().find(stop => stop.side === 'target')?.key
      const sourceFirst = config.stops.find(stop => stop.side === 'source')?.key
      const sourceLast = [...config.stops].reverse().find(stop => stop.side === 'source')?.key
      const journeys = [
        ...target.passengerAllocations.map(passenger => ({
          reservationId: target.id,
          itineraryPassengerId: passenger.itineraryPassengerId,
          pickupStopKey: stopKeyById.get(`target:${passenger.pickupStopId}`) ?? targetFirst!,
          dropoffStopKey: stopKeyById.get(`target:${passenger.dropoffStopId}`) ?? targetLast!,
        })),
        ...source.passengerAssignments.map(passenger => ({
          reservationId: source.id,
          itineraryPassengerId: passenger.itineraryPassenger.id,
          pickupStopKey: stopKeyById.get(`source:${passenger.pickupStopId}`) ?? sourceFirst!,
          dropoffStopKey: stopKeyById.get(`source:${passenger.dropoffStopId}`) ?? sourceLast!,
        })),
      ]
      return [{
        targetReservationId: target.id,
        sourceReservationId: source.id,
        vehicleId: config.vehicleId,
        driverId: config.driverId || null,
        budgetAmount: Number(config.budgetAmount),
        category: target.category,
        stops: config.stops.map(stop => ({
          key: stop.key,
          address: stop.address,
          plannedAt: stop.plannedAt,
          lat: stop.lat,
          lng: stop.lng,
        })),
        journeys,
      }]
    })
    if (pairs.length === 0) throw new Error('Configure al menos una pareja de tramos.')
    const usedSources = new Set(pairs.map(pair => pair.sourceReservationId))
    return {
      kind: targetSegmentId ? 'segment' as const : 'service' as const,
      primaryItineraryId: itinerary.id,
      secondaryItineraryId: candidate.id,
      pairs,
      unpairedSourceReservationIds: targetSegmentId
        ? []
        : candidate.reservations.filter(source => !usedSources.has(source.id)).map(source => source.id),
    }
  }

  async function requestPreview() {
    setBusy(true); setError('')
    try {
      const result = await api.reservations.previewMerge(buildPayload())
      setPreview(result.preview)
    } catch (reason) {
      setError((reason as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function confirmMerge() {
    setBusy(true); setError('')
    try {
      await api.reservations.executeMerge({
        ...buildPayload(),
        idempotencyKey: crypto.randomUUID(),
      })
      await onMerged()
      onClose()
    } catch (reason) {
      setError((reason as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/55 backdrop-blur-sm" onClick={onClose} />
      <div className="relative flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <h3 className="font-display text-lg font-semibold text-divoc-ink">
              {targetSegmentId ? 'Fusionar tramo' : 'Fusionar servicio'}
            </h3>
            <p className="text-xs text-content-secondary">Servicio principal {itinerary.folio}</p>
          </div>
          <button type="button" onClick={onClose}><X className="h-5 w-5 text-content-secondary" /></button>
        </div>
        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {error && <p className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-600">{error}</p>}
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500" htmlFor={`${fieldId}-servicio-secundario`}>Servicio secundario</label>
            <select id={`${fieldId}-servicio-secundario`} className="w-full rounded-xl border border-line-control px-3 py-2 text-sm"
              value={candidateId} onChange={event => selectCandidate(event.target.value)}>
              <option value="">Seleccione un servicio compatible…</option>
              {candidates.map(item => <option key={item.id} value={item.id}>{item.folio} · {item.reservations.length} tramos</option>)}
            </select>
          </div>
          {candidate && targets.map(target => {
            const config = settings[target.id]
            const source = config && candidate.reservations.find(item => item.id === config.sourceId)
            return (
              <section key={target.id} className="space-y-4 rounded-2xl border border-slate-200 p-4">
                <div className="grid gap-3 md:grid-cols-2">
                  <div>
                    <p className="text-xs uppercase text-content-secondary">Tramo principal</p>
                    <p className="font-semibold text-divoc-ink">{target.folio}</p>
                    <p className="text-xs text-slate-500">{fmt.datetime(target.scheduledAt)} · {target.pickup} → {target.dropoff}</p>
                  </div>
                  <div>
                    <label className="text-xs uppercase text-content-secondary" htmlFor={`${fieldId}-tramo-a-absorber`}>Tramo a absorber</label>
                    <select id={`${fieldId}-tramo-a-absorber`} className="mt-1 w-full rounded-lg border border-line-control px-2 py-1.5 text-sm"
                      value={config?.sourceId ?? ''} onChange={event => setSource(target, event.target.value)}>
                      <option value="">Sin pareja</option>
                      {candidate.reservations.map(item => (
                        <option key={item.id} value={item.id}>{item.folio} · {fmt.datetime(item.scheduledAt)}</option>
                      ))}
                    </select>
                  </div>
                </div>
                {config && source && (
                  <>
                    <div className="grid gap-3 md:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-xs text-slate-500" htmlFor={`${fieldId}-unidad-obligatoria`}>Unidad obligatoria</label>
                        <select id={`${fieldId}-unidad-obligatoria`} className="w-full rounded-lg border border-line-control px-2 py-2 text-sm"
                          value={config.vehicleId} onChange={event => updateSetting(target.id, { vehicleId: event.target.value })}>
                          <option value="">Seleccione…</option>
                          {vehicles.map(vehicle => (
                            <option key={vehicle.id} value={vehicle.id}>
                              {vehicle.plate} · {vehicle.brand} {vehicle.model} · {vehicle.capacity} pax
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs text-slate-500" htmlFor={`${fieldId}-chofer`}>Chofer</label>
                        <select id={`${fieldId}-chofer`} className="w-full rounded-lg border border-line-control px-2 py-2 text-sm"
                          value={config.driverId} onChange={event => updateSetting(target.id, { driverId: event.target.value })}>
                          <option value="">Pendiente de chofer</option>
                          {drivers.map(driver => <option key={driver.id} value={driver.id}>{driver.name}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs text-slate-500" htmlFor={`${fieldId}-presupuesto-nuevo-originales-fmt`}>
                          Presupuesto nuevo · originales {fmt.currencyDecimal(String(Number(target.budgetAmount ?? 0) + Number(source.budgetAmount ?? 0)))}
                        </label>
                        <input id={`${fieldId}-presupuesto-nuevo-originales-fmt`} type="number" min={0} step="0.01"
                          className="w-full rounded-lg border border-line-control px-3 py-2 text-sm"
                          value={config.budgetAmount}
                          onChange={event => updateSetting(target.id, { budgetAmount: event.target.value })} />
                      </div>
                    </div>
                    <div>
                      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-content-secondary">Orden y horario de paradas</p>
                      <div className="space-y-2">
                        {config.stops.map((stop, index) => (
                          <div key={stop.key} className="grid items-center gap-2 rounded-lg bg-slate-50 p-2 md:grid-cols-[auto_1fr_190px]">
                            <div className="flex">
                              <button type="button" onClick={() => moveStop(target.id, index, -1)} disabled={index === 0}
                                className="p-1 text-content-secondary disabled:opacity-20"><ArrowUp className="h-4 w-4" /></button>
                              <button type="button" onClick={() => moveStop(target.id, index, 1)} disabled={index === config.stops.length - 1}
                                className="p-1 text-content-secondary disabled:opacity-20"><ArrowDown className="h-4 w-4" /></button>
                            </div>
                            <input className="rounded-lg border border-line-control px-2 py-1.5 text-sm"
                              value={stop.address}
                              onChange={event => updateSetting(target.id, {
                                stops: config.stops.map(item => item.key === stop.key ? { ...item, address: event.target.value } : item),
                              })} />
                            <label className="text-xs text-content-secondary md:col-start-3">Hora de Ciudad Juárez</label>
                            <input type="datetime-local" className="rounded-lg border border-line-control px-2 py-1.5 text-sm md:col-start-3"
                              value={localDateTime(stop.plannedAt)}
                              onChange={event => updateSetting(target.id, {
                                stops: config.stops.map(item => item.key === stop.key
                                  ? { ...item, plannedAt: businessInstant(event.target.value) }
                                  : item),
                              })} />
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </section>
            )
          })}
          {preview && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
              <p className="font-semibold text-emerald-800">Merge validado</p>
              {preview.pairs.map(pair => (
                <p key={pair.targetReservationId} className="mt-1 text-sm text-emerald-700">
                  {pair.targetFolio} + {pair.sourceFolio} · {pair.passengerCount} pasajeros · ocupación máxima {pair.peakOccupancy}
                  {' · '}{pair.vehicle.plate} · presupuesto {fmt.currencyDecimal(pair.configuredBudget)}
                </p>
              ))}
              {preview.warnings.map(warning => <p key={warning} className="mt-1 text-xs text-amber-700">{warning}</p>)}
            </div>
          )}
        </div>
        <div className="flex justify-end gap-3 border-t border-slate-100 px-6 py-4">
          <button type="button" onClick={onClose} className="rounded-xl border border-slate-200 px-4 py-2 text-sm">Cancelar</button>
          {!preview ? (
            <button type="button" onClick={requestPreview} disabled={busy || !candidate}
              className="rounded-xl bg-divoc-navy px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Validar merge'}
            </button>
          ) : (
            <button type="button" onClick={confirmMerge} disabled={busy}
              className="rounded-xl bg-divoc-gold px-4 py-2 text-sm font-semibold text-divoc-navy disabled:opacity-40">
              {busy ? 'Fusionando…' : 'Confirmar merge'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
