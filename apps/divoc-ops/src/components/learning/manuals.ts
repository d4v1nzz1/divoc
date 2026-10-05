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
]

export function normalizeManualSearch(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es').trim()
}
