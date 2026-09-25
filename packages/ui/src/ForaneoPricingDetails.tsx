import type { ForaneoPricingView } from '@divoc/shared-types'

const money = (amount: string | number) => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(Number(amount))

export default function ForaneoPricingDetails({ pricing, title = 'Foráneo · desglose del tramo' }: { pricing?: ForaneoPricingView | null; title?: string }) {
  if (!pricing) return null
  const settlement = pricing.settlement
  return <div className="my-3 rounded-xl border border-blue-100 bg-blue-50/50 p-4 text-sm text-slate-800">
    <p className="font-semibold">{title}</p>
    <p className="mt-2">Distancia recorrida: {pricing.distanceKm} km × {money(pricing.ratePerKm)}/km = <strong>{money(pricing.distanceAmount)}</strong></p>
    {pricing.concepts.map((line, index) => <p key={index} className="mt-1 flex justify-between gap-4"><span>{line.description}</span><span className="shrink-0">{money(line.amount)}</span></p>)}
    {settlement && ([['Peaje', settlement.tolls], ['Derecho de piso', settlement.floorFee], ['Mascotas', settlement.pets], ['Compras adicionales', settlement.additionalPurchases]] as const).filter(([, amount]) => amount > 0).map(([label, amount]) => <p key={label} className="mt-1 flex justify-between gap-4"><span>{label} · COT</span><span>{money(amount)}</span></p>)}
    {pricing.closeBreakdown && Number(pricing.closeBreakdown.discountAmount) > 0 && <p className="mt-1">Descuento de COT aplicado al cierre: −{money(pricing.closeBreakdown.discountAmount)}</p>}
    {pricing.reason && <p className="mt-2 text-xs text-slate-500">{pricing.reason}</p>}
  </div>
}
