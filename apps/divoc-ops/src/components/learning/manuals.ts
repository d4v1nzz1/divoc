export interface LearningManual {
  id: string
  title: string
  description: string
  category: string
  keywords: string[]
  href: string
  documentTitle: string
  edition: string
  contents: string
}

// Only publish reviewed manuals. Documents are trusted, self-contained HTML
// assets: never point this catalogue to user uploads or third-party pages.
export const LEARNING_MANUALS: readonly LearningManual[] = [
  {
    id: 'flujo-del-dinero',
    title: 'Flujo del dinero',
    description: 'Desde la cotización hasta la cobranza: anticipos, cierre, notas, facturas, abonos y cuentas por cobrar, con ejemplos prácticos.',
    category: 'Administración y finanzas',
    keywords: ['invoice', 'cotizaciones', 'IVA', 'anticipos', 'cierre', 'notas', 'facturas', 'abonos', 'cobranza', 'CxC', 'calendario', 'propinas', 'costos', 'conciliación'],
    href: '/manuales/flujo-del-dinero.v1.html',
    documentTitle: 'Manual de Usuario - Flujo del dinero · DIVOC',
    edition: 'Octubre de 2026',
    contents: '12 flujos · 15 capturas · Lista de verificación',
  },
  {
    id: 'operacion-diaria-y-despacho',
    title: 'Operación diaria y despacho',
    description: 'Organiza la jornada, revisa disponibilidad, asigna chofer y unidad y da seguimiento hasta entregar el servicio al cierre.',
    category: 'Operación y coordinación',
    keywords: ['agenda', 'gantt', 'centro de control', 'asignaciones', 'chofer', 'unidad', 'incidencias', 'esperas', 'bitácora', 'turno'],
    href: '/manuales/operacion-diaria-y-despacho.v1.html',
    documentTitle: 'Manual de Usuario - Operación diaria y despacho · DIVOC',
    edition: 'Octubre de 2026',
    contents: '7 pasos · 5 capturas · Lista de verificación',
  },
  {
    id: 'solicitudes-cotizaciones-y-reservaciones',
    title: 'Solicitudes, cotizaciones y reservaciones',
    description: 'Recibe la solicitud, diseña pasajeros y tramos, publica la propuesta y registra la aceptación para generar la reservación.',
    category: 'Comercial y reservaciones',
    keywords: ['solicitud', 'cotización', 'reservación', 'CORP', 'tarifario', 'padrón', 'manifiesto', 'PDF', 'correo', 'aceptación', 'cliente'],
    href: '/manuales/solicitudes-cotizaciones-y-reservaciones.v1.html',
    documentTitle: 'Manual de Usuario - Solicitudes, cotizaciones y reservaciones · DIVOC',
    edition: 'Octubre de 2026',
    contents: '7 pasos · 7 capturas · Lista de verificación',
  },
  {
    id: 'trabajo-del-conductor',
    title: 'Trabajo del conductor',
    description: 'Consulta Hoy y Próximos, confirma el viaje, registra estados y esperas y finaliza con el cobro que corresponda.',
    category: 'Conductores',
    keywords: ['chofer', 'conductor', 'viaje', 'hoy', 'próximos', 'confirmación', 'waiting time', 'paradas', 'cobro directo', 'perfil'],
    href: '/manuales/trabajo-del-conductor.v1.html',
    documentTitle: 'Manual de Usuario - Trabajo del conductor · DIVOC',
    edition: 'Octubre de 2026',
    contents: '8 pasos · 7 capturas · Lista de verificación',
  },
  {
    id: 'servicios-especiales-y-correcciones-operativas',
    title: 'Servicios especiales y correcciones operativas',
    description: 'Resuelve foráneos, consolidaciones, cambios, cancelaciones, regularización y altas históricas, conservando folios y pagos.',
    category: 'Operación y administración',
    keywords: ['foráneo', 'consolidación', 'regularizar', 'extemporáneo', 'histórico', 'cancelar', 'reparto'],
    href: '/manuales/servicios-especiales-y-correcciones-operativas.v1.html',
    documentTitle: 'Manual de Usuario - Servicios especiales y correcciones operativas · DIVOC',
    edition: 'Octubre de 2026',
    contents: '7 pasos · 5 capturas · Lista de verificación',
  },
  {
    id: 'flotilla-y-patrimonio',
    title: 'Flotilla y patrimonio',
    description: 'Consulta unidades, programa intervenciones, libera vehículos y registra gastos y combustible con lecturas verificables.',
    category: 'Flotilla y mantenimiento',
    keywords: ['vehículos', 'unidad', 'patrimonial', 'mantenimiento', 'seguros', 'combustible', 'odómetro', 'rendimiento', 'gastos'],
    href: '/manuales/flotilla-y-patrimonio.v1.html',
    documentTitle: 'Manual de Usuario - Flotilla y patrimonio · DIVOC',
    edition: 'Octubre de 2026',
    contents: '7 pasos · 5 capturas · Lista de verificación',
  },
  {
    id: 'clientes-pasajeros-y-autoservicio',
    title: 'Clientes, pasajeros y autoservicio',
    description: 'Mantén expedientes y contactos y acompaña al cliente en sus solicitudes, documentos y cuenta, y al pasajero en su seguimiento.',
    category: 'Atención al cliente',
    keywords: ['directorio', 'contactos', 'crédito', 'portal', 'autoservicio', 'pasajero', 'seguimiento', 'manifiesto'],
    href: '/manuales/clientes-pasajeros-y-autoservicio.v1.html',
    documentTitle: 'Manual de Usuario - Clientes, pasajeros y autoservicio · DIVOC',
    edition: 'Octubre de 2026',
    contents: '8 pasos · 6 capturas · Lista de verificación',
  },
]

export function normalizeManualSearch(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es').trim()
}
