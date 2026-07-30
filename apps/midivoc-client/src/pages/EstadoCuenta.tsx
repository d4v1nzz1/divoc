import { useEffect, useState } from 'react'
import { api } from '@/lib/api'
import type { Invoice, StatementSummary, ClientProfile, UnbilledNote } from '@/types'
import { FileText, ExternalLink, AlertTriangle } from 'lucide-react'

function mxn(v: number) {
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(v)
}

export default function EstadoCuenta() {
  const [data, setData] = useState<{ client: ClientProfile; summary: StatementSummary; invoices: Invoice[]; unbilledNotes: UnbilledNote[] } | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api.getMyStatement().then(setData).finally(() => setLoading(false))
  }, [])

  if (loading) return (
    <div className="space-y-4">
      {[1,2,3].map(i => <div key={i} className="h-24 rounded-2xl bg-gray-100 animate-pulse" />)}
    </div>
  )
  if (!data) return <p className="text-gray-500">No se encontró información de cuenta.</p>

  const { summary, invoices, unbilledNotes } = data

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-divoc-navy">Estado de cuenta</h1>
        <p className="text-gray-500 text-sm mt-1">Resumen de facturación y pagos</p>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        {[
          { label: 'Facturado', value: mxn(summary.totalInvoiced), color: 'text-gray-900' },
          { label: 'Pagado', value: mxn(summary.totalPaid), color: 'text-green-600' },
          { label: 'Saldo', value: mxn(summary.balance), color: summary.balance > 0 ? 'text-amber-600' : 'text-green-600' },
          { label: 'Vencido', value: mxn(summary.overdueBalance), color: summary.overdueBalance > 0 ? 'text-red-600' : 'text-green-600' },
          { label: 'Por facturar', value: mxn(summary.unbilledNotesTotal), color: 'text-blue-600' },
        ].map(({ label, value, color }) => (
          <div key={label} className="bg-white rounded-2xl border border-gray-100 p-4 shadow-sm">
            <p className="text-xs text-gray-400 mb-1">{label}</p>
            <p className={`text-xl font-bold ${color}`}>{value}</p>
          </div>
        ))}
      </div>

      <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
        <div className="border-b border-gray-50 px-5 py-4">
          <h2 className="text-sm font-semibold text-divoc-navy">Notas por facturar</h2>
          <p className="mt-1 text-xs text-gray-400">Importe informativo; no forma parte del saldo facturado hasta emitir CFDI.</p>
        </div>
        {unbilledNotes.length === 0 ? (
          <p className="py-8 text-center text-sm text-gray-400">No hay Notas pendientes de facturar.</p>
        ) : (
          <div className="divide-y divide-gray-50">
            {unbilledNotes.map(note => (
              <div key={note.id} className="flex items-center justify-between px-5 py-3 text-sm">
                <div>
                  <p className="font-mono text-xs text-gray-500">{note.folio}</p>
                  <p className="text-xs text-gray-400">Servicio {note.itinerary.folio} · {new Date(note.issuedAt).toLocaleDateString('es-MX')}</p>
                </div>
                <p className="font-semibold text-divoc-navy">{mxn(Number(note.total))}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Invoices table */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-50">
          <h2 className="font-semibold text-divoc-navy text-sm">Facturas</h2>
        </div>
        {invoices.length === 0 ? (
          <div className="py-12 text-center">
            <FileText className="w-8 h-8 text-gray-200 mx-auto mb-2" />
            <p className="text-gray-400 text-sm">No hay facturas registradas</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-50">
                  <th className="text-left px-5 py-3 text-xs font-semibold text-gray-400 uppercase tracking-wide">Folio</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-gray-400 uppercase tracking-wide">Emisión</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-gray-400 uppercase tracking-wide">Vencimiento</th>
                  <th className="text-right px-5 py-3 text-xs font-semibold text-gray-400 uppercase tracking-wide">Importe</th>
                  <th className="text-right px-5 py-3 text-xs font-semibold text-gray-400 uppercase tracking-wide">Pagado</th>
                  <th className="text-center px-5 py-3 text-xs font-semibold text-gray-400 uppercase tracking-wide">Estado</th>
                  <th className="px-5 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {invoices.map(inv => {
                  const isOverdue = inv.daysOverdue > 0 && inv.status !== 'paid'
                  return (
                    <tr key={inv.id} className={`hover:bg-gray-50 transition ${isOverdue ? 'bg-red-50/30' : ''}`}>
                      <td className="px-5 py-3.5 font-mono text-xs text-gray-600">{inv.folio ?? '—'}</td>
                      <td className="px-5 py-3.5 text-gray-600 whitespace-nowrap">
                        {new Date(inv.issuedAt).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' })}
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          {isOverdue && <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0" />}
                          <span className={isOverdue ? 'text-red-600 font-medium' : 'text-gray-600'}>
                            {new Date(inv.dueAt).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' })}
                          </span>
                          {isOverdue && <span className="text-xs text-red-400">+{inv.daysOverdue}d</span>}
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-right font-medium text-gray-900">{mxn(Number(inv.amount))}</td>
                      <td className="px-5 py-3.5 text-right text-gray-500">{mxn(Number(inv.amountPaid))}</td>
                      <td className="px-5 py-3.5 text-center">
                        <span className={`text-xs font-medium px-2.5 py-1 rounded-lg
                          ${inv.status === 'paid' ? 'text-green-600 bg-green-50'
                          : inv.status === 'overdue' || isOverdue ? 'text-red-500 bg-red-50'
                          : 'text-amber-600 bg-amber-50'}`}>
                          {inv.status === 'paid' ? 'Pagado' : isOverdue ? 'Vencido' : 'Por pagar'}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        {inv.pdfUrl && (
                          <a href={inv.pdfUrl} target="_blank" rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs text-divoc-gold hover:underline">
                            PDF <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
