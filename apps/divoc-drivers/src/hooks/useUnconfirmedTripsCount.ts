import { useCallback, useEffect, useState } from 'react'
import { api } from '@/lib/api'

// Drives the "new trips" badge on the Próximos tab — refreshed on the same
// `divoc:trips-changed` DOM event TripAssignedBanner already dispatches.
export function useUnconfirmedTripsCount(): number {
  const [count, setCount] = useState(0)

  const refresh = useCallback(() => {
    api.getMyTrips()
      .then(({ trips }) => setCount(trips.filter(t => !t.driverConfirmedAt).length))
      .catch(() => {})
  }, [])

  useEffect(() => {
    refresh()
    window.addEventListener('divoc:trips-changed', refresh)
    return () => window.removeEventListener('divoc:trips-changed', refresh)
  }, [refresh])

  return count
}
