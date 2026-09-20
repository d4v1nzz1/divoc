import { useId, useState } from 'react'
import { ImagePlus, Loader2, X } from 'lucide-react'
import { CLIENT_LOGO_MAX_LENGTH } from '@divoc/shared-types'
import ClientLogo from './ClientLogo'

async function prepareLogo(file: File): Promise<string> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Seleccione un logotipo JPG, PNG o WebP.')
  }
  if (file.size > 10 * 1024 * 1024) throw new Error('El logotipo debe pesar como máximo 10 MB.')
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const scale = Math.min(1, 480 / Math.max(image.naturalWidth, image.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('No pudimos preparar el logotipo. Intente nuevamente.')
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const logo = canvas.toDataURL('image/webp', 0.9)
    if (logo.length > CLIENT_LOGO_MAX_LENGTH) throw new Error('La imagen es demasiado compleja. Seleccione un logotipo más pequeño.')
    return logo
  } finally {
    URL.revokeObjectURL(url)
  }
}

export default function ClientLogoInput({ name, value, onChange, onBusyChange, disabled }: {
  name: string
  value: string | null
  onChange: (logo: string | null) => void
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
    try { onChange(await prepareLogo(file)) }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'No pudimos abrir el logotipo.') }
    finally { setBusy(false); onBusyChange(false) }
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
      <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
        <ClientLogo name={name || 'cliente'} logo={value} large />
        <div className="min-w-0 flex-1">
          <label htmlFor={id} className="text-sm font-semibold text-divoc-ink">Logotipo del cliente</label>
          <p id={`${id}-help`} className="mb-3 mt-1 text-xs leading-5 text-slate-500">JPG, PNG o WebP, hasta 10 MB. Se conserva la proporción y transparencia. Se guarda al guardar el cliente.</p>
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-divoc-ink focus-within:ring-2 focus-within:ring-focus">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ImagePlus className="h-4 w-4" aria-hidden="true" />}
              {busy ? 'Preparando…' : value ? 'Cambiar logotipo' : 'Subir logotipo'}
              <input id={id} type="file" accept="image/jpeg,image/png,image/webp" aria-describedby={`${id}-help`} disabled={disabled || busy} className="absolute inset-0 w-full cursor-pointer opacity-0 disabled:cursor-wait" onChange={event => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (file) void select(file)
              }} />
            </label>
            {value && <button type="button" disabled={disabled || busy} onClick={() => { onChange(null); setError('') }} className="inline-flex min-h-11 items-center gap-1 rounded-lg px-3 text-sm text-red-700 hover:bg-red-50 disabled:opacity-50"><X className="h-4 w-4" aria-hidden="true" />Quitar logotipo</button>}
          </div>
        </div>
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
    </div>
  )
}
