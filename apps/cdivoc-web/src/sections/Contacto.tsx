import { useState, type FormEvent } from 'react'
import { Phone, Mail, MapPin, Clock, Loader2, CheckCircle2 } from 'lucide-react'

const CONTACT_ITEMS = [
  { icon: Phone, label: 'Teléfono',       value: '(656) 611 4296',               href: 'tel:6566114296' },
  { icon: Mail,  label: 'Correo',         value: 'reservaciones@cdivoc.com',     href: 'mailto:reservaciones@cdivoc.com' },
  {
    icon: MapPin, label: 'Dirección',
    value: 'Calle Jardín #9585, Local C\nCol. Partido Senecú · Parque Industrial Bermúdez\nCd. Juárez, Chihuahua',
    href: undefined,
  },
  { icon: Clock, label: 'Disponibilidad', value: 'Servicio 24 horas\nLos 365 días del año', href: undefined },
]

const INPUT_BASE = 'w-full bg-white border border-slate-300 hover:border-slate-400 rounded-xl px-4 py-3 text-divoc-navy placeholder-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-divoc-gold/30 focus:border-divoc-gold transition'

type ContactStatus = 'idle' | 'loading' | 'success' | 'error'

export default function Contacto() {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const [status, setStatus] = useState<ContactStatus>('idle')
  const [errorMsg, setErrorMsg] = useState('')

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim() || !email.trim() || !message.trim()) return
    setStatus('loading'); setErrorMsg('')
    try {
      const res = await fetch('/api/public/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), email: email.trim(), message: message.trim() }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({})) as { message?: string }
        throw new Error(body.message ?? `Error ${res.status}`)
      }
      setStatus('success')
    } catch (err) {
      setStatus('error')
      setErrorMsg(err instanceof Error ? err.message : 'Ocurrió un error. Intente de nuevo.')
    }
  }

  return (
    <section id="contacto" className="bg-slate-50">
      <div className="max-w-7xl mx-auto px-6 lg:px-8 py-24">

        <div className="text-center max-w-2xl mx-auto mb-16">
          <div className="flex items-center justify-center gap-3 mb-6">
            <span className="w-[3px] h-5 bg-divoc-gold rounded-full shrink-0" />
            <p className="text-xs font-bold uppercase tracking-widest text-divoc-gold">Contáctenos</p>
            <span className="w-[3px] h-5 bg-divoc-gold rounded-full shrink-0" />
          </div>
          <h2 className="font-display text-4xl md:text-5xl font-bold text-divoc-navy leading-tight">
            Estamos para{' '}
            <span className="gold-gradient-text">servirle</span>
          </h2>
          <p className="mt-5 text-slate-500 leading-relaxed">
            ¿Tiene preguntas o necesita información adicional? Con gusto le atendemos.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">

          {/* Contact info cards */}
          <div className="space-y-4">
            {CONTACT_ITEMS.map(item => {
              const Icon = item.icon
              const card = (
                <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-start gap-4 hover:border-divoc-gold/40 hover:shadow-lux transition-all duration-300">
                  <div className="w-10 h-10 rounded-xl bg-divoc-gold/10 flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5 text-divoc-gold" />
                  </div>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-1">{item.label}</p>
                    <p className="text-divoc-navy text-sm font-medium leading-relaxed whitespace-pre-line">{item.value}</p>
                  </div>
                </div>
              )
              return item.href ? (
                <a key={item.label} href={item.href} className="block">
                  {card}
                </a>
              ) : (
                <div key={item.label}>{card}</div>
              )
            })}
          </div>

          {/* Contact form */}
          <div className="bg-white border border-slate-200 rounded-2xl p-8">
            {status === 'success' ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-8">
                <div className="w-16 h-16 rounded-full bg-divoc-gold/10 border border-divoc-gold/20 flex items-center justify-center mb-4">
                  <CheckCircle2 className="w-8 h-8 text-divoc-gold" />
                </div>
                <h3 className="font-display font-semibold text-divoc-navy text-xl mb-2">¡Mensaje enviado!</h3>
                <p className="text-slate-500 text-sm leading-relaxed max-w-xs mb-6">
                  Le responderemos a la brevedad posible a su correo electrónico.
                </p>
                <button
                  onClick={() => { setStatus('idle'); setName(''); setEmail(''); setMessage('') }}
                  className="text-sm text-divoc-gold hover:opacity-70 transition underline underline-offset-4"
                >
                  Enviar otro mensaje
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} noValidate className="space-y-5">
                <div className="flex items-center gap-3 mb-6">
                  <span className="w-[3px] h-4 bg-divoc-gold rounded-full shrink-0" />
                  <h3 className="font-display font-semibold text-divoc-navy text-lg">Envíenos un mensaje</h3>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">
                    Nombre <span className="text-divoc-gold">*</span>
                  </label>
                  <input type="text" value={name} onChange={e => setName(e.target.value)} required placeholder="Su nombre completo" className={INPUT_BASE} />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">
                    Correo electrónico <span className="text-divoc-gold">*</span>
                  </label>
                  <input type="email" value={email} onChange={e => setEmail(e.target.value)} required placeholder="correo@empresa.com" className={INPUT_BASE} />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">
                    Mensaje <span className="text-divoc-gold">*</span>
                  </label>
                  <textarea value={message} onChange={e => setMessage(e.target.value)} required rows={5} placeholder="¿En qué podemos ayudarle?" className={`${INPUT_BASE} resize-none`} />
                </div>

                {status === 'error' && (
                  <p className="text-sm text-red-500">{errorMsg}</p>
                )}

                <button
                  type="submit"
                  disabled={status === 'loading'}
                  className="w-full py-3.5 rounded-xl bg-divoc-navy text-white font-bold text-sm uppercase tracking-wide
                             hover:bg-divoc-navy-2 transition disabled:opacity-50 disabled:cursor-not-allowed
                             flex items-center justify-center gap-2"
                >
                  {status === 'loading'
                    ? <><Loader2 className="w-4 h-4 animate-spin" />Enviando…</>
                    : 'Enviar mensaje'
                  }
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
