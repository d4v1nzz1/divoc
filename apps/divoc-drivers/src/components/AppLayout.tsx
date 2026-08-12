import { Outlet } from 'react-router-dom'
import BottomNav from './BottomNav'
import TripAssignedBanner from './TripAssignedBanner'
import { useUnconfirmedTripsCount } from '@/hooks/useUnconfirmedTripsCount'

export default function AppLayout() {
  const pendingCount = useUnconfirmedTripsCount()

  return (
    <div className="min-h-screen bg-divoc-carbon">
      <TripAssignedBanner />
      {/* pb-28 (112px) clears the tab bar, which is 77px tall since its labels
          moved to text-base and its icons to h-6 (UX-207/UX-221), plus the
          iPhone home-indicator inset the bar adds via pb-safe. */}
      <main className="max-w-md mx-auto pb-28">
        <Outlet />
      </main>
      <BottomNav pendingCount={pendingCount} />
    </div>
  )
}
