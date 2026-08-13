import type { LocationCountryCode, RateVehicleClass, TripCategory } from '@divoc/shared-types'

/** YYYY-MM-DD */
export type IsoDate = string
/** HH:mm */
export type IsoTime = string

export interface SegmentLocation {
  address: string
  lat?: number | null
  lng?: number | null
  countryCode?: LocationCountryCode | null
  placeId?: string | null
  verificationToken?: string | null
}

export interface SegmentDraft {
  localId: string
  date: IsoDate
  time: IsoTime
  pickup: string
  pickupLat?: number | null
  pickupLng?: number | null
  pickupCountryCode?: LocationCountryCode | null
  pickupPlaceId?: string | null
  pickupVerificationToken?: string | null
  dropoff: string
  dropoffLat?: number | null
  dropoffLng?: number | null
  dropoffCountryCode?: LocationCountryCode | null
  dropoffPlaceId?: string | null
  dropoffVerificationToken?: string | null
  passengerKeys: string[]
  luggage: number
  vehicleClass: RateVehicleClass | ''
  category: TripCategory | ''
  /** Duración de disposición (8 o 12 horas) — solo aplica si category === 'disposicion'. */
  dispositionHours: 8 | 12 | ''
  /** Horas de tiempo de espera cotizadas — aplica a cualquier categoría. */
  waitingHours: number
  notes: string
}

export interface ItineraryPassengerOption {
  key: string
  name: string
}

export interface ItinerarySegmentEstimate {
  localId: string
  amount: number | null
}

export type SegmentsByDay = Record<IsoDate, SegmentDraft[]>
