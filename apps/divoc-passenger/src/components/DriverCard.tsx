import { CarFront, ShieldCheck, UserRound } from 'lucide-react'
import type { PassengerTrip } from '@divoc/shared-types'
import { useI18n } from '@/i18n'

interface Props {
  driver: NonNullable<PassengerTrip['driver']>
  vehicle: NonNullable<PassengerTrip['vehicle']>
}

export default function DriverCard({ driver, vehicle }: Props) {
  const { t } = useI18n()
  return (
    <section className="glass-card h-full rounded-3xl p-5 sm:p-6">
      <div className="mb-5 flex items-center justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-dark-passenger-content-secondary">{t('assignedTeam')}</p>
          <h2 className="mt-1 text-lg font-semibold text-white">{t('driverVehicle')}</h2>
        </div>
        <ShieldCheck className="h-5 w-5 text-divoc-gold" aria-hidden="true" />
      </div>

      <div className="soft-panel mb-3 flex items-center gap-4 rounded-2xl p-4">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-divoc-gold/10 ring-1 ring-divoc-gold/20">
          <UserRound className="h-6 w-6 text-divoc-gold" aria-hidden="true" />
        </div>
        <div>
          <p className="text-base font-semibold text-white">{driver.name}</p>
          <p className="mt-0.5 text-xs text-white/75">{t('verifiedDriver')}</p>
        </div>
      </div>

      <div className="soft-panel rounded-2xl p-4">
        <div className="mb-4 flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-divoc-blue/10">
            <CarFront className="h-5 w-5 text-divoc-blue" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white">{vehicle.brand} {vehicle.model}</p>
            <p className="mt-1 text-xs text-white/75">
              {[vehicle.color, t('passengerCount', { count: vehicle.capacity })].filter(Boolean).join(' · ')}
            </p>
          </div>
        </div>
        <div className="flex items-center justify-between border-t border-white/10 pt-3">
          <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-dark-passenger-content-secondary">{t('plate')}</span>
          <span className="font-mono text-sm font-semibold tracking-[0.12em] text-white">{vehicle.plate}</span>
        </div>
      </div>
    </section>
  )
}
