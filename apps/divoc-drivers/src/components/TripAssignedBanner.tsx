import { useEffect, useState } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { getDriverSocket, disconnectDriverSocket } from '@/lib/socket'
import { Bell, X } from 'lucide-react'

interface TripAssignedPayload {
  folio: string
  scheduledAt: string
  pickup: string
}

export default function TripAssignedBanner() {
  const { user } = useAuth()
  const [notification, setNotification] = useState<TripAssignedPayload | null>(null)

  useEffect(() => {
    if (!user) return

    const socket = getDriverSocket()
    if (!socket) return

    const onAssigned = (data: TripAssignedPayload) => {
      setNotification(data)
      window.dispatchEvent(new Event('divoc:trips-changed'))
      // Auto-dismiss after 8 seconds
      setTimeout(() => setNotification(null), 8000)
    }
    const onCancelled = () => {
      setNotification(null)
      window.dispatchEvent(new Event('divoc:trips-changed'))
    }
    const onUnassigned = () => {
      setNotification(null)
      window.dispatchEvent(new Event('divoc:trips-changed'))
    }
    const onChanged = () => window.dispatchEvent(new Event('divoc:trips-changed'))

    socket.on('trip:assigned', onAssigned)
    socket.on('trip:cancelled', onCancelled)
    socket.on('trip:unassigned', onUnassigned)
    socket.on('trip:operational_status_changed', onChanged)
    socket.on('trip:waiting_time_registered', onChanged)

    return () => {
      socket.off('trip:assigned', onAssigned)
      socket.off('trip:cancelled', onCancelled)
      socket.off('trip:unassigned', onUnassigned)
      socket.off('trip:operational_status_changed', onChanged)
      socket.off('trip:waiting_time_registered', onChanged)
      disconnectDriverSocket()
    }
  }, [user])

  if (!notification) return null

  const time = new Date(notification.scheduledAt).toLocaleTimeString('es-MX', {
    hour: '2-digit', minute: '2-digit', hour12: true,
  })

  return (
    <div className="fixed top-0 left-0 right-0 z-50 px-4 pt-4 max-w-md mx-auto animate-in slide-in-from-top duration-300">
      <div className="bg-divoc-gold rounded-2xl shadow-gold px-4 py-4 flex items-start gap-3">
        <div className="w-9 h-9 rounded-xl bg-divoc-navy/20 flex items-center justify-center shrink-0">
          <Bell className="w-5 h-5 text-divoc-navy" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-divoc-navy font-bold text-sm">Nuevo viaje asignado</p>
          <p className="text-divoc-navy/70 text-xs mt-0.5">
            {time} · {notification.pickup}
          </p>
          <p className="text-divoc-navy/50 text-xs font-mono">{notification.folio}</p>
        </div>
        <button
          onClick={() => setNotification(null)}
          className="w-7 h-7 flex items-center justify-center rounded-lg bg-divoc-navy/10 shrink-0"
        >
          <X className="w-4 h-4 text-divoc-navy" />
        </button>
      </div>
    </div>
  )
}
