import { useState, type FormEvent } from 'react'
import { Phone, Mail, MapPin, Clock, Loader2, CheckCircle2 } from 'lucide-react'

const CONTACT_ITEMS = [
  {
    icon: Phone,
    label: 'Teléfono',
    value: '(656) 611 4296',
    href: 'tel:6566114296',
  },
  {
    icon: Mail,
    label: 'Correo',
    value: 'reservaciones@cdivoc.com',
    href: 'mailto:reservaciones@cdivoc.com',
  },
  {
    icon: MapPin,
    label: 'Dirección',
    value: 'Calle Jardín #9585, Local C\nCol. Partido Senecú · Parque Industrial Bermúdez\nCd. Juárez, Chihuahua',
    href: undefined,
  },
  {
    icon: Clock,
    label: 'Disponibilidad',
    value: 'Servicio 24 horas\nLos 365 días del año',
    href: undefined,
  },
]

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

    setStatus('loading')
    setErrorMsg('')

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
    <section id="contacto" className="bg-divoc-navy-2">
      <div className="max-w-7xl mx-auto px-6 lg:px-8 py-24">

        <div className="text-center max-w-2xl mx-auto mb-16">
          <p className="text-divoc-gold text-sm font-medium uppercase tracking-widest mb-4">Contáctenos</p>
          <h2 className="font-display text-4xl md:text-5xl font-bold text-white leading-tight">
            Estamos para{' '}
            <span className="gold-gradient-text">servirle</span>
          </h2>
          <p className="mt-5 text-white/50 leading-relaxed">
            ¿Tiene preguntas o necesita información adicional? Con gusto le atendemos.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">

          {/* Contact info */}
          <div className="space-y-5">
            {CONTACT_ITEMS.map(item => {
              const Icon = item.icon
              const content = (
                <div className="bg-divoc-navy rounded-2xl p-6 border border-white/8 flex items-start gap-4">
                  <div className="w-10 h-10 rounded-xl bg-divoc-gold/10 flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5 text-divoc-gold" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-widest text-white/30 mb-1">{item.label}</p>
                    <p className="text-white/70 text-sm leading-relaxed whitespace-pre-line">{item.value}</p>
                  </div>
                </div>
              )

              return item.href ? (
                <a key={item.label} href={item.href} className="block hover:opacity-80 transition">
                  {content}
                </a>
              ) : (
                <div key={item.label}>{content}</div>
              )
            })}
          </div>

          {/* Contact form */}
          <div className="bg-divoc-navy rounded-2xl p-8 border border-white/8">
            {status === 'success' ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-8">
                <div className="w-16 h-16 rounded-full bg-divoc-gold/10 flex items-center justify-center mb-4">
                  <CheckCircle2 className="w-8 h-8 text-divoc-gold" />
                </div>
                <h3 className="font-display font-semibold text-white text-xl mb-2">¡Mensaje enviado!</h3>
                <p className="text-white/50 text-sm leading-relaxed max-w-xs mb-6">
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
                <h3 className="font-display font-semibold text-white text-lg mb-6">Envíenos un mensaje</h3>

                <div>
                  <label className="block text-sm text-white/60 mb-2">
                    Nombre <span className="text-divoc-gold">*</span>
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={e => setName(e.target.value)}
                    required
                    placeholder="Su nombre completo"
                    className="w-full bg-divoc-navy-2 border border-white/10 hover:border-white/20 rounded-xl px-4 py-3
                               text-white placeholder-white/25 text-sm focus:outline-none focus:ring-2 focus:ring-divoc-gold/50 transition"
                  />
                </div>

                <div>
                  <label className="block text-sm text-white/60 mb-2">
                    Correo electrónico <span className="text-divoc-gold">*</span>
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    required
                    placeholder="correo@empresa.com"
                    className="w-full bg-divoc-navy-2 border border-white/10 hover:border-white/20 rounded-xl px-4 py-3
                               text-white placeholder-white/25 text-sm focus:outline-none focus:ring-2 focus:ring-divoc-gold/50 transition"
                  />
                </div>

                <div>
                  <label className="block text-sm text-white/60 mb-2">
                    Mensaje <span className="text-divoc-gold">*</span>
                  </label>
                  <textarea
                    value={message}
                    onChange={e => setMessage(e.target.value)}
                    required
                    rows={5}
                    placeholder="¿En qué podemos ayudarle?"
                    className="w-full bg-divoc-navy-2 border border-white/10 hover:border-white/20 rounded-xl px-4 py-3
                               text-white placeholder-white/25 text-sm focus:outline-none focus:ring-2 focus:ring-divoc-gold/50 transition resize-none"
                  />
                </div>

                {status === 'error' && (
                  <p className="text-sm text-red-400">{errorMsg}</p>
                )}

                <button
                  type="submit"
                  disabled={status === 'loading'}
                  className="w-full py-3.5 rounded-xl bg-gradient-to-r from-divoc-gold to-divoc-gold-2
                             text-divoc-navy font-semibold text-sm hover:opacity-90 transition shadow-gold
                             disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  {status === 'loading' ? (
                    <><Loader2 className="w-4 h-4 animate-spin" /> Enviando…</>
                  ) : 'Enviar mensaje'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
