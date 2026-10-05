export const SERVICES = [
  {
    id: 'airport',
    title: 'Traslados aeroportuarios',
    description: 'Traslados desde o hacia el aeropuerto, con coordinación de horarios de vuelo y puntos de encuentro.',
  },
  {
    id: 'cross-border',
    title: 'Traslados Ciudad Juárez–El Paso',
    description: 'Viajes entre Ciudad Juárez y El Paso. Consulte la opción de Línea Express para su cruce.',
  },
  {
    id: 'corporate',
    title: 'Servicios corporativos',
    description: 'Traslados para reuniones, visitas de trabajo y agendas de empresa, con coordinación de itinerarios.',
  },
  {
    id: 'groups',
    title: 'Transporte para grupos',
    description: 'Traslados para equipos y grupos, con unidad y logística según el número de pasajeros y equipaje.',
  },
] as const

export type ServiceId = (typeof SERVICES)[number]['id']
export type ServiceSelection = ServiceId | ''
export const CROSS_BORDER_NOTICE = 'Línea Express sujeta a restricciones, documentación y confirmación de disponibilidad.'
export const serviceTitle = (id: ServiceSelection): string => SERVICES.find(service => service.id === id)?.title ?? ''
