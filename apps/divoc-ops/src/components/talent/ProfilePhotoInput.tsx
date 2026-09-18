import { useId, useState } from 'react'
import { Camera, Loader2, UserRound, X } from 'lucide-react'

async function preparePhoto(file: File): Promise<string> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Seleccione una fotografía JPG, PNG o WebP.')
  }
  if (file.size > 10 * 1024 * 1024) throw new Error('La fotografía debe pesar menos de 10 MB.')
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const scale = Math.min(1, 640 / Math.max(image.naturalWidth, image.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('No pudimos preparar la fotografía. Intente nuevamente.')
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/jpeg', 0.85)
  } finally {
    URL.revokeObjectURL(url)
  }
}

export default function ProfilePhotoInput({ value, onChange, onBusyChange, disabled }: {
  value: string | null
  onChange: (photo: string | null) => void
  onBusyChange: (busy: boolean) => void
  disabled: boolean
}) {
  const id = useId()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function select(file: File) {
    setBusy(true)
    onBusyChange(true)
    setError('')
    try { onChange(await preparePhoto(file)) }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'No pudimos abrir la fotografía.') }
    finally { setBusy(false); onBusyChange(false) }
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
      <div className="flex items-start gap-4">
        <div className="flex h-28 w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-200 text-slate-500">
          {value ? <img src={value} alt="Vista previa de la foto de perfil" className="h-full w-full object-cover object-top" /> : <UserRound className="h-9 w-9" aria-hidden="true" />}
        </div>
        <div className="min-w-0 flex-1">
          <label htmlFor={id} className="text-sm font-semibold text-divoc-ink">Foto de perfil</label>
          <p id={`${id}-help`} className="mb-3 mt-1 text-xs leading-5 text-slate-500">Foto del integrante del equipo. Para conductores, también se muestra en Choferes y al pasajero de sus servicios. JPG, PNG o WebP, hasta 10 MB.</p>
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-divoc-ink focus-within:ring-2 focus-within:ring-focus">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Camera className="h-4 w-4" aria-hidden="true" />}
              {busy ? 'Preparando…' : value ? 'Cambiar foto' : 'Subir foto'}
              <input id={id} type="file" accept="image/jpeg,image/png,image/webp" aria-describedby={`${id}-help`} disabled={disabled || busy} className="absolute inset-0 w-full cursor-pointer opacity-0 disabled:cursor-wait" onChange={event => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (file) void select(file)
              }} />
            </label>
            {value && <button type="button" disabled={disabled || busy} onClick={() => { onChange(null); setError('') }} className="inline-flex min-h-11 items-center gap-1 rounded-lg px-3 text-sm text-red-700 hover:bg-red-50 disabled:opacity-50"><X className="h-4 w-4" aria-hidden="true" />Quitar</button>}
          </div>
        </div>
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
    </div>
  )
}
