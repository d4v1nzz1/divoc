import { useCallback, useEffect, useState } from 'react'
import { api } from '@/lib/api'
import type { ClientProfile } from '@/types'
import { Building2, RefreshCw, WifiOff } from 'lucide-react'
import { useRealtimeRefresh } from '@divoc/realtime-client'
import { useClientConnectionState } from '@/contexts/RealtimeContext'
import { TutorialLauncher } from '@/contexts/TutorialContext'
import { PageHeading } from '@/components/PortalUI'

function Row({
  label,
  value,
}: {
  label: string
  value: string | null | undefined
}) {
  if (!value) return null
  return (
    <div className="flex items-start justify-between py-3 border-b border-gray-50 last:border-0 gap-4">
      <span className="text-sm text-content-secondary shrink-0">{label}</span>
      <span className="text-sm font-medium text-gray-900 text-right">
        {value}
      </span>
    </div>
  )
}

export default function MiEmpresa() {
  return (
    <div className="max-w-2xl space-y-6">
      <PageHeading
        title="Mi empresa"
        subtitle="Datos de su cuenta corporativa y ayuda para utilizar su portal."
        action={false}
      />
      <TutorialLauncher />
      <CompanyDetails />
    </div>
  )
}

function CompanyDetails() {
  const connectionState = useClientConnectionState()
  const [profile, setProfile] = useState<ClientProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)

  const load = useCallback(() => {
    setLoading(true)
    setFailed(false)
    api
      .getMyProfile()
      .then((r) => setProfile(r.profile))
      .catch(() => {
        setProfile(null)
        setFailed(true)
      })
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    load()
  }, [load])
  useRealtimeRefresh(['clients', 'rates'], load, { connectionState })

  if (loading)
    return (
      <div
        className="h-64 rounded-2xl bg-gray-100 animate-pulse"
        aria-live="polite"
        aria-busy="true"
      />
    )

  // A failed request must never be reported as "there is no company profile":
  // that would be a false statement about the client's own data (backlog UX-139).
  if (failed)
    return (
      <div role="alert" className="py-16 text-center">
        <WifiOff className="w-8 h-8 text-red-200 mx-auto mb-2" />
        <p className="text-sm font-semibold text-divoc-navy">
          No se pudieron cargar los datos de su empresa
        </p>
        <p className="mt-1 text-sm text-gray-600">
          Verifique su conexión e intente de nuevo.
        </p>
        <button
          type="button"
          onClick={load}
          className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-divoc-navy px-4 py-2 text-sm font-medium text-white transition hover:bg-divoc-navy-2"
        >
          <RefreshCw className="w-4 h-4" /> Reintentar
        </button>
      </div>
    )

  if (!profile)
    return (
      <div className="py-16 text-center">
        <Building2 className="w-8 h-8 text-gray-200 mx-auto mb-2" />
        <p className="text-gray-500 text-sm">
          No se encontró perfil de empresa.
        </p>
      </div>
    )

  return (
    <div className="max-w-xl space-y-6">
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="px-5 py-5 flex items-center gap-4 bg-divoc-navy">
          <div className="w-12 h-12 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
            <Building2 className="w-6 h-6 text-divoc-gold" />
          </div>
          <div>
            <p className="text-white font-semibold text-lg">
              {profile.commercialName ?? profile.name}
            </p>
            <p className="text-white/50 text-sm font-mono">{profile.rfc}</p>
          </div>
        </div>

        <div className="px-5 py-2">
          <p className="text-xs font-semibold uppercase tracking-widest text-content-secondary py-3">
            Datos generales
          </p>
          <Row label="Razón social" value={profile.name} />
          <Row label="RFC" value={profile.rfc} />
          <Row label="Domicilio" value={profile.address} />
          <Row label="Teléfono" value={profile.phone} />
          <Row label="Correo" value={profile.email} />
        </div>

        <div className="px-5 py-2 border-t border-gray-50">
          <p className="text-xs font-semibold uppercase tracking-widest text-content-secondary py-3">
            Contacto
          </p>
          <Row label="Nombre" value={profile.contactName} />
          <Row label="Cargo" value={profile.contactRole} />
        </div>

        <div className="px-5 py-2 border-t border-gray-50">
          <p className="text-xs font-semibold uppercase tracking-widest text-content-secondary py-3">
            Condiciones comerciales
          </p>
          <Row label="Días de crédito" value={`${profile.creditDays} días`} />
          {profile.creditLimit && (
            <Row
              label="Límite de crédito"
              value={new Intl.NumberFormat('es-MX', {
                style: 'currency',
                currency: 'MXN',
              }).format(Number(profile.creditLimit))}
            />
          )}
          <Row label="Condiciones de pago" value={profile.paymentTerms} />
        </div>

        <div className="px-5 py-2 border-t border-gray-50">
          <p className="text-xs font-semibold uppercase tracking-widest text-content-secondary py-3">
            Usuario
          </p>
          <Row label="Nombre" value={profile.userName} />
          <Row label="Correo de acceso" value={profile.userEmail} />
        </div>
      </div>

      <p className="text-xs text-content-secondary text-center">
        Para modificar estos datos, contacte a su ejecutivo DIVOC.
      </p>
    </div>
  )
}
