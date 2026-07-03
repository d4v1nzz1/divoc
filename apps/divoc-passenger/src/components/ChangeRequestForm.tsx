import { useState } from 'react'
import { ChevronDown, ChevronUp, Send, CheckCircle, SlidersHorizontal } from 'lucide-react'
import { submitChangeRequest } from '@/lib/api'

interface Props {
  token: string
}

type State = 'idle' | 'open' | 'sending' | 'sent' | 'error'

export default function ChangeRequestForm({ token }: Props) {
  const [state, setState] = useState<State>('idle')
  const [message, setMessage] = useState('')
  const [newPickup, setNewPickup] = useState('')
  const [newDropoff, setNewDropoff] = useState('')
  const [errorMsg, setErrorMsg] = useState('')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (message.trim().length < 10) {
      setErrorMsg('Por favor describa el cambio con al menos 10 caracteres.')
      return
    }
    setState('sending')
    try {
      await submitChangeRequest(token, {
        message: message.trim(),
        ...(newPickup.trim() && { newPickup: newPickup.trim() }),
        ...(newDropoff.trim() && { newDropoff: newDropoff.trim() }),
      })
      setState('sent')
    } catch (err: unknown) {
      const error = err as { message?: string }
      setErrorMsg(error.message ?? 'Error al enviar. Intente nuevamente.')
      setState('error')
    }
  }

  if (state === 'sent') {
    return (
      <div className="glass-card flex items-start gap-3 rounded-3xl p-5">
        <CheckCircle className="mt-0.5 h-5 w-5 shrink-0 text-emerald-300" aria-hidden="true" />
        <div>
          <p className="text-sm font-semibold text-white">Solicitud enviada</p>
          <p className="mt-1 text-xs leading-5 text-white/45">
            Nuestro equipo de operaciones revisará su solicitud y se comunicará con usted de ser necesario.
          </p>
        </div>
      </div>
    )
  }

  const inputClass = 'w-full min-h-11 rounded-xl border border-white/10 bg-black/15 px-4 py-2.5 text-sm text-white outline-none transition placeholder:text-white/20 focus:border-divoc-gold/45 focus:ring-2 focus:ring-divoc-gold/10'
  const isFormOpen = state === 'open' || state === 'error' || state === 'sending'
  const isSending = state === 'sending'

  return (
    <section className="glass-card overflow-hidden rounded-3xl">
      <button
        type="button"
        onClick={() => setState(current => current === 'open' || current === 'error' ? 'idle' : 'open')}
        aria-expanded={isFormOpen}
        className="flex min-h-16 w-full items-center justify-between px-5 py-4 text-left transition hover:bg-white/[0.035]"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-divoc-gold/10">
            <SlidersHorizontal className="h-4 w-4 text-divoc-gold" aria-hidden="true" />
          </div>
          <div>
            <span className="block text-sm font-semibold text-white">Solicitar modificación</span>
            <span className="mt-0.5 block text-xs text-white/35">Origen, destino o indicaciones</span>
          </div>
        </div>
        {isFormOpen
          ? <ChevronUp className="h-4 w-4 text-white/35" aria-hidden="true" />
          : <ChevronDown className="h-4 w-4 text-white/35" aria-hidden="true" />}
      </button>

      {isFormOpen && (
        <form onSubmit={submit} className="space-y-4 border-t border-white/10 px-5 pb-5 sm:px-6 sm:pb-6">
          <p className="pt-4 text-xs leading-5 text-white/40">
            Su solicitud será atendida por el equipo de operaciones y no modifica el servicio automáticamente.
          </p>

          <div>
            <label className="mb-1.5 block text-xs text-white/50">
              Descripción del cambio <span className="text-red-300">*</span>
            </label>
            <textarea
              rows={3}
              className={`${inputClass} resize-none`}
              placeholder="Ej.: Necesito que me recojan en la entrada principal."
              value={message}
              onChange={e => { setMessage(e.target.value); setErrorMsg('') }}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs text-white/50">
              Nuevo punto de recogida <span className="text-white/25">(opcional)</span>
            </label>
            <input
              type="text"
              className={inputClass}
              placeholder="Nueva dirección de origen"
              value={newPickup}
              onChange={e => setNewPickup(e.target.value)}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs text-white/50">
              Nuevo destino <span className="text-white/25">(opcional)</span>
            </label>
            <input
              type="text"
              className={inputClass}
              placeholder="Nueva dirección de destino"
              value={newDropoff}
              onChange={e => setNewDropoff(e.target.value)}
            />
          </div>

          {errorMsg && <p className="text-xs text-red-300" role="alert">{errorMsg}</p>}

          <button
            type="submit"
            disabled={isSending}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-divoc-gold px-4 py-3 text-sm font-semibold text-divoc-ink transition hover:bg-[#d6b86f] disabled:opacity-50"
          >
            {isSending
              ? <><span className="h-4 w-4 animate-spin rounded-full border-2 border-divoc-ink/25 border-t-divoc-ink" /> Enviando…</>
              : <><Send className="h-4 w-4" aria-hidden="true" /> Enviar solicitud</>}
          </button>
        </form>
      )}
    </section>
  )
}
