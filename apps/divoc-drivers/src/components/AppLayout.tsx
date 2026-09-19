import { Outlet, useLocation } from 'react-router-dom'
import ConnectionBadge from './ConnectionBadge'
import BottomNav from './BottomNav'
import TripAssignedBanner from './TripAssignedBanner'
import { useUnconfirmedTripsCount } from '@/hooks/useUnconfirmedTripsCount'

export default function AppLayout() {
  const { pathname } = useLocation()
  const wide = pathname === '/' || /^\/viaje\/[^/]+$/.test(pathname)
  const pendingCount = useUnconfirmedTripsCount()

  return (
    <div className="driver-shell min-h-dvh">
      {!wide && <header className="driver-topbar"><img src="/divoc-wordmark.svg" alt="DIVOC" width={347} height={88} /><ConnectionBadge /></header>}
      <TripAssignedBanner />
      {/* The main content clears the tab bar and the device safe area. */}
      <main className={`driver-main mx-auto ${wide ? 'driver-main-wide' : 'max-w-md'}`}>
        <Outlet />
      </main>
      <BottomNav pendingCount={pendingCount} />
    </div>
  )
}
