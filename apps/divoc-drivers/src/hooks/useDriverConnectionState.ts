import { useEffect, useState } from 'react'
import type { RealtimeConnectionState } from '@divoc/realtime-client'

export function useDriverConnectionState() {
  const [state, setState] = useState<RealtimeConnectionState>('reconnecting')
  useEffect(() => {
    const onState = (event: Event) => setState((event as CustomEvent<RealtimeConnectionState>).detail)
    window.addEventListener('divoc:connection-state', onState)
    return () => window.removeEventListener('divoc:connection-state', onState)
  }, [])
  return state
}
