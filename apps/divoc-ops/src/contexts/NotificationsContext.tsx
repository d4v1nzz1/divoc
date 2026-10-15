import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { formatBusinessDateTime, type ChangeRequestResolution, type OpsNotification, type ReservationRequestEmailPurpose } from '@divoc/shared-types'
import { Bell, X } from 'lucide-react'
import { api } from '@/lib/api'
import { useOpsSocket } from './RealtimeContext'

interface NotificationsContextValue {
  notifications: OpsNotification[]
  openCount: number
  reservationRequestOpenCount: number
  loading: boolean
  drawerOpen: boolean
  setDrawerOpen: (open: boolean) => void
  refresh: () => Promise<void>
  claim: (id: string) => Promise<void>
  release: (id: string) => Promise<void>
  resolve: (id: string, note: string, outcome?: ChangeRequestResolution) => Promise<void>
  retryReservationEmail: (reservationId: string) => Promise<void>
  retryReservationRequestEmail: (requestId: string, purpose: ReservationRequestEmailPurpose) => Promise<void>
}

const NotificationsContext = createContext<NotificationsContextValue | null>(null)

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const socket = useOpsSocket()
  const [notifications, setNotifications] = useState<OpsNotification[]>([])
  const [openCount, setOpenCount] = useState(0)
  const [reservationRequestOpenCount, setReservationRequestOpenCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [toast, setToast] = useState<OpsNotification | null>(null)

  const refresh = useCallback(async () => {
    try {
      const result = await api.notifications.list({ limit: 100 })
      setNotifications(result.data)
      setOpenCount(result.meta.openCount)
      setReservationRequestOpenCount(result.meta.reservationRequestOpenCount)
    } catch {
      // The inbox is advisory; a temporary fetch failure must not break Ops navigation.
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void refresh() }, [refresh])

  useEffect(() => {
    if (!socket) return
    const onCreated = (notification: OpsNotification) => {
      setToast(notification)
      void refresh()
    }
    const onUpdated = () => { void refresh() }
    socket.on('notification:created', onCreated)
    socket.on('notification:updated', onUpdated)
    return () => {
      socket.off('notification:created', onCreated)
      socket.off('notification:updated', onUpdated)
    }
  }, [refresh, socket])

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 8000)
    return () => clearTimeout(timer)
  }, [toast])

  const value = useMemo<NotificationsContextValue>(() => ({
    notifications,
    openCount,
    reservationRequestOpenCount,
    loading,
    drawerOpen,
    setDrawerOpen,
    refresh,
    claim: async id => {
      await api.notifications.claim(id)
      await refresh()
    },
    release: async id => {
      await api.notifications.release(id)
      await refresh()
    },
    resolve: async (id, note, outcome) => {
      await api.notifications.resolve(id, note, outcome)
      await refresh()
    },
    retryReservationEmail: async reservationId => {
      await api.reservations.retryEmailDelivery(reservationId)
      await refresh()
    },
    retryReservationRequestEmail: async (requestId, purpose) => {
      await api.reservationRequests.retryEmailDelivery(requestId, purpose)
      await refresh()
    },
  }), [drawerOpen, loading, notifications, openCount, reservationRequestOpenCount, refresh])

  return (
    <NotificationsContext.Provider value={value}>
      {children}
      {toast && (
        <div className="fixed right-5 top-5 z-[70] flex max-w-sm items-start gap-3 rounded-2xl border border-divoc-gold/40 bg-white p-4 shadow-lux">
          <Bell className="mt-0.5 h-5 w-5 shrink-0 text-divoc-gold" />
          <button
            className="min-w-0 flex-1 text-left"
            onClick={() => { setDrawerOpen(true); setToast(null) }}
          >
            <p className="text-sm font-semibold text-divoc-ink">{toast.title}</p>
            <p className="mt-1 text-xs text-slate-500">{toast.message}</p>
            {toast.type === 'public_reservation_request' && toast.reservationRequest && (
              <p className="mt-1 text-ops-caption text-content-secondary">
                {toast.reservationRequest.passengerPhone} · {formatBusinessDateTime(toast.reservationRequest.scheduledAt)}
              </p>
            )}
          </button>
          <button onClick={() => setToast(null)} className="text-slate-500 hover:text-divoc-ink">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </NotificationsContext.Provider>
  )
}

export function useNotifications(): NotificationsContextValue {
  const context = useContext(NotificationsContext)
  if (!context) throw new Error('useNotifications must be used inside NotificationsProvider')
  return context
}
