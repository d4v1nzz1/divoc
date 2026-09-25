import { useEffect, useState } from 'react'
import { List, Map, PanelRightOpen, RefreshCw, Wifi, WifiOff } from 'lucide-react'
import TopBar from '@/components/layout/TopBar'
import OperationsMap from '@/components/map/OperationsMap'
import TripDetailPanel from '@/components/map/TripDetailPanel'
import OperationsQueue from '@/components/operations/OperationsQueue'
import OperationsGantt from '@/components/operations/OperationsGantt'
import { useSearchParams } from 'react-router-dom'
import { useOperationsBoard } from '@/hooks/useOperationsBoard'

type OpenPanel = 'queue' | 'detail' | null

function syncLabel(value: string | null): string {
  if (!value) return 'Sin sincronizar'
  return `Actualizado ${new Intl.DateTimeFormat('es-MX', {
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).format(new Date(value))}`
}

export default function Operaciones() {
  const [params, setParams] = useSearchParams()
  const gantt = params.get('view') === 'gantt'
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [openPanel, setOpenPanel] = useState<OpenPanel>(null)
  const board = useOperationsBoard()
  const selected = board.reservations.find(reservation => reservation.id === selectedId) ?? null

  useEffect(() => {
    if (selectedId && !board.reservations.some(reservation => reservation.id === selectedId)) {
      setSelectedId(null)
      setOpenPanel(panel => panel === 'detail' ? null : panel)
    }
  }, [board.reservations, selectedId])

  useEffect(() => {
    if (!openPanel) return
    function closePanel(event: globalThis.KeyboardEvent) {
      if (event.key === 'Escape') setOpenPanel(null)
    }
    window.addEventListener('keydown', closePanel)
    return () => window.removeEventListener('keydown', closePanel)
  }, [openPanel])

  function selectOperation(id: string) {
    setSelectedId(id)
    setOpenPanel('detail')
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-slate-100">
      <TopBar title="Operaciones" subtitle="Seguimiento operativo en Ciudad Juárez y El Paso">
        <div className={`${gantt ? 'hidden' : 'hidden xl:flex'} items-center gap-2`} aria-live="polite">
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

      <nav aria-label="Vistas de operaciones" className="flex shrink-0 gap-1 border-b border-slate-200 bg-white px-4 py-2">
        {[['queue', 'Cola operativa'], ['gantt', 'Gantt']].map(([value, label]) => <button key={value} type="button" aria-pressed={gantt === (value === 'gantt')} onClick={() => setParams(current => { const next = new URLSearchParams(current); next.set('view', value); return next }, { replace: true })} className={`min-h-10 rounded-lg px-5 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-divoc-navy ${gantt === (value === 'gantt') ? 'bg-divoc-navy text-white' : 'text-slate-600 hover:bg-slate-100'}`}>{label}</button>)}
      </nav>
      {gantt ? <OperationsGantt /> : <>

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

      <div className="flex shrink-0 items-center gap-2 border-b border-slate-200 bg-white p-2 lg:hidden" aria-label="Paneles de operaciones">
        <button
          type="button"
          onClick={() => setOpenPanel(panel => panel === 'queue' ? null : 'queue')}
          aria-controls="operations-queue-panel"
          aria-expanded={openPanel === 'queue'}
          className={`inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-divoc-navy ${openPanel === 'queue' ? 'bg-divoc-navy text-white' : 'bg-slate-100 text-slate-600'}`}
        >
          <List className="h-4 w-4" aria-hidden="true" />Cola ({board.reservations.length})
        </button>
        <button
          type="button"
          onClick={() => setOpenPanel(null)}
          aria-pressed={openPanel === null}
          className={`inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-divoc-navy ${openPanel === null ? 'bg-divoc-navy text-white' : 'bg-slate-100 text-slate-600'}`}
        >
          <Map className="h-4 w-4" aria-hidden="true" />Mapa
        </button>
        {selected && (
          <button
            type="button"
            onClick={() => setOpenPanel('detail')}
            aria-controls="operations-detail-panel"
            aria-expanded={openPanel === 'detail'}
            className={`inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-divoc-navy ${openPanel === 'detail' ? 'bg-divoc-navy text-white' : 'bg-slate-100 text-slate-600'}`}
          >
            <PanelRightOpen className="h-4 w-4" aria-hidden="true" />Detalle
          </button>
        )}
      </div>

      <main className="relative grid min-h-0 flex-1 overflow-hidden lg:grid-cols-[20rem_minmax(0,1fr)] 2xl:grid-cols-[21rem_minmax(0,1fr)_minmax(25.625rem,27.5rem)]">
        {openPanel && (
          <button
            type="button"
            aria-label="Cerrar panel abierto"
            onClick={() => setOpenPanel(null)}
            className="absolute inset-0 z-[1250] bg-slate-950/25 lg:hidden"
          />
        )}

        <div
          id="operations-queue-panel"
          className={`absolute inset-y-0 left-0 z-[1300] flex min-h-0 w-[min(21rem,calc(100%-3rem))] border-r border-slate-200 shadow-2xl transition-[transform,visibility] duration-200 lg:static lg:z-auto lg:w-auto lg:translate-x-0 lg:visible lg:shadow-none ${openPanel === 'queue' ? 'visible translate-x-0' : 'invisible -translate-x-full'}`}
        >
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

        <div className={`min-h-0 min-w-0 bg-slate-200 ${selected && openPanel === 'detail' ? '' : '2xl:col-span-2'}`}>
          <OperationsMap
            reservations={board.reservations}
            selectedId={selectedId}
            onSelect={selectOperation}
            driverLocations={board.driverLocations}
            now={board.now}
            layoutKey={openPanel === 'detail' ? 'inspector-open' : 'inspector-closed'}
          />
        </div>

        {selected && openPanel !== 'detail' && (
          <button
            type="button"
            onClick={() => setOpenPanel('detail')}
            aria-controls="operations-detail-panel"
            className="absolute right-3 top-3 z-[1100] hidden min-h-11 items-center gap-2 rounded-xl border border-divoc-gold bg-white px-3 py-2 text-sm font-bold text-divoc-navy shadow-lg transition hover:bg-amber-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-divoc-navy lg:inline-flex"
          >
            <PanelRightOpen className="h-4 w-4" aria-hidden="true" />
            Ver detalle · {selected.folio}
          </button>
        )}

        {selected && openPanel === 'detail' && (
          <aside
            id="operations-detail-panel"
            aria-label={`Inspector de la operación ${selected.folio}`}
            className="absolute inset-y-0 right-0 z-[1300] flex min-h-0 w-full flex-col overflow-hidden border-l border-slate-200 bg-white shadow-2xl sm:w-[min(27.5rem,calc(100%-3rem))] 2xl:static 2xl:z-auto 2xl:w-auto 2xl:shadow-none"
          >
            <TripDetailPanel
              key={selected.id}
              reservation={selected}
              refreshToken={board.lastSuccessfulSync}
              onUpdated={() => { void board.refresh() }}
              onClose={() => setOpenPanel(null)}
            />
          </aside>
        )}
      </main>
      </>}
    </div>
  )
}
