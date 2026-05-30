import { useEffect, useState, useCallback, useRef } from 'react'
import { io as socketIO } from 'socket.io-client'
import { DollarSign, Car, Users, CalendarCheck, TrendingUp, AlertTriangle, Wifi, WifiOff } from 'lucide-react'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend,
} from 'recharts'
import TopBar from '@/components/layout/TopBar'
import KPICard from '@/components/ui/KPICard'
import StatusBadge from '@/components/ui/StatusBadge'
import Spinner from '@/components/ui/Spinner'
import { api } from '@/lib/api'
import { fmt } from '@/lib/format'
import type { KPIData } from '@/types'

const PIE_COLORS = ['#F59E0B', '#3B82F6', '#6366F1', '#10B981']

export default function Dashboard() {
  const [kpis, setKpis] = useState<KPIData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [live, setLive] = useState(false)
  const refreshing = useRef(false)

  const loadKpis = useCallback(() => {
    if (refreshing.current) return
    refreshing.current = true
    api.dashboard.kpis()
      .then(setKpis)
      .catch(e => setError(e.message))
      .finally(() => { setLoading(false); refreshing.current = false })
  }, [])

  useEffect(() => { loadKpis() }, [loadKpis])

  // Socket.io — subscribe to dashboard:update from /ops namespace
  useEffect(() => {
    const token = localStorage.getItem('divoc_token')
    if (!token) return

    const socket = socketIO('/ops', {
      auth: { token },
      transports: ['websocket', 'polling'],
    })

    socket.on('connect', () => setLive(true))
    socket.on('disconnect', () => setLive(false))
    socket.on('dashboard:update', () => loadKpis())

    return () => { socket.disconnect() }
  }, [loadKpis])

  if (loading) return (
    <>
      <TopBar title="Dashboard" subtitle="Panorama de operaciones" />
      <Spinner className="mt-24" />
    </>
  )

  if (error || !kpis) return (
    <>
      <TopBar title="Dashboard" subtitle="Panorama de operaciones" />
      <div className="p-8 text-red-500 text-sm">{error || 'Sin datos'}</div>
    </>
  )

  const revenueData = [
    { name: 'Hoy',    value: parseFloat(kpis.revenue.today) },
    { name: 'Semana', value: parseFloat(kpis.revenue.thisWeek) },
    { name: 'Mes',    value: parseFloat(kpis.revenue.thisMonth) },
  ]

  const statusData = [
    { name: 'Pendiente', value: kpis.reservations.pending },
    { name: 'Confirmada', value: kpis.reservations.confirmed },
    { name: 'Asignada', value: kpis.reservations.assigned },
    { name: 'En curso', value: kpis.reservations.inProgress },
  ].filter(d => d.value > 0)

  const totalActive = kpis.reservations.pending + kpis.reservations.confirmed
    + kpis.reservations.assigned + kpis.reservations.inProgress

  return (
    <>
      <TopBar title="Dashboard" subtitle="Panorama de operaciones">
        <div className={`flex items-center gap-1.5 text-xs font-medium px-3 py-1 rounded-full ${live ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-400'}`}>
          {live ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
          {live ? 'En vivo' : 'Offline'}
        </div>
      </TopBar>

      <div className="p-8 space-y-8">
        {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
          <KPICard
            icon={<DollarSign className="w-5 h-5" />}
            label="Ingresos del mes"
            value={fmt.currency(kpis.revenue.thisMonth)}
            sublabel={`Hoy: ${fmt.currency(kpis.revenue.today)}`}
            accent="navy"
          />
          <KPICard
            icon={<Car className="w-5 h-5" />}
            label="Flotilla activa"
            value={`${kpis.fleet.inService} / ${kpis.fleet.total}`}
            sublabel={`${kpis.fleet.available} disponibles · ${kpis.fleet.maintenance} mant.`}
            accent="gold"
          />
          <KPICard
            icon={<Users className="w-5 h-5" />}
            label="Choferes disponibles"
            value={kpis.drivers.available}
            sublabel={`${kpis.drivers.busy} en servicio · ${kpis.drivers.offDuty} fuera`}
          />
          <KPICard
            icon={<CalendarCheck className="w-5 h-5" />}
            label="Reservaciones hoy"
            value={kpis.reservations.scheduledToday}
            sublabel={`${kpis.reservations.completedToday} completadas · ${kpis.reservations.cancelledToday} canceladas`}
          />
        </div>

        {/* Charts row */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Revenue bar chart */}
          <div className="lg:col-span-2 bg-white rounded-2xl p-6 shadow-lux">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h3 className="font-display font-semibold text-divoc-ink">Ingresos</h3>
                <p className="text-xs text-slate-400 mt-0.5">Hoy · Esta semana · Este mes</p>
              </div>
              <TrendingUp className="w-4 h-4 text-divoc-gold" />
            </div>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={revenueData} barSize={40}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#94a3b8' }} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#94a3b8' }}
                  tickFormatter={v => `$${(v as number / 1000).toFixed(0)}k`}
                />
                <Tooltip
                  formatter={(v) => [fmt.currency(v as number), 'Ingresos']}
                  contentStyle={{ borderRadius: 12, border: 'none', boxShadow: '0 4px 20px rgba(0,0,0,0.1)' }}
                />
                <Bar dataKey="value" fill="#C9A961" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Status pie */}
          <div className="bg-white rounded-2xl p-6 shadow-lux">
            <div className="mb-4">
              <h3 className="font-display font-semibold text-divoc-ink">Estado actual</h3>
              <p className="text-xs text-slate-400 mt-0.5">{totalActive} reservaciones activas</p>
            </div>
            {statusData.length > 0 ? (
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie data={statusData} cx="50%" cy="50%" innerRadius={50} outerRadius={75} dataKey="value" paddingAngle={3}>
                    {statusData.map((_, i) => (
                      <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Legend iconType="circle" iconSize={8} formatter={v => <span className="text-xs text-slate-500">{v}</span>} />
                  <Tooltip contentStyle={{ borderRadius: 12, border: 'none', boxShadow: '0 4px 20px rgba(0,0,0,0.1)' }} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex flex-col items-center justify-center h-48 text-slate-300">
                <CalendarCheck className="w-10 h-10 mb-2" />
                <p className="text-sm">Sin reservaciones activas</p>
              </div>
            )}
          </div>
        </div>

        {/* Upcoming + Alerts */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Upcoming reservations */}
          <div className="lg:col-span-2 bg-white rounded-2xl shadow-lux overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-display font-semibold text-divoc-ink">Próximas reservaciones</h3>
              <span className="text-xs text-slate-400">{kpis.reservations.upcoming.length} pendientes</span>
            </div>
            {kpis.reservations.upcoming.length === 0 ? (
              <div className="px-6 py-12 text-center text-slate-300 text-sm">
                No hay reservaciones próximas confirmadas
              </div>
            ) : (
              <div className="divide-y divide-slate-50">
                {kpis.reservations.upcoming.map(r => (
                  <div key={r.id} className="px-6 py-4 flex items-center gap-4 hover:bg-slate-50 transition">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="font-medium text-sm text-divoc-ink truncate">{r.passengerName}</p>
                        <StatusBadge status={r.status} />
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5 truncate">
                        {r.pickup} → {r.dropoff}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-medium text-divoc-ink">{fmt.time(r.scheduledAt)}</p>
                      <p className="text-xs text-slate-400">{fmt.date(r.scheduledAt)}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Alerts */}
          <div className="bg-white rounded-2xl shadow-lux overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100">
              <h3 className="font-display font-semibold text-divoc-ink">Alertas</h3>
            </div>
            <div className="p-5 space-y-3">
              {kpis.reservations.pending > 0 && (
                <Alert color="amber" icon={<AlertTriangle className="w-4 h-4" />}>
                  {kpis.reservations.pending} reservación{kpis.reservations.pending > 1 ? 'es' : ''} sin confirmar
                </Alert>
              )}
              {kpis.fleet.maintenance > 0 && (
                <Alert color="red" icon={<Car className="w-4 h-4" />}>
                  {kpis.fleet.maintenance} unidad{kpis.fleet.maintenance > 1 ? 'es' : ''} en mantenimiento
                </Alert>
              )}
              {kpis.drivers.offDuty > 0 && (
                <Alert color="blue" icon={<Users className="w-4 h-4" />}>
                  {kpis.drivers.offDuty} chofer{kpis.drivers.offDuty > 1 ? 'es' : ''} fuera de turno
                </Alert>
              )}
              {kpis.reservations.pending === 0 && kpis.fleet.maintenance === 0 && kpis.drivers.offDuty === 0 && (
                <p className="text-xs text-slate-400 text-center py-4">Sin alertas activas</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  )
}

function Alert({ color, icon, children }: { color: string; icon: React.ReactNode; children: React.ReactNode }) {
  const cls = color === 'amber' ? 'bg-amber-50 text-amber-800 border-amber-200'
    : color === 'red' ? 'bg-red-50 text-red-700 border-red-200'
    : 'bg-blue-50 text-blue-800 border-blue-200'
  return (
    <div className={`flex items-center gap-3 p-3 rounded-xl border text-sm ${cls}`}>
      {icon}
      <span>{children}</span>
    </div>
  )
}
