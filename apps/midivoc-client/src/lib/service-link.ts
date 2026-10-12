export function serviceLink(
  reservation: { id: string; itineraryId?: string },
  fromHome = false,
) {
  const params = new URLSearchParams({
    segment: reservation.id,
    view: 'itinerary',
    ...(fromHome ? { from: 'home' } : {}),
  })
  return `/servicios/${reservation.itineraryId || reservation.id}?${params}`
}
