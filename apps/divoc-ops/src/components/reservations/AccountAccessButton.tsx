import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { useAuth } from '@/contexts/AuthContext'

export default function AccountAccessButton({ itineraryId, disabled, onOpen }: {
  itineraryId: string; disabled?: boolean; onOpen: (id: string) => void
}) {
  const { user } = useAuth()
  const allowed = !!user && ['admin', 'ops', 'coordinador'].includes(user.role)
  const query = useQuery({ queryKey: ['itineraries', 'invoice-account-access', itineraryId],
    queryFn: () => api.reservations.invoiceAccountAccess(itineraryId), enabled: allowed, retry: false, staleTime: 0 })
  if (!allowed) return null
  const button = 'rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-divoc-navy disabled:opacity-40'
  if (query.isPending) return <p role="status" className="text-sm text-slate-500">Consultando disponibilidad de la cuenta…</p>
  if (query.error) return <div role="alert" className="text-sm text-red-700">No se pudo consultar la cuenta. <button className={button} disabled={query.isFetching || disabled} onClick={() => void query.refetch()}>Reintentar acceso a cuenta</button></div>
  if (!query.data?.accountId) return <p className="text-sm text-slate-500">Sin cuenta disponible: requiere una cotización aceptada o un cierre registrado en un servicio vigente.</p>
  return <button type="button" className={button} disabled={disabled || query.isFetching} onClick={() => onOpen(query.data!.accountId!)}>Abrir cuenta del servicio</button>
}
