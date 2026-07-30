import { useEffect, useState } from 'react'
import { X, Plus } from 'lucide-react'
import {
  RATE_VEHICLE_CLASSES,
  RATE_VEHICLE_CLASS_LABELS,
  TRIP_CATEGORIES,
  TRIP_CATEGORY_LABELS,
} from '@divoc/shared-types'
import LocationAutocomplete from '../LocationAutocomplete'
import TimeWheelPicker from './TimeWheelPicker'
import type { ItineraryPassengerOption, SegmentDraft } from './types'

interface SegmentFormModalProps {
  initial?: SegmentDraft
  quickTimes: string[]
  suggestedPickup: string | null
  onSave: (segment: Omit<SegmentDraft, 'localId' | 'date'>) => void
  onClose: () => void
  geocodingSearchUrl?: string
  passengers: ItineraryPassengerOption[]
}

const DEFAULT_QUICK_TIMES = ['09:00', '12:00', '15:00']

export default function SegmentFormModal({
  initial,
  quickTimes,
  suggestedPickup,
  onSave,
  onClose,
  geocodingSearchUrl,
  passengers,
}: SegmentFormModalProps) {
  const [time, setTime] = useState(initial?.time ?? '')
  const [showCustomTime, setShowCustomTime] = useState(!!initial?.time && !quickTimes.includes(initial.time))
  const [pickup, setPickup] = useState(initial?.pickup ?? '')
  const [useSuggestedPickup, setUseSuggestedPickup] = useState(false)
  const [dropoff, setDropoff] = useState(initial?.dropoff ?? '')
  const [passengerKeys, setPassengerKeys] = useState<string[]>(initial?.passengerKeys ?? passengers.map(passenger => passenger.key))
  const [luggage, setLuggage] = useState(initial?.luggage ?? 0)
  const [vehicleClass, setVehicleClass] = useState(initial?.vehicleClass ?? '')
  const [category, setCategory] = useState(initial?.category ?? '')
  const [dispositionHours, setDispositionHours] = useState<SegmentDraft['dispositionHours']>(initial?.dispositionHours ?? '')
  const [waitingHours, setWaitingHours] = useState(initial?.waitingHours ?? 0)
  const [notes, setNotes] = useState(initial?.notes ?? '')
  const [error, setError] = useState('')

  useEffect(() => {
    if (useSuggestedPickup && suggestedPickup) setPickup(suggestedPickup)
  }, [useSuggestedPickup, suggestedPickup])

  const times = quickTimes.length > 0 ? quickTimes : DEFAULT_QUICK_TIMES

  function submit() {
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
      dropoff: dropoff.trim(),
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

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 shrink-0">
          <h3 className="font-display font-semibold text-divoc-ink text-base">
            {initial ? 'Editar tramo' : 'Agregar tramo'}
          </h3>
          <button onClick={onClose} className="text-slate-400 hover:text-divoc-ink transition p-1 rounded-lg hover:bg-slate-100">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-6 flex-1 space-y-4">
          {error && <p className="text-sm text-red-500 bg-red-50 border border-red-100 rounded-xl px-4 py-3">{error}</p>}

          <div>
            <label className={labelCls}>Hora *</label>
            <div className="flex flex-wrap gap-2">
              {times.map(t => (
                <button key={t} type="button"
                  onClick={() => { setTime(t); setShowCustomTime(false) }}
                  className={`px-3 py-1.5 rounded-lg text-sm border transition ${
                    time === t && !showCustomTime ? 'bg-divoc-navy text-white border-divoc-navy' : 'border-slate-200 text-divoc-ink hover:border-divoc-gold'
                  }`}>
                  {t}
                </button>
              ))}
              <button type="button" onClick={() => setShowCustomTime(true)}
                className={`px-3 py-1.5 rounded-lg text-sm border transition flex items-center gap-1 ${
                  showCustomTime ? 'bg-divoc-navy text-white border-divoc-navy' : 'border-slate-200 text-divoc-ink hover:border-divoc-gold'
                }`}>
                <Plus className="w-3.5 h-3.5" /> Otro
              </button>
            </div>
            {showCustomTime && (
              <TimeWheelPicker value={time} onChange={setTime} />
            )}
          </div>

          <div>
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
              onChange={setPickup}
              placeholder="Punto de recogida"
              className={inputCls}
              searchUrl={geocodingSearchUrl}
            />
          </div>

          <div>
            <label className={labelCls} htmlFor="segment-dropoff">Destino *</label>
            <LocationAutocomplete
              id="segment-dropoff"
              value={dropoff}
              onChange={setDropoff}
              placeholder="Punto de llegada"
              className={inputCls}
              searchUrl={geocodingSearchUrl}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <label className={labelCls}>Pasajeros del tramo *</label>
              <div className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 p-3 sm:grid-cols-2">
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
              <label className={labelCls}>Vehículo</label>
              <select className={inputCls} value={vehicleClass} onChange={e => setVehicleClass(e.target.value as SegmentDraft['vehicleClass'])}>
                <option value="">— Sin preferencia —</option>
                {RATE_VEHICLE_CLASSES.map(c => <option key={c} value={c}>{RATE_VEHICLE_CLASS_LABELS[c]}</option>)}
              </select>
            </div>
            <div>
              <label className={labelCls}>Categoría</label>
              <select className={inputCls} value={category} onChange={e => {
                const next = e.target.value as SegmentDraft['category']
                setCategory(next)
                if (next !== 'disposicion') setDispositionHours('')
              }}>
                <option value="">— Sin categoría —</option>
                {TRIP_CATEGORIES.map(c => <option key={c} value={c}>{TRIP_CATEGORY_LABELS[c]}</option>)}
              </select>
            </div>
            {category === 'disposicion' && (
              <div>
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
              <label className={labelCls}>Tiempo de espera estimado (horas)</label>
              <input type="number" min={0} max={48} step="0.5" className={inputCls} value={waitingHours}
                onChange={e => setWaitingHours(parseFloat(e.target.value) || 0)} />
            </div>
          </div>

          <div>
            <label className={labelCls}>Notas del tramo</label>
            <textarea rows={2} className={`${inputCls} resize-none`} value={notes} onChange={e => setNotes(e.target.value)}
              placeholder="Instrucciones específicas de este tramo…" />
          </div>
        </div>

        <div className="px-6 py-4 border-t border-slate-100 flex justify-end gap-3 shrink-0">
          <button onClick={onClose} className="px-5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-600 hover:border-slate-300 transition">
            Cancelar
          </button>
          <button onClick={submit}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-divoc-gold to-divoc-gold-2 text-divoc-navy font-semibold text-sm hover:opacity-90 transition">
            Guardar tramo
          </button>
        </div>
      </div>
    </div>
  )
}
