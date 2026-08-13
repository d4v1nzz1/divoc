import { useEffect, useState } from 'react'
import { List, Map, RefreshCw, Wifi, WifiOff } from 'lucide-react'
import TopBar from '@/components/layout/TopBar'
import OperationsMap from '@/components/map/OperationsMap'
import TripDetailPanel from '@/components/map/TripDetailPanel'
import OperationsQueue from '@/components/operations/OperationsQueue'
import { useOperationsBoard } from '@/hooks/useOperationsBoard'

type CompactView = 'queue' | 'map'

function syncLabel(value: string | null): string {
  if (!value) return 'Sin sincronizar'
  return `Actualizado ${new Intl.DateTimeFormat('es-MX', {
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).format(new Date(value))}`
}

export default function Operaciones() {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [compactView, setCompactView] = useState<CompactView>('queue')
  const board = useOperationsBoard()
  const selected = board.reservations.find(reservation => reservation.id === selectedId) ?? null

  useEffect(() => {
    if (selectedId && !board.reservations.some(reservation => reservation.id === selectedId)) {
      setSelectedId(null)
    }
  }, [board.reservations, selectedId])

  function selectOperation(id: string) {
    setSelectedId(id)
    setCompactView('map')
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-slate-100">
      <TopBar title="Operaciones" subtitle="Seguimiento operativo en Ciudad Juárez y El Paso">
        <div className="hidden items-center gap-2 xl:flex" aria-live="polite">
          <span className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700">
            {board.reservations.length} servicios
          </span>
          <span className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${board.connected ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'}`}>
            {board.connected ? <Wifi className="h-3.5 w-3.5" aria-hidden="true" /> : <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />}
            {board.connected ? 'En vivo' : 'Actualización periódica'}
          </span>
          <span className="text-xs text-slate-500">{board.refreshing ? 'Actualizando…' : syncLabel(board.lastSuccessfulSync)}</span>
          <button
            type="button"
            onClick={() => { void board.refresh() }}
            disabled={board.refreshing}
            aria-label="Actualizar operaciones"
            className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:text-divoc-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-divoc-navy disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${board.refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
          </button>
        </div>
      </TopBar>

      <div className="flex min-h-11 shrink-0 items-center gap-2 border-b border-slate-200 bg-white px-3 xl:hidden" aria-live="polite">
        <span className="shrink-0 text-xs font-semibold text-slate-700">{board.reservations.length} servicios</span>
        <span className={`inline-flex shrink-0 items-center gap-1 text-xs font-semibold ${board.connected ? 'text-emerald-700' : 'text-amber-700'}`}>
          {board.connected ? <Wifi className="h-3.5 w-3.5" aria-hidden="true" /> : <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />}
          {board.connected ? 'En vivo' : 'Actualización periódica'}
        </span>
        <span className="min-w-0 flex-1 truncate text-right text-xs text-slate-500">
          {board.refreshing ? 'Actualizando…' : syncLabel(board.lastSuccessfulSync)}
        </span>
        <button
          type="button"
          onClick={() => { void board.refresh() }}
          disabled={board.refreshing}
          aria-label="Actualizar operaciones"
          className="inline-flex min-h-10 min-w-10 shrink-0 items-center justify-center rounded-lg text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-divoc-navy disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${board.refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
        </button>
      </div>

      <div className="flex shrink-0 items-center gap-2 border-b border-slate-200 bg-white p-2 lg:hidden" aria-label="Vista de operaciones">
        <button
          type="button"
          onClick={() => setCompactView('queue')}
          aria-pressed={compactView === 'queue'}
          className={`inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-divoc-navy ${compactView === 'queue' ? 'bg-divoc-navy text-white' : 'bg-slate-100 text-slate-600'}`}
        >
          <List className="h-4 w-4" aria-hidden="true" />Cola ({board.reservations.length})
        </button>
        <button
          type="button"
          onClick={() => setCompactView('map')}
          aria-pressed={compactView === 'map'}
          className={`inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-divoc-navy ${compactView === 'map' ? 'bg-divoc-navy text-white' : 'bg-slate-100 text-slate-600'}`}
        >
          <Map className="h-4 w-4" aria-hidden="true" />Mapa
        </button>
      </div>

      <main className="relative grid min-h-0 flex-1 lg:grid-cols-[20rem_minmax(0,1fr)] 2xl:grid-cols-[21rem_minmax(0,1fr)_25rem]">
        <div className={`${compactView === 'queue' ? 'flex' : 'hidden'} min-h-0 border-r border-slate-200 lg:flex`}>
          <OperationsQueue
            reservations={board.reservations}
            selectedId={selectedId}
            onSelect={selectOperation}
            driverLocations={board.driverLocations}
            now={board.now}
            loading={board.loading}
            refreshing={board.refreshing}
            error={board.error}
            onRetry={() => { void board.refresh() }}
          />
        </div>

        <div className={`${compactView === 'map' ? 'block' : 'hidden'} min-h-0 bg-slate-200 lg:block ${selected ? '' : '2xl:col-span-2'}`}>
          <OperationsMap
            reservations={board.reservations}
            selectedId={selectedId}
            onSelect={selectOperation}
            driverLocations={board.driverLocations}
            now={board.now}
          />
        </div>

        {selected && (
          <aside className="absolute bottom-2 left-2 right-2 z-[1200] flex max-h-[55dvh] min-h-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl lg:left-[20.5rem] 2xl:static 2xl:z-auto 2xl:max-h-none 2xl:rounded-none 2xl:border-0 2xl:shadow-none">
            <TripDetailPanel
              key={selected.id}
              reservation={selected}
              refreshToken={board.lastSuccessfulSync}
              onUpdated={() => { void board.refresh() }}
              onClose={() => setSelectedId(null)}
            />
          </aside>
        )}
      </main>
    </div>
  )
}
