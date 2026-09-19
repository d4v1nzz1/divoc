import { useEffect, useState } from 'react'
import type { RealtimeConnectionState } from '@divoc/realtime-client'
import { getDriverConnectionState } from '@/lib/socket'

export function useDriverConnectionState() {
  const [state, setState] = useState<RealtimeConnectionState>(getDriverConnectionState)
  useEffect(() => {
    const onState = (event: Event) => setState((event as CustomEvent<RealtimeConnectionState>).detail)
    window.addEventListener('divoc:connection-state', onState)
    setState(getDriverConnectionState())
    return () => window.removeEventListener('divoc:connection-state', onState)
  }, [])
  return state
}
