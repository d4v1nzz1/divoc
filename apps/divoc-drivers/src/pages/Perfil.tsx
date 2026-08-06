import { useCallback, useEffect, useState } from 'react'
import { api } from '@/lib/api'
import { useAuth } from '@/contexts/AuthContext'
import type { DriverProfile } from '@/types'
import { LogOut, AlertTriangle, CheckCircle2, WifiOff } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

function InfoItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between py-3 border-b border-white/5 last:border-0">
      <span className="text-white/60 text-sm">{label}</span>
      <span className="text-white text-sm font-medium">{value}</span>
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
      <h1 className="text-white font-bold text-xl">Mi perfil</h1>

      {/* Avatar card */}
      <div className="bg-divoc-surface rounded-2xl border border-white/10 px-4 py-5 flex items-center gap-4">
        <div className="w-14 h-14 rounded-2xl bg-divoc-gold/10 border border-divoc-gold/20 flex items-center justify-center shrink-0">
          <span className="text-divoc-gold font-bold text-xl">
            {user?.name.charAt(0).toUpperCase()}
          </span>
        </div>
        <div>
          <p className="text-white font-semibold text-lg">{user?.name}</p>
          <p className="text-white/60 text-sm">{user?.email}</p>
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
          <AlertTriangle className={`w-5 h-5 shrink-0 mt-0.5 ${licenseExpired ? 'text-red-400' : 'text-amber-400'}`} />
          <div>
            <p className={`font-semibold text-sm ${licenseExpired ? 'text-red-300' : 'text-amber-300'}`}>
              {licenseExpired ? 'Licencia vencida' : 'Licencia próxima a vencer'}
            </p>
            <p className={`text-xs mt-0.5 ${licenseExpired ? 'text-red-300/60' : 'text-amber-300/60'}`}>
              {licenseExpiry?.toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' })}
            </p>
          </div>
        </div>
      )}

      {/* Driver info */}
      {loading ? (
        <div className="h-48 rounded-2xl bg-divoc-surface animate-pulse" />
      ) : profile ? (
        <div className="bg-divoc-surface rounded-2xl border border-white/10 px-4 py-2">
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
            <div className="flex items-center justify-between py-3 border-b border-white/5 last:border-0">
              <span className="text-white/60 text-sm">Calificación</span>
              <span className="text-divoc-gold text-sm font-medium">⭐ {Number(profile.rating).toFixed(1)}</span>
            </div>
          )}
        </div>
      ) : failed ? (
        <div className="bg-divoc-surface rounded-2xl border border-red-500/30 px-4 py-8 text-center">
          <WifiOff className="w-7 h-7 text-red-400 mx-auto mb-3" />
          <p className="text-white font-medium">No pudimos cargar tu perfil</p>
          <p className="text-white/60 text-sm mt-1">Revisa tu conexión e inténtalo otra vez.</p>
          <button
            type="button"
            onClick={() => void load()}
            className="mt-5 min-h-14 w-full rounded-xl bg-divoc-gold text-base font-semibold text-divoc-navy"
          >
            Reintentar
          </button>
        </div>
      ) : (
        <div className="bg-divoc-surface rounded-2xl border border-white/10 px-4 py-8 text-center">
          <p className="text-white/60 text-sm">No se encontró perfil de chofer</p>
          <p className="text-white/60 text-xs mt-1">Contacta al administrador</p>
        </div>
      )}

      {/* Docs */}
      {profile && (
        <div className="bg-divoc-surface rounded-2xl border border-white/10 px-4 py-4">
          <p className="text-xs font-semibold uppercase tracking-widest text-white/60 mb-3">Documentos</p>
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-green-400" />
            <span className="text-white/60 text-sm">Documentos registrados</span>
          </div>
        </div>
      )}

      {/* Logout */}
      <button
        onClick={handleLogout}
        className="w-full min-h-14 rounded-xl bg-divoc-surface border border-white/10 text-white/60 font-medium
                   flex items-center justify-center gap-2 hover:border-red-500/30 hover:text-red-400 transition"
      >
        <LogOut className="w-5 h-5" />
        Cerrar sesión
      </button>
    </div>
  )
}
