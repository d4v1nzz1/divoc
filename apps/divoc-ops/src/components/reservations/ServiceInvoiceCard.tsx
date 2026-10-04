import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ReceiptText, ArrowUpRight } from 'lucide-react'
import { type ItineraryView } from '@divoc/shared-types'
import { api } from '@/lib/api'
import { fmt } from '@/lib/format'
import { InvoiceAccountsModal } from '@/pages/InvoiceAccounts'

export default function ServiceInvoiceCard({ itinerary, onChanged, externalBusy = false }: {
  itinerary: ItineraryView
  onChanged: () => Promise<void>
  externalBusy?: boolean
}) {
  const [open, setOpen] = useState(false)
  const completed = itinerary.segments.filter(row => row.status === 'completed')
  const required = itinerary.segments.filter(row => !['cancelled', 'no_show', 'merged'].includes(row.status)).length
  const query = useQuery({
    queryKey: ['service-invoice-card', itinerary.id, itinerary.closedSegmentCount, itinerary.nextPendingSegment?.id],
    queryFn: () => api.reservations.previewServiceInvoice(itinerary.id, { mode: 'partial', tipPercent: 0 }),
    placeholderData: previous => previous,
    enabled: !itinerary.mergedInto && (itinerary.quote?.status === 'accepted' || itinerary.designStatus === 'confirmed' || itinerary.segments.some(row => row.isClosed)),
    retry: false, refetchInterval: open ? false : 30000,
  })
  const account = query.data?.invoice
  if (!account || query.isError || (!account.quote && !account.rows.some(row => row.closed))) return query.isError ? <p role="alert" className="text-sm text-red-600">No se pudo consultar Invoice. <button className="underline" onClick={() => void query.refetch()}>Reintentar</button></p> : null
  return <>
    <button type="button" disabled={externalBusy} onClick={() => setOpen(true)} className="w-full rounded-2xl border border-cyan-200 bg-cyan-50/50 p-5 text-left transition hover:bg-cyan-50">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-3"><ReceiptText className="h-6 w-6 text-cyan-700" /><div><p className="text-base font-bold text-divoc-ink">Invoice</p><p className="text-xs text-slate-500">Cuenta del servicio · {account.quote?.folio ?? 'Sin cotización vinculada'}</p></div></div>
        <ArrowUpRight className="h-5 w-5 text-cyan-700" />
      </div>
      <p className="mt-3 text-sm text-slate-600">{account.terminatedEarly ? 'Servicio terminado anticipadamente · ' : ''}{completed.length} realizados · {itinerary.segments.filter(row => row.status === 'cancelled').length} cancelados · {itinerary.closedSegmentCount}/{required} cierres requeridos</p>
      <div className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <div><p className="text-xs text-slate-500">Cotizado original</p><strong>{account.quote ? fmt.currencyDecimal(account.quote.total) : 'Sin cotización vinculada'}</strong></div>
        <div><p className="text-xs text-slate-500">Importe cerrado</p><strong>{fmt.currencyDecimal(account.totals.closed)}</strong></div>
        <div><p className="text-xs text-slate-500">Pagos aplicados</p><strong>{fmt.currencyDecimal(account.totals.paid)}</strong></div>
        <div><p className="text-xs text-slate-500">Saldo cerrado pendiente</p><strong>{fmt.currencyDecimal(account.totals.outstanding)}</strong></div>
      </div>
    </button>
    {open && <InvoiceAccountsModal initialAccountId={itinerary.id} onChanged={onChanged} onClose={() => setOpen(false)} />}
  </>
}
