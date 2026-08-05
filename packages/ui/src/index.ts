// Shared React components for cdivoc-web, divoc-ops and midivoc-client.
// Add components here as they are needed across multiple apps.

export { default as LocationAutocomplete } from './LocationAutocomplete'

export { default as ItineraryBuilder } from './itinerary/ItineraryBuilder'
export type { SegmentWithEstimate } from './itinerary/ItineraryBuilder'
export type { ItineraryPassengerOption } from './itinerary/types'
export { useItineraryBuilder } from './itinerary/useItineraryBuilder'
export { buildTariffIndex, estimateSegmentFare } from './itinerary/estimate'
export type { TariffRateLike } from './itinerary/estimate'
export type { SegmentDraft, SegmentsByDay, IsoDate, IsoTime } from './itinerary/types'

export { default as DueDateCalendar } from './calendar/DueDateCalendar'
export type { DueDateEvent } from './calendar/DueDateCalendar'
export { default as ServiceFinancialBreakdown, ActionButton, PdfButton } from './ServiceFinancialBreakdown'
