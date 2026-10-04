import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { formatBusinessDateTime } from '@divoc/shared-types'
import { api } from '@/lib/api'
import { fmt } from '@/lib/format'

const button = 'rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold disabled:opacity-40'

export default function AccountCosts({ id }: { id: string }) {
  const [page, setPage] = useState(1)
  const query = useQuery({ queryKey: ['invoice-account-costs', id, page], queryFn: () => api.reservations.invoiceAccountCosts(id, page), retry: false, staleTime: 0 })
  const result = !query.isFetching && !query.error ? query.data : undefined
  useEffect(() => {
    if (result && page > Math.max(1, Math.ceil(result.total / result.limit))) setPage(Math.max(1, Math.ceil(result.total / result.limit)))
  }, [result, page])
  return <section aria-label="Costos vinculados a la cuenta" className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-semibold">Costos vinculados</h2><button className={button} disabled={query.isFetching} onClick={() => void query.refetch()}>Actualizar costos</button></div>
    <p className="text-sm text-slate-600">Consulta las cargas de combustible vinculadas expresamente a los tramos de esta cuenta. El importe registrado corresponde a la compra; no mide cuánto combustible consumió el servicio.</p>
    <div className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900"><p className="font-semibold">Cobertura parcial de costos</p><p className="mt-1">Gastos de unidad, mantenimiento, nómina y movimientos generales no tienen una asignación comprobada a esta cuenta. Propinas entregadas y comisiones quedan fuera de este subtotal. No se calcula margen ni se modifica el saldo del cliente.</p></div>
    {query.isFetching && <p role="status">Consultando costos…</p>}
    {query.error && <div role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700"><p>No se pudieron consultar los costos. Los importes anteriores se ocultan hasta actualizar.</p><button className={button + ' mt-2'} onClick={() => void query.refetch()}>Reintentar costos</button></div>}
    {result && <>
      <dl className="grid gap-3 rounded-xl border border-slate-200 p-4 sm:grid-cols-2"><div><dt className="text-sm text-slate-500">Compras vinculadas sólo a esta cuenta · todas las páginas</dt><dd className="mt-1 text-xl font-semibold" data-testid="account-fuel-total">{result.summary.exclusiveRecords ? fmt.currencyDecimal(result.summary.amount) + ' MXN' : 'Sin importe atribuible'}</dd></div><div><dt className="text-sm text-slate-500">Tramos con cargas vinculadas</dt><dd className="mt-1 text-xl font-semibold">{result.summary.linkedSegments} de {result.summary.totalSegments}</dd></div></dl>
      <p className="text-sm text-slate-600">{result.summary.sharedRecords} cargas con otros tramos o cuentas, sin repartir · {result.summary.reviewRecords} registros pendientes de revisión. Los registros pendientes conservan su importe capturado; el subtotal no confirma su validación.</p>
      <p className="text-xs text-slate-500">La cobertura indica dónde hay registros, no que el costo esté completo. Un tramo sin registros no equivale a costo cero. No se asignan gastos por compartir vehículo, chofer o fecha.</p>
      {!result.total && <p className="rounded-xl bg-slate-50 p-5 text-sm">Todavía no hay cargas de combustible vinculadas a esta cuenta.</p>}
      <ul className="space-y-3">{result.data.map(row => <li key={row.id} className="rounded-xl border border-slate-200 p-4 text-sm"><div className="flex flex-wrap justify-between gap-2"><p className="font-semibold">{row.segments.map(s => s.folio).join(' · ')}</p><p className="font-semibold tabular-nums">{fmt.currencyDecimal(row.amount)} MXN</p></div><p className="mt-1">Unidad: {row.vehiclePlate} · {row.liters} litros</p><p className="mt-1 text-slate-500">Carga: {formatBusinessDateTime(row.filledAt, 'es-MX', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</p>{row.shared && <p className="mt-2 font-semibold text-amber-800">Compra compartida: importe completo como referencia, fuera del subtotal y sin reparto.</p>}{row.needsReview && <p className="mt-2 text-amber-800">Registro pendiente de revisión.</p>}{row.segments.some(s => ['cancelled', 'no_show', 'merged'].includes(s.status)) && <p className="mt-2 text-amber-800">Incluye un tramo cancelado, sin presentación o fusionado; la carga registrada se conserva.</p>}</li>)}</ul>
      <div className="flex items-center justify-between gap-2"><button className={button} disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Anterior</button><span className="text-sm">Página {page} de {Math.max(1, Math.ceil(result.total / result.limit))}</span><button className={button} disabled={page * result.limit >= result.total} onClick={() => setPage(p => p + 1)}>Siguiente</button></div>
    </>}
  </section>
}
