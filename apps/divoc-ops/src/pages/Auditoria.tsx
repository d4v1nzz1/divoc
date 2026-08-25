import { useCallback, useEffect, useState, useId } from 'react'
import { ShieldCheck } from 'lucide-react'
import TopBar from '@/components/layout/TopBar'
import Modal from '@/components/ui/Modal'
import SkeletonRow from '@/components/ui/SkeletonRow'
import EmptyState from '@/components/ui/EmptyState'
import { api } from '@/lib/api'
import { fmt } from '@/lib/format'
import { AUDIT_ACTIONS, businessDayRange } from '@divoc/shared-types'
import type { AuditLog, Paginated } from '@/types'
import ExportButtons from '@/components/ui/ExportButtons'
import Pagination from '@/components/ui/Pagination'
import { useRealtimeRefresh } from '@divoc/realtime-client'
import { useOpsConnectionState } from '@/contexts/RealtimeContext'

const ACTION_LABELS: Record<string, string> = {
  LOGIN: 'Inicio de sesión',
  LOGIN_FAILED: 'Intento fallido',
  LOGOUT: 'Cierre de sesión',
  CREATE: 'Creación',
  UPDATE: 'Modificación',
  DELETE: 'Eliminación',
  ACCESS: 'Acceso',
  EXPORT: 'Exportación',
}

const ACTION_BADGE: Record<string, string> = {
  LOGIN: 'bg-emerald-50 text-emerald-600',
  LOGIN_FAILED: 'bg-red-50 text-red-600',
  LOGOUT: 'bg-status-neutral-bg text-status-neutral',
  CREATE: 'bg-emerald-50 text-emerald-600',
  UPDATE: 'bg-amber-50 text-amber-600',
  DELETE: 'bg-red-50 text-red-600',
  ACCESS: 'bg-status-neutral-bg text-status-neutral',
  EXPORT: 'bg-sky-50 text-sky-600',
}

function toIso(date: string, endOfDay = false): string {
  const range = businessDayRange(date)
  return (endOfDay ? range.to : range.from).toISOString()
}

export default function Auditoria() {
  const connectionState = useOpsConnectionState()
  const fieldId = useId()
  const [result, setResult] = useState<Paginated<AuditLog> | null>(null)
  const [action, setAction] = useState('')
  const [resource, setResource] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState<AuditLog | null>(null)

  const load = useCallback(() => {
    setLoading(true); setError('')
    const params: Record<string, string | number> = { page, limit: 20 }
    if (action) params.action = action
    if (resource) params.resource = resource
    if (from) params.from = toIso(from)
    if (to) params.to = toIso(to, true)
    api.auditLogs.list(params)
      .then(setResult)
      .catch(e => setError(e.message))
      .finally(() => setLoading(false))
  }, [action, resource, from, to, page])

  useEffect(() => { load() }, [load])
  useRealtimeRefresh(['audit'], load, { connectionState })

  const input = 'rounded-xl border border-line-control bg-white px-4 py-2 text-sm text-divoc-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2'

  return (
    <>
      <TopBar title="Auditoría" subtitle="Bitácora de accesos y cambios en el sistema">
        <ExportButtons reportKey="audit_logs" params={{
          ...(action ? { status: action } : {}),
          ...(from ? { from: toIso(from) } : {}),
          ...(to ? { to: toIso(to, true) } : {}),
        }} compact />
      </TopBar>
      <div className="p-8">
        <div className="mb-6 flex flex-wrap items-end gap-3">
          <div>
            <label className="mb-1 block text-xs text-slate-500" htmlFor={`${fieldId}-accion`}>Acción</label>
            <select id={`${fieldId}-accion`} className={input} value={action} onChange={e => { setAction(e.target.value); setPage(1) }}>
              <option value="">Todas</option>
              {AUDIT_ACTIONS.map(a => <option key={a} value={a}>{ACTION_LABELS[a] ?? a}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-500" htmlFor={`${fieldId}-recurso`}>Recurso</label>
            <input id={`${fieldId}-recurso`} className={input} placeholder="ej. reservation, vehicle"
              value={resource} onChange={e => { setResource(e.target.value); setPage(1) }} />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-500" htmlFor={`${fieldId}-desde`}>Desde</label>
            <input id={`${fieldId}-desde`} type="date" className={input} value={from} onChange={e => { setFrom(e.target.value); setPage(1) }} />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-500" htmlFor={`${fieldId}-hasta`}>Hasta</label>
            <input id={`${fieldId}-hasta`} type="date" className={input} value={to} onChange={e => { setTo(e.target.value); setPage(1) }} />
          </div>
          {result && <span className="ml-auto text-xs text-content-secondary">{result.meta.total} registros</span>}
        </div>

        <div className="overflow-hidden rounded-2xl bg-white shadow-lux">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100">
                  {['Fecha', 'Usuario', 'Acción', 'Recurso', 'IP'].map(h => (
                    <th key={h} className="whitespace-nowrap px-5 py-3.5 text-left text-xs font-semibold uppercase tracking-wide text-content-secondary">{h}</th>
                  ))}
                </tr>
              </thead>
              {loading
                ? <SkeletonRow cols={5} />
                : error
                ? <tbody><tr><td colSpan={5} className="p-8 text-center text-sm text-red-500">{error}</td></tr></tbody>
                : !result?.data.length
                ? <EmptyState title="Sin registros" subtitle="No hay actividad para los filtros seleccionados." />
                : <tbody className="divide-y divide-slate-50">
                    {result.data.map(log => (
                      <tr key={log.id} onClick={() => setSelected(log)} className="cursor-pointer transition hover:bg-slate-50">
                        <td className="whitespace-nowrap px-5 py-4 text-xs text-slate-500">{fmt.datetime(log.timestamp)}</td>
                        <td className="px-5 py-4">
                          <p className="font-medium text-divoc-ink">{log.user?.name ?? log.userEmail ?? 'Sistema'}</p>
                          {log.user?.role && <p className="text-xs capitalize text-content-secondary">{log.user.role}</p>}
                        </td>
                        <td className="px-5 py-4">
                          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${ACTION_BADGE[log.action] ?? 'bg-status-neutral-bg text-status-neutral'}`}>
                            {ACTION_LABELS[log.action] ?? log.action}
                          </span>
                        </td>
                        <td className="px-5 py-4 text-xs text-slate-500">
                          {log.resource}{log.resourceId && <span className="ml-1 font-mono text-content-secondary">#{log.resourceId.slice(0, 8)}</span>}
                        </td>
                        <td className="px-5 py-4 font-mono text-xs text-content-secondary">{log.ip ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
              }
            </table>
          </div>
        </div>

        {result && (
          <Pagination page={page} totalPages={result.meta.totalPages} onChange={setPage} />
        )}

        {!result?.data.length && !loading && !error && (
          <div className="mt-6 flex items-center justify-center gap-2 text-xs text-slate-500">
            <ShieldCheck className="h-4 w-4" /> Los registros de auditoría son de solo lectura.
          </div>
        )}
      </div>

      {selected && (
        <Modal title="Detalle del evento" onClose={() => setSelected(null)}>
          <div className="space-y-3 text-sm">
            <div className="flex justify-between"><span className="text-content-secondary">Fecha</span><span className="text-divoc-ink">{fmt.datetime(selected.timestamp)}</span></div>
            <div className="flex justify-between"><span className="text-content-secondary">Usuario</span><span className="text-divoc-ink">{selected.user?.name ?? selected.userEmail ?? 'Sistema'}</span></div>
            <div className="flex justify-between"><span className="text-content-secondary">Acción</span><span className="text-divoc-ink">{ACTION_LABELS[selected.action] ?? selected.action}</span></div>
            <div className="flex justify-between"><span className="text-content-secondary">Recurso</span><span className="text-divoc-ink">{selected.resource}</span></div>
            {selected.resourceId && (
              <div className="flex justify-between"><span className="text-content-secondary">ID de recurso</span><span className="font-mono text-xs text-divoc-ink">{selected.resourceId}</span></div>
            )}
            <div className="flex justify-between"><span className="text-content-secondary">IP</span><span className="font-mono text-xs text-divoc-ink">{selected.ip ?? '—'}</span></div>
            {selected.userAgent && (
              <div className="flex justify-between gap-4"><span className="shrink-0 text-content-secondary">Navegador</span><span className="truncate text-right text-xs text-divoc-ink">{selected.userAgent}</span></div>
            )}
            {selected.payload != null && (
              <div>
                <p className="mb-1 text-content-secondary">Detalle</p>
                <pre className="max-h-64 overflow-auto rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
                  {JSON.stringify(selected.payload, null, 2)}
                </pre>
              </div>
            )}
          </div>
        </Modal>
      )}
    </>
  )
}
