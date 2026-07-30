import { Outlet } from 'react-router-dom'
import Sidebar from './Sidebar'
import { RealtimeProvider } from '@/contexts/RealtimeContext'
import { NotificationsProvider } from '@/contexts/NotificationsContext'
import { NotificationDrawer } from './NotificationCenter'

export default function AppLayout() {
  return (
    <RealtimeProvider>
      <NotificationsProvider>
        <div className="flex h-screen overflow-hidden bg-white">
          <Sidebar />
          <main className="flex-1 overflow-y-auto flex flex-col">
            <Outlet />
          </main>
          <NotificationDrawer />
        </div>
      </NotificationsProvider>
    </RealtimeProvider>
  )
}
