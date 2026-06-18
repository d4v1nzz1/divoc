import { useState } from 'react'
import { MessageSquare, ChevronDown, ChevronUp, Send, CheckCircle } from 'lucide-react'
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
      const e = err as { message?: string }
      setErrorMsg(e.message ?? 'Error al enviar. Intente nuevamente.')
      setState('error')
    }
  }

  if (state === 'sent') {
    return (
      <div className="bg-white rounded-2xl shadow-lux p-5 flex items-start gap-3">
        <CheckCircle className="w-5 h-5 text-emerald-500 mt-0.5 shrink-0" />
        <div>
          <p className="font-semibold text-divoc-navy text-sm">Solicitud enviada</p>
          <p className="text-xs text-slate-500 mt-1">
            Nuestro equipo de operaciones revisará su solicitud y se comunicará con usted de ser necesario.
          </p>
        </div>
      </div>
    )
  }

  const inputClass = 'w-full text-sm border border-slate-200 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-divoc-gold/40 placeholder:text-slate-300'
  const isFormOpen = state === 'open' || state === 'error'
  const isSending = state === 'sending'

  return (
    <div className="bg-white rounded-2xl shadow-lux overflow-hidden">
      <button
        type="button"
        onClick={() => setState(s => s === 'open' || s === 'error' ? 'idle' : 'open')}
        className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-slate-50 transition"
      >
        <div className="flex items-center gap-3">
          <MessageSquare className="w-4 h-4 text-divoc-gold" />
          <span className="text-sm font-semibold text-divoc-navy">Solicitar modificación de ruta</span>
        </div>
        {isFormOpen
          ? <ChevronUp className="w-4 h-4 text-slate-400" />
          : <ChevronDown className="w-4 h-4 text-slate-400" />}
      </button>

      {isFormOpen && (
        <form onSubmit={submit} className="px-5 pb-5 space-y-3 border-t border-slate-100">
          <p className="text-xs text-slate-400 pt-3">
            Su solicitud será atendida por el equipo de operaciones.
          </p>

          <div>
            <label className="block text-xs text-slate-500 mb-1">Descripción del cambio <span className="text-red-400">*</span></label>
            <textarea
              rows={3}
              className={`${inputClass} resize-none`}
              placeholder="Ej: Necesito que me recojan en la entrada principal, no en el estacionamiento…"
              value={message}
              onChange={e => { setMessage(e.target.value); setErrorMsg('') }}
            />
          </div>

          <div>
            <label className="block text-xs text-slate-500 mb-1">Nuevo punto de recogida <span className="text-slate-300">(opcional)</span></label>
            <input
              type="text"
              className={inputClass}
              placeholder="Nueva dirección de origen…"
              value={newPickup}
              onChange={e => setNewPickup(e.target.value)}
            />
          </div>

          <div>
            <label className="block text-xs text-slate-500 mb-1">Nuevo destino <span className="text-slate-300">(opcional)</span></label>
            <input
              type="text"
              className={inputClass}
              placeholder="Nueva dirección de destino…"
              value={newDropoff}
              onChange={e => setNewDropoff(e.target.value)}
            />
          </div>

          {errorMsg && <p className="text-xs text-red-500">{errorMsg}</p>}

          <button
            type="submit"
            disabled={isSending}
            className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-divoc-navy text-white text-sm font-semibold hover:opacity-90 transition disabled:opacity-50"
          >
            {isSending
              ? <><span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Enviando…</>
              : <><Send className="w-4 h-4" /> Enviar solicitud</>}
          </button>
        </form>
      )}
    </div>
  )
}
