import { useState } from 'react'
import { ChevronDown, ChevronUp, Send, CheckCircle, SlidersHorizontal } from 'lucide-react'
import { firstFieldError, submitChangeRequest } from '@/lib/api'

interface Props {
  token: string
}

type State = 'idle' | 'open' | 'sending' | 'sent' | 'error'

/** Mirrors `changeRequestSchema` in @divoc/shared-types. */
const MESSAGE_MIN = 10
const MESSAGE_MAX = 500
const ADDRESS_MAX = 300

export default function ChangeRequestForm({ token }: Props) {
  const [state, setState] = useState<State>('idle')
  const [message, setMessage] = useState('')
  const [newPickup, setNewPickup] = useState('')
  const [newDropoff, setNewDropoff] = useState('')
  const [errorMsg, setErrorMsg] = useState('')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const trimmedMessage = message.trim()
    const trimmedPickup = newPickup.trim()
    const trimmedDropoff = newDropoff.trim()

    if (trimmedMessage.length < MESSAGE_MIN) {
      setErrorMsg(`Por favor describa el cambio con al menos ${MESSAGE_MIN} caracteres.`)
      return
    }
    if (trimmedMessage.length > MESSAGE_MAX) {
      setErrorMsg(`La descripción no puede exceder ${MESSAGE_MAX} caracteres.`)
      return
    }
    if (trimmedPickup.length > ADDRESS_MAX || trimmedDropoff.length > ADDRESS_MAX) {
      setErrorMsg(`Cada dirección no puede exceder ${ADDRESS_MAX} caracteres.`)
      return
    }

    setState('sending')
    try {
      await submitChangeRequest(token, {
        message: trimmedMessage,
        ...(trimmedPickup && { newPickup: trimmedPickup }),
        ...(trimmedDropoff && { newDropoff: trimmedDropoff }),
      })
      setState('sent')
    } catch (err: unknown) {
      const error = err as { message?: string }
      setErrorMsg(firstFieldError(err) ?? error.message ?? 'No pudimos enviar su solicitud. Intente nuevamente.')
      setState('error')
    }
  }

  if (state === 'sent') {
    return (
      <div className="glass-card flex items-start gap-3 rounded-3xl p-5">
        <CheckCircle className="mt-0.5 h-5 w-5 shrink-0 text-emerald-300" aria-hidden="true" />
        <div>
          <p className="text-sm font-semibold text-white">Solicitud enviada</p>
          <p className="mt-1 text-xs leading-5 text-white/75">
            Nuestro equipo de operaciones revisará su solicitud y se comunicará con usted de ser necesario.
          </p>
        </div>
      </div>
    )
  }

  /**
   * UX-163. `border-white/10` renders 1.30–1.35:1 against this input's own fill
   * and fails SC 1.4.11, which asks 3:1 of the visual boundary of an interactive
   * control. `dark-passenger-line-control` (white at 40%) renders 3.70–3.81:1 on
   * the same fill. The focus border was `divoc-gold/45` — 2.50–2.59:1, i.e. the
   * boundary got *weaker* on focus; opaque gold (`dark-passenger-focus`) renders
   * 7.01–8.28:1. The decorative hairlines elsewhere in this file stay as they
   * are: they are dividers, not control boundaries.
   */
  const inputClass = 'w-full min-h-11 rounded-xl border border-dark-passenger-line-control bg-black/15 px-4 py-2.5 text-sm text-white outline-none transition placeholder:text-dark-passenger-content-secondary focus:border-dark-passenger-focus focus:ring-2 focus:ring-divoc-gold/10'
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
            <span className="mt-0.5 block text-xs text-white/75">Origen, destino o indicaciones</span>
          </div>
        </div>
        {isFormOpen
          ? <ChevronUp className="h-4 w-4 text-dark-passenger-content-secondary" aria-hidden="true" />
          : <ChevronDown className="h-4 w-4 text-dark-passenger-content-secondary" aria-hidden="true" />}
      </button>

      {isFormOpen && (
        <form onSubmit={submit} className="space-y-4 border-t border-white/10 px-5 pb-5 sm:px-6 sm:pb-6">
          <p className="pt-4 text-xs leading-5 text-white/75">
            Su solicitud será atendida por el equipo de operaciones y no modifica el servicio automáticamente.
          </p>

          <div>
            <label htmlFor="change-request-message" className="mb-1.5 block text-xs text-white/75">
              Descripción del cambio <span className="text-red-300">*</span>
            </label>
            <textarea
              id="change-request-message"
              rows={3}
              maxLength={MESSAGE_MAX}
              className={`${inputClass} resize-none`}
              placeholder="Ej.: Necesito que me recojan en la entrada principal."
              value={message}
              onChange={e => { setMessage(e.target.value); setErrorMsg('') }}
            />
          </div>

          <div>
            <label htmlFor="change-request-pickup" className="mb-1.5 block text-xs text-white/75">
              Nuevo origen <span className="text-dark-passenger-content-secondary">(opcional)</span>
            </label>
            <input
              id="change-request-pickup"
              type="text"
              maxLength={ADDRESS_MAX}
              className={inputClass}
              placeholder="Nueva dirección de origen"
              value={newPickup}
              onChange={e => { setNewPickup(e.target.value); setErrorMsg('') }}
            />
          </div>

          <div>
            <label htmlFor="change-request-dropoff" className="mb-1.5 block text-xs text-white/75">
              Nuevo destino <span className="text-dark-passenger-content-secondary">(opcional)</span>
            </label>
            <input
              id="change-request-dropoff"
              type="text"
              maxLength={ADDRESS_MAX}
              className={inputClass}
              placeholder="Nueva dirección de destino"
              value={newDropoff}
              onChange={e => { setNewDropoff(e.target.value); setErrorMsg('') }}
            />
          </div>

          {errorMsg && <p className="text-xs text-red-300" role="alert">{errorMsg}</p>}

          <button
            type="submit"
            disabled={isSending}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-divoc-gold px-4 py-3 text-sm font-semibold text-divoc-night transition hover:bg-divoc-gold-2 disabled:opacity-50"
          >
            {isSending
              ? <><span className="h-4 w-4 animate-spin rounded-full border-2 border-divoc-night/25 border-t-divoc-night" /> Enviando…</>
              : <><Send className="h-4 w-4" aria-hidden="true" /> Enviar solicitud</>}
          </button>
        </form>
      )}
    </section>
  )
}
