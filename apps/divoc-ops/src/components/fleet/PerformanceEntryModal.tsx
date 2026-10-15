import { useEffect, useMemo, useState } from 'react'
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createFleetPerformanceEntrySchema } from '@divoc/shared-types'
import Modal from '@/components/ui/Modal'
import { api } from '@/lib/api'
import { businessInputToIso, currentBusinessDateTimeInput } from '@/lib/fleet-performance'
import { fmt } from '@/lib/format'

interface Props {
  vehicleId: string
  onClose: () => void
  onSaved?: () => void
}

export default function PerformanceEntryModal({ vehicleId, onClose, onSaved }: Props) {
  const queryClient = useQueryClient()
  const [occurredAt, setOccurredAt] = useState(currentBusinessDateTimeInput())
  const [driverId, setDriverId] = useState('')
  const [fuelLevelEighths, setFuelLevelEighths] = useState('')
  const [requestedAmount, setRequestedAmount] = useState('')
  const [loadedAmount, setLoadedAmount] = useState('')
  const [litersLoaded, setLitersLoaded] = useState('')
  const [currentOdometerKm, setCurrentOdometerKm] = useState('')
  const [serviceIds, setServiceIds] = useState<string[]>([])
  const [justification, setJustification] = useState('')
  const [idempotencyKey] = useState(() => crypto.randomUUID())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const occurredAtIso = useMemo(() => {
    try { return businessInputToIso(occurredAt) } catch { return '' }
  }, [occurredAt])
  const context = useQuery({
    queryKey: ['fuel-logs', 'performance-context', vehicleId, occurredAtIso],
    queryFn: () => api.fleetPerformance.context(vehicleId, occurredAtIso),
    enabled: Boolean(occurredAtIso),
  })
  const previousOdometerKm = context.data?.previousOdometerKm ?? null

  useEffect(() => {
    setServiceIds([])
  }, [occurredAtIso])

  const preview = useMemo(() => {
    const current = Number(currentOdometerKm)
    const liters = Number(litersLoaded)
    const amount = Number(loadedAmount)
    if (previousOdometerKm === null || !Number.isFinite(current)) return null
    const distance = current - previousOdometerKm
    return {
      distance,
      price: liters > 0 ? amount / liters : null,
      efficiency: liters > 0 ? distance / liters : null,
      actual: serviceIds.length === 0 ? null : context.data?.services
        .filter(service => serviceIds.includes(service.id))
        .reduce<number | null>((total, service) => total === null || service.actualKm === null ? null : total + service.actualKm, 0) ?? null,
    }
  }, [context.data?.services, currentOdometerKm, litersLoaded, loadedAmount, previousOdometerKm, serviceIds])

  function toggleService(id: string) {
    setServiceIds(current => current.includes(id) ? current.filter(value => value !== id) : [...current, id])
  }

  async function submit() {
    setError('')
    const candidate = {
      driverId,
      occurredAt: occurredAtIso,
      fuelLevelEighths: fuelLevelEighths === '' ? Number.NaN : Number(fuelLevelEighths),
      requestedAmount: requestedAmount ? Number(requestedAmount) : undefined,
      loadedAmount: Number(loadedAmount),
      litersLoaded: Number(litersLoaded),
      previousOdometerKm,
      currentOdometerKm: currentOdometerKm === '' ? Number.NaN : Number(currentOdometerKm),
      serviceIds,
      justification: justification.trim() || undefined,
      idempotencyKey,
    }
    const parsed = createFleetPerformanceEntrySchema.safeParse(candidate)
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Revise los campos capturados.')
      return
    }
    setBusy(true)
    try {
      await api.fleetPerformance.create(vehicleId, parsed.data)
      await queryClient.invalidateQueries({ queryKey: ['fuel-logs'], refetchType: 'active' })
      onSaved?.()
      onClose()
    } catch (caught) {
      setError((caught as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const input = 'mt-1 h-10 w-full rounded-lg border border-line-control bg-white px-3 text-sm text-divoc-ink outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2'
  const label = 'text-xs font-medium text-slate-600'

  return (
    <Modal title="Registrar carga de combustible" onClose={onClose} size="xl">
      {error && <div role="alert" className="mb-4 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"><AlertCircle className="h-4 w-4" />{error}</div>}
      {context.isError && <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">No fue posible cargar el odómetro y los catálogos. <button type="button" onClick={() => context.refetch()} className="font-semibold underline">Reintentar</button></div>}
      {!context.isLoading && context.data && previousOdometerKm === null && <div role="alert" className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">La unidad no tiene un odómetro vigente. Cierre este formulario, use <strong>Editar unidad</strong> y capture la lectura actual antes de registrar la primera carga.</div>}
      <div className="grid gap-4 md:grid-cols-3">
        <label className={label}>Fecha y hora *<input type="datetime-local" className={input} value={occurredAt} onChange={event => setOccurredAt(event.target.value)} /></label>
        <label className={label}>Chofer responsable *<select className={input} value={driverId} onChange={event => setDriverId(event.target.value)} disabled={context.isLoading}><option value="">Seleccione</option>{context.data?.drivers.map(driver => <option key={driver.id} value={driver.id}>{driver.name}</option>)}</select></label>
        <label className={label}>Nivel antes de la carga *<select className={input} value={fuelLevelEighths} onChange={event => setFuelLevelEighths(event.target.value)}><option value="">Seleccione</option>{Array.from({ length: 9 }, (_, value) => <option key={value} value={value}>{value}/8</option>)}</select></label>
        <label className={label}>Monto solicitado<input type="number" min="0" step="0.01" className={input} value={requestedAmount} onChange={event => setRequestedAmount(event.target.value)} /></label>
        <label className={label}>Monto cargado *<input type="number" min="0.01" step="0.01" className={input} value={loadedAmount} onChange={event => setLoadedAmount(event.target.value)} /></label>
        <label className={label}>Litros cargados *<input type="number" min="0.01" step="0.01" className={input} value={litersLoaded} onChange={event => setLitersLoaded(event.target.value)} /></label>
        <label className={label}>Odómetro anterior<input readOnly className={`${input} bg-slate-50`} value={context.isLoading ? 'Cargando…' : previousOdometerKm ?? 'Sin lectura vigente'} /></label>
        <label className={label}>Odómetro actual *<input type="number" min={previousOdometerKm ?? 0} step="1" className={input} value={currentOdometerKm} onChange={event => setCurrentOdometerKm(event.target.value)} /></label>
        <ReadOnlyMetric label="Kilómetros recorridos" value={preview && preview.distance >= 0 ? `${preview.distance.toLocaleString('es-MX')} km` : '—'} />
        <ReadOnlyMetric label="Precio por litro" value={preview?.price !== null && preview?.price !== undefined ? fmt.currencyDecimal(preview.price) : '—'} />
        <ReadOnlyMetric label="Rendimiento" value={preview?.efficiency !== null && preview?.efficiency !== undefined && preview.efficiency >= 0 ? `${preview.efficiency.toFixed(2)} km/L` : '—'} />
        <ReadOnlyMetric label="Kilómetros reales operativos" value={preview?.actual !== null && preview?.actual !== undefined ? `${preview.actual} km` : 'Sin datos suficientes'} />
        <ReadOnlyMetric label="Kilómetros estimados" value="No disponibles en la fuente actual" />
        <ReadOnlyMetric label="Variación" value="Sin distancia planeada persistida" />
      </div>

      <fieldset className="mt-5 rounded-xl border border-slate-200 p-3">
        <legend className="px-1 text-xs font-semibold text-divoc-ink">Servicios relacionados</legend>
        {context.isLoading ? <Loader2 className="m-3 h-5 w-5 animate-spin text-content-accent" /> : context.data?.services.length ? (
          <div className="max-h-44 space-y-2 overflow-y-auto">
            {context.data.services.map(service => (
              <label key={service.id} className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-100 p-2 text-xs hover:bg-slate-50">
                <input type="checkbox" className="mt-0.5" checked={serviceIds.includes(service.id)} onChange={() => toggleService(service.id)} />
                <span><strong className="font-mono text-divoc-ink">{service.folio}</strong> · {fmt.datetime(service.scheduledAt)}<span className="mt-0.5 block text-slate-500">{service.pickup} → {service.dropoff}{service.actualKm === null ? ' · Sin kilometraje operativo' : ` · ${service.actualKm} km reales`}</span></span>
              </label>
            ))}
          </div>
        ) : <p className="py-3 text-xs text-slate-500">No hay servicios compatibles desde la lectura anterior.</p>}
      </fieldset>

      <label className={`${label} mt-4 block`}>Comentario o justificación<textarea rows={3} className={`${input} h-auto py-2`} value={justification} onChange={event => setJustification(event.target.value)} /></label>
      <div className="mt-3 flex items-start gap-2 rounded-lg bg-slate-50 p-3 text-xs text-slate-600"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />Los cálculos mostrados son una vista previa. El servidor los recalcula y actualiza el odómetro en una sola transacción.</div>
      <div className="mt-5 flex justify-end gap-3 border-t border-slate-100 pt-4">
        <button type="button" onClick={onClose} disabled={busy} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 disabled:opacity-50">Cancelar</button>
        <button type="button" onClick={submit} disabled={busy || context.isLoading || previousOdometerKm === null} className="inline-flex items-center gap-2 rounded-lg bg-divoc-gold px-5 py-2 text-sm font-semibold text-divoc-navy shadow-gold disabled:opacity-50">{busy && <Loader2 className="h-4 w-4 animate-spin" />}Guardar movimiento</button>
      </div>
    </Modal>
  )
}

function ReadOnlyMetric({ label, value }: { label: string; value: string }) {
  return <div className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2"><p className="text-ops-caption font-medium text-slate-500">{label}</p><p className="mt-1 text-sm font-semibold text-divoc-ink">{value}</p></div>
}
