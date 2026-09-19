import { useState } from 'react'
import { CarFront, RectangleEllipsis, ShieldCheck, UsersRound } from 'lucide-react'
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
    <div className="assigned-team" aria-labelledby="assigned-team-heading">
      <h2 id="assigned-team-heading" className="sr-only">{t('driverVehicle')}</h2>
      <div className="driver-identity">
        <div className="driver-portrait">
          {photo ? (
            <img src={photo} alt={t('driverPhotoAlt', { name: driver.name })} width={192} height={192} decoding="async" onError={() => setFailedPhoto(photo)} />
          ) : <span className="text-2xl font-semibold text-divoc-gold" aria-hidden="true">{initials}</span>}
          <span className="driver-assigned-mark" aria-hidden="true"><ShieldCheck className="h-3 w-3" /></span>
        </div>
        <div className="min-w-0">
          <p className="driver-name">{driver.name}</p>
          <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-emerald-300 sm:text-sm">
            <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />{t('assignedLabel')}
          </p>
          {!photo && <p className="mt-1 text-xs text-dark-passenger-content-secondary">{t('photoPending')}</p>}
        </div>
      </div>

      {vehicle ? (
        <div className={`vehicle-presentation ${vehiclePhoto ? '' : 'without-photo'}`}>
          {vehiclePhoto ? (
            <div className="vehicle-visual">
              <img src={vehiclePhoto} alt={`${vehicle.brand} ${vehicle.model} · ${vehicle.plate}`} width={640} height={420} loading="lazy" decoding="async" onError={() => setFailedVehiclePhoto(vehiclePhoto)} />
            </div>
          ) : <div className="vehicle-placeholder" aria-hidden="true"><CarFront className="h-9 w-9" /></div>}
          <div className="vehicle-facts">
            <p className="sr-only">{t('vehicleLabel')}</p>
            <p className="vehicle-name">{vehicle.brand} {vehicle.model}</p>
            {vehicle.color && <p className="mt-1 text-sm text-dark-passenger-content-secondary">{vehicle.color}</p>}
            <p className="vehicle-plate" aria-label={`${t('plate')}: ${vehicle.plate}`}><RectangleEllipsis className="h-4 w-4 shrink-0" aria-hidden="true" /><span>{vehicle.plate}</span></p>
            <p className="mt-3 flex items-center gap-2 text-xs font-medium text-white sm:text-sm" aria-label={`${t('capacityLabel')}: ${vehicle.capacity}`}><UsersRound className="h-4 w-4 shrink-0 text-blue-300" aria-hidden="true" />{t('passengerCount', { count: vehicle.capacity })}</p>
          </div>
        </div>
      ) : <p className="py-5 text-sm text-dark-passenger-content-secondary">{t('vehiclePending')}</p>}
    </div>
  )
}
