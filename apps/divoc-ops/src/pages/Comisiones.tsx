import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { businessDateKey, businessDayRange, type CommissionReport } from '@divoc/shared-types'
import { api } from '@/lib/api'
import TopBar from '@/components/layout/TopBar'
import { ArrowLeft, ArrowRight, Download, ReceiptText, RefreshCw, Search } from 'lucide-react'
import { LoadingCards, Metric, Notice, control, money, secondaryAction } from '@/components/regularization/RegularizationUI'

export default function Comisiones() {
  const [from,setFrom] = useState(`${businessDateKey().slice(0,7)}-01`), [to,setTo] = useState(businessDateKey())
  const [report,setReport] = useState<CommissionReport | null>(null), [error,setError] = useState('')
  const [loading, setLoading] = useState(true), [retry, setRetry] = useState(0)
  const invalidRange = !from || !to || from > to
  useEffect(() => {
    let active = true
    setError(''); setReport(null)
    if (invalidRange) { setLoading(false); return }
    setLoading(true)
    api.regularization.commissions(businessDayRange(from).from.toISOString(), businessDayRange(to).to.toISOString())
      .then(r => { if (active) setReport(r) })
      .catch(e => { if (active) setError(e.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [from, to, retry, invalidRange])
  function download() {
    if (!report) return
    const rows = [['Folio','Chofer','Regularizado','Cobrado en período','Base sin IVA/propina','Porcentaje','Comisión reconocida','Estado'],
      ...report.rows.map(r => [r.folio,r.driver,r.regularized ? 'Sí' : 'No',r.collected,r.base ?? '',r.percent ?? '',r.commission ?? '',r.state])]
    const csv = rows.map(row => row.map(v => `"${String(v).replace(/^[=+\-@]/,"'$&").replace(/"/g,'""')}"`).join(',')).join('\r\n')
    const url = URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'})); const a = document.createElement('a'); a.href=url; a.download=`comisiones-${from}-${to}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(url),1000)
  }
  const pending = report?.rows.filter(r => r.commission === null).length ?? 0
  const serviceLink = (r: CommissionReport['rows'][number]) => r.regularized ? `/reservaciones/${r.reservationId}/regularizar` : `/reservaciones?open=${r.reservationId}`
  const amount = (v: string | null) => v === null ? 'Por definir' : money(v)
  return <div className="min-h-screen bg-surface-raised text-content"><TopBar title="Comisiones al cobrar" subtitle="Reportes · Ingresos y comisiones" />
    <main className="mx-auto max-w-7xl space-y-5 p-4 sm:p-6">
      <Link className="inline-flex min-h-10 items-center gap-2 text-ops-control text-content-secondary-on-tint hover:underline" to="/reportes"><ArrowLeft className="h-4 w-4" aria-hidden="true" />Volver a reportes</Link>
      <section aria-label="Período del reporte" className="rounded-xl border border-line bg-surface p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-end gap-4">
          <label className="min-w-0 flex-1 text-ops-control sm:max-w-52">Desde<input className={`${control} mt-1.5`} type="date" required value={from} max={to || undefined} onChange={e => setFrom(e.target.value)} /></label>
          <label className="min-w-0 flex-1 text-ops-control sm:max-w-52">Hasta<input className={`${control} mt-1.5`} type="date" required value={to} min={from || undefined} onChange={e => setTo(e.target.value)} /></label>
          <button className={`${secondaryAction} w-full sm:ml-auto sm:w-auto`} disabled={!report || loading || !!error || invalidRange} onClick={download}><Download className="h-4 w-4" aria-hidden="true" />Exportar CSV</button>
        </div>
        <p className="mt-3 text-ops-caption text-content-secondary">Fechas de cobro en horario de Ciudad Juárez · Importes en MXN</p>
      </section>
      {invalidRange && <Notice danger>Seleccione un período válido. La fecha inicial debe ser anterior o igual a la final.</Notice>}
      {error && <Notice danger><p>No se pudo cargar el reporte: {error}</p><button className={`${secondaryAction} mt-3`} onClick={() => setRetry(v => v + 1)}><RefreshCw className="h-4 w-4" aria-hidden="true" />Reintentar</button></Notice>}
      {loading && <LoadingCards />}
      {report && <>
        <div className="grid gap-3 sm:grid-cols-3"><Metric label="Comisión reconocida" value={money(report.total)} emphasized /><Metric label="Servicios en consulta" value={String(report.rows.length)} /><Metric label="Pendientes de regla" value={String(pending)} /></div>
        <div className="flex items-start gap-3 rounded-xl border border-line bg-surface p-4"><ReceiptText className="mt-0.5 h-5 w-5 shrink-0 text-content-accent" aria-hidden="true" /><div><p className="text-ops-control">La comisión se reconoce al recibir el cobro</p><p className="mt-1 text-ops-caption text-content-secondary">{report.rule}</p>{pending > 0 && <p className="mt-2 text-ops-caption text-content-secondary">Los registros sin porcentaje histórico confirmado quedan pendientes de regla y no se estiman con el porcentaje actual del chofer.</p>}</div></div>
        <section aria-labelledby="commission-detail" className="overflow-hidden rounded-xl border border-line bg-surface shadow-sm">
          <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line p-4 sm:px-5"><h2 id="commission-detail" className="text-ops-panel">Detalle por servicio</h2><span className="text-ops-caption text-content-secondary">{report.rows.length} registros</span></header>
          {report.rows.length === 0 ? <div className="px-5 py-12 text-center"><Search className="mx-auto mb-3 h-8 w-8 text-content-secondary" aria-hidden="true" /><h3 className="text-ops-control">Sin movimientos en este período</h3><p className="mx-auto mt-2 max-w-md text-ops-body text-content-secondary">No hay cobros ni regularizaciones pendientes en esta consulta. Pruebe con otras fechas.</p></div> : <>
            <div className="hidden overflow-x-auto lg:block"><table className="w-full text-ops-body"><caption className="sr-only">Comisiones de servicios cobrados entre {from} y {to}</caption><thead className="bg-surface-raised text-ops-label text-content-secondary"><tr>{['Servicio', 'Chofer', 'Cobrado', 'Base', '%', 'Comisión', 'Estado'].map((v, i) => <th scope="col" className={`px-4 py-3 ${i >= 2 && i <= 5 ? 'text-right' : 'text-left'}`} key={v}>{v}</th>)}</tr></thead><tbody className="divide-y divide-line">{report.rows.map(r => <tr className="hover:bg-surface-raised" key={r.serviceId}><td className="px-4 py-4"><Link className="text-ops-control underline decoration-line-control underline-offset-4 hover:decoration-content" to={serviceLink(r)}>{r.folio}</Link>{r.regularized && <p className="mt-1 text-ops-caption text-content-secondary">Regularización manual</p>}</td><td className="px-4 py-4">{r.driver}</td>{[r.collected, r.base].map((v, i) => <td key={i} className="whitespace-nowrap px-4 py-4 text-right tabular-nums">{amount(v)}</td>)}<td className="px-4 py-4 text-right tabular-nums">{r.percent === null ? '—' : `${r.percent}%`}</td><td className="whitespace-nowrap px-4 py-4 text-right font-bold tabular-nums">{amount(r.commission)}</td><td className="px-4 py-4"><span className={`inline-flex rounded-md px-2 py-1 text-ops-caption ${r.commission === null ? 'bg-status-warning-bg text-status-warning' : 'bg-status-success-bg text-status-success'}`}>{r.state}</span></td></tr>)}</tbody></table></div>
            <ul className="divide-y divide-line lg:hidden">{report.rows.map(r => <li key={r.serviceId} className="space-y-4 p-4"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><Link className="inline-flex min-h-9 items-center gap-2 break-words text-ops-control underline underline-offset-4" to={serviceLink(r)}>{r.folio}<ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" /></Link><p className="break-words text-ops-body text-content-secondary">{r.driver}</p>{r.regularized && <p className="mt-1 text-ops-caption text-content-secondary">Regularización manual</p>}</div></div><dl className="grid grid-cols-2 gap-3">{[['Cobrado', money(r.collected)], ['Base sin IVA / propina', amount(r.base)], ['Porcentaje', r.percent === null ? 'Por definir' : `${r.percent}%`], ['Comisión', amount(r.commission)]].map(([label, value]) => <div key={label}><dt className="text-ops-caption text-content-secondary">{label}</dt><dd className="mt-1 break-words text-ops-control tabular-nums">{value}</dd></div>)}</dl><span className={`inline-flex rounded-md px-2 py-1 text-ops-caption ${r.commission === null ? 'bg-status-warning-bg text-status-warning' : 'bg-status-success-bg text-status-success'}`}>{r.state}</span></li>)}</ul>
          </>}
        </section>
      </>}
    </main>
  </div>
}
