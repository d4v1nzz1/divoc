import type { PublicFleetVehicle } from '@divoc/shared-types'
export function vehiclePublicName(vehicle: PublicFleetVehicle): string {
  return vehicle.publicName?.trim() || (vehicle.brand + ' ' + vehicle.model.replace(/\bshark\b/ig, '').trim()).trim()
}
const colors: Record<string, string> = { gris: 'Gris', blanca: 'Blanco', blanco: 'Blanco', negra: 'Negro', negro: 'Negro', roja: 'Rojo', rojo: 'Rojo', azul: 'Azul', plata: 'Plata', plateado: 'Plata', plateada: 'Plata', beige: 'Beige', café: 'Café', cafe: 'Café', verde: 'Verde', dorado: 'Dorado', dorada: 'Dorado' }
export function translateColor(color: string | null, t: (text: string) => string): string {
  if (!color) return ''
  const key = colors[color.trim().toLowerCase()]
  return key ? t(key) : t('Color por confirmar')
}
export const vehiclePreference = (vehicle: PublicFleetVehicle): string => vehiclePublicName(vehicle) + ' · ' + vehicle.year + (vehicle.color ? ' · ' + vehicle.color : '')
export function translateVehiclePreference(value: string, t: (text: string) => string): string {
  const parts = value.split(' · ')
  if (parts.length > 2) parts[parts.length - 1] = translateColor(parts.at(-1)!, t)
  return parts.join(' · ')
}
