import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

export interface AssistanceItem {
  id: string
  title: string
  detail: string
  severity: 'blocking' | 'urgent' | 'warning' | 'info'
  actionLabel: string
  action: () => void
}

const AssistanceContext = createContext<{
  items: AssistanceItem[]
  register: (source: string, items: AssistanceItem[] | null) => void
} | null>(null)
const RegistrationContext = createContext<((source: string, items: AssistanceItem[] | null) => void) | undefined>(undefined)

export function AssistanceProvider({ children }: { children: ReactNode }) {
  const [sources, setSources] = useState<Record<string, AssistanceItem[]>>({})
  const register = useCallback((source: string, items: AssistanceItem[] | null) => {
    setSources(previous => {
      const next = { ...previous }
      if (items) next[source] = items
      else delete next[source]
      return next
    })
  }, [])
  const value = useMemo(() => ({ items: Object.values(sources).flat(), register }), [sources, register])
  return <RegistrationContext.Provider value={register}><AssistanceContext.Provider value={value}>{children}</AssistanceContext.Provider></RegistrationContext.Provider>
}

export function useAssistance() {
  return useContext(AssistanceContext)
}

/** Memoize items at the caller; removing a screen also removes its pending tasks. */
export function useAssistanceSource(source: string, items: AssistanceItem[]) {
  const register = useContext(RegistrationContext)
  useEffect(() => {
    register?.(source, items)
  }, [register, source, items])
  useEffect(() => () => register?.(source, null), [register, source])
}
