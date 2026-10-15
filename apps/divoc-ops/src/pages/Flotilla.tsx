import {
  useEffect,
  useState,
  useCallback,
  useMemo,
  useRef,
  type ChangeEvent,
  type DragEvent,
  type ReactElement,
  type ReactNode,
} from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  Activity,
  AlertCircle,
  BarChart3,
  BadgeCheck,
  CalendarDays,
  CalendarClock,
  Camera,
  Car,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Droplets,
  Edit3,
  Gauge,
  ImagePlus,
  ListFilter,
  Loader2,
  Plus,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  TrendingUp,
  UploadCloud,
  Wallet,
  Wrench,
} from 'lucide-react'
import { useRealtimeRefresh } from '@divoc/realtime-client'
import { useOpsConnectionState } from '@/contexts/RealtimeContext'
import Modal from '@/components/ui/Modal'
import StatusBadge, { VEHICLE_STATUS_LABELS } from '@/components/ui/StatusBadge'
import { api } from '@/lib/api'
import ExportButtons from '@/components/ui/ExportButtons'
import PerformanceSummaryCard from '@/components/fleet/PerformanceSummaryCard'
import { fmt } from '@/lib/format'
import {
  isPatrimonialOverdue,
  PATRIMONIAL_TYPE_LABELS,
  patrimonialRecordUrl,
} from '@/lib/patrimonial'
import type {
  FleetSummary,
  Paginated,
  PatrimonialRecord,
  VehicleBalance,
  VehicleDetail,
  VehiclePhoto,
  VehiclePolicy,
  VehicleSentriStatus,
  VehicleSummary,
} from '@/types'

function toIso(date: string): string {
  return new Date(`${date}T12:00:00`).toISOString()
}

async function compressVehiclePhoto(file: File): Promise<string> {
  const acceptedTypes = new Set(['image/jpeg', 'image/png', 'image/webp'])
  if (!acceptedTypes.has(file.type)) throw new Error(`${file.name}: usa una imagen JPG, PNG o WebP.`)
  if (file.size > 12 * 1024 * 1024) throw new Error(`${file.name}: la imagen supera el límite de 12 MB.`)

  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new Error(`${file.name}: no fue posible leer la imagen.`)
  }

  try {
    const maxDimension = 1600
    const initialScale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height))
    let width = Math.max(1, Math.round(bitmap.width * initialScale))
    let height = Math.max(1, Math.round(bitmap.height * initialScale))
    let quality = 0.86
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d')
    if (!context) throw new Error('El navegador no pudo preparar la imagen.')

    for (let attempt = 0; attempt < 10; attempt += 1) {
      canvas.width = width
      canvas.height = height
      context.clearRect(0, 0, width, height)
      context.drawImage(bitmap, 0, 0, width, height)
      const dataUrl = canvas.toDataURL('image/webp', quality)
      const encodedLength = dataUrl.slice(dataUrl.indexOf(',') + 1).length
      const approximateBytes = Math.ceil(encodedLength * 0.75)
      if (approximateBytes <= 850_000) return dataUrl

      if (quality > 0.58) {
        quality -= 0.08
      } else {
        width = Math.max(640, Math.round(width * 0.82))
        height = Math.max(480, Math.round(height * 0.82))
        quality = 0.76
      }
    }

    throw new Error(`${file.name}: no fue posible optimizar la imagen al tamaño permitido.`)
  } finally {
    bitmap.close()
  }
}

const STATUSES = ['available', 'in_service', 'maintenance', 'cleaning', 'incident', 'inactive'] as const
// Labels come from StatusBadge so select options never drift from the badges.
const STATUS_LABELS = VEHICLE_STATUS_LABELS
const SENTRI_LABELS: Record<VehicleSentriStatus, string> = {
  pending: 'Pendiente',
  registered: 'Registrado',
  not_registered: 'No registrado',
  expired: 'Vencido',
}
const SENTRI_OPTIONS: Array<{ value: VehicleSentriStatus; label: string }> = [
  { value: 'pending', label: 'Pendiente' },
  { value: 'registered', label: 'Registrado' },
  { value: 'not_registered', label: 'No registrado' },
  { value: 'expired', label: 'Vencido' },
]

type FormData = {
  publicName: string
  publicSize: string
  luggageCapacity: string
  plate: string
  econNumber: string
  ownerName: string
  vehicleType: string
  brand: string
  model: string
  year: string
  color: string
  capacity: string
  vin: string
  oilType: string
  aquacarClubAmount: string
  sentriStatus: VehicleSentriStatus
  status: string
  notes: string
  lastService: string
  nextService: string
  currentOdometerKm: string
  mxProvider: string
  mxPolicyNumber: string
  mxExpiresAt: string
  usProvider: string
  usPolicyNumber: string
  usExpiresAt: string
}

const emptyForm: FormData = {
  publicName: '', publicSize: '', luggageCapacity: '',
  plate: '',
  econNumber: '',
  ownerName: '',
  vehicleType: '',
  brand: '',
  model: '',
  year: '',
  color: '',
  capacity: '4',
  vin: '',
  oilType: '',
  aquacarClubAmount: '',
  sentriStatus: 'pending',
  status: 'available',
  notes: '',
  lastService: '',
  nextService: '',
  currentOdometerKm: '',
  mxProvider: '',
  mxPolicyNumber: '',
  mxExpiresAt: '',
  usProvider: '',
  usPolicyNumber: '',
  usExpiresAt: '',
}

function VehicleModal({
  vehicle,
  onClose,
  onSaved,
}: {
  vehicle: VehicleDetail | null
  onClose: () => void
  onSaved: () => void
}) {
  const isEdit = !!vehicle
  const [form, setForm] = useState<FormData>(vehicle ? {
    publicName: vehicle.publicName ?? '',
    publicSize: vehicle.publicSize ?? '',
    luggageCapacity: vehicle.luggageCapacity == null ? '' : String(vehicle.luggageCapacity),
    plate: vehicle.plate,
    econNumber: vehicle.econNumber ?? '',
    ownerName: vehicle.ownerName ?? '',
    vehicleType: vehicle.vehicleType ?? '',
    brand: vehicle.brand,
    model: vehicle.model,
    year: String(vehicle.year),
    color: vehicle.color ?? '',
    capacity: String(vehicle.capacity),
    vin: vehicle.vin ?? '',
    oilType: vehicle.oilType ?? '',
    aquacarClubAmount: vehicle.aquacarClubAmount ?? '',
    sentriStatus: vehicle.sentriStatus ?? 'pending',
    status: vehicle.status,
    notes: vehicle.notes ?? '',
    lastService: vehicle.lastService ? vehicle.lastService.slice(0, 10) : '',
    nextService: vehicle.nextService ? vehicle.nextService.slice(0, 10) : '',
    currentOdometerKm: vehicle.currentOdometerKm === null ? '' : String(vehicle.currentOdometerKm),
    mxProvider: vehicle.insurance?.mx?.provider ?? '',
    mxPolicyNumber: vehicle.insurance?.mx?.policyNumber ?? '',
    mxExpiresAt: vehicle.insurance?.mx?.expiresAt ? vehicle.insurance.mx.expiresAt.slice(0, 10) : '',
    usProvider: vehicle.insurance?.us?.provider ?? '',
    usPolicyNumber: vehicle.insurance?.us?.policyNumber ?? '',
    usExpiresAt: vehicle.insurance?.us?.expiresAt ? vehicle.insurance.us.expiresAt.slice(0, 10) : '',
  } : emptyForm)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  function set(k: keyof FormData, v: string) {
    setForm(f => ({ ...f, [k]: v }))
  }

  async function submit() {
    if (!form.plate || !form.brand || !form.model || !form.year || !form.capacity) {
      setError('Placa, marca, modelo, año y capacidad son requeridos.')
      return
    }
    setBusy(true)
    setError('')
    const mxPolicy = form.mxProvider.trim() || form.mxPolicyNumber.trim() || form.mxExpiresAt
      ? {
          provider: form.mxProvider.trim() || undefined,
          policyNumber: form.mxPolicyNumber.trim() || undefined,
          expiresAt: form.mxExpiresAt ? toIso(form.mxExpiresAt) : undefined,
        }
      : undefined
    const usPolicy = form.usProvider.trim() || form.usPolicyNumber.trim() || form.usExpiresAt
      ? {
          provider: form.usProvider.trim() || undefined,
          policyNumber: form.usPolicyNumber.trim() || undefined,
          expiresAt: form.usExpiresAt ? toIso(form.usExpiresAt) : undefined,
        }
      : undefined
    const payload = {
      plate: form.plate.trim().toUpperCase(),
      econNumber: form.econNumber.trim() || undefined,
      ownerName: form.ownerName.trim() || undefined,
      vehicleType: form.vehicleType.trim() || undefined,
      brand: form.brand.trim(),
      model: form.model.trim(),
      year: parseInt(form.year),
      color: form.color.trim() || undefined,
      capacity: parseInt(form.capacity),
      publicName: form.publicName.trim() || null,
      publicSize: form.publicSize || null,
      luggageCapacity: form.luggageCapacity === '' ? null : Number(form.luggageCapacity),
      vin: form.vin.trim() || undefined,
      insurance: mxPolicy || usPolicy ? { mx: mxPolicy, us: usPolicy } : undefined,
      oilType: form.oilType.trim() || undefined,
      aquacarClubAmount: form.aquacarClubAmount ? Number(form.aquacarClubAmount) : undefined,
      sentriStatus: form.sentriStatus,
      status: form.status || undefined,
      notes: form.notes.trim() || undefined,
      lastService: form.lastService ? new Date(form.lastService).toISOString() : undefined,
      nextService: form.nextService ? new Date(form.nextService).toISOString() : undefined,
      currentOdometerKm: form.currentOdometerKm !== '' ? Number(form.currentOdometerKm) : undefined,
    }
    try {
      if (isEdit && vehicle) {
        await api.vehicles.update(vehicle.id, payload)
      } else {
        await api.vehicles.create(payload)
      }
      onSaved()
      onClose()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const input = 'w-full rounded-lg border border-line-control px-3 py-2 text-sm text-divoc-ink placeholder-content-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2'
  const label = 'mb-1 block text-xs font-medium text-slate-500'

  return (
    <Modal title={isEdit ? `Editar ${vehicle!.plate}` : 'Nueva unidad'} onClose={onClose} size="xl">
      {error && (
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-3">
        <Field label="Placa *" className={label}>
          <input className={input} value={form.plate} onChange={e => set('plate', e.target.value)} placeholder="ABC123MX" />
        </Field>
        <Field label="No. económico" className={label}>
          <input className={input} value={form.econNumber} onChange={e => set('econNumber', e.target.value)} placeholder="DIV-001" />
        </Field>
        <Field label="Propietario" className={label}>
          <input className={input} value={form.ownerName} onChange={e => set('ownerName', e.target.value)} placeholder="Comercializadora DIVOC" />
        </Field>
        <Field label="Tipo" className={label}>
          <input className={input} value={form.vehicleType} onChange={e => set('vehicleType', e.target.value)} placeholder="Sedan, Van, Vagoneta" />
        </Field>
        <Field label="Marca *" className={label}>
          <input className={input} value={form.brand} onChange={e => set('brand', e.target.value)} placeholder="Chevrolet" />
        </Field>
        <Field label="Modelo *" className={label}>
          <input className={input} value={form.model} onChange={e => set('model', e.target.value)} placeholder="Suburban" />
        </Field>
        <Field label="Serie" className={label}>
          <input className={input} value={form.vin} onChange={e => set('vin', e.target.value)} placeholder="VIN / serie" />
        </Field>
        <Field label="Año *" className={label}>
          <input type="number" min="1990" max="2100" className={input} value={form.year} onChange={e => set('year', e.target.value)} placeholder="2026" />
        </Field>
        <Field label="Color" className={label}>
          <input className={input} value={form.color} onChange={e => set('color', e.target.value)} placeholder="Negro" />
        </Field>
        <Field label="Capacidad *" className={label}>
          <input type="number" min="1" max="50" className={input} value={form.capacity} onChange={e => set('capacity', e.target.value)} />
        </Field>
        <div className="md:col-span-3 border-t border-line pt-4">
          <h3 className="text-sm font-semibold text-divoc-ink">Presentación en cdivoc.com</h3>
          <p className="mt-1 text-xs text-slate-500">Capture sólo datos verificados. El equipaje corresponde a maletas de cabina con la capacidad de pasajeros indicada; si depende de otra configuración, déjelo por confirmar. No incluya información de clientes.</p>
        </div>
        <Field label="Nombre público (marca y modelo)" className={label}>
          <input maxLength={100} className={input} value={form.publicName} onChange={e => set('publicName', e.target.value)} placeholder="Chevrolet Suburban" />
        </Field>
        <Field label="Tamaño de SUV" className={label}>
          <select className={input} value={form.publicSize} onChange={e => set('publicSize', e.target.value)}>
            <option value="">Por confirmar / no aplica</option><option value="compact">SUV compacta</option><option value="full_size">SUV de tamaño completo</option>
          </select>
        </Field>
        <Field label="Maletas de cabina (máximo 55 × 40 × 25 cm)" className={label}>
          <input type="number" min="0" max="50" step="1" className={input} value={form.luggageCapacity} onChange={e => set('luggageCapacity', e.target.value)} placeholder="Por confirmar" />
        </Field>
        <Field label="Tipo de aceite" className={label}>
          <input className={input} value={form.oilType} onChange={e => set('oilType', e.target.value)} placeholder="Sintetico 5W30" />
        </Field>
        <Field label="Aquacar Club" className={label}>
          <input type="number" min="0" step="0.01" className={input} value={form.aquacarClubAmount} onChange={e => set('aquacarClubAmount', e.target.value)} placeholder="449.00" />
        </Field>
        <Field label="Mantenimiento" className={label}>
          <input type="date" className={input} value={form.lastService} onChange={e => set('lastService', e.target.value)} />
        </Field>
        <Field label="Próximo MTTO" className={label}>
          <input type="date" className={input} value={form.nextService} onChange={e => set('nextService', e.target.value)} />
        </Field>
        <Field label="Odómetro vigente" className={label}>
          <input type="number" min="0" className={input} value={form.currentOdometerKm} onChange={e => set('currentOdometerKm', e.target.value)} placeholder="Kilómetros" />
        </Field>
        <Field label="Registro SENTRI" className={label}>
          <select className={input} value={form.sentriStatus} onChange={e => set('sentriStatus', e.target.value)}>
            {SENTRI_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </Field>
        <Field label="Estado" className={label}>
          <select className={input} value={form.status} onChange={e => set('status', e.target.value)}>
            {STATUSES.map(s => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
          </select>
        </Field>
      </div>

      <div className="mt-4 grid gap-4 border-t border-slate-100 pt-4 md:grid-cols-2">
        <div className="space-y-3 rounded-lg border border-slate-100 p-3">
          <p className="text-xs font-semibold uppercase tracking-widest text-content-secondary">Seguro México</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Aseguradora" className={label}>
              <input className={input} value={form.mxProvider} onChange={e => set('mxProvider', e.target.value)} placeholder="GNP" />
            </Field>
            <Field label="Póliza" className={label}>
              <input className={input} value={form.mxPolicyNumber} onChange={e => set('mxPolicyNumber', e.target.value)} placeholder="150205233503" />
            </Field>
            <Field label="Vencimiento" className={label}>
              <input type="date" className={input} value={form.mxExpiresAt} onChange={e => set('mxExpiresAt', e.target.value)} />
            </Field>
          </div>
        </div>
        <div className="space-y-3 rounded-lg border border-slate-100 p-3">
          <p className="text-xs font-semibold uppercase tracking-widest text-content-secondary">Seguro EUA</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Aseguradora" className={label}>
              <input className={input} value={form.usProvider} onChange={e => set('usProvider', e.target.value)} placeholder="National Unity" />
            </Field>
            <Field label="Póliza" className={label}>
              <input className={input} value={form.usPolicyNumber} onChange={e => set('usPolicyNumber', e.target.value)} placeholder="GNP-527467930" />
            </Field>
            <Field label="Vencimiento" className={label}>
              <input type="date" className={input} value={form.usExpiresAt} onChange={e => set('usExpiresAt', e.target.value)} />
            </Field>
          </div>
        </div>
      </div>

      <div className="mt-4">
        <Field label="Notas" className={label}>
          <textarea rows={2} className={`${input} resize-none`} value={form.notes} onChange={e => set('notes', e.target.value)} placeholder="Observaciones" />
        </Field>
      </div>
      <div className="mt-6 flex justify-end gap-3 border-t border-slate-100 pt-4">
        <button onClick={onClose} className="rounded-lg border border-slate-200 px-5 py-2.5 text-sm text-slate-600 transition hover:border-slate-300">
          Cancelar
        </button>
        <button
          onClick={submit}
          disabled={busy}
          className="flex items-center gap-2 rounded-lg bg-gradient-to-r from-divoc-gold to-divoc-gold-2 px-5 py-2.5 text-sm font-semibold text-divoc-navy transition hover:opacity-90 disabled:opacity-50"
        >
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          {isEdit ? 'Guardar cambios' : 'Crear unidad'}
        </button>
      </div>
    </Modal>
  )
}

function VehiclePhotoImage({
  photoId,
  alt,
  className,
}: {
  photoId: string
  alt: string
  className?: string
}) {
  const [src, setSrc] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let currentUrl: string | null = null
    let cancelled = false
    setSrc(null)
    setFailed(false)

    api.vehiclePhotos.content(photoId)
      .then(blob => {
        if (cancelled) return
        currentUrl = URL.createObjectURL(blob)
        setSrc(currentUrl)
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })

    return () => {
      cancelled = true
      if (currentUrl) URL.revokeObjectURL(currentUrl)
    }
  }, [photoId])

  if (!src || failed) {
    return (
      <span className={`flex items-center justify-center bg-slate-100 text-slate-600 ${className ?? ''}`} aria-label={failed ? `No se pudo cargar ${alt}` : `Cargando ${alt}`}>
        {failed ? <Camera className="h-1/4 w-1/4" /> : <Loader2 className="h-1/4 w-1/4 animate-spin" />}
      </span>
    )
  }

  return <img src={src} alt={alt} className={className} />
}

function PhotoManagerModal({
  vehicle,
  onClose,
  onChanged,
}: {
  vehicle: VehicleDetail
  onClose: () => void
  onChanged: (photos: VehiclePhoto[]) => void
}) {
  const [photos, setPhotos] = useState<VehiclePhoto[]>(vehicle.photos ?? [])
  const [busy, setBusy] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState('')
  const remaining = Math.max(0, 6 - photos.length)

  function commit(next: VehiclePhoto[]) {
    setPhotos(next)
    onChanged(next)
  }

  async function upload(files: FileList | File[]) {
    const incoming = Array.from(files)
    if (!incoming.length) return
    if (incoming.length > remaining) {
      setError(`Puedes agregar ${remaining === 1 ? 'una foto más' : `${remaining} fotos más`} a esta unidad.`)
      return
    }

    setBusy(true)
    setError('')
    let next = [...photos]
    try {
      for (const file of incoming) {
        const dataUrl = await compressVehiclePhoto(file)
        const created = await api.vehiclePhotos.create(vehicle.id, {
          dataUrl,
          originalName: file.name,
        })
        next = [...next, created]
        commit(next)
      }
    } catch (uploadError) {
      setError((uploadError as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function saveOrder(next: VehiclePhoto[]) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const ordered = await api.vehiclePhotos.reorder(vehicle.id, next.map(photo => photo.id))
      commit(ordered)
    } catch (orderError) {
      setError((orderError as Error).message)
    } finally {
      setBusy(false)
    }
  }

  function movePhoto(index: number, direction: -1 | 1) {
    const destination = index + direction
    if (destination < 0 || destination >= photos.length) return
    const next = [...photos]
    ;[next[index], next[destination]] = [next[destination], next[index]]
    void saveOrder(next)
  }

  function makeCover(photo: VehiclePhoto) {
    void saveOrder([photo, ...photos.filter(item => item.id !== photo.id)])
  }

  async function removePhoto(photo: VehiclePhoto) {
    if (busy || !window.confirm('¿Eliminar esta foto de la unidad?')) return
    setBusy(true)
    setError('')
    try {
      await api.vehiclePhotos.delete(vehicle.id, photo.id)
      commit(photos.filter(item => item.id !== photo.id).map((item, index) => ({ ...item, sortOrder: index })))
    } catch (deleteError) {
      setError((deleteError as Error).message)
    } finally {
      setBusy(false)
    }
  }

  function handleInput(event: ChangeEvent<HTMLInputElement>) {
    if (event.target.files) void upload(event.target.files)
    event.target.value = ''
  }

  function handleDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault()
    setDragging(false)
    if (!busy && remaining > 0) void upload(event.dataTransfer.files)
  }

  return (
    <Modal title={`Fotos · ${vehicle.econNumber ?? vehicle.plate}`} onClose={onClose} size="xl">
      <div className="flex flex-col gap-4">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
          <div>
            <p className="text-sm font-semibold text-divoc-ink">Galería del vehículo</p>
            <p className="mt-1 max-w-2xl text-xs leading-5 text-slate-500">
              La primera imagen será la portada en Flotilla. Las fotos se optimizan automáticamente antes de guardarse.
            </p>
          </div>
          <span className="shrink-0 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">{photos.length} / 6 fotos</span>
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {remaining > 0 && (
          <label
            onDragEnter={() => setDragging(true)}
            onDragLeave={() => setDragging(false)}
            onDragOver={event => event.preventDefault()}
            onDrop={handleDrop}
            className={`group flex min-h-36 cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-5 text-center transition ${
              dragging ? 'border-divoc-gold bg-divoc-gold/10' : 'border-slate-200 bg-slate-50 hover:border-divoc-gold hover:bg-divoc-gold/5'
            } ${busy ? 'pointer-events-none opacity-60' : ''}`}
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-content-accent shadow-sm">
              {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <UploadCloud className="h-5 w-5" />}
            </span>
            <span className="mt-3 text-sm font-semibold text-divoc-ink">{busy ? 'Procesando fotografías…' : 'Arrastra fotos aquí o selecciónalas'}</span>
            <span className="mt-1 text-xs text-slate-500">JPG, PNG o WebP · hasta {remaining} {remaining === 1 ? 'imagen' : 'imágenes'} · máximo 12 MB cada una</span>
            <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" disabled={busy} onChange={handleInput} />
          </label>
        )}

        {photos.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {photos.map((photo, index) => (
              <article key={photo.id} className={`overflow-hidden rounded-xl border bg-white ${index === 0 ? 'border-divoc-gold shadow-gold' : 'border-slate-200'}`}>
                <div className="relative aspect-[4/3] bg-slate-100">
                  <VehiclePhotoImage photoId={photo.id} alt={`${vehicle.brand} ${vehicle.model}, foto ${index + 1}`} className="h-full w-full object-contain" />
                  {index === 0 && (
                    <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-divoc-gold px-2 py-1 text-ops-caption font-bold text-divoc-navy shadow-sm">
                      <Star className="h-3 w-3 fill-current" /> Portada
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-slate-100 p-2">
                  <p className="min-w-0 truncate text-ops-caption text-slate-500" title={photo.originalName ?? `Foto ${index + 1}`}>
                    {photo.originalName ?? `Foto ${index + 1}`}
                  </p>
                  <div className="flex shrink-0 items-center gap-1">
                    {index > 0 && (
                      <button type="button" onClick={() => makeCover(photo)} disabled={busy} title="Hacer portada" aria-label="Hacer foto de portada" className="rounded-md border border-divoc-gold/40 p-1.5 text-content-accent transition hover:bg-divoc-gold/10 disabled:opacity-40">
                        <Star className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button type="button" onClick={() => movePhoto(index, -1)} disabled={busy || index === 0} title={index === 1 ? 'Hacer portada' : 'Mover a la izquierda'} aria-label={index === 1 ? 'Hacer portada' : 'Mover foto a la izquierda'} className="rounded-md border border-slate-200 p-1.5 text-slate-500 transition hover:border-divoc-gold hover:text-content-accent disabled:cursor-not-allowed disabled:opacity-30">
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <button type="button" onClick={() => movePhoto(index, 1)} disabled={busy || index === photos.length - 1} title="Mover a la derecha" aria-label="Mover foto a la derecha" className="rounded-md border border-slate-200 p-1.5 text-slate-500 transition hover:border-divoc-gold hover:text-content-accent disabled:cursor-not-allowed disabled:opacity-30">
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                    <button type="button" onClick={() => void removePhoto(photo)} disabled={busy} title="Eliminar foto" aria-label="Eliminar foto" className="rounded-md border border-red-100 p-1.5 text-red-500 transition hover:border-red-300 hover:bg-red-50 disabled:opacity-40">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 bg-white px-6 py-8 text-center">
            <Camera className="mx-auto h-8 w-8 text-slate-600" />
            <p className="mt-2 text-sm font-semibold text-divoc-ink">Esta unidad todavía no tiene fotografías</p>
          </div>
        )}

        <div className="flex justify-end border-t border-slate-100 pt-4">
          <button type="button" onClick={onClose} className="rounded-lg bg-divoc-navy px-5 py-2.5 text-sm font-semibold text-white transition hover:opacity-90">Listo</button>
        </div>
      </div>
    </Modal>
  )
}

export default function Flotilla() {
  const connectionState = useOpsConnectionState()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [vehicles, setVehicles] = useState<VehicleSummary[]>([])
  const [summary, setSummary] = useState<FleetSummary | null>(null)
  const [activeRecords, setActiveRecords] = useState<PatrimonialRecord[]>([])
  const [status, setStatus] = useState('')
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [selectedDetail, setSelectedDetail] = useState<VehicleDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [detailLoading, setDetailLoading] = useState(false)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState<VehicleDetail | null | 'new'>(null)
  const [managingPhotos, setManagingPhotos] = useState<VehicleDetail | null>(null)

  const load = useCallback(() => {
    setLoading(true)
    setError('')
    const params: Record<string, string | number> = { page: 1, limit: 100 }
    if (status) params.status = status
    Promise.all([
      api.vehicles.list(params),
      api.vehicles.summary(),
      api.patrimonial.list({ active: true, page: 1, limit: 100 }),
    ])
      .then(([vehicleResult, summaryResult, patrimonialResult]) => {
        setVehicles(vehicleResult.data)
        setSummary(summaryResult)
        setActiveRecords(patrimonialResult.data)
        setSelectedId(current => selectInitialVehicle(vehicleResult, patrimonialResult.data, current))
      })
      .catch(e => setError(e.message))
      .finally(() => setLoading(false))
  }, [status])

  useEffect(() => { load() }, [load])
  useRealtimeRefresh(['vehicles', 'vehicle-expenses', 'patrimonial', 'fuel-logs'], load, { connectionState })

  useEffect(() => {
    const unitId = searchParams.get('unit')
    if (unitId && vehicles.some(vehicle => vehicle.id === unitId)) setSelectedId(unitId)
  }, [searchParams, vehicles])

  useEffect(() => {
    if (!selectedId) {
      setSelectedDetail(null)
      return
    }
    setDetailLoading(true)
    api.vehicles.get(selectedId)
      .then(({ vehicle }) => setSelectedDetail(vehicle))
      .catch(() => setSelectedDetail(null))
      .finally(() => setDetailLoading(false))
  }, [selectedId])

  const activeByVehicle = useMemo(
    () => new Map(activeRecords.map(record => [record.vehicle.id, record])),
    [activeRecords],
  )
  const overdueRecords = useMemo(
    () => activeRecords.filter(record => isPatrimonialOverdue(record)),
    [activeRecords],
  )
  const readyRecords = useMemo(
    () => activeRecords.filter(record => record.status === 'ready_for_release'),
    [activeRecords],
  )
  const selected = selectedDetail?.id === selectedId
    ? selectedDetail
    : vehicles.find(vehicle => vehicle.id === selectedId) ?? null
  const selectedActiveRecord = selected ? activeByVehicle.get(selected.id) : undefined
  const visibleVehicles = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase('es-MX')
    if (!normalized) return vehicles
    return vehicles.filter(vehicle => [
      vehicle.plate,
      vehicle.econNumber,
      vehicle.brand,
      vehicle.model,
      String(vehicle.year),
    ].some(value => value?.toLocaleLowerCase('es-MX').includes(normalized)))
  }, [query, vehicles])

  function openPatrimonial(vehicleId: string) {
    navigate(patrimonialRecordUrl(vehicleId))
  }

  function updateVehiclePhotos(vehicleId: string, photos: VehiclePhoto[]) {
    setVehicles(current => current.map(vehicle =>
      vehicle.id === vehicleId ? { ...vehicle, photos: photos.slice(0, 1) } : vehicle,
    ))
    setSelectedDetail(current => current?.id === vehicleId ? { ...current, photos } : current)
  }

  async function openEdit(vehicleId: string) {
    try {
      const { vehicle } = await api.vehicles.get(vehicleId)
      setEditing(vehicle)
    } catch { /* ignore */ }
  }

  async function openPhotoManager(vehicleId: string, open: (vehicle: VehicleDetail) => void) {
    try {
      const { vehicle } = await api.vehicles.get(vehicleId)
      setSelectedDetail(vehicle)
      open(vehicle)
    } catch (e) {
      setError((e as Error).message)
    }
  }

  // Deep-link from the global search bar (?open=<id>)
  useEffect(() => {
    const openId = searchParams.get('open')
    if (!openId) return
    setSelectedId(openId)
    openEdit(openId)
    setSearchParams(prev => { prev.delete('open'); return prev }, { replace: true })
  }, [searchParams, setSearchParams])

  return (
    <div className="min-h-full text-divoc-ink">
      <header className="shrink-0 border-b border-white/70 bg-[#d9e9f2]/95 px-5 py-4 lg:px-6">
        <div className="mx-auto flex max-w-[1600px] flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-ops-caption font-semibold uppercase tracking-[0.22em] text-content-secondary">Operación</p>
            <h1 className="mt-0.5 text-ops-page text-divoc-ink">Flotilla</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <ExportButtons reportKey="vehicles" params={status ? { status } : {}} compact />
            <select
              value={status}
              onChange={e => setStatus(e.target.value)}
              className="rounded-lg border border-line-control bg-white px-3 py-2 text-sm text-divoc-ink outline-none transition focus:border-focus focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
            >
              <option value="">Todos los estados</option>
              {STATUSES.map(s => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
            </select>
            <button
              onClick={() => setEditing('new')}
              className="flex items-center gap-2 rounded-lg bg-divoc-gold px-4 py-2 text-sm font-semibold text-divoc-navy shadow-gold transition hover:bg-divoc-gold-2"
            >
              <Plus className="h-4 w-4" />
              Nueva unidad
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1600px] px-4 py-4 sm:px-6 lg:px-6 lg:py-4">
        {(overdueRecords.length > 0 || readyRecords.length > 0) && (
          <div className="mb-2 flex shrink-0 flex-col gap-2 lg:flex-row">
            {overdueRecords.length > 0 && (
              <AlertPanel
                tone="red"
                icon={<AlertCircle className="h-5 w-5" />}
                title="Intervenciones vencidas"
                count={overdueRecords.length}
                records={overdueRecords}
                onOpen={openPatrimonial}
              />
            )}
            {readyRecords.length > 0 && (
              <AlertPanel
                tone="emerald"
                icon={<CheckCircle2 className="h-5 w-5" />}
                title="Unidades listas para liberar"
                count={readyRecords.length}
                records={readyRecords}
                onOpen={openPatrimonial}
              />
            )}
          </div>
        )}

        {error && (
          <div className="mb-3 flex shrink-0 items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">
            <AlertCircle className="h-4 w-4" />
            {error}
          </div>
        )}

        {loading ? (
          <div className="flex min-h-[28rem] items-center justify-center rounded-lg border border-slate-200 bg-white shadow-sm lg:min-h-0 lg:flex-1">
            <Loader2 className="h-8 w-8 animate-spin text-content-accent" />
          </div>
        ) : !vehicles.length ? (
          <div className="rounded-lg border border-slate-200 bg-white p-10 text-center shadow-sm lg:flex-1">
            {/* Decorative empty-state illustration: the message below carries the information. */}
            <Car className="mx-auto h-10 w-10 text-slate-600" />
            <p className="mt-3 font-semibold text-divoc-ink">Sin vehículos registrados</p>
            <p className="mt-1 text-sm text-slate-500">Agrega la primera unidad al inventario operativo.</p>
          </div>
        ) : (
          <>
            <section className="mb-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
              <KpiTile icon={<Car />} label="Activas" value={summary ? `${summary.fleet.active} / ${summary.fleet.total}` : `${vehicles.length}`} sublabel={`${summary?.fleet.available ?? 0} disponibles`} progress={percentage(summary?.fleet.active, summary?.fleet.total)} />
              <KpiTile icon={<Gauge />} label="Disponibilidad" value={`${summary?.fleet.availabilityPct ?? 0}%`} sublabel={`${summary?.fleet.inService ?? 0} en servicio`} progress={summary?.fleet.availabilityPct ?? 0} tone="emerald" />
              <KpiTile icon={<Wrench />} label="Intervenciones" value={`${summary?.interventions.active ?? activeRecords.length}`} sublabel={`${summary?.interventions.overdue ?? overdueRecords.length} vencidas`} progress={percentage(summary?.interventions.active, summary?.fleet.active)} tone={summary?.interventions.overdue ? 'red' : 'gold'} />
              <KpiTile icon={<Wallet />} label="Ingreso mensual" value={fmt.currency(summary?.economics.monthlyRevenue ?? 0)} sublabel={`${summary?.economics.completedTripsThisMonth ?? 0} viajes cerrados`} progress={percentage(summary?.economics.monthlyRevenue, (summary?.economics.monthlyRevenue ?? 0) + (summary?.economics.estimatedIdleOpportunity ?? 0))} tone="emerald" />
              <KpiTile icon={<TrendingUp />} label="Oportunidad" value={fmt.currency(summary?.economics.estimatedIdleOpportunity ?? 0)} sublabel="Estimado por ociosidad" progress={percentage(summary?.economics.estimatedIdleOpportunity, (summary?.economics.monthlyRevenue ?? 0) + (summary?.economics.estimatedIdleOpportunity ?? 0))} />
            </section>

            <section className="mb-3 grid grid-cols-1 gap-3 xl:grid-cols-12">
              <FleetStatusOverview summary={summary} />
              <PlanningOverview vehicle={selected} />
              <EconomicsOverview summary={summary} />
            </section>

            <section className="grid grid-cols-1 items-start gap-3 xl:grid-cols-[280px_minmax(0,1fr)]">
              <VehicleInventory
                vehicles={visibleVehicles}
                query={query}
                onQueryChange={setQuery}
                selectedId={selected?.id ?? null}
                activeByVehicle={activeByVehicle}
                onSelect={setSelectedId}
              />
              <VehicleProfile
                vehicle={selected}
                activeRecord={selectedActiveRecord}
                detailLoading={detailLoading}
                onEdit={() => selected && openEdit(selected.id)}
                onOpenPatrimonial={() => selected && openPatrimonial(selected.id)}
                onManagePhotos={() => selected && openPhotoManager(selected.id, setManagingPhotos)}
                onOpenPerformance={() => selected && navigate(`/flotilla/${selected.id}/rendimiento`)}
              />
            </section>
          </>
        )}
      </main>

      {editing !== null && (
        <VehicleModal
          vehicle={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={load}
        />
      )}
      {managingPhotos && (
        <PhotoManagerModal
          vehicle={managingPhotos}
          onClose={() => setManagingPhotos(null)}
          onChanged={photos => updateVehiclePhotos(managingPhotos.id, photos)}
        />
      )}
    </div>
  )
}

function selectInitialVehicle(
  vehicleResult: Paginated<VehicleSummary>,
  patrimonialRecords: PatrimonialRecord[],
  current: string | null,
) {
  if (current && vehicleResult.data.some(vehicle => vehicle.id === current)) return current
  const overdue = patrimonialRecords.find(record =>
    isPatrimonialOverdue(record) && vehicleResult.data.some(vehicle => vehicle.id === record.vehicle.id),
  )
  if (overdue) return overdue.vehicle.id
  return vehicleResult.data.find(vehicle => vehicle.status === 'available')?.id
    ?? vehicleResult.data[0]?.id
    ?? null
}

function Field({ label, className, children }: { label: string; className: string; children: ReactNode }) {
  return (
    <label>
      <span className={className}>{label}</span>
      {children}
    </label>
  )
}

function KpiTile({
  icon,
  label,
  value,
  sublabel,
  progress,
  tone = 'gold',
}: {
  icon: ReactElement
  label: string
  value: string
  sublabel: string
  progress: number
  tone?: 'gold' | 'red' | 'emerald'
}) {
  const toneClasses = {
    gold: { icon: 'bg-divoc-gold/10 text-content-accent', bar: 'bg-divoc-gold' },
    red: { icon: 'bg-red-50 text-red-600', bar: 'bg-red-500' },
    emerald: { icon: 'bg-emerald-50 text-emerald-700', bar: 'bg-emerald-500' },
  }[tone]
  const safeProgress = Math.max(0, Math.min(100, progress))
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
      <div className="flex items-start gap-3">
        <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg [&_svg]:h-[18px] [&_svg]:w-[18px] ${toneClasses.icon}`}>
          {icon}
        </div>
        <div className="min-w-0">
          <p className="text-ops-caption font-semibold uppercase tracking-[0.1em] text-content-secondary">{label}</p>
          <p className="mt-0.5 truncate text-xl font-bold leading-6 text-divoc-ink">{value}</p>
          <p className="mt-0.5 truncate text-ops-caption text-slate-500">{sublabel}</p>
        </div>
      </div>
      <div className="mt-3 flex items-center gap-2">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200">
          <div className={`h-full rounded-full transition-[width] duration-500 ${toneClasses.bar}`} style={{ width: `${safeProgress}%` }} />
        </div>
        <span className="w-8 text-right text-ops-caption font-semibold text-slate-600">{Math.round(safeProgress)}%</span>
      </div>
    </div>
  )
}

function FleetStatusOverview({ summary }: { summary: FleetSummary | null }) {
  const total = summary?.fleet.total ?? 0
  const available = summary?.fleet.available ?? 0
  const inService = summary?.fleet.inService ?? 0
  const interventions = summary?.interventions.active ?? 0
  const availableStop = percentage(available, total)
  const serviceStop = availableStop + percentage(inService, total)
  const interventionStop = Math.min(100, serviceStop + percentage(interventions, total))
  const donut = `conic-gradient(#47ad74 0 ${availableStop}%, #94a3b8 ${availableStop}% ${serviceStop}%, #c9a961 ${serviceStop}% ${interventionStop}%, #e2e8f0 ${interventionStop}% 100%)`

  return (
    <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm xl:col-span-4">
      <PanelTitle icon={<Car />} title="Estado operativo" />
      <div className="mt-3 flex flex-wrap items-center justify-around gap-5">
        <div className="relative h-32 w-32 shrink-0 rounded-full" style={{ background: donut }}>
          <div className="absolute inset-[17px] flex flex-col items-center justify-center rounded-full bg-white shadow-inner">
            <span className="text-2xl font-bold text-divoc-ink">{total}</span>
            <span className="text-ops-caption text-slate-500">unidades</span>
          </div>
        </div>
        <div className="min-w-0 space-y-3 text-xs">
          <Legend color="bg-emerald-500" value={available} label="disponibles" />
          <Legend color="bg-slate-400" value={inService} label="en servicio" />
          <Legend color="bg-divoc-gold" value={interventions} label="en intervención" />
        </div>
      </div>
    </section>
  )
}

function PlanningOverview({ vehicle }: { vehicle: VehicleSummary | VehicleDetail | null }) {
  const insurance = vehicle && 'insurance' in vehicle ? vehicle.insurance : null
  const rows = [
    { icon: <CalendarClock />, label: 'Próximo mtto', value: vehicle?.nextService ? fmt.date(vehicle.nextService) : 'Pendiente', pending: !vehicle?.nextService },
    { icon: <ShieldCheck />, label: 'Seguro México', value: insurance?.mx?.expiresAt ? `Vence ${fmt.date(insurance.mx.expiresAt)}` : 'Sin datos', pending: !insurance?.mx?.expiresAt },
    { icon: <ShieldCheck />, label: 'Seguro EUA', value: insurance?.us?.expiresAt ? `Vence ${fmt.date(insurance.us.expiresAt)}` : 'Sin datos', pending: !insurance?.us?.expiresAt },
    { icon: <BadgeCheck />, label: 'Registro SENTRI', value: vehicle ? SENTRI_LABELS[vehicle.sentriStatus] : 'Pendiente', pending: vehicle?.sentriStatus !== 'registered' },
    { icon: <Droplets />, label: 'Aquacar Club', value: vehicle?.aquacarClubAmount ? fmt.currencyDecimal(vehicle.aquacarClubAmount) : 'Pendiente', pending: !vehicle?.aquacarClubAmount },
  ]

  return (
    <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm xl:col-span-4">
      <PanelTitle icon={<CalendarDays />} title="Planeación y cumplimiento" />
      <div className="mt-2 divide-y divide-slate-100">
        {rows.map(row => (
          <div key={row.label} className="grid grid-cols-[18px_minmax(0,1fr)] items-center gap-x-2 gap-y-1 py-2 text-ops-caption sm:grid-cols-[18px_minmax(0,1fr)_minmax(0,1fr)]">
            <span className="text-slate-600 [&_svg]:h-3.5 [&_svg]:w-3.5">{row.icon}</span>
            <span className="break-words text-slate-600">{row.label}</span>
            <span className={`col-start-2 break-words font-semibold sm:col-start-auto sm:text-right ${row.pending ? 'text-amber-700' : 'text-divoc-ink'}`}>{row.value}</span>
          </div>
        ))}
      </div>
    </section>
  )
}

function EconomicsOverview({ summary }: { summary: FleetSummary | null }) {
  const revenue = summary?.economics.monthlyRevenue ?? 0
  const costs = summary?.economics.aquacarMonthlyCost ?? 0
  const utility = revenue - costs
  const opportunity = summary?.economics.estimatedIdleOpportunity ?? 0
  const values = [revenue, costs, Math.max(0, utility), opportunity]
  const max = Math.max(...values, 1)
  const metrics = [
    { label: 'Ingresos', value: revenue, color: 'text-emerald-700', bar: 'bg-emerald-500' },
    { label: 'Costos', value: costs, color: 'text-divoc-ink', bar: 'bg-slate-400' },
    { label: 'Utilidad', value: utility, color: utility >= 0 ? 'text-emerald-700' : 'text-red-600', bar: utility >= 0 ? 'bg-emerald-500' : 'bg-red-500' },
    { label: 'Oportunidad', value: opportunity, color: 'text-amber-700', bar: 'bg-divoc-gold' },
  ]

  return (
    <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm xl:col-span-4">
      <PanelTitle icon={<BarChart3 />} title="Desempeño económico" />
      <div className="mt-3 grid grid-cols-2 gap-y-4 divide-x divide-slate-200 sm:grid-cols-4">
        {metrics.map(metric => (
          <div key={metric.label} className="px-2 text-center first:pl-0 last:pr-0">
            <p className="truncate text-ops-caption text-slate-500">{metric.label}</p>
            <p className={`mt-0.5 truncate text-sm font-bold ${metric.color}`}>{fmt.currency(metric.value)}</p>
          </div>
        ))}
      </div>
      <div className="mt-3 flex h-16 items-end gap-3 border-b border-slate-200 px-3">
        {metrics.map(metric => (
          <div key={metric.label} className="flex h-full min-w-0 flex-1 flex-col justify-end text-center">
            <span className="mb-1 truncate text-ops-caption font-semibold text-slate-600">{fmt.currency(metric.value)}</span>
            <div className={`mx-auto w-8 max-w-full rounded-t ${metric.bar}`} style={{ height: `${Math.max(metric.value > 0 ? 7 : 2, Math.abs(metric.value) / max * 40)}px` }} />
          </div>
        ))}
      </div>
    </section>
  )
}

function PanelTitle({ icon, title }: { icon: ReactElement; title: string }) {
  return (
    <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
      <span className="text-content-accent [&_svg]:h-[18px] [&_svg]:w-[18px]">{icon}</span>
      <h2 className="text-sm font-bold text-divoc-ink">{title}</h2>
    </div>
  )
}

function Legend({ color, value, label }: { color: string; value: number; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className={`h-3 w-3 shrink-0 rounded-full ${color}`} />
      <span><strong className="text-divoc-ink">{value}</strong> <span className="text-slate-500">{label}</span></span>
    </div>
  )
}

function VehicleInventory({
  vehicles,
  query,
  onQueryChange,
  selectedId,
  activeByVehicle,
  onSelect,
}: {
  vehicles: VehicleSummary[]
  query: string
  onQueryChange: (value: string) => void
  selectedId: string | null
  activeByVehicle: Map<string, PatrimonialRecord>
  onSelect: (id: string) => void
}) {
  const listRef = useRef<HTMLDivElement>(null)
  const selectedIndex = vehicles.findIndex(vehicle => vehicle.id === selectedId)
  const canNavigate = vehicles.length > 1

  useEffect(() => {
    const list = listRef.current
    const selectedRow = list?.querySelector<HTMLElement>('[data-selected="true"]')
    if (!list || !selectedRow) return

    const listRect = list.getBoundingClientRect()
    const rowRect = selectedRow.getBoundingClientRect()
    const visibleTop = Math.max(listRect.top, 8)
    const visibleBottom = Math.min(listRect.bottom, window.innerHeight - 8)

    if (rowRect.top < visibleTop) {
      list.scrollTop -= visibleTop - rowRect.top
    } else if (rowRect.bottom > visibleBottom) {
      list.scrollTop += rowRect.bottom - visibleBottom
    }
  }, [selectedId])

  function navigateUnits(direction: -1 | 1) {
    if (!vehicles.length) return
    const origin = selectedIndex >= 0 ? selectedIndex : direction === 1 ? -1 : 0
    const nextIndex = (origin + direction + vehicles.length) % vehicles.length
    const nextVehicle = vehicles[nextIndex]
    if (nextVehicle) onSelect(nextVehicle.id)
  }

  return (
    <aside className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 shadow-sm xl:sticky xl:top-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ListFilter className="h-[18px] w-[18px] text-content-accent" />
          <h2 className="text-sm font-bold text-divoc-ink">Inventario operativo</h2>
        </div>
        <nav aria-label="Navegar entre unidades" className="inline-flex h-7 shrink-0 items-center overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
          <button
            type="button"
            onClick={() => navigateUnits(-1)}
            disabled={!canNavigate}
            aria-label="Unidad anterior"
            title="Unidad anterior"
            className="flex h-full w-7 items-center justify-center text-slate-500 transition hover:bg-divoc-gold/10 hover:text-content-accent disabled:cursor-not-allowed disabled:opacity-30"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <span aria-live="polite" className="min-w-[42px] border-x border-slate-200 px-1.5 text-center text-ops-caption font-bold tabular-nums text-slate-600">
            {vehicles.length ? `${selectedIndex >= 0 ? selectedIndex + 1 : '–'} / ${vehicles.length}` : '0 / 0'}
          </span>
          <button
            type="button"
            onClick={() => navigateUnits(1)}
            disabled={!canNavigate}
            aria-label="Unidad siguiente"
            title="Unidad siguiente"
            className="flex h-full w-7 items-center justify-center text-slate-500 transition hover:bg-divoc-gold/10 hover:text-content-accent disabled:cursor-not-allowed disabled:opacity-30"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </nav>
      </div>
      <label className="relative mt-3 block">
        <span className="sr-only">Buscar unidad</span>
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-600" />
        <input
          value={query}
          onChange={event => onQueryChange(event.target.value)}
          className="h-9 w-full rounded-lg border border-line-control bg-white pl-9 pr-3 text-xs text-divoc-ink outline-none placeholder:text-slate-600 focus:border-focus focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-1"
          placeholder="Buscar unidad..."
        />
      </label>
      <div ref={listRef} className="mt-2 max-h-[580px] space-y-1.5 overflow-y-auto pr-0.5">
        {vehicles.map(vehicle => {
          const activeRecord = activeByVehicle.get(vehicle.id)
          const overdue = activeRecord ? isPatrimonialOverdue(activeRecord) : false
          return (
            <button
              key={vehicle.id}
              data-selected={vehicle.id === selectedId}
              onClick={() => onSelect(vehicle.id)}
              className={`flex w-full items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left transition ${
                vehicle.id === selectedId
                  ? 'border-divoc-gold bg-divoc-gold/10 shadow-sm'
                  : 'border-slate-100 bg-slate-50/70 hover:border-divoc-gold/50 hover:bg-white'
              }`}
            >
              <span className="flex h-9 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-100 bg-white text-slate-600 shadow-sm">
                {vehicle.photos?.[0]
                  ? <VehiclePhotoImage photoId={vehicle.photos[0].id} alt={`${vehicle.brand} ${vehicle.model}`} className="h-full w-full object-cover" />
                  : <Car className="h-4 w-4" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-mono text-ops-caption font-bold text-divoc-ink">{vehicle.econNumber ?? vehicle.plate}</span>
                <span className="block truncate text-ops-caption text-slate-500">{vehicle.brand} {vehicle.model} · {vehicle.year}</span>
              </span>
              {activeRecord ? (
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-ops-caption font-semibold ${overdue ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-700'}`}>{overdue ? 'Vencida' : 'Intervención'}</span>
              ) : (
                <StatusBadge status={vehicle.status} variant="vehicle" />
              )}
            </button>
          )
        })}
        {!vehicles.length && <p className="px-3 py-8 text-center text-xs text-slate-500">No hay unidades que coincidan.</p>}
      </div>
    </aside>
  )
}

function VehicleProfile({
  vehicle,
  activeRecord,
  detailLoading,
  onEdit,
  onOpenPatrimonial,
  onManagePhotos,
  onOpenPerformance,
}: {
  vehicle: VehicleSummary | VehicleDetail | null
  activeRecord?: PatrimonialRecord
  detailLoading: boolean
  onEdit: () => void
  onOpenPatrimonial: () => void
  onManagePhotos: () => void
  onOpenPerformance: () => void
}) {
  if (!vehicle) return null
  const vin = 'vin' in vehicle ? vehicle.vin : null
  const notes = 'notes' in vehicle ? vehicle.notes : null
  const insurance = 'insurance' in vehicle ? vehicle.insurance : null
  const identity = [
    ['Propietario', vehicle.ownerName],
    ['Tipo', vehicle.vehicleType],
    ['Modelo', `${vehicle.brand} ${vehicle.model}`],
    ['Serie', vin],
    ['Año', String(vehicle.year)],
    ['Color', vehicle.color],
    ['Placas', vehicle.plate],
    ['Capacidad', `${vehicle.capacity} pax`],
  ] as const
  const compliance = [
    ['SENTRI', SENTRI_LABELS[vehicle.sentriStatus]],
    ['Aceite', vehicle.oilType],
    ['Mantenimiento', vehicle.lastService ? fmt.date(vehicle.lastService) : null],
    ['Próximo mtto', vehicle.nextService ? fmt.date(vehicle.nextService) : null],
    ['Aquacar Club', vehicle.aquacarClubAmount ? fmt.currencyDecimal(vehicle.aquacarClubAmount) : null],
    ['Registro SENTRI', SENTRI_LABELS[vehicle.sentriStatus]],
  ] as const
  const overdue = activeRecord ? isPatrimonialOverdue(activeRecord) : false

  return (
    <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-col gap-3 border-b border-slate-100 pb-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-mono text-xl font-bold text-divoc-ink">{vehicle.econNumber ?? vehicle.plate}</h2>
            <StatusBadge status={vehicle.status} variant="vehicle" />
          </div>
          <p className="mt-0.5 text-xs text-slate-500">{vehicle.brand} {vehicle.model} · {vehicle.year} · Placas {vehicle.plate}</p>
        </div>
        <button
          onClick={onEdit}
          className="inline-flex h-9 items-center justify-center gap-2 self-start rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-divoc-ink transition hover:border-divoc-gold hover:text-content-accent"
        >
          {detailLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Edit3 className="h-4 w-4" />}
          Editar
        </button>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2 2xl:grid-cols-12">
        <VehicleGallery vehicle={vehicle} onManage={onManagePhotos} />

        <div className="space-y-3 2xl:col-span-4">
          <InfoCard icon={<Car />} title="Identidad del vehículo">
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {identity.map(([label, value], index) => (
                <DetailTile key={label} label={label} value={valueOrPending(value)} wide={index === 0 || index === 3} />
              ))}
            </div>
          </InfoCard>
          <InfoCard icon={<ShieldCheck />} title="Seguros">
            <div className="grid gap-2 sm:grid-cols-2">
              <InsurancePolicyCard title="Seguro México" policy={insurance?.mx} />
              <InsurancePolicyCard title="Seguro EUA" policy={insurance?.us} />
            </div>
          </InfoCard>
        </div>

        <div className="space-y-3 lg:col-span-2 2xl:col-span-4">
          <InfoCard icon={<Activity />} title="Estado operativo">
            <div className="grid gap-2 sm:grid-cols-[1fr_180px]">
              <div className="flex min-h-[54px] flex-wrap items-center gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2">
                <StatusBadge status={vehicle.status} variant="vehicle" />
                {activeRecord ? (
                  <button onClick={onOpenPatrimonial} className={`rounded-full px-2.5 py-1 text-ops-caption font-semibold ${overdue ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-700'}`}>
                    {PATRIMONIAL_TYPE_LABELS[activeRecord.type]}
                  </button>
                ) : (
                  <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-ops-caption font-semibold text-emerald-700">Sin intervención activa</span>
                )}
              </div>
              <DetailTile label="Notas" value={valueOrPending(notes)} />
            </div>
          </InfoCard>
          <InfoCard icon={<Wrench />} title="Mantenimiento y cumplimiento">
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {compliance.map(([label, value]) => <DetailTile key={label} label={label} value={valueOrPending(value)} />)}
            </div>
          </InfoCard>
          <VehicleBalanceCard vehicleId={vehicle.id} />
        </div>
      </div>

      <div className="mt-3">
        <PerformanceSummaryCard vehicleId={vehicle.id} onOpenFull={onOpenPerformance} />
      </div>
    </section>
  )
}

function VehicleGallery({
  vehicle,
  onManage,
}: {
  vehicle: VehicleSummary | VehicleDetail
  onManage: () => void
}) {
  const photos = vehicle.photos ?? []
  const [activeIndex, setActiveIndex] = useState(0)

  useEffect(() => {
    setActiveIndex(0)
  }, [vehicle.id, photos[0]?.id])

  useEffect(() => {
    setActiveIndex(current => Math.min(current, Math.max(photos.length - 1, 0)))
  }, [photos.length])

  const activePhoto = photos[activeIndex]

  return (
    <section className="rounded-lg border border-slate-200 p-3 lg:min-h-[390px] 2xl:col-span-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-content-accent">
          <Camera className="h-4 w-4" />
          <h3 className="text-xs font-bold text-divoc-ink">Vista del vehículo</h3>
        </div>
        <button type="button" onClick={onManage} className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2 py-1 text-ops-caption font-semibold text-slate-600 transition hover:border-divoc-gold hover:text-content-accent">
          <ImagePlus className="h-3.5 w-3.5" />
          Fotos
        </button>
      </div>

      {activePhoto ? (
        <>
          <div className="group relative aspect-[4/3] overflow-hidden rounded-lg border border-slate-100 bg-gradient-to-br from-slate-50 to-slate-100">
            <VehiclePhotoImage photoId={activePhoto.id} alt={`${vehicle.brand} ${vehicle.model}, vista ${activeIndex + 1}`} className="h-full w-full object-contain" />
            <span className="absolute right-2 top-2 rounded-full bg-white/90 px-2 py-1 text-ops-caption font-bold text-divoc-ink shadow-sm backdrop-blur">{vehicle.year}</span>
            {photos.length > 1 && (
              <>
                <button type="button" onClick={() => setActiveIndex(index => (index - 1 + photos.length) % photos.length)} aria-label="Foto anterior" className="absolute left-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-divoc-ink opacity-0 shadow-md transition hover:bg-white group-hover:opacity-100 focus:opacity-100">
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button type="button" onClick={() => setActiveIndex(index => (index + 1) % photos.length)} aria-label="Foto siguiente" className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-divoc-ink opacity-0 shadow-md transition hover:bg-white group-hover:opacity-100 focus:opacity-100">
                  <ChevronRight className="h-4 w-4" />
                </button>
                <span className="absolute bottom-2 right-2 rounded-full bg-divoc-navy/80 px-2 py-1 text-ops-caption font-semibold text-white backdrop-blur">{activeIndex + 1} / {photos.length}</span>
              </>
            )}
          </div>
          <div className="mt-2 grid grid-cols-6 gap-1.5">
            {photos.map((photo, index) => (
              <button key={photo.id} type="button" onClick={() => setActiveIndex(index)} aria-label={`Ver foto ${index + 1}`} aria-current={activeIndex === index} className={`aspect-[4/3] overflow-hidden rounded-md border-2 bg-slate-50 transition ${activeIndex === index ? 'border-divoc-gold shadow-sm' : 'border-transparent hover:border-slate-300'}`}>
                <VehiclePhotoImage photoId={photo.id} alt="" className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
        </>
      ) : (
        <button type="button" onClick={onManage} className="flex min-h-[330px] w-full flex-col items-center justify-center rounded-lg border-2 border-dashed border-slate-200 bg-slate-50 px-6 text-center transition hover:border-divoc-gold hover:bg-divoc-gold/5">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white text-content-accent shadow-sm">
            <ImagePlus className="h-6 w-6" />
          </span>
          <span className="mt-4 text-sm font-semibold text-divoc-ink">Agrega fotos de esta unidad</span>
          <span className="mt-1 max-w-xs text-xs leading-5 text-slate-500">Una buena portada facilita identificarla en el inventario y mejora el control visual de la flotilla.</span>
          <span className="mt-4 rounded-lg bg-divoc-gold px-4 py-2 text-xs font-bold text-divoc-navy shadow-gold">Subir fotografías</span>
        </button>
      )}
    </section>
  )
}

function InfoCard({ icon, title, children }: { icon: ReactElement; title: string; children: ReactNode }) {
  return (
    <section className="rounded-lg border border-slate-200 p-3">
      <div className="mb-2 flex items-center gap-2 text-content-accent">
        <span className="[&_svg]:h-4 [&_svg]:w-4">{icon}</span>
        <h3 className="text-xs font-bold text-divoc-ink">{title}</h3>
      </div>
      {children}
    </section>
  )
}

function VehicleBalanceCard({ vehicleId }: { vehicleId: string }) {
  const [balance, setBalance] = useState<VehicleBalance | null>(null)

  useEffect(() => {
    setBalance(null)
    api.vehicles.balance(vehicleId).then(setBalance).catch(() => {})
  }, [vehicleId])

  if (!balance) return null

  return (
    <InfoCard icon={<BarChart3 />} title="Balance operativo">
      <div className="grid grid-cols-3 gap-2 text-xs">
        <BalanceMetric label="Ingresos" value={fmt.currency(balance.revenue)} tone="emerald" />
        <BalanceMetric label="Costos" value={fmt.currency(balance.costs)} />
        <BalanceMetric label="Utilidad" value={fmt.currency(balance.utility)} tone={balance.utility >= 0 ? 'emerald' : 'red'} />
      </div>
    </InfoCard>
  )
}

function BalanceMetric({ label, value, tone = 'default' }: { label: string; value: string; tone?: 'default' | 'emerald' | 'red' }) {
  const toneClass = tone === 'emerald' ? 'text-emerald-700' : tone === 'red' ? 'text-red-600' : 'text-divoc-ink'
  return (
    <div className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2">
      <p className="text-ops-caption text-content-secondary">{label}</p>
      <p className={`mt-0.5 truncate text-sm font-bold ${toneClass}`}>{value}</p>
    </div>
  )
}

function InsurancePolicyCard({ title, policy }: { title: string; policy?: VehiclePolicy }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
      <p className="text-ops-caption font-semibold uppercase tracking-[0.14em] text-content-secondary">{title}</p>
      {policy && (policy.provider || policy.policyNumber || policy.expiresAt) ? (
        <div className="mt-2 space-y-0.5 text-xs text-slate-600">
          <p className="font-semibold text-divoc-ink">{valueOrPending(policy.provider)}</p>
          <p>Póliza: {valueOrPending(policy.policyNumber)}</p>
          <p>Vence: {policy.expiresAt ? fmt.date(policy.expiresAt) : 'Pendiente'}</p>
        </div>
      ) : (
        <p className="mt-2 text-xs text-content-secondary">Sin datos</p>
      )}
    </div>
  )
}

function DetailTile({ label, value, wide = false }: { label: string; value: string; wide?: boolean }) {
  return (
    <div className={`min-h-[52px] rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 ${wide ? 'sm:col-span-2' : ''}`}>
      <p className="text-ops-caption font-medium text-content-secondary">{label}</p>
      <p className="mt-0.5 line-clamp-1 break-words text-xs font-semibold text-divoc-ink">{value}</p>
    </div>
  )
}

function AlertPanel({
  tone,
  icon,
  title,
  count,
  records,
  onOpen,
}: {
  tone: 'red' | 'emerald'
  icon: ReactElement
  title: string
  count: number
  records: PatrimonialRecord[]
  onOpen: (vehicleId: string) => void
}) {
  const primary = records[0]
  if (!primary) return null
  const extraCount = Math.max(0, records.length - 1)
  const toneClass = tone === 'red'
    ? 'border-red-200 bg-red-50 text-red-700'
    : 'border-emerald-200 bg-emerald-50 text-emerald-700'
  const iconTone = tone === 'red' ? 'text-red-600' : 'text-emerald-600'
  return (
    <button
      onClick={() => onOpen(primary.vehicle.id)}
      className={`flex min-h-[42px] w-full flex-1 items-center gap-3 rounded-lg border px-3 py-2 text-left shadow-sm transition hover:bg-white ${toneClass}`}
    >
      <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white shadow-sm [&_svg]:h-4 [&_svg]:w-4 ${iconTone}`}>
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate text-sm font-semibold">{title}</span>
          <span className="rounded-full bg-white px-2 py-0.5 text-ops-caption font-bold shadow-sm">{count}</span>
          {extraCount > 0 && (
            <span className="rounded-full bg-white/70 px-2 py-0.5 text-ops-caption font-semibold">+{extraCount}</span>
          )}
        </span>
        <span className="mt-0.5 flex min-w-0 items-center gap-2 text-ops-caption text-slate-600">
          <span className="font-mono font-semibold text-divoc-ink">{primary.vehicle.plate}</span>
          <span className="truncate">{PATRIMONIAL_TYPE_LABELS[primary.type]}</span>
          <span className="ml-auto shrink-0">{primary.estimatedEndAt ? fmt.date(primary.estimatedEndAt) : 'Sin fecha'}</span>
        </span>
      </span>
    </button>
  )
}

function valueOrPending(value: string | number | null | undefined) {
  const text = value === null || value === undefined ? '' : String(value).trim()
  return text || 'Pendiente'
}

function percentage(value: number | null | undefined, total: number | null | undefined) {
  if (!value || !total || total <= 0) return 0
  return Math.round((value / total) * 100)
}
