import { Link } from 'react-router-dom'
import { useEffect, useState, useCallback, useRef } from 'react'
import { DollarSign, Car, Users, CalendarCheck, TrendingUp, AlertTriangle, Wifi, WifiOff } from 'lucide-react'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend,
} from 'recharts'
import TopBar from '@/components/layout/TopBar'
import BusinessCalendar from '@/components/dashboard/BusinessCalendar'
import KPICard from '@/components/ui/KPICard'
import StatusBadge from '@/components/ui/StatusBadge'
import Spinner from '@/components/ui/Spinner'
import ErrorState from '@/components/ui/ErrorState'
import { api } from '@/lib/api'
import { fmt } from '@/lib/format'
import type { KPIData } from '@/types'
import { useOpsConnectionState, useOpsSocket } from '@/contexts/RealtimeContext'
import { useRealtimeRefresh } from '@divoc/realtime-client'
import type { DashboardCalendarEvent, DashboardCalendarEventKind } from '@divoc/shared-types'

const PIE_COLORS = ['#9A6700', '#1565C0', '#6366F1', '#047857']

const EMPTY_CALENDAR_COUNTS: Record<DashboardCalendarEventKind, number> = {
  reservation: 0,
  invoice_due: 0,
  cxc_collection: 0,
  patrimonial: 0,
}

function SectionHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="w-[3px] h-5 bg-divoc-gold rounded-full shrink-0" />
      <div>
        <h3 className="text-ops-section text-divoc-navy">{title}</h3>
        {subtitle && <p className="text-ops-caption text-content-secondary mt-1">{subtitle}</p>}
      </div>
    </div>
  )
}

function AlertRow({ color, icon, children, href }: { color: 'amber' | 'red' | 'blue'; icon: React.ReactNode; children: React.ReactNode; href: string }) {
  const styles = {
    amber: { border: 'border-amber-500', bg: 'bg-amber-50', text: 'text-amber-700' },
    red:   { border: 'border-red-500',   bg: 'bg-red-50',   text: 'text-red-700'   },
    blue:  { border: 'border-blue-500',  bg: 'bg-blue-50',  text: 'text-blue-700'  },
  }[color]
  return (
    <Link to={href} className={`flex items-center gap-3 border-l-4 ${styles.border} ${styles.bg} px-4 py-4 rounded-r-lg transition hover:underline`}>
      <span className={`shrink-0 ${styles.text}`}>{icon}</span>
      <span className={`text-sm font-medium ${styles.text}`}>{children}</span>
    </Link>
  )
}

export default function Dashboard() {
  const connectionState = useOpsConnectionState()
  const socket = useOpsSocket()
  const [kpis, setKpis]       = useState<KPIData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError]     = useState('')
  const [live, setLive]       = useState(false)
  const [calendarEvents, setCalendarEvents] = useState<DashboardCalendarEvent[]>([])
  const [calendarCounts, setCalendarCounts] = useState(EMPTY_CALENDAR_COUNTS)
  const [calendarLoading, setCalendarLoading] = useState(false)
  const [calendarError, setCalendarError] = useState('')
  const refreshing            = useRef(false)
  const calendarRequestId     = useRef(0)
  const calendarRange         = useRef<{ from: string; to: string } | null>(null)

  const loadKpis = useCallback(() => {
    if (refreshing.current) return
    refreshing.current = true
    setError('')
    api.dashboard.kpis()
      .then(setKpis)
      .catch(e => setError(e.message))
      .finally(() => { setLoading(false); refreshing.current = false })
  }, [])

  const loadCalendar = useCallback((from: string, to: string) => {
    calendarRange.current = { from, to }
    const requestId = ++calendarRequestId.current
    setCalendarLoading(true)
    setCalendarError('')
    api.dashboard.calendar(from, to)
      .then(result => {
        if (requestId !== calendarRequestId.current) return
        setCalendarEvents(result.events)
        setCalendarCounts(result.counts)
      })
      .catch((e: Error) => {
        if (requestId === calendarRequestId.current) setCalendarError(e.message)
      })
      .finally(() => {
        if (requestId === calendarRequestId.current) setCalendarLoading(false)
      })
  }, [])

  const refreshCalendar = useCallback(() => {
    const range = calendarRange.current
    if (range) loadCalendar(range.from, range.to)
  }, [loadCalendar])

  useEffect(() => { loadKpis() }, [loadKpis])
  useRealtimeRefresh(['dashboard', 'reservations', 'payments', 'invoices'], loadKpis, { connectionState })
  useRealtimeRefresh(['dashboard', 'reservations', 'payments', 'invoices', 'patrimonial'], refreshCalendar, { connectionState })

  useEffect(() => {
    if (!socket) return
    setLive(socket.connected)
    socket.on('connect',          () => setLive(true))
    socket.on('disconnect',       () => setLive(false))
    return () => {
      socket.off('connect')
      socket.off('disconnect')
    }
  }, [loadKpis, socket])

  if (loading) return (
    <>
      <TopBar title="Dashboard" subtitle="Tu operación, de un vistazo" />
      <Spinner className="mt-24" />
    </>
  )

  if (error || !kpis) return (
    <>
      <TopBar title="Dashboard" subtitle="Tu operación, de un vistazo" />
      <div className="p-8">
        <ErrorState
          message={error || 'El servidor no devolvió información del panel.'}
          onRetry={() => { setLoading(true); loadKpis() }}
        />
      </div>
    </>
  )

  const revenueData = [
    { name: 'Hoy',    value: parseFloat(kpis.revenue.today) },
    { name: 'Semana', value: parseFloat(kpis.revenue.thisWeek) },
    { name: 'Mes',    value: parseFloat(kpis.revenue.thisMonth) },
  ]

  const statusData = [
    { name: 'Pendiente',  value: kpis.reservations.pending },
    { name: 'Confirmada', value: kpis.reservations.confirmed },
    { name: 'Asignada',   value: kpis.reservations.assigned },
    { name: 'En curso',   value: kpis.reservations.inProgress },
  ].filter(d => d.value > 0)

  const totalActive = kpis.reservations.pending + kpis.reservations.confirmed
    + kpis.reservations.assigned + kpis.reservations.inProgress

  return (
    <>
      <TopBar title="Dashboard" subtitle="Tu operación, de un vistazo">
        <div className={`flex items-center gap-1.5 text-xs font-medium px-3 py-1 rounded-full border ${live ? 'border-emerald-400/40 bg-emerald-50 text-emerald-800' : 'border-slate-200 bg-white text-content-secondary'}`}>
          {live ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
          {live ? 'En vivo' : 'Sin conexión'}
        </div>
      </TopBar>

      <div className="ops-page space-y-6 pb-16">



        {/* ── KPI Strip ── */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {([
            { icon: <DollarSign className="w-4 h-4" />,   label: 'Ingresos del mes',     value: fmt.currency(kpis.revenue.thisMonth),           sublabel: `Hoy: ${fmt.currency(kpis.revenue.today)}`,                                                  accentColor: 'bg-ops-blue'     },
            { icon: <Car         className="w-4 h-4" />,   label: 'Flotilla activa',       value: `${kpis.fleet.inService} / ${kpis.fleet.total}`, sublabel: `${kpis.fleet.available} disponibles · ${kpis.fleet.maintenance} en mantenimiento`,                         accentColor: 'bg-divoc-electric' },
            { icon: <Users       className="w-4 h-4" />,   label: 'Choferes disponibles',  value: kpis.drivers.available,                         sublabel: `${kpis.drivers.busy} en servicio · ${kpis.drivers.offDuty} fuera`,                         accentColor: 'bg-emerald-500'    },
            { icon: <CalendarCheck className="w-4 h-4" />, label: 'Reservaciones hoy',     value: kpis.reservations.scheduledToday,               sublabel: `${kpis.reservations.completedToday} completadas · ${kpis.reservations.cancelledToday} canceladas`, accentColor: 'bg-ops-blue'   },
          ] as const).map(card => (
            <div key={card.label} className="ops-card min-w-0 overflow-hidden">
              <KPICard {...card} />
            </div>
          ))}
        </div>

        {/* ── Upcoming + Alerts ── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">

          {/* Upcoming services */}
          <div className="lg:col-span-2 ops-card min-w-0 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-5 sm:px-6">
              <SectionHeader title="Próximas reservaciones" />
              <Link to="/reservaciones" className="text-ops-caption font-semibold text-ops-blue hover:underline">Ver reservaciones →</Link>
            </div>

            {kpis.reservations.upcoming.length === 0 ? (
              <div className="px-6 py-12 text-center text-slate-500 text-sm">
                No hay reservaciones próximas confirmadas
              </div>
            ) : (
              <>
              <div className="divide-y divide-slate-200 md:hidden">
                {kpis.reservations.upcoming.map(r => (
                  <Link key={r.id} to={`/reservaciones?open=${encodeURIComponent(r.id)}`} className="block space-y-3 p-5 hover:bg-slate-50">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-base font-semibold text-divoc-navy">{r.passengerName}</span>
                      <StatusBadge status={r.status} />
                    </div>
                    <p className="text-ops-caption text-slate-600">{r.pickup} → {r.dropoff}</p>
                    <p className="text-ops-caption font-medium text-divoc-navy">{fmt.time(r.scheduledAt)} · {fmt.date(r.scheduledAt)}</p>
                    <p className="text-ops-caption text-content-secondary">{r.driver?.name ?? 'Sin chofer'}</p>
                  </Link>
                ))}
              </div>
              <div className="hidden overflow-x-auto md:block"><table className="w-full text-ops-caption">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-100">
                    <th className="px-5 py-2.5 text-left text-ops-caption text-divoc-navy w-8">#</th>
                    <th className="px-3 py-2.5 text-left text-xs font-bold text-content-secondary">Pasajero</th>
                    <th className="px-3 py-2.5 text-left text-xs font-bold text-content-secondary hidden md:table-cell">Ruta</th>
                    <th className="px-3 py-2.5 text-right text-xs font-bold text-content-secondary">Hora</th>
                    <th className="px-5 py-2.5 text-right text-xs font-bold text-content-secondary">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {kpis.reservations.upcoming.map((r, i) => (
                    <tr key={r.id} className={`border-b border-slate-50 hover:bg-slate-50 transition ${i % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}`}>
                      <td className="px-5 py-3">
                        <span className="w-5 h-5 rounded-full bg-divoc-gold/20 text-divoc-navy text-xs font-bold flex items-center justify-center">
                          {i + 1}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <Link to={`/reservaciones?open=${encodeURIComponent(r.id)}`} className="font-semibold text-divoc-navy text-sm hover:underline">{r.passengerName}</Link>
                        <p className="text-xs text-content-secondary font-mono">{r.driver?.name ?? 'Sin chofer'}</p>
                      </td>
                      <td className="px-3 py-3 hidden md:table-cell max-w-xs">
                        <p className="text-xs text-slate-600 whitespace-normal break-words">{r.pickup}</p>
                        <p className="text-xs text-slate-600 whitespace-normal break-words">→ {r.dropoff}</p>
                      </td>
                      <td className="px-3 py-3 text-right">
                        <p className="text-sm font-bold text-divoc-navy tabular-nums">{fmt.time(r.scheduledAt)}</p>
                        <p className="text-xs text-content-secondary">{fmt.date(r.scheduledAt)}</p>
                      </td>
                      <td className="px-5 py-3 text-right">
                        <StatusBadge status={r.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
              </>
            )}
          </div>

          {/* Alerts */}
          <div className="ops-card min-w-0 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100">
              <SectionHeader title="Requiere atención" />
            </div>
            <div className="p-5 space-y-3">
              {kpis.reservations.pending > 0 && (
                <AlertRow href="/reservaciones" color="amber" icon={<AlertTriangle className="w-4 h-4" />}>
                  {kpis.reservations.pending} reservación{kpis.reservations.pending > 1 ? 'es' : ''} sin confirmar
                </AlertRow>
              )}
              {kpis.fleet.maintenance > 0 && (
                <AlertRow href="/flotilla" color="red" icon={<Car className="w-4 h-4" />}>
                  {kpis.fleet.maintenance} unidad{kpis.fleet.maintenance > 1 ? 'es' : ''} en mantenimiento
                </AlertRow>
              )}
              {kpis.drivers.offDuty > 0 && (
                <AlertRow href="/choferes" color="blue" icon={<Users className="w-4 h-4" />}>
                  {kpis.drivers.offDuty} chofer{kpis.drivers.offDuty > 1 ? 'es' : ''} fuera de turno
                </AlertRow>
              )}
              {kpis.reservations.pending === 0 && kpis.fleet.maintenance === 0 && kpis.drivers.offDuty === 0 && (
                <p className="text-xs text-content-secondary text-center py-6">Sin alertas activas</p>
              )}
            </div>
          </div>
        </div>


        <BusinessCalendar
          events={calendarEvents}
          counts={calendarCounts}
          loading={calendarLoading}
          error={calendarError}
          onRangeChange={loadCalendar}
          onRetry={refreshCalendar}
        />

        {/* ── Charts ── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">

          {/* Revenue */}
          <div className="lg:col-span-2 ops-card min-w-0 p-5 sm:p-6">
            <div className="flex items-center justify-between mb-5">
              <SectionHeader title="Ingresos" subtitle="Hoy · Esta semana · Este mes" />
              <TrendingUp className="w-4 h-4 text-ops-blue shrink-0" />
            </div>
            <ResponsiveContainer width="100%" height={240} minWidth={0}>
              <BarChart data={revenueData} barSize={44}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="name" tick={{ fontSize: 14, fill: '#475569' }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fontSize: 14, fill: '#475569' }}
                  axisLine={false} tickLine={false}
                  tickFormatter={v => `$${((v as number) / 1000).toFixed(0)}k`}
                />
                <Tooltip
                  formatter={(v) => [fmt.currency(v as number), 'Ingresos']}
                  contentStyle={{ borderRadius: 10, border: '1px solid #e2e8f0', background: '#fff', color: '#0F172A', fontSize: 14 }}
                  cursor={{ fill: 'rgba(201,169,97,0.06)' }}
                />
                <Bar dataKey="value" fill="#004D78" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Status donut */}
          <div className="ops-card min-w-0 p-5 sm:p-6">
            <div className="mb-5"><SectionHeader title="Estado actual" subtitle={`${totalActive} reservaciones activas`} /></div>
            {statusData.length > 0 ? (
              <ResponsiveContainer width="100%" height={240} minWidth={0}>
                <PieChart>
                  <Pie data={statusData} cx="50%" cy="50%" innerRadius={52} outerRadius={78} dataKey="value" paddingAngle={3}>
                    {statusData.map((_, i) => (
                      <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Legend iconType="circle" iconSize={7} formatter={v => <span style={{ color: '#475569', fontSize: 14 }}>{v}</span>} />
                  <Tooltip
                    contentStyle={{ borderRadius: 10, border: '1px solid #e2e8f0', background: '#fff', color: '#0F172A', fontSize: 14 }}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex flex-col items-center justify-center h-48 text-slate-500">
                <CalendarCheck className="w-10 h-10 mb-2" />
                <p className="text-sm">Sin reservaciones activas</p>
              </div>
            )}
          </div>
        </div>


      </div>
    </>
  )
}
