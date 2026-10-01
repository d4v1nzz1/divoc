import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useLocation, useNavigate } from 'react-router-dom'
import { Bot, RefreshCw } from 'lucide-react'
import { businessDateKey, canAccessOpsModule } from '@divoc/shared-types'
import { invalidateServerTopics } from '@divoc/realtime-client'
import { useAssistance, type AssistanceItem } from '@divoc/ui'
import { useAuth } from '@/contexts/AuthContext'
import { useNotifications } from '@/contexts/NotificationsContext'
import { api } from '@/lib/api'
import { operationalTasks } from '@/lib/assistance'
import Modal from '@/components/ui/Modal'

const priority = { blocking: 0, urgent: 1, warning: 2, info: 3 }
const labels = { blocking: 'Por completar', urgent: 'Urgente', warning: 'Pendiente', info: 'Siguiente paso' }

export default function OperationalAssistant() {
  const { user } = useAuth()
  const { setDrawerOpen } = useNotifications()
  const local = useAssistance()?.items ?? []
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<'screen' | 'work'>('screen')
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const enabled = canAccessOpsModule(user, '/')
  const options = { enabled, staleTime: 20_000, refetchInterval: 60_000, retry: 1 }
  const today = useQuery({ ...options, queryKey: ['dashboard', 'assistant', user?.id, businessDateKey()], queryFn: () => api.dashboardToday.get() })
  const notifications = useQuery({ ...options, queryKey: ['notifications', 'assistant', user?.id], queryFn: () => api.notifications.list({ limit: 100 }) })
  const quotations = useQuery({ ...options, queryKey: ['quotes', 'assistant', user?.id], queryFn: () => api.quotations.list({ limit: 50 }) })
  const drivers = useQuery({ ...options, queryKey: ['drivers', 'assistant', user?.id], queryFn: () => api.drivers.pending({ limit: 50 }) })
  if (!user || !enabled) return null
  const work: AssistanceItem[] = operationalTasks(user, today.data, notifications.data?.data, quotations.data?.data).map(task => ({
    ...task, action: () => task.inbox ? setDrawerOpen(true) : navigate(task.path),
  }))
  if ((drivers.data?.meta.total ?? 0) > 0) work.push({
    id: 'driver-files', title: 'Expedientes de choferes', detail: `${drivers.data!.meta.total} cuenta(s) pendientes de completar su expediente.`,
    severity: 'warning', actionLabel: 'Completar expedientes', action: () => navigate('/choferes'),
  })
  const queries = [today, notifications, quotations, drivers]
  const loading = queries.some(query => query.isLoading)
  const failed = queries.some(query => query.isError)
  const count = local.filter(item => item.severity !== 'info').length + work.filter(item => item.severity !== 'info').length
  const items = [...(tab === 'screen' ? local : work)].sort((a, b) => priority[a.severity] - priority[b.severity])
  async function refresh() {
    await invalidateServerTopics(['dashboard', 'notifications', 'quotes', 'drivers'])
    await Promise.all(queries.map(query => query.refetch()))
  }
  function act(item: AssistanceItem) {
    setOpen(false)
    // Let the dialog restore focus before moving to the field or opening another modal.
    requestAnimationFrame(() => item.action())
  }
  return <>
    <button type="button" onClick={() => { setTab(local.length ? 'screen' : 'work'); setOpen(true) }}
      aria-label={`Abrir Asistente DIVOC${count ? `, ${count} pendientes detectados` : ''}`} aria-haspopup="dialog"
      className="fixed bottom-14 right-4 z-30 flex items-center gap-2 rounded-full bg-divoc-navy px-4 py-3 text-sm font-semibold text-white shadow-lg">
      <Bot className="h-5 w-5" /> Asistente {count > 0 && <span className="rounded-full bg-divoc-gold px-2 py-0.5 text-xs text-divoc-navy">{count}</span>}
    </button>
    {open && <Modal title="Asistente DIVOC" size="lg" onClose={() => setOpen(false)}>
      <div className="space-y-4">
        <p className="text-sm text-slate-600">{user.name} · {user.role === 'admin' ? 'Administración' : user.role === 'ops' ? 'Operaciones' : 'Coordinación'}. Estos son los pasos detectados para continuar su trabajo.</p>
        <div className="flex flex-wrap gap-2" aria-label="Tipo de asistencia">
          <button type="button" aria-pressed={tab === 'screen'} onClick={() => setTab('screen')} className={`rounded-lg border px-3 py-2 text-sm ${tab === 'screen' ? 'bg-divoc-navy text-white' : ''}`}>¿Qué falta aquí? ({local.length})</button>
          <button type="button" aria-pressed={tab === 'work'} onClick={() => setTab('work')} className={`rounded-lg border px-3 py-2 text-sm ${tab === 'work' ? 'bg-divoc-navy text-white' : ''}`}>Mis pendientes ({work.length})</button>
          <button type="button" aria-label="Actualizar pendientes" disabled={queries.some(query => query.isFetching)} onClick={() => { void refresh() }} className="rounded-lg border p-2 disabled:opacity-50"><RefreshCw className="h-4 w-4" /></button>
        </div>
        {tab === 'work' && <>
          <p className="text-xs text-slate-500">Operación de hoy (Ciudad Juárez), hasta 100 notificaciones y las 50 cotizaciones más recientes. Incluye pendientes compartidos del equipo.</p>
          {loading && <p role="status" className="text-sm">Consultando pendientes…</p>}
          {failed && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">No se pudieron actualizar todas las fuentes. La lista puede estar incompleta o mostrar información anterior. Use Actualizar pendientes.</p>}
        </>}
        {!items.length && !(tab === 'work' && (loading || failed)) && <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
          {tab === 'screen' ? pathname.startsWith('/cotizaciones/nueva') || pathname.startsWith('/cotizaciones/editar')
            ? 'No se detectan campos pendientes en el diseño. Guarde para continuar con la cotización.'
            : 'La revisión de campos está disponible en el diseñador de cotizaciones. Consulte Mis pendientes para continuar los procesos del equipo.'
            : 'No hay pendientes detectados en las fuentes consultadas.'}
        </p>}
        <ul className="space-y-3">{items.map(item => <li key={item.id} className="rounded-xl border border-slate-200 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-semibold text-divoc-navy">{item.title}</p><span className={`rounded px-2 py-1 text-xs ${item.severity === 'blocking' || item.severity === 'urgent' ? 'bg-red-50 text-red-700' : 'bg-slate-100 text-slate-600'}`}>{labels[item.severity]}</span></div>
          <p className="mt-2 text-sm text-slate-600">{item.detail}</p>
          <button type="button" onClick={() => act(item)} className="mt-3 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-divoc-navy">{item.actionLabel}</button>
        </li>)}</ul>
      </div>
    </Modal>}
  </>
}
