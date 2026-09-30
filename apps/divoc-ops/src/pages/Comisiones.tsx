import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { businessDateKey, businessDayRange, type CommissionReport } from '@divoc/shared-types'
import { api } from '@/lib/api'
import TopBar from '@/components/layout/TopBar'

export default function Comisiones() {
  const [from,setFrom] = useState(`${businessDateKey().slice(0,7)}-01`), [to,setTo] = useState(businessDateKey())
  const [report,setReport] = useState<CommissionReport | null>(null), [error,setError] = useState('')
  useEffect(() => { let active = true; setError(''); api.regularization.commissions(businessDayRange(from).from.toISOString(),businessDayRange(to).to.toISOString())
    .then(r => { if (active) setReport(r) }).catch(e => { if (active) setError(e.message) }); return () => { active = false } },[from,to])
  const money = (v: string | null) => v === null ? 'Pendiente de regla' : Number(v).toLocaleString('es-MX',{ style:'currency',currency:'MXN' })
  function download() {
    if (!report) return
    const rows = [['Folio','Chofer','Regularizado','Cobrado en período','Base sin IVA/propina','Porcentaje','Comisión reconocida','Estado'],
      ...report.rows.map(r => [r.folio,r.driver,r.regularized ? 'Sí' : 'No',r.collected,r.base ?? '',r.percent ?? '',r.commission ?? '',r.state])]
    const csv = rows.map(row => row.map(v => `"${String(v).replace(/^[=+\-@]/,"'$&").replace(/"/g,'""')}"`).join(',')).join('\r\n')
    const url = URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'})); const a = document.createElement('a'); a.href=url; a.download=`comisiones-${from}-${to}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(url),1000)
  }
  return <div><TopBar title="Comisiones al cobrar" /><main className="space-y-5 p-4 sm:p-6"><Link className="underline" to="/reportes">Volver a reportes</Link>
    <div className="flex flex-wrap gap-4"><label>Desde <input type="date" value={from} onChange={e => setFrom(e.target.value)} /></label><label>Hasta <input type="date" value={to} onChange={e => setTo(e.target.value)} /></label><button className="rounded-xl border px-4 py-2" onClick={download}>Exportar CSV</button></div>
    {error && <p role="alert">{error}</p>}{report && <><p>{report.rule}</p><p className="text-xl font-semibold">Comisión reconocida: {money(report.total)}</p>
      <p>Los registros sin porcentaje histórico confirmado se muestran pendientes de regla. Su importe no se estima con el porcentaje actual del chofer.</p>
      <div className="overflow-x-auto rounded-xl border bg-white"><table className="w-full text-sm"><thead><tr>{['Servicio','Chofer','Cobrado','Base','%','Comisión','Estado'].map(v => <th className="p-3 text-left" key={v}>{v}</th>)}</tr></thead><tbody>{report.rows.map(r => <tr className="border-t" key={r.serviceId}><td className="p-3"><Link className="underline" to={r.regularized ? `/reservaciones/${r.reservationId}/regularizar` : `/reservaciones?open=${r.reservationId}`}>{r.folio}</Link>{r.regularized && <p>Regularización manual</p>}</td><td>{r.driver}</td><td>{money(r.collected)}</td><td>{money(r.base)}</td><td>{r.percent ?? '—'}</td><td>{money(r.commission)}</td><td>{r.state}</td></tr>)}</tbody></table>{report.rows.length === 0 && <p className="p-5">Sin cobros ni regularizaciones pendientes en esta consulta.</p>}</div></>}
  </main></div>
}
