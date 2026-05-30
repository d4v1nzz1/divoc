import { Receipt } from 'lucide-react'
import TopBar from '@/components/layout/TopBar'

export default function Facturacion() {
  return (
    <>
      <TopBar title="Facturación" subtitle="Facturación y cobros" />
      <div className="p-8 flex flex-col items-center justify-center min-h-[60vh] text-slate-300">
        <Receipt className="w-16 h-16 mb-4" />
        <p className="font-display text-xl text-slate-400">Módulo en desarrollo</p>
        <p className="text-sm mt-2">Facturación CFDI 4.0 · Cuentas por cobrar</p>
        <p className="text-xs mt-4 text-slate-300">Disponible en Fase 2</p>
      </div>
    </>
  )
}
