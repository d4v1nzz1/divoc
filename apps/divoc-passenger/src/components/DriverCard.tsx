import { useState } from 'react'
import { CarFront, ShieldCheck, UsersRound } from 'lucide-react'
import type { PassengerTrip } from '@divoc/shared-types'
import { useI18n } from '@/i18n'

interface Props {
  driver: NonNullable<PassengerTrip['driver']>
  vehicle: PassengerTrip['vehicle']
}

export default function DriverCard({ driver, vehicle }: Props) {
  const { t } = useI18n()
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null)
  const [failedVehiclePhoto, setFailedVehiclePhoto] = useState<string | null>(null)
  const photo = driver.profilePhoto && driver.profilePhoto !== failedPhoto ? driver.profilePhoto : null
  const vehiclePhoto = vehicle?.photoUrl && vehicle.photoUrl !== failedVehiclePhoto ? vehicle.photoUrl : null
  const initials = driver.name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('')

  return (
    <section className="glass-card overflow-hidden rounded-3xl" aria-labelledby="assigned-team-heading">
      <div className="flex items-center justify-between gap-4 px-5 pb-4 pt-5 sm:px-6 sm:pt-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-dark-passenger-content-secondary">{t('assignedTeam')}</p>
          <h2 id="assigned-team-heading" className="mt-1 text-lg font-semibold text-white">{t('driverVehicle')}</h2>
        </div>
        <ShieldCheck className="h-5 w-5 shrink-0 text-divoc-gold" aria-hidden="true" />
      </div>

      <div className="mx-5 flex items-center gap-4 rounded-2xl border border-white/10 bg-gradient-to-br from-divoc-blue/10 via-white/[0.025] to-divoc-gold/5 p-3 sm:mx-6 sm:gap-5 sm:p-4">
        <div className="relative flex aspect-[3/4] w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-divoc-night ring-1 ring-white/10 sm:w-28">
          {photo ? (
            <img src={photo} alt={t('driverPhotoAlt', { name: driver.name })} width={192} height={256} decoding="async" className="h-full w-full object-cover object-top" onError={() => setFailedPhoto(photo)} />
          ) : (
            <span className="text-3xl font-semibold tracking-wide text-divoc-gold" aria-hidden="true">{initials}</span>
          )}
        </div>
        <div className="min-w-0 py-1">
          <p className="text-xs font-medium text-dark-passenger-content-secondary">{t('driverLabel')}</p>
          <p className="mt-1 break-words text-lg font-semibold leading-snug tracking-tight text-white sm:text-xl">{driver.name}</p>
          <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />{t('assignedLabel')}
          </p>
          {!photo && <p className="mt-2 text-xs leading-5 text-dark-passenger-content-secondary">{t('photoPending')}</p>}
        </div>
      </div>

      {vehicle ? (
        <div className="px-5 pb-5 pt-5 sm:px-6 sm:pb-6">
          {vehiclePhoto && (
            <div className="mb-4 aspect-[16/10] overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-white/5 to-divoc-blue/5">
              <img
                src={vehiclePhoto}
                alt={`${vehicle.brand} ${vehicle.model} · ${vehicle.plate}`}
                width={640}
                height={400}
                loading="lazy"
                decoding="async"
                className="h-full w-full object-contain"
                onError={() => setFailedVehiclePhoto(vehiclePhoto)}
              />
            </div>
          )}
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-divoc-blue">
              <CarFront className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-dark-passenger-content-secondary">{t('vehicleLabel')}</p>
              <p className="mt-0.5 break-words text-lg font-semibold leading-snug text-white">{vehicle.brand} {vehicle.model}</p>
              {vehicle.color && <p className="mt-1 text-sm text-dark-passenger-content-secondary">{vehicle.color}</p>}
            </div>
          </div>
          <div className="mt-4 grid grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] gap-3">
            <div className="soft-panel rounded-xl px-3 py-3">
              <p className="text-xs text-dark-passenger-content-secondary">{t('capacityLabel')}</p>
              <p className="mt-2 flex items-center gap-2 text-base font-semibold text-white"><UsersRound className="h-4 w-4 shrink-0 text-divoc-gold" aria-hidden="true" />{t('passengerCount', { count: vehicle.capacity })}</p>
            </div>
            <div className="rounded-xl border border-divoc-gold/25 bg-divoc-gold/5 px-3 py-3">
              <p className="text-xs text-dark-passenger-content-secondary">{t('plate')}</p>
              <p className="mt-2 break-all font-mono text-lg font-semibold tracking-[0.08em] text-divoc-gold">{vehicle.plate}</p>
            </div>
          </div>
        </div>
      ) : <p className="px-5 py-5 text-sm text-dark-passenger-content-secondary sm:px-6">{t('vehiclePending')}</p>}
    </section>
  )
}
