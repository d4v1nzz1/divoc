import { useCallback, useEffect, useState } from 'react'
import { api } from '@/lib/api'
import { useAuth } from '@/contexts/AuthContext'
import type { DriverProfile } from '@/types'
import { LogOut, AlertTriangle, CheckCircle2, WifiOff } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

function InfoItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-h-14 items-center justify-between gap-3 py-3 border-b border-dark-driver-line last:border-0">
      <span className="text-dark-driver-content-secondary text-base shrink-0">{label}</span>
      <span className="text-white text-base font-medium text-right">{value}</span>
    </div>
  )
}

const STATUS_LABEL: Record<string, string> = {
  available: 'Disponible', busy: 'Ocupado', off_duty: 'Fuera de turno',
  vacation: 'Vacaciones', inactive: 'Inactivo',
}

export default function Perfil() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [profile, setProfile] = useState<DriverProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const { profile: p } = await api.getMyProfile()
      setProfile(p)
      setFailed(false)
    } catch {
      // Distinct from "this driver has no profile record" — that conclusion
      // requires a successful response, not a failed one.
      setFailed(true)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])

  async function handleLogout() {
    await logout()
    navigate('/login', { replace: true })
  }

  const licenseExpiry = profile?.licenseExpiry ? new Date(profile.licenseExpiry) : null
  const licenseExpired = licenseExpiry ? licenseExpiry < new Date() : false
  const licenseExpiringSoon = licenseExpiry && !licenseExpired
    ? (licenseExpiry.getTime() - Date.now()) < 30 * 24 * 60 * 60 * 1000
    : false

  return (
    <div className="px-4 py-6 space-y-5">
      <h1 className="text-white font-bold text-2xl">Mi perfil</h1>

      {/* Avatar card */}
      <div className="bg-divoc-surface rounded-2xl border border-dark-driver-line px-4 py-5 flex items-center gap-4">
        <div className="w-14 h-14 rounded-2xl bg-divoc-gold/10 border border-divoc-gold/20 flex items-center justify-center shrink-0">
          <span className="text-divoc-gold font-bold text-2xl">
            {user?.name.charAt(0).toUpperCase()}
          </span>
        </div>
        <div className="min-w-0">
          <p className="text-white font-semibold text-lg">{user?.name}</p>
          <p className="text-dark-driver-content-secondary text-base break-all">{user?.email}</p>
        </div>
      </div>

      {/* Alerts */}
      {(licenseExpired || licenseExpiringSoon) && (
        <div className={`flex items-start gap-3 rounded-2xl border px-4 py-4
          ${licenseExpired
            ? 'bg-red-500/10 border-red-500/30'
            : 'bg-amber-500/10 border-amber-500/30'
          }`}
        >
          <AlertTriangle className={`w-6 h-6 shrink-0 mt-0.5 ${licenseExpired ? 'text-red-400' : 'text-amber-400'}`} />
          <div>
            <p className={`font-semibold text-lg ${licenseExpired ? 'text-red-300' : 'text-amber-300'}`}>
              {licenseExpired ? 'Licencia vencida' : 'Licencia próxima a vencer'}
            </p>
            {/* Full-opacity status colours: the expiry date is the whole point
                of the alert, and the /60 composites read 4.17:1 (red-300/60 on
                the red tint) and 5.03:1 (amber-300/60 on the amber tint) — one
                below AA outright, the other exactly the "passes but unreadable
                in sunlight" band. At full opacity they are 9.38:1 and 11.63:1. */}
            <p className={`text-base mt-0.5 ${licenseExpired ? 'text-red-300' : 'text-amber-300'}`}>
              {licenseExpiry?.toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' })}
            </p>
          </div>
        </div>
      )}

      {/* Driver info */}
      {loading ? (
        <div className="h-48 rounded-2xl bg-divoc-surface animate-pulse" />
      ) : profile ? (
        <div className="bg-divoc-surface rounded-2xl border border-dark-driver-line px-4 py-2">
          <InfoItem label="Estado" value={STATUS_LABEL[profile.status] ?? profile.status} />
          <InfoItem label="Licencia" value={profile.license} />
          {licenseExpiry && (
            <InfoItem
              label="Vence"
              value={licenseExpiry.toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' })}
            />
          )}
          {profile.phone && <InfoItem label="Teléfono" value={profile.phone} />}
          {profile.rating && (
            <div className="flex min-h-14 items-center justify-between gap-3 py-3 border-b border-dark-driver-line last:border-0">
              <span className="text-dark-driver-content-secondary text-base shrink-0">Calificación</span>
              <span className="text-divoc-gold text-base font-medium">⭐ {Number(profile.rating).toFixed(1)}</span>
            </div>
          )}
        </div>
      ) : failed ? (
        <div className="bg-divoc-surface rounded-2xl border border-red-500/30 px-4 py-8 text-center">
          <WifiOff className="w-7 h-7 text-red-400 mx-auto mb-3" />
          <p className="text-white font-medium text-lg">No pudimos cargar tu perfil</p>
          <p className="text-dark-driver-content-secondary text-base mt-1">Revisa tu conexión e inténtalo otra vez.</p>
          <button
            type="button"
            onClick={() => void load()}
            className="mt-5 min-h-14 w-full rounded-xl bg-divoc-gold text-base font-semibold text-divoc-navy"
          >
            Reintentar
          </button>
        </div>
      ) : (
        <div className="bg-divoc-surface rounded-2xl border border-dark-driver-line px-4 py-8 text-center">
          <p className="text-white text-lg font-medium">Expediente pendiente de completar</p>
          <p className="text-dark-driver-content-secondary text-base mt-1">El equipo de DIVOC debe completar tu expediente en Choferes.</p>
        </div>
      )}

      {/* Docs */}
      {profile && (
        <div className="bg-divoc-surface rounded-2xl border border-dark-driver-line px-4 py-4">
          <p className="text-base font-semibold uppercase tracking-widest text-dark-driver-content-secondary mb-3">Documentos</p>
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-6 h-6 shrink-0 text-green-400" />
            <span className="text-dark-driver-content text-base">Documentos registrados</span>
          </div>
        </div>
      )}

      {/* Logout */}
      <button
        onClick={handleLogout}
        className="w-full min-h-14 rounded-xl bg-divoc-surface border border-dark-driver-line-control text-dark-driver-content text-base font-medium
                   flex items-center justify-center gap-2 hover:border-red-500/30 hover:text-red-400 transition"
      >
        <LogOut className="w-6 h-6" />
        Cerrar sesión
      </button>
    </div>
  )
}
