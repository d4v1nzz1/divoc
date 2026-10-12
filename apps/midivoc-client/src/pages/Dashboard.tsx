import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  CalendarDays,
  Car,
  FileText,
  UserRound,
} from 'lucide-react'
import { formatBusinessDateTime } from '@divoc/shared-types'
import { useRealtimeRefresh } from '@divoc/realtime-client'
import { api } from '@/lib/api'
import { serviceLink } from '@/lib/service-link'
import { useClientConnectionState } from '@/contexts/RealtimeContext'
import {
  PageHeading,
  StatusBadge,
  Failure,
  Loading,
  RequestCard,
  money,
} from '@/components/PortalUI'
import type {
  ReservationSummary,
  ClientServiceRequest,
  StatementSummary,
} from '@/types'

export default function Dashboard() {
  const connectionState = useClientConnectionState()
  const [trips, setTrips] = useState<ReservationSummary[]>([])
  const [requests, setRequests] = useState<ClientServiceRequest[]>([])
  const [summary, setSummary] = useState<StatementSummary | null>(null)
  const [busy, setBusy] = useState(true)
  const [failures, setFailures] = useState<string[]>([])
  const generation = useRef(0)
  const load = useCallback(async () => {
    const current = ++generation.current
    setBusy(true)
    setFailures([])
    const results = await Promise.allSettled([
      api.getMyReservations(1, 50, true),
      api.getMyServiceRequests(),
      api.getMyStatement(),
    ])
    if (current !== generation.current) return
    const [reservations, pending, statement] = results
    setTrips(
      reservations.status === 'fulfilled'
        ? reservations.value.reservations
        : [],
    )
    setRequests(pending.status === 'fulfilled' ? pending.value.requests : [])
    setSummary(
      statement.status === 'fulfilled' ? statement.value.summary : null,
    )
    setFailures(
      results.flatMap((result, index) =>
        result.status === 'rejected'
          ? [['trips', 'requests', 'statement'][index]]
          : [],
      ),
    )
    setBusy(false)
  }, [])
  useEffect(() => {
    void load()
    return () => {
      generation.current++
    }
  }, [load])
  useRealtimeRefresh(
    [
      'reservations',
      'itineraries',
      'quotes',
      'invoices',
      'payments',
      'dashboard',
    ],
    load,
    { connectionState },
  )
  const next = trips.find((trip) => trip.status === 'in_progress') ?? trips[0]
  const attention = requests.filter(
    (request) => request.status === 'quote_sent',
  )
  return (
    <div className="space-y-8">
      <PageHeading
        title="Su agenda, en orden."
        subtitle="Organice sus traslados, consulte cada servicio y tenga a la mano lo que sigue."
      />
      {busy ? (
        <Loading />
      ) : (
        <>
          <div className="grid gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
            {failures.includes('trips') ? (
              <Failure
                retry={load}
                title="No pudimos consultar sus traslados"
              />
            ) : next ? (
              <section className="overflow-hidden rounded-2xl bg-divoc-navy text-white">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/15 px-6 py-5">
                  <p className="text-xs font-medium tracking-widest text-white">
                    {next.status === 'in_progress'
                      ? 'TRASLADO EN CURSO'
                      : new Date(next.scheduledAt).getTime() < Date.now()
                        ? 'TRASLADO EN SEGUIMIENTO'
                        : 'PRÓXIMO TRASLADO'}
                  </p>
                  <StatusBadge status={next.status} />
                </div>
                <div className="p-6 sm:p-8">
                  <p className="text-sm text-white">
                    {formatBusinessDateTime(next.scheduledAt)}
                  </p>
                  <h2 className="mt-3 text-2xl font-semibold tracking-tight">
                    {next.passengerName}
                  </h2>
                  <div className="my-7 space-y-4">
                    <div>
                      <p className="text-xs text-white/80">ORIGEN</p>
                      <p className="mt-1 text-base leading-relaxed">
                        {next.pickup}
                      </p>
                    </div>
                    <div className="h-5 border-l border-divoc-gold" />
                    <div>
                      <p className="text-xs text-white/80">DESTINO</p>
                      <p className="mt-1 text-base leading-relaxed">
                        {next.dropoff}
                      </p>
                    </div>
                  </div>
                  <div className="mb-6 flex flex-wrap gap-4 border-t border-white/15 pt-5 text-sm">
                    <span className="flex items-center gap-2">
                      <UserRound size={16} className="text-divoc-gold" />
                      {next.driver?.name ?? 'Conductor por asignar'}
                    </span>
                    <span className="flex items-center gap-2">
                      <Car size={16} className="text-divoc-gold" />
                      {next.vehicle
                        ? `${next.vehicle.brand} ${next.vehicle.model}`
                        : 'Unidad por asignar'}
                    </span>
                  </div>
                  <Link
                    to={serviceLink(next, true)}
                    data-tour="home-details"
                    className="inline-flex min-h-11 items-center gap-3 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-divoc-navy"
                  >
                    Ver detalles
                    <ArrowRight size={16} />
                  </Link>
                </div>
              </section>
            ) : (
              <section className="portal-panel flex flex-col justify-center p-8">
                <CalendarDays className="mb-5 text-content-accent" size={28} />
                <h2 className="text-2xl font-semibold">
                  Su próxima experiencia comienza aquí.
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-content-secondary">
                  No hay traslados activos registrados. Envíe una solicitud y
                  DIVOC preparará su servicio.
                </p>
                <Link
                  to="/solicitar"
                  className="portal-primary mt-6 self-start"
                >
                  Solicitar servicio
                  <ArrowRight size={16} />
                </Link>
              </section>
            )}
            <section className="portal-panel p-6">
              <p className="portal-eyebrow">SU CUENTA CORPORATIVA</p>
              <h2 className="mt-3 text-xl font-semibold">Todo a la mano</h2>
              <div className="mt-5 space-y-2">
                {[
                  {
                    to: '/servicios',
                    title: 'Mis servicios',
                    text: 'Itinerarios y solicitudes',
                    icon: CalendarDays,
                  },
                  {
                    to: '/pasajeros',
                    title: 'Pasajeros',
                    text: 'Directorio y centros de costos',
                    icon: UserRound,
                  },
                  {
                    to: '/cuenta',
                    title: 'Estado de cuenta',
                    text: 'Importes y documentos',
                    icon: FileText,
                  },
                ].map(({ to, title, text, icon: Icon }) => (
                  <Link
                    key={to}
                    to={to}
                    className="flex items-center gap-3 rounded-xl py-4 transition hover:bg-surface-raised"
                  >
                    <Icon className="shrink-0 text-content-accent" size={20} />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold">{title}</p>
                      <p className="mt-1 text-xs text-content-secondary">
                        {text}
                      </p>
                    </div>
                    <ArrowRight size={16} />
                  </Link>
                ))}
              </div>
              <p className="mt-5 border-t border-line pt-5 text-xs leading-relaxed text-content-secondary">
                Los horarios se muestran en la zona de Ciudad Juárez.
              </p>
            </section>
          </div>
          {failures.includes('requests') ? (
            <Failure
              retry={load}
              title="No pudimos consultar sus solicitudes"
            />
          ) : (
            attention.length > 0 && (
              <section className="space-y-3">
                <div>
                  <p className="portal-eyebrow">SIGUIENTE PASO</p>
                  <h2 className="mt-2 text-xl font-semibold">
                    Requiere su atención
                  </h2>
                </div>
                {attention.map((request) => (
                  <RequestCard key={request.id} request={request} />
                ))}
              </section>
            )
          )}
          <section className="portal-panel overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-5">
              <h2 className="font-semibold">Servicios activos</h2>
              <Link
                to="/servicios?view=active"
                className="inline-flex min-h-11 items-center gap-2 text-sm font-medium"
              >
                Ver todos
                <ArrowRight size={15} />
              </Link>
            </div>
            {failures.includes('trips') ? (
              <div className="p-5">
                <Failure retry={load} />
              </div>
            ) : trips.length === 0 ? (
              <p className="p-6 text-sm text-content-secondary">
                Sus servicios confirmados aparecerán aquí.
              </p>
            ) : (
              <div className="divide-y divide-line">
                {trips.slice(0, 5).map((trip) => (
                  <Link
                    key={trip.id}
                    to={serviceLink(trip, true)}
                    className="flex flex-wrap items-center justify-between gap-3 px-5 py-5 transition hover:bg-surface-raised"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold">
                        {trip.passengerName}
                      </p>
                      <p className="mt-1 text-xs text-content-secondary">
                        {formatBusinessDateTime(trip.scheduledAt)}
                      </p>
                      <p className="mt-2 break-words text-sm">
                        {trip.pickup} → {trip.dropoff}
                      </p>
                    </div>
                    <StatusBadge status={trip.status} />
                  </Link>
                ))}
              </div>
            )}
          </section>
          {failures.includes('statement') ? (
            <Failure
              retry={load}
              title="No pudimos consultar su estado de cuenta"
            />
          ) : (
            summary && (
              <section className="portal-panel p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="portal-eyebrow">RESUMEN FINANCIERO</p>
                    <h2 className="mt-2 text-lg font-semibold">
                      Estado de cuenta
                    </h2>
                  </div>
                  <Link className="portal-secondary" to="/cuenta">
                    Consultar documentos
                    <ArrowRight size={16} />
                  </Link>
                </div>
                <div className="mt-6 grid gap-5 sm:grid-cols-2">
                  {(summary.byCurrency?.length
                    ? summary.byCurrency
                    : [{ ...summary, currency: 'MXN' }]
                  ).map((row) => (
                    <div
                      key={row.currency}
                      className="border-t border-line pt-4"
                    >
                      <p className="text-xs text-content-secondary">
                        Saldo pendiente · {row.currency}
                      </p>
                      <p className="mt-2 text-2xl font-semibold tabular-nums">
                        {money(row.balance, row.currency)}
                      </p>
                      <p className="mt-2 text-xs text-content-secondary">
                        Vencido: {money(row.overdueBalance, row.currency)}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            )
          )}
        </>
      )}
    </div>
  )
}
