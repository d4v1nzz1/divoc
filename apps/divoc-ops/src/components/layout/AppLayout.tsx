import { Outlet } from 'react-router-dom'
import { useCallback, useState } from 'react'
import LearningCenter from '@/components/learning/LearningCenter'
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
  const [learningOpen, setLearningOpen] = useState(false)
  const closeLearning = useCallback(() => setLearningOpen(false), [])
  return (
    <RealtimeProvider>
      <NotificationsProvider>
        <AssistanceProvider>
        <div className="flex h-screen overflow-hidden bg-slate-50">
          <Sidebar onOpenLearningCenter={() => setLearningOpen(true)} />
          <main className="min-w-0 flex-1 overflow-y-auto flex flex-col">
            <Outlet />
          </main>
          <NotificationDrawer />
          <RealtimeIndicator />
          <OperationalAssistant />
          {learningOpen && <LearningCenter onClose={closeLearning} />}
        </div>
        </AssistanceProvider>
      </NotificationsProvider>
    </RealtimeProvider>
  )
}
