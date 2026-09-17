import { useState, type FormEvent, useId } from 'react'
import { useNavigate } from 'react-router-dom'
import { Eye, EyeOff, AlertCircle } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'

export default function Login() {
  const fieldId = useId()
  const { login } = useAuth()
  const navigate = useNavigate()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPwd, setShowPwd] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await login(email, password)
      navigate('/', { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al iniciar sesión')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex">
      {/* Left panel */}
      <div className="hidden lg:flex w-1/2 bg-divoc-navy flex-col justify-between p-12">
        <div>
          <img src="/divoc-wordmark.svg" alt="DIVOC" width={347} height={88} className="mb-3 h-auto w-44 brightness-0 invert" />
          <p className="text-white/40 text-sm mt-1">Ecosistema Operativo</p>
        </div>
        <div>
          <blockquote className="font-display text-2xl text-white/80 leading-relaxed">
            "Transporte ejecutivo de excelencia,<br/>operado con precisión."
          </blockquote>
          <p className="mt-4 text-divoc-gold text-sm">Comercializadora DIVOC, S.A. de C.V.</p>
        </div>
        <p className="text-white/20 text-xs">© 2026 DIVOC · Todos los derechos reservados</p>
      </div>

      {/*
        Right panel sits on `divoc-sand`, where `content-secondary` renders 4.22:1 and misses AA
        (the token is verified down to slate-50 / 4.55:1 only). slate-600 (`neutral.mutedStrong`)
        is the next step of the same scale and gives 6.72:1 on sand.
      */}
      <div className="flex-1 flex items-center justify-center p-8 bg-divoc-sand">
        <div className="w-full max-w-md">
          <div className="lg:hidden mb-8">
            <img src="/divoc-wordmark.svg" alt="DIVOC" width={347} height={88} className="mb-3 h-auto w-40" />
            <p className="text-slate-600 text-sm">Panel Operativo</p>
          </div>

          <h2 className="font-display text-2xl font-semibold text-divoc-ink">Bienvenido</h2>
          <p className="text-slate-600 text-sm mt-1 mb-8">Ingrese sus credenciales para continuar</p>

          {error && (
            <div className="flex items-center gap-3 p-4 mb-6 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="block text-sm font-medium text-divoc-ink mb-1.5" htmlFor={`${fieldId}-correo-electronico`}>
                Correo electrónico
              </label>
              <input id={`${fieldId}-correo-electronico`}
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                required
                placeholder="usuario@divoc.mx"
                className="w-full px-4 py-3 rounded-xl border border-line-control bg-white text-divoc-ink
                           placeholder-content-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2
                           focus:border-focus transition text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-divoc-ink mb-1.5" htmlFor={`${fieldId}-password`}>
                Contraseña
              </label>
              <div className="relative">
                <input
                  id={`${fieldId}-password`}
                  type={showPwd ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  required
                  placeholder="••••••••"
                  className="w-full px-4 py-3 pr-11 rounded-xl border border-line-control bg-white text-divoc-ink
                             placeholder-content-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2
                             focus:border-focus transition text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd(v => !v)}
                  aria-label={showPwd ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  aria-pressed={showPwd}
                  title={showPwd ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-content-secondary hover:text-divoc-ink transition"
                >
                  {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-divoc-gold to-divoc-gold-2
                         text-divoc-navy font-semibold text-sm hover:opacity-90 transition
                         disabled:opacity-50 disabled:cursor-not-allowed shadow-gold"
            >
              {loading ? 'Verificando...' : 'Ingresar al sistema'}
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
