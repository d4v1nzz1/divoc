import { User, Car } from 'lucide-react'
import type { PassengerTrip } from '@divoc/shared-types'

interface Props {
  driver: NonNullable<PassengerTrip['driver']>
  vehicle: NonNullable<PassengerTrip['vehicle']>
}

export default function DriverCard({ driver, vehicle }: Props) {
  return (
    <div className="bg-divoc-navy rounded-2xl shadow-gold p-5 text-white">
      <h2 className="font-serif text-lg mb-4 text-divoc-gold">Su conductor</h2>

      <div className="flex items-center gap-4 mb-5">
        <div className="w-12 h-12 rounded-full bg-white/10 flex items-center justify-center shrink-0">
          <User className="w-6 h-6 text-divoc-gold" />
        </div>
        <div>
          <p className="font-semibold text-white text-base">{driver.name}</p>
          <p className="text-xs text-white/50 mt-0.5">Conductor asignado</p>
        </div>
      </div>

      <div className="border-t border-white/10 pt-4">
        <div className="flex items-start gap-3">
          <Car className="w-4 h-4 text-divoc-gold mt-0.5 shrink-0" />
          <div>
            <p className="text-sm font-medium text-white">
              {vehicle.brand} {vehicle.model}
              {vehicle.color ? ` · ${vehicle.color}` : ''}
            </p>
            <p className="text-xs text-white/50 mt-0.5 font-mono tracking-wider">{vehicle.plate}</p>
            <p className="text-xs text-white/40 mt-0.5">Capacidad: {vehicle.capacity} pasajeros</p>
          </div>
        </div>
      </div>
    </div>
  )
}
