import { type ComponentProps, useEffect, useState } from 'react'
import { X } from 'lucide-react'
import {
  RATE_VEHICLE_CLASSES,
  RATE_VEHICLE_CLASS_LABELS,
  BOOKABLE_TRIP_CATEGORIES,
  TRIP_CATEGORY_LABELS,
  inferGeographicTripCategory,
  businessTimeValue,
  type LocationCountryCode,
} from '@divoc/shared-types'
import LocationAutocomplete from '../LocationAutocomplete'
import TimeWheelPicker from './TimeWheelPicker'
import type { ItineraryPassengerOption, SegmentDraft, SegmentLocation } from './types'

interface SegmentFormModalProps {
  initial?: SegmentDraft
  suggestedPickup: SegmentLocation | null
  onSave: (segment: Omit<SegmentDraft, 'localId' | 'date'>) => void
  onClose: () => void
  geocodingSearchUrl?: string
  passengers: ItineraryPassengerOption[]
  requireClassification?: boolean
  focusField?: string
  layoutVariant?: 'default' | 'opsCompact'
  timePickerVariant?: ComponentProps<typeof TimeWheelPicker>['variant']
  labels?: Partial<{
    vehicleClass: string
    category: string
    waitingHours: string
    notes: string
    notesPlaceholder: string
  }>
}

function currentTimeValue() {
  return businessTimeValue()
}

export default function SegmentFormModal({
  initial,
  suggestedPickup,
  onSave,
  onClose,
  geocodingSearchUrl,
  passengers,
  layoutVariant = 'default',
  timePickerVariant = 'default',
  labels,
  requireClassification = false,
  focusField,
}: SegmentFormModalProps) {
  const [time, setTime] = useState(() => initial?.time ?? currentTimeValue())
  const [pickup, setPickup] = useState(initial?.pickup ?? '')
  const [pickupCoords, setPickupCoords] = useState<{ lat: number; lng: number } | null>(
    initial?.pickupLat != null && initial?.pickupLng != null ? { lat: initial.pickupLat, lng: initial.pickupLng } : null,
  )
  const [pickupCountryCode, setPickupCountryCode] = useState<LocationCountryCode | null>(initial?.pickupCountryCode ?? null)
  const [pickupPlaceId, setPickupPlaceId] = useState<string | null>(initial?.pickupPlaceId ?? null)
  const [pickupVerificationToken, setPickupVerificationToken] = useState<string | null>(initial?.pickupVerificationToken ?? null)
  const [useSuggestedPickup, setUseSuggestedPickup] = useState(false)
  const [dropoff, setDropoff] = useState(initial?.dropoff ?? '')
  const [dropoffCoords, setDropoffCoords] = useState<{ lat: number; lng: number } | null>(
    initial?.dropoffLat != null && initial?.dropoffLng != null ? { lat: initial.dropoffLat, lng: initial.dropoffLng } : null,
  )
  const [dropoffCountryCode, setDropoffCountryCode] = useState<LocationCountryCode | null>(initial?.dropoffCountryCode ?? null)
  const [dropoffPlaceId, setDropoffPlaceId] = useState<string | null>(initial?.dropoffPlaceId ?? null)
  const [dropoffVerificationToken, setDropoffVerificationToken] = useState<string | null>(initial?.dropoffVerificationToken ?? null)
  const [passengerKeys, setPassengerKeys] = useState<string[]>(initial?.passengerKeys ?? passengers.map(passenger => passenger.key))
  const [luggage, setLuggage] = useState(initial?.luggage ?? 0)
  const [vehicleClass, setVehicleClass] = useState(initial?.vehicleClass ?? '')
  const [category, setCategory] = useState(initial?.category ?? '')
  const [dispositionHours, setDispositionHours] = useState<SegmentDraft['dispositionHours']>(initial?.dispositionHours ?? '')
  const [waitingHours, setWaitingHours] = useState(initial?.waitingHours ?? 0)
  const [notes, setNotes] = useState(initial?.notes ?? '')
  const [error, setError] = useState('')
  useEffect(() => {
    if (!focusField) return
    const frame = requestAnimationFrame(() => document.getElementById(`segment-${focusField}`)?.focus())
    return () => cancelAnimationFrame(frame)
  }, [focusField])

  useEffect(() => {
    if (useSuggestedPickup && suggestedPickup) {
      setPickup(suggestedPickup.address)
      setPickupCoords(suggestedPickup.lat != null && suggestedPickup.lng != null
        ? { lat: suggestedPickup.lat, lng: suggestedPickup.lng }
        : null)
      setPickupCountryCode(suggestedPickup.countryCode ?? null)
      setPickupPlaceId(suggestedPickup.placeId ?? null)
      setPickupVerificationToken(suggestedPickup.verificationToken ?? null)
      applyAutomaticCategory(suggestedPickup.countryCode ?? null, dropoffCountryCode)
    }
    // `applyAutomaticCategory` deliberately uses the current destination when
    // the chained origin is enabled.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [useSuggestedPickup, suggestedPickup])

  function applyAutomaticCategory(
    nextPickupCountry: LocationCountryCode | null,
    nextDropoffCountry: LocationCountryCode | null,
  ) {
    if (category === 'foraneo' || category === 'disposicion' || category === 'cruce_express') return
    setCategory(inferGeographicTripCategory(nextPickupCountry, nextDropoffCountry) ?? '')
  }

  function updatePickup(value: string) {
    setPickup(value)
    setPickupCoords(null)
    setPickupCountryCode(null)
    setPickupPlaceId(null)
    setPickupVerificationToken(null)
    applyAutomaticCategory(null, dropoffCountryCode)
  }

  function updateDropoff(value: string) {
    setDropoff(value)
    setDropoffCoords(null)
    setDropoffCountryCode(null)
    setDropoffPlaceId(null)
    setDropoffVerificationToken(null)
    applyAutomaticCategory(pickupCountryCode, null)
  }

  function submit() {
    if (requireClassification && (!vehicleClass || !category)) {
      setError([!vehicleClass && 'Seleccione el tipo de vehículo.', !category && 'Seleccione la categoría del servicio.'].filter(Boolean).join(' '))
      document.getElementById(!vehicleClass ? 'segment-vehicleClass' : 'segment-category')?.focus()
      return
    }
    if (!time || !pickup.trim() || !dropoff.trim()) {
      setError('Hora, origen y destino son requeridos.')
      return
    }
    if (category === 'disposicion' && !dispositionHours) {
      setError('Selecciona la duración de la disposición (8 o 12 horas).')
      return
    }
    if (passengerKeys.length === 0) {
      setError('Seleccione al menos un pasajero para el tramo.')
      return
    }
    onSave({
      time,
      pickup: pickup.trim(),
      pickupLat: pickupCoords?.lat ?? null,
      pickupLng: pickupCoords?.lng ?? null,
      pickupCountryCode,
      pickupPlaceId,
      pickupVerificationToken,
      dropoff: dropoff.trim(),
      dropoffLat: dropoffCoords?.lat ?? null,
      dropoffLng: dropoffCoords?.lng ?? null,
      dropoffCountryCode,
      dropoffPlaceId,
      dropoffVerificationToken,
      passengerKeys,
      luggage,
      vehicleClass: vehicleClass as SegmentDraft['vehicleClass'],
      category: category as SegmentDraft['category'],
      dispositionHours: category === 'disposicion' ? dispositionHours : '',
      waitingHours: waitingHours || 0,
      notes: notes.trim(),
    })
  }

  const inputCls = 'w-full text-sm border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-divoc-gold/40 text-divoc-ink placeholder-slate-300'
  const labelCls = 'block text-xs font-medium text-slate-500 mb-1'
  const compact = layoutVariant === 'opsCompact'
  const overlayCls = compact
    ? 'fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-black/40 p-4 sm:p-6'
    : 'fixed inset-0 z-[60] flex items-center justify-center p-4'
  const panelCls = compact
    ? 'relative z-10 my-6 flex w-full max-w-[620px] flex-col overflow-hidden rounded-2xl bg-white shadow-2xl'
    : 'relative z-10 bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] flex flex-col'
  const bodyCls = compact
    ? 'max-h-[calc(100vh-180px)] flex-1 overflow-y-auto px-6 py-5'
    : 'overflow-y-auto p-6 flex-1'
  const formGridCls = compact ? 'grid grid-cols-1 gap-4 sm:grid-cols-2' : 'grid grid-cols-2 gap-4'
  const fullSpanCls = compact ? 'sm:col-span-2' : 'col-span-2'
  const footerCls = compact
    ? 'flex shrink-0 justify-end gap-3 border-t border-slate-100 bg-white px-6 py-4'
    : 'px-6 py-4 border-t border-slate-100 flex justify-end gap-3 shrink-0'
  const primaryButtonCls = compact
    ? 'px-5 py-2.5 rounded-xl bg-divoc-gold text-divoc-navy font-semibold text-sm hover:bg-divoc-gold-2 transition'
    : 'px-5 py-2.5 rounded-xl bg-gradient-to-r from-divoc-gold to-divoc-gold-2 text-divoc-navy font-semibold text-sm hover:opacity-90 transition'

  return (
    <div className={overlayCls}>
      <div className={compact ? 'fixed inset-0' : 'absolute inset-0 bg-black/50 backdrop-blur-sm'} onClick={onClose} />
      <div className={panelCls}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 shrink-0">
          <h3 className="font-display font-semibold text-divoc-ink text-base">
            {initial ? 'Editar tramo' : 'Agregar tramo'}
          </h3>
          <button onClick={onClose} className="text-slate-400 hover:text-divoc-ink transition p-1 rounded-lg hover:bg-slate-100">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className={bodyCls}>
          <div className={formGridCls}>
          {error && <p className={`${fullSpanCls} text-sm text-red-500 bg-red-50 border border-red-100 rounded-xl px-4 py-3`}>{error}</p>}

          <div id="segment-time" tabIndex={-1} className={fullSpanCls}>
            <label className={labelCls}>Hora * <span className="font-normal text-slate-500">(Ciudad Juárez)</span></label>
            <TimeWheelPicker value={time} onChange={setTime} variant={timePickerVariant} />
          </div>

          <div className={fullSpanCls}>
            <label className={labelCls} htmlFor="segment-pickup">Origen *</label>
            {suggestedPickup && (
              <label className="flex items-center gap-2 text-xs text-slate-500 mb-1.5">
                <input type="checkbox" checked={useSuggestedPickup} onChange={e => setUseSuggestedPickup(e.target.checked)} />
                Usar destino anterior como nuevo origen
              </label>
            )}
            <LocationAutocomplete
              id="segment-pickup"
              value={pickup}
              onChange={updatePickup}
              onSelect={suggestion => {
                setPickupCoords({ lat: suggestion.lat, lng: suggestion.lon })
                setPickupCountryCode(suggestion.countryCode)
                setPickupPlaceId(suggestion.placeId)
                setPickupVerificationToken(suggestion.verificationToken)
                applyAutomaticCategory(suggestion.countryCode, dropoffCountryCode)
              }}
              placeholder="Punto de recogida"
              className={inputCls}
              searchUrl={geocodingSearchUrl}
            />
          </div>

          <div className={fullSpanCls}>
            <label className={labelCls} htmlFor="segment-dropoff">Destino *</label>
            <LocationAutocomplete
              id="segment-dropoff"
              value={dropoff}
              onChange={updateDropoff}
              onSelect={suggestion => {
                setDropoffCoords({ lat: suggestion.lat, lng: suggestion.lon })
                setDropoffCountryCode(suggestion.countryCode)
                setDropoffPlaceId(suggestion.placeId)
                setDropoffVerificationToken(suggestion.verificationToken)
                applyAutomaticCategory(pickupCountryCode, suggestion.countryCode)
              }}
              placeholder="Punto de llegada"
              className={inputCls}
              searchUrl={geocodingSearchUrl}
            />
          </div>

            <div className={fullSpanCls}>
              <label className={labelCls}>Pasajeros del tramo *</label>
              <div id="segment-passengers" tabIndex={-1} className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 p-3 sm:grid-cols-2">
                {passengers.map(passenger => (
                  <label key={passenger.key} className="flex items-center gap-2 text-sm text-divoc-ink">
                    <input
                      type="checkbox"
                      checked={passengerKeys.includes(passenger.key)}
                      onChange={event => setPassengerKeys(current => event.target.checked
                        ? [...current, passenger.key]
                        : current.filter(key => key !== passenger.key))}
                    />
                    {passenger.name}
                  </label>
                ))}
              </div>
            </div>
            <div>
              <label className={labelCls}>Equipaje</label>
              <input type="number" min={0} max={20} className={inputCls} value={luggage}
                onChange={e => setLuggage(parseInt(e.target.value) || 0)} />
            </div>
            <div>
              <label htmlFor="segment-vehicleClass" className={labelCls}>{labels?.vehicleClass ?? 'Vehículo'}{requireClassification ? ' *' : ''}</label>
              <select id="segment-vehicleClass" aria-required={requireClassification} aria-invalid={requireClassification && !vehicleClass} className={inputCls} value={vehicleClass} onChange={e => setVehicleClass(e.target.value as SegmentDraft['vehicleClass'])}>
                <option value="">{requireClassification ? 'Seleccione vehículo' : '— Sin preferencia —'}</option>
                {RATE_VEHICLE_CLASSES.map(c => <option key={c} value={c}>{RATE_VEHICLE_CLASS_LABELS[c]}</option>)}
              </select>
              {requireClassification && !vehicleClass && <p className="mt-1 text-xs text-amber-800">Falta seleccionar el tipo de vehículo.</p>}
            </div>
            <div>
              <label htmlFor="segment-category" className={labelCls}>{labels?.category ?? 'Categoría'}{requireClassification ? ' *' : ''}</label>
              <select id="segment-category" aria-label="Categoría" aria-required={requireClassification} aria-invalid={requireClassification && !category} className={inputCls} value={category} onChange={e => {
                const next = e.target.value as SegmentDraft['category']
                setCategory(next)
                if (next !== 'disposicion') setDispositionHours('')
              }}>
                <option value="">— Sin categoría —</option>
                {BOOKABLE_TRIP_CATEGORIES.map(c => <option key={c} value={c}>{TRIP_CATEGORY_LABELS[c]}</option>)}
              </select>
            </div>
            {category === 'disposicion' && (
              <div id="segment-dispositionHours" tabIndex={-1}>
                <label className={labelCls}>Duración de la disposición *</label>
                <div className="flex gap-2">
                  {([8, 12] as const).map(h => (
                    <button key={h} type="button"
                      onClick={() => setDispositionHours(h)}
                      className={`flex-1 px-3 py-2 rounded-xl text-sm border transition ${
                        dispositionHours === h ? 'bg-divoc-navy text-white border-divoc-navy' : 'border-slate-200 text-divoc-ink hover:border-divoc-gold'
                      }`}>
                      {h} horas
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div>
              <label className={labelCls}>{labels?.waitingHours ?? 'Tiempo de espera estimado (horas)'}</label>
              <input type="number" min={0} max={48} step="0.5" className={inputCls} value={waitingHours}
                onChange={e => setWaitingHours(parseFloat(e.target.value) || 0)} />
            </div>
          <div className={fullSpanCls}>
            <label className={labelCls}>{labels?.notes ?? 'Notas del tramo'}</label>
            <textarea rows={2} className={`${inputCls} resize-none`} value={notes} onChange={e => setNotes(e.target.value)}
              placeholder={labels?.notesPlaceholder ?? 'Instrucciones específicas de este tramo...'} />
          </div>
        </div>

        </div>

        <div className={footerCls}>
          <button onClick={onClose} className="px-5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-600 hover:border-slate-300 transition">
            Cancelar
          </button>
          <button onClick={submit} className={primaryButtonCls}>
            Guardar tramo
          </button>
        </div>
      </div>
    </div>
  )
}
