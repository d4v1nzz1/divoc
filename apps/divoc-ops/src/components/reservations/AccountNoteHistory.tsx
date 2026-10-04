import { formatBusinessDateTime, INVOICE_STATUS_LABELS, type InvoiceAccountDetail } from '@divoc/shared-types'
import { api } from '@/lib/api'
import { ForaneoPricingDetails } from '@divoc/ui'
import { fmt } from '@/lib/format'
import { accountNoteLinks } from './account-note-links'

const button = 'rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold disabled:opacity-40'
const date = (value: string) => formatBusinessDateTime(value, 'es-MX', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })

export default function AccountNoteHistory({ account, fiscal, busy, setBusy, setError, onChanged, onOpenInvoice }: {
  account: InvoiceAccountDetail; fiscal: boolean; busy: boolean; setBusy: (value: boolean) => void;
  setError: (value: string) => void; onChanged: () => Promise<void>; onOpenInvoice: (id: string) => void
}) {
  async function cancel(id: string) {
    const reason = window.prompt('Motivo de cancelación de la Nota:')?.trim()
    if (!reason || reason.length < 3) return
    setBusy(true); setError('')
    try { await api.reservations.cancelNote(id, reason); await onChanged() }
    catch (error) { setError((error as Error).message) }
    finally { setBusy(false) }
  }
  return <section aria-label="Historial y cobertura de notas" className="space-y-4">
    <h2 className="font-semibold">Historial y cobertura de notas</h2>
    <p className="text-sm text-slate-600">Cada nota describe los conceptos documentados al emitirla. Su importe no acredita un pago ni agrega saldo a la cuenta. La nota interna y el CFDI se consultan por separado.</p>
    {!account.itinerary.notes?.length && <p className="rounded-xl bg-slate-50 p-4 text-sm">Todavía no hay notas en esta cuenta.</p>}
    {(account.itinerary.notes ?? []).map(note => {
      const links = fiscal ? accountNoteLinks(note, account.invoices) : []
      const lines = note.lines ?? []
      const segments = [...new Map(lines.map(line => [line.reservationId, line.reservationFolio])).values()]
      return <article key={note.id} aria-label={'Nota ' + note.folio} className="space-y-3 rounded-xl border border-slate-200 p-4 text-sm">
        <div className="flex flex-wrap justify-between gap-2"><h3 className="font-semibold">{note.folio}</h3><p className="font-semibold">{fmt.currencyDecimal(note.total)} {note.currency}</p></div>
        <p>{note.status === 'issued' ? 'Emitida' : 'Cancelada'} · {note.billingScope === 'segment' ? 'Tramo completo' : 'Por pasajero'}{note.version ? ` · Versión ${note.version}` : ''}</p>
        {note.issuedAt && <p className="text-slate-500">Emisión: {date(note.issuedAt)} · {note.issuedByName || 'Sin emisor registrado'}</p>}
        <p>Receptor de la nota: <span className="font-medium">{note.recipient?.name || 'Sin receptor identificado en la nota'}</span></p>
        {note.billingScope === 'passenger' && <p>Pasajero documentado: {note.passengerName || 'Sin pasajero identificado'}</p>}
        <p className="text-xs text-slate-500">La nota no registra un responsable de cobro independiente; el receptor no se asume como pagador.</p>
        <p>Tramos documentados: {segments.length ? segments.join(', ') : 'Sin desglose registrado'}</p>
        {note.status === 'cancelled' && <div className="rounded-lg bg-amber-50 p-3 text-amber-900"><p>Importe histórico de una nota cancelada; no acredita devolución de dinero.</p>{note.cancelledAt && <p>{date(note.cancelledAt)}</p>}<p>Motivo: {note.cancellationReason || 'Sin motivo registrado'}</p></div>}
        <details className="rounded-lg bg-slate-50 p-3"><summary className="cursor-pointer font-semibold">Ver conceptos y tramos</summary>
          <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">{[
            ['Tarifa', note.fareTotal], ['Espera', note.waitingTotal], ['Ajustes', note.adjustmentTotal], ['Servicio', note.serviceTotal],
            ['Recargo horario', note.nightTotal], ['Propina registrada', note.tipTotal], ['IVA', note.vatTotal],
          ].map(([label, amount]) => <div key={label}><dt className="text-xs text-slate-500">{label}</dt><dd>{amount == null ? 'Sin desglose' : fmt.currencyDecimal(amount) + ' ' + note.currency}</dd></div>)}</dl>
          <p className="mt-3 text-xs text-slate-500">Importes guardados en la nota; no se recalculan con las condiciones actuales.</p>
          {lines.filter((line, index) => line.foraneoPricing && lines.findIndex(other => other.reservationId === line.reservationId && other.foraneoPricing) === index).map(line => <ForaneoPricingDetails key={line.id} pricing={line.foraneoPricing} title={`Referencia del tramo ${line.reservationFolio}; no sumar al importe de la nota`} />)}
          <ul className="mt-3 space-y-2">{lines.map(line => <li key={line.id} className="rounded-lg border border-slate-200 p-3"><p className="font-medium">{line.reservationFolio} · {line.passengerName}</p><p>{line.pickup} → {line.dropoff}</p><p>Importe documentado: {fmt.currencyDecimal(line.total)} {note.currency}</p>{['cancelled', 'no_show'].includes(line.terminalStatus) && <p className="text-amber-800">Tramo {line.terminalStatus === 'cancelled' ? 'cancelado' : 'sin presentación'} al emitir la nota.</p>}</li>)}</ul>
        </details>
        {fiscal && <div className="space-y-2" aria-label="Documentos relacionados con la nota">
          {!links.length && <p className="text-slate-500">Sin vínculo verificable con los documentos disponibles de esta cuenta. Esto no determina si existe saldo por cobrar.</p>}
          {links.map(({ invoice, direct, matching, chargeCount }) => <div key={invoice.id} className="rounded-lg border border-slate-200 p-3"><p className="font-medium">{invoice.folio ?? 'Documento sin folio'} · {(INVOICE_STATUS_LABELS as Record<string, string>)[invoice.status] ?? invoice.status}</p><p>{direct ? 'Vínculo directo con la nota.' : `Comparte ${matching} de ${chargeCount} cargos identificados de la nota.`}</p><p>Responsable del documento: {invoice.coverage?.responsibleName ?? 'Sin responsable identificado'}</p><p className="text-xs text-slate-500">La relación no confirma pago ni cobertura fiscal completa de la nota.</p><button className={button + ' mt-2'} disabled={busy} onClick={() => onOpenInvoice(invoice.id)}>Abrir documento relacionado</button></div>)}
        </div>}
        <div className="flex flex-wrap gap-2"><button className={button} disabled={busy} onClick={() => { void api.exports.serviceNote(note.id, 'pdf').catch(error => setError((error as Error).message)) }}>PDF de la nota</button>{note.status === 'issued' && <button className={button + ' text-red-700'} disabled={busy} onClick={() => void cancel(note.id)}>Cancelar nota</button>}</div>
      </article>
    })}
  </section>
}
