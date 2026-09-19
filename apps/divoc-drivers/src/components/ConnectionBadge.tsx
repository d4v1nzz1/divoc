import { WifiOff } from 'lucide-react'
import { useDriverConnectionState } from '@/hooks/useDriverConnectionState'

export default function ConnectionBadge() {
  const connection = useDriverConnectionState()
  const connected = connection === 'connected'
  return (
    <span className={`driver-connection ${connected ? 'is-live' : ''}`} role="status">
      {connected ? <span className="connection-dot" aria-hidden="true" /> : <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />}
      {connected ? 'En vivo' : connection === 'reconnecting' ? 'Reconectando' : 'Sin conexión'}
    </span>
  )
}
