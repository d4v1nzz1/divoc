import { Outlet, useLocation } from 'react-router-dom'
import { Radio, WifiOff } from 'lucide-react'
import { useDriverConnectionState } from '@/hooks/useDriverConnectionState'
import BottomNav from './BottomNav'
import TripAssignedBanner from './TripAssignedBanner'
import { useUnconfirmedTripsCount } from '@/hooks/useUnconfirmedTripsCount'

export default function AppLayout() {
  const { pathname } = useLocation()
  const light = pathname === '/' || pathname === '/proximos'
  const pendingCount = useUnconfirmedTripsCount()
  const connection = useDriverConnectionState()

  const ConnectedIcon = connection === 'connected' ? Radio : WifiOff

  return (
    <div className={`min-h-screen ${light ? 'bg-white text-slate-900' : 'bg-divoc-carbon'}`}>
      <div className={`fixed right-3 top-3 z-40 flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs ${light ? 'border-slate-200 bg-white/95 text-slate-600' : 'border-white/10 bg-divoc-carbon/90 text-dark-driver-content-secondary'}`}>
        <ConnectedIcon className="h-3.5 w-3.5" />
        {connection === 'connected' ? 'En vivo' : connection === 'reconnecting' ? 'Reconectando' : 'Sin conexión'}
      </div>
      <TripAssignedBanner />
      {/* pb-28 (112px) clears the tab bar, which is 77px tall since its labels
          moved to text-base and its icons to h-6 (UX-207/UX-221), plus the
          iPhone home-indicator inset the bar adds via pb-safe. */}
      <main className="max-w-md mx-auto pb-28">
        <Outlet />
      </main>
      <BottomNav pendingCount={pendingCount} light={light} />
    </div>
  )
}
