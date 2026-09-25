/**
 * Canonical database projection for a trip returned by the driver portal.
 *
 * Every driver mutation that replaces the trip in the UI must include this
 * complete shape. Keeping the projection in one place prevents GET and PATCH
 * responses from drifting apart again.
 */
export const DRIVER_TRIP_SELECT = {
  id: true,
  operatedConsolidation: { select: { id: true, status: true, total: true, financials: true, closedAt: true } },
  itineraryId: true,
  folio: true,
  passengerName: true,
  passengerPhone: true,
  pickup: true,
  dropoff: true,
  scheduledAt: true,
  passengers: true,
  luggage: true,
  notes: true,
  status: true,
  operationalStatus: true,
  channel: true,
  startedAt: true,
  completedAt: true,
  paymentType: true,
  budgetAmount: true,
  category: true,
  authorizedPaymentMethod: true,
  vatRateSnapshot: true,
  contractTypeSnapshot: true,
  tipAllowedSnapshot: true,
  driverConfirmedAt: true,
  stops: {
    orderBy: { sequence: 'asc' as const },
    select: {
      id: true,
      sequence: true,
      address: true,
      plannedAt: true,
      status: true,
      pickups: { select: { itineraryPassenger: { select: { name: true } } } },
      dropoffs: { select: { itineraryPassenger: { select: { name: true } } } },
    },
  },
  vehicle: {
    select: {
      id: true,
      plate: true,
      brand: true,
      model: true,
      year: true,
      color: true,
      capacity: true,
    },
  },
  client: {
    select: { id: true, name: true, commercialName: true, phone: true, tipAllowed: true, vatRate: true, contractType: true, rateGroupId: true },
  },
  itinerary: {
    select: { rateGroupId: true, directCollectionMode: true },
  },
  service: {
    select: {
      id: true, fare: true, tip: true, tipPercent: true, baseAmount: true,
      servicePercent: true, serviceAmount: true, nightPercent: true, nightAmount: true,
      taxBase: true, vatRate: true, vatAmount: true, total: true, paymentMethod: true, paidAt: true,
    },
  },
} as const
