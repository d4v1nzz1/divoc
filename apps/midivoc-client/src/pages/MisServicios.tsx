import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowRight, Search, CalendarDays } from 'lucide-react'
import { formatBusinessDate } from '@divoc/shared-types'
import { useRealtimeRefresh } from '@divoc/realtime-client'
import { api } from '@/lib/api'
import { useClientConnectionState } from '@/contexts/RealtimeContext'
import {
  PageHeading,
  RequestCard,
  RouteInfo,
  StatusBadge,
  Failure,
  Loading,
  money,
  isActive,
} from '@/components/PortalUI'
import type { ClientItinerarySummary, ClientServiceRequest } from '@/types'

export default function MisServicios() {
  const connectionState = useClientConnectionState()
  const [params, setParams] = useSearchParams()
  const view = ['active', 'history'].includes(params.get('view') ?? '')
    ? params.get('view')!
    : 'all'
  const page = Math.max(1, Number(params.get('page')) || 1)
  const search = params.get('search') ?? ''
  const [input, setInput] = useState(search)
  const [rows, setRows] = useState<ClientItinerarySummary[]>([])
  const [requests, setRequests] = useState<ClientServiceRequest[]>([])
  const [total, setTotal] = useState(0)
  const [busy, setBusy] = useState(true)
  const [failed, setFailed] = useState(false)
  const generation = useRef(0)
  useEffect(() => {
    setInput(search)
  }, [search])
  const load = useCallback(async () => {
    const current = ++generation.current
    setBusy(true)
    setFailed(false)
    try {
      const [services, pending] = await Promise.all([
        api.getMyItineraries(page, 12, { search, view }),
        api.getMyServiceRequests(),
      ])
      if (generation.current !== current) return
      setRows(services.itineraries)
      setTotal(services.total)
      setRequests(pending.requests)
    } catch {
      if (generation.current === current) {
        setRows([])
        setRequests([])
        setFailed(true)
      }
    } finally {
      if (generation.current === current) setBusy(false)
    }
  }, [page, search, view])
  useEffect(() => {
    void load()
    return () => {
      generation.current++
    }
  }, [load])
  useRealtimeRefresh(
    ['itineraries', 'reservations', 'quotes', 'service-notes'],
    load,
    { connectionState },
  )
  function update(values: Record<string, string>) {
    setParams({ view, search, ...values })
  }
  const pages = Math.ceil(total / 12)
  return (
    <div className="space-y-7">
      <PageHeading
        title="Mis servicios"
        subtitle="Una vista completa de sus solicitudes, itinerarios y documentos."
      />
      <div data-tour="service-search" className="portal-panel flex flex-wrap items-center justify-between gap-4 p-3">
        <nav aria-label="Filtrar servicios" className="flex flex-wrap gap-1">
          {[
            { id: 'all', label: 'Todos' },
            { id: 'active', label: 'Activos' },
            { id: 'history', label: 'Historial' },
          ].map((tab) => (
            <button
              key={tab.id}
              className="portal-tab"
              aria-current={view === tab.id ? 'page' : undefined}
              onClick={() => update({ view: tab.id, page: '1' })}
            >
              {tab.label}
            </button>
          ))}
        </nav>
        <form
          onSubmit={(event) => {
            event.preventDefault()
            update({ search: input.trim(), page: '1' })
          }}
          className="flex w-full gap-2 sm:w-auto"
        >
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Buscar por pasajero, ruta o folio</span>
            <Search
              size={16}
              className="absolute left-3 top-3.5 text-content-secondary"
            />
            <input
              maxLength={100}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Pasajero, ruta o folio"
              className="min-h-11 w-full rounded-xl border border-line-control py-2 pl-9 pr-3 text-sm sm:w-64"
            />
          </label>
          <button className="portal-secondary">Buscar</button>
        </form>
      </div>
      {busy ? (
        <Loading />
      ) : failed ? (
        <Failure retry={load} title="No pudimos consultar sus servicios" />
      ) : (
        <>
          {view === 'all' && !search && requests.length > 0 && (
            <section className="space-y-3">
              <div>
                <p className="portal-eyebrow">EN PREPARACIÓN</p>
                <h2 className="mt-2 text-lg font-semibold">
                  Solicitudes en proceso
                </h2>
              </div>
              {requests.map((request) => (
                <RequestCard key={request.id} request={request} />
              ))}
            </section>
          )}
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">
              {view === 'active'
                ? 'Servicios activos'
                : view === 'history'
                  ? 'Historial de servicios'
                  : 'Sus itinerarios'}
            </h2>
            <p className="text-xs text-content-secondary">
              {total} resultado{total === 1 ? '' : 's'}
            </p>
          </div>
          {rows.length === 0 ? (
            <div className="portal-panel p-8 text-center">
              <CalendarDays
                className="mx-auto mb-4 text-content-accent"
                size={28}
              />
              <p className="font-semibold">
                {search || view !== 'all'
                  ? 'Sin resultados para esta consulta'
                  : 'Sus próximos servicios estarán aquí'}
              </p>
              <p className="mt-2 text-sm text-content-secondary">
                {search || view !== 'all'
                  ? 'Pruebe otro filtro o busque por pasajero, ruta o folio.'
                  : 'Solicite un traslado para comenzar.'}
              </p>
              {(search || view !== 'all') && (
                <button
                  className="portal-secondary mt-4"
                  onClick={() => setParams({})}
                >
                  Ver todos
                </button>
              )}
            </div>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {rows.map((service) => {
                const first = service.reservations[0],
                  last = service.reservations.at(-1)
                const current =
                  service.reservations.find(
                    (segment) => segment.status === 'in_progress',
                  ) ??
                  service.reservations.find((segment) =>
                    isActive(segment.status),
                  )
                const completed = service.reservations.filter(
                  (segment) => segment.status === 'completed',
                ).length
                return (
                  <Link
                    key={service.id}
                    to={`/servicios/${service.id}`}
                    className="portal-panel flex flex-col p-6 transition hover:border-line-control hover:shadow-sm"
                  >
                    <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-content-secondary">
                        {service.folio}
                      </p>
                      {current ? (
                        <StatusBadge status={current.status} />
                      ) : (
                        <span className="text-xs font-medium text-content-secondary">
                          {completed === service.segmentCount
                            ? 'Completado'
                            : 'Consultar historial'}
                        </span>
                      )}
                    </div>
                    <h3 className="mb-2 text-lg font-semibold">
                      {first?.passengerName ?? 'Servicio corporativo'}
                    </h3>
                    <p className="mb-5 text-xs text-content-secondary">
                      {formatBusinessDate(service.scheduledFrom)} ·{' '}
                      {service.segmentCount} tramo
                      {service.segmentCount === 1 ? '' : 's'}
                    </p>
                    {first && last && (
                      <RouteInfo pickup={first.pickup} dropoff={last.dropoff} />
                    )}
                    <div className="mt-auto pt-6">
                      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                        <div className="text-xs text-content-secondary">
                          {service.quote ? (
                            <>
                              <p>
                                {service.quote.status === 'accepted'
                                  ? 'Cotización aceptada'
                                  : 'Cotización disponible'}
                              </p>
                              <p className="mt-1 font-semibold text-content">
                                {money(
                                  service.quote.budgetTotal,
                                  service.quote.currency,
                                )}
                              </p>
                            </>
                          ) : (
                            <p>
                              {service.notes.length
                                ? `${service.notes.length} documento(s) emitido(s)`
                                : 'Consulte el detalle del servicio'}
                            </p>
                          )}
                        </div>
                        <span className="inline-flex items-center gap-2 text-sm font-medium">
                          Ver servicio
                          <ArrowRight size={16} />
                        </span>
                      </div>
                    </div>
                  </Link>
                )
              })}
            </div>
          )}
          {pages > 1 && (
            <nav
              aria-label="Páginas de servicios"
              className="flex items-center justify-between gap-3"
            >
              <button
                className="portal-secondary"
                disabled={page === 1}
                onClick={() => update({ page: String(page - 1) })}
              >
                Anterior
              </button>
              <span className="text-xs text-content-secondary">
                Página {page} de {pages}
              </span>
              <button
                className="portal-secondary"
                disabled={page >= pages}
                onClick={() => update({ page: String(page + 1) })}
              >
                Siguiente
              </button>
            </nav>
          )}
        </>
      )}
    </div>
  )
}
