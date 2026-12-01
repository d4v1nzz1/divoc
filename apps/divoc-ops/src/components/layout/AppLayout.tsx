import { Outlet } from 'react-router-dom'
import { AssistanceProvider } from '@divoc/ui'
import OperationalAssistant from './OperationalAssistant'
import Sidebar from './Sidebar'
import { RealtimeProvider } from '@/contexts/RealtimeContext'
import { NotificationsProvider } from '@/contexts/NotificationsContext'
import { NotificationDrawer } from './NotificationCenter'
import { Radio, WifiOff } from 'lucide-react'
import { useOpsConnectionState } from '@/contexts/RealtimeContext'

function RealtimeIndicator() {
  const state = useOpsConnectionState()
  const Icon = state === 'connected' ? Radio : WifiOff
  return (
    <div className="fixed bottom-3 right-3 z-30 flex items-center gap-1.5 rounded-full border border-gray-200 bg-white px-3 py-1.5 text-xs text-gray-600 shadow-sm">
      <Icon className="h-3.5 w-3.5" />
      {state === 'connected' ? 'En vivo' : state === 'reconnecting' ? 'Reconectando' : 'Sin conexión'}
    </div>
  )
}

export default function AppLayout() {
  return (
    <RealtimeProvider>
      <NotificationsProvider>
        <AssistanceProvider>
        <div className="ops-layout flex h-dvh overflow-hidden bg-white">
          <Sidebar />
          <main id="ops-content" className="ops-workspace min-w-0 flex-1 overflow-y-auto flex flex-col">
            <Outlet />
          </main>
          <NotificationDrawer />
          <RealtimeIndicator />
          <OperationalAssistant />
        </div>
        </AssistanceProvider>
      </NotificationsProvider>
    </RealtimeProvider>
  )
}
