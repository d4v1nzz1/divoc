import AccountAccessButton from '@/components/reservations/AccountAccessButton'
import { InvoiceAccountsModal } from '@/pages/InvoiceAccounts'
import { useState } from 'react'
import ServiceInvoiceCard from '@/components/reservations/ServiceInvoiceCard'
import type { ItineraryView } from '@divoc/shared-types'
import Modal from '@/components/ui/Modal'
import QuotePricingStructure from './QuotePricingStructure'
import { api } from '@/lib/api'
import DirectPaymentMethodEditor from '@/components/ui/DirectPaymentMethodEditor'

export default function LegacyQuotation({ initial, onClose }: { initial: ItineraryView; onClose: () => void }) {
  const [itinerary, setItinerary] = useState(initial)
  const [accountId, setAccountId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [recipient, setRecipient] = useState(initial.customer.email ?? '')
  const [evidence, setEvidence] = useState('')
  async function refresh() { setItinerary((await api.quotations.itinerary(itinerary.id)).itinerary) }
  async function run(task: () => Promise<void>) {
    setBusy(true); setError('')
    try { await task(); await refresh() } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }
  const quote = itinerary.quote
  const needsPublication = !quote || itinerary.quoteHasUnpublishedChanges || new Date(quote.validUntil) <= new Date()
  const button = 'rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold disabled:opacity-40'
  return <><Modal suspended={!!accountId} title={`Cotización · ${itinerary.folio}`} size="full" onClose={onClose}>
    <div className="space-y-5">
      <AccountAccessButton key={itinerary.quote?.id} itineraryId={itinerary.id} disabled={busy} onOpen={setAccountId} />
      <p className="text-sm text-slate-500">{itinerary.customer.company || itinerary.customer.name} · {itinerary.segmentCount} tramos</p>
      {itinerary.segments.filter(segment => segment.paymentType === 'direct').map(segment => <DirectPaymentMethodEditor key={segment.id} reservationId={segment.id} folio={`Tramo ${segment.sequence}`} value={segment.directPaymentMethod} disabled={busy || quote?.status === 'accepted'} onSaved={refresh} />)}
      <QuotePricingStructure itinerary={itinerary} busy={busy} setBusy={setBusy} setError={setError} onChanged={refresh} />
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <div className="flex flex-wrap gap-3">
        {quote?.status !== 'accepted' && needsPublication && <button className={button} disabled={busy || !itinerary.quotePricing} onClick={() => void run(async () => { const result = await api.reservations.publishQuote(itinerary.id); await api.reservations.downloadQuotePdf(result.quote.id, result.quote.folio) })}>Publicar PDF</button>}
        {quote && <button className={button} disabled={busy} onClick={() => void run(() => api.reservations.downloadQuotePdf(quote.id, quote.folio))}>Descargar cotización</button>}
      </div>
      {quote?.status === 'published' && !needsPublication && <div className="space-y-3 rounded-xl border border-slate-200 p-4">
        <label className="block text-sm">Correo del cliente<input type="email" className="mt-1 block w-full rounded-lg border p-2" value={recipient} onChange={e => setRecipient(e.target.value)} /></label>
        <button className={button} disabled={busy || !recipient.trim()} onClick={() => void run(async () => { await api.reservations.sendQuoteEmail(quote.id, recipient) })}>Enviar cotización</button>
        <label className="block text-sm">Evidencia de aceptación por WhatsApp<textarea className="mt-1 block w-full rounded-lg border p-2" value={evidence} onChange={e => setEvidence(e.target.value)} /></label>
        <button className={button} disabled={busy || evidence.trim().length < 3} onClick={() => void run(async () => { await api.reservations.acceptQuoteManually(quote.id, 'whatsapp', evidence, new Date().toISOString()) })}>Registrar aceptación</button>
      </div>}
      {quote?.status === 'accepted' && <ServiceInvoiceCard itinerary={itinerary} onChanged={refresh} />}
    </div>
  </Modal>
    {accountId && <InvoiceAccountsModal initialAccountId={accountId} returnLabel="Volver a cotización" onClose={() => setAccountId(null)} />}
  </>
}
