import { Outlet } from 'react-router-dom'
import BottomNav from './BottomNav'
import TripAssignedBanner from './TripAssignedBanner'

export default function AppLayout() {
  return (
    <div className="min-h-screen bg-divoc-navy-2">
      <TripAssignedBanner />
      <main className="max-w-md mx-auto pb-24">
        <Outlet />
      </main>
      <BottomNav />
    </div>
  )
}
