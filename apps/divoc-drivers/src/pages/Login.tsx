import { type FormEvent, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { AlertCircle, Eye, EyeOff, Loader2 } from 'lucide-react'

// Drivers don't have email — they log in with their phone number. The account's
// real identity (User.email) is a synthetic address derived from the digits,
// invisible to the driver; see divoc-adn/progress-tracker.md for the rationale.
function phoneToLoginEmail(phone: string): string {
  const digits = phone.replace(/\D/g, '')
  return `${digits}@drivers.cdivoc.mx`
}

export default function Login() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    const digits = phone.replace(/\D/g, '')
    if (digits.length !== 10) {
      setError('Ingresa tu número de teléfono a 10 dígitos.')
      return
    }
    setLoading(true)
    try {
      await login(phoneToLoginEmail(phone), password)
      navigate('/', { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al iniciar sesión')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-divoc-carbon flex flex-col items-center justify-center px-6">
      <div className="w-full max-w-sm">

        {/* Logo area */}
        <div className="text-center mb-10">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-divoc-gold/10 border border-divoc-gold/20 mb-4">
            <span className="text-divoc-gold font-bold text-2xl">D</span>
          </div>
          <h1 className="text-2xl font-bold text-white">DIVOC Drivers</h1>
          <p className="text-dark-driver-content-secondary text-base mt-1">Accede a tu plataforma de trabajo</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="login-telefono" className="block text-base text-dark-driver-content-secondary mb-2">Número de teléfono</label>
            {/* min-h-14: py-3.5 around a 24px line-box gave 54px, just under the
                56px this app sets for itself. py-4 lands it exactly on 56. */}
            <input
              id="login-telefono"
              type="tel"
              inputMode="numeric"
              autoComplete="tel"
              value={phone}
              onChange={e => setPhone(e.target.value)}
              placeholder="657 101 5307"
              required
              className="w-full min-h-14 bg-divoc-surface border border-dark-driver-line-control rounded-xl px-4 py-4
                         text-white placeholder-dark-driver-content-secondary text-base
                         focus:outline-none focus:ring-2 focus:ring-divoc-gold/50 focus:border-divoc-gold
                         transition"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="block text-base text-dark-driver-content-secondary mb-2">Contraseña</label>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                className="w-full min-h-14 bg-divoc-surface border border-dark-driver-line-control rounded-xl px-4 py-4 pr-16
                           text-white placeholder-dark-driver-content-secondary text-base
                           focus:outline-none focus:ring-2 focus:ring-divoc-gold/50 focus:border-divoc-gold
                           transition"
              />
              <button
                type="button"
                onClick={() => setShowPassword(value => !value)}
                aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                aria-pressed={showPassword}
                title={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                className="absolute right-0 top-1/2 flex h-14 w-14 -translate-y-1/2 items-center justify-center
                           rounded-lg text-dark-driver-content hover:text-divoc-gold transition"
              >
                {showPassword ? <EyeOff className="w-6 h-6" /> : <Eye className="w-6 h-6" />}
              </button>
            </div>
          </div>

          {error && (
            <div role="alert" className="flex items-center gap-2 bg-red-500/10 border border-red-500/30 rounded-xl px-4 py-3">
              <AlertCircle className="w-6 h-6 text-red-400 shrink-0" />
              <p className="text-base text-red-300">{error}</p>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-14 rounded-xl bg-divoc-gold text-divoc-navy font-semibold text-base
                       hover:bg-divoc-gold-2 transition disabled:opacity-50 disabled:cursor-not-allowed
                       flex items-center justify-center gap-2 mt-2"
          >
            {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Entrar'}
          </button>
        </form>

        {/* text-sm, not text-base: a copyright line is the one thing on this
            screen a driver never needs to read to do his job, and at text-base
            it competes with the "Entrar" button for attention. */}
        <p className="text-center text-sm text-dark-driver-content-secondary mt-8">
          © {new Date().getFullYear()} Comercializadora DIVOC
        </p>
      </div>
    </div>
  )
}
