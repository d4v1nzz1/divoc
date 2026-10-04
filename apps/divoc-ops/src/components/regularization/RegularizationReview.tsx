import { ArrowLeft, ArrowRight, Check, ClipboardCheck, FileCheck2, ShieldCheck, Wallet } from 'lucide-react'
import { businessDateKey, businessTimeValue, TRIP_CATEGORY_LABELS, type RegularizationCommand, type RegularizationPreview } from '@divoc/shared-types'
import { RESERVATION_STATUS_LABELS } from '@/components/ui/StatusBadge'
import { Metric, Notice, Section, money, primaryAction, secondaryAction } from './RegularizationUI'

export const dateTime = (value: string) => value ? `${businessDateKey(value)} · ${businessTimeValue(value)}` : 'Sin registrar'
function displayChange(field: string, value: string) {
  if (field === 'Estado') return RESERVATION_STATUS_LABELS[value] ?? value
  if (field === 'Tipo') return TRIP_CATEGORY_LABELS[value as keyof typeof TRIP_CATEGORY_LABELS] ?? value
  if ((field === 'Inicio real' || field === 'Término real' || field === 'Vencimiento del saldo') && !Number.isNaN(Date.parse(value))) return dateTime(value)
  if (field.startsWith('Tarifa') && value !== '' && Number.isFinite(Number(value))) return money(value)
  return value || 'Sin registrar'
}

export default function RegularizationReview({ preview, command, busy, attested, pending, onAttest, onEdit, onConfirm }: {
  preview: RegularizationPreview; command: RegularizationCommand; busy: boolean; attested: boolean; pending: boolean;
  onAttest: (value: boolean) => void; onEdit: () => void; onConfirm: () => void;
}) {
  return <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
    <div className="min-w-0 space-y-5">
      <Section title="Revisar regularización" description="Verifique los datos que quedarán en el historial de esta reservación." icon={ClipboardCheck}>
        <div className="divide-y divide-line">{preview.changes.map(c => <div key={c.field} className="py-4 first:pt-0 last:pb-0">
          <p className="mb-2 text-ops-control">{c.field}</p>
          <div className="grid min-w-0 gap-2 sm:grid-cols-[minmax(0,1fr)_20px_minmax(0,1fr)] sm:items-center">
            <div className="min-w-0 rounded-lg bg-surface-raised p-3"><span className="mb-1 block text-ops-caption text-content-secondary">Antes</span><p className="break-words text-ops-body text-content-secondary-on-tint">{displayChange(c.field, c.before)}</p></div>
            <ArrowRight className="hidden h-4 w-4 text-content-secondary sm:block" aria-hidden="true" />
            <div className="min-w-0 rounded-lg border border-line p-3"><span className="mb-1 block text-ops-caption text-content-secondary">{c.before === c.after ? 'Se conserva' : 'Después'}</span><p className="break-words text-ops-control">{displayChange(c.field, c.after)}</p></div>
          </div>
        </div>)}</div>
      </Section>
      <Section title="Justificación registrada" icon={FileCheck2}>
        <p className="whitespace-pre-wrap break-words text-ops-body">{command.proposal.reason}</p>
        {command.proposal.notes && <div><p className="text-ops-label text-content-secondary">Observaciones</p><p className="mt-1 whitespace-pre-wrap break-words">{command.proposal.notes}</p></div>}
        <p className="text-ops-caption text-content-secondary">{command.proposal.evidenceIds.length} {command.proposal.evidenceIds.length === 1 ? 'evidencia adjunta' : 'evidencias adjuntas'}</p>
      </Section>
    </div>
    <aside className="space-y-5 xl:sticky xl:top-28" aria-label="Resumen y confirmación">
      <Section title="Resumen del servicio" description="Importes en MXN" icon={Wallet}>
        <dl className="space-y-3 text-ops-body">{[['Tarifa y adicionales', preview.fare], ['Recargo por servicio', preview.serviceAmount], ['Recargo nocturno', preview.nightAmount], ['IVA', preview.vatAmount]].map(([label, value]) => <div key={label} className="flex justify-between gap-3"><dt className="text-content-secondary">{label}</dt><dd className="shrink-0 tabular-nums">{money(value!)}</dd></div>)}</dl>
        <Metric label="Total del servicio" value={money(preview.total)} emphasized />
        <div className="rounded-lg bg-surface-raised p-3"><p className="text-ops-control">Vencimiento del saldo: {dateTime(preview.dueAt === undefined ? command.proposal.dueAt : preview.dueAt ?? '')}</p><p className="mt-1 text-ops-caption text-content-secondary">{preview.dueDateBasis === 'completedAt' ? `${preview.creditDays} días desde el término real, al final del día de Ciudad Juárez.` : preview.dueDateBasis === 'stored' ? 'Se conserva la fecha del cierre existente.' : 'Fecha pactada registrada en la captura.'} Aplica si queda saldo por cobrar.</p></div>
        <dl className="space-y-3"><div className="flex justify-between gap-3"><dt className="text-content-secondary">Pagos aplicables</dt><dd className="tabular-nums">{money(preview.paid)}</dd></div><div className="flex justify-between gap-3 border-t border-line pt-3 text-ops-control"><dt>Saldo por cobrar</dt><dd className="tabular-nums">{money(preview.balance)}</dd></div></dl>
        <div className="rounded-lg bg-surface-raised p-3"><p className="text-ops-control">Comisión: {preview.commissionPercent}%</p><p className="mt-1 text-ops-caption text-content-secondary">Sobre {money(preview.commissionBase)}, sin IVA ni propina. Al cobrar el total: <strong className="text-content">{money(preview.commissionPotential)}</strong>. Se reconoce proporcionalmente a los cobros.</p></div>
      </Section>
      <div className="space-y-4 rounded-xl border border-line bg-surface p-4 sm:p-5">
        {pending && <Notice>Hay una confirmación pendiente de verificar. Reintente con estos mismos datos para consultar o completar el registro.</Notice>}
        <label className="flex cursor-pointer items-start gap-3 text-ops-body"><input className="mt-0.5 h-5 w-5 shrink-0 accent-divoc-navy" type="checkbox" checked={attested} disabled={busy} onChange={e => onAttest(e.target.checked)} /><span>Confirmo que el servicio sí se realizó y que los datos capturados corresponden a su ejecución real.</span></label>
        <button className={`${primaryAction} w-full`} disabled={busy || !attested} onClick={onConfirm}><Check className="h-4 w-4 shrink-0" aria-hidden="true" />{busy ? 'Guardando…' : 'Confirmar regularización'}</button>
        <button className={`${secondaryAction} w-full`} disabled={busy || pending} onClick={onEdit}><ArrowLeft className="h-4 w-4" aria-hidden="true" />Editar captura</button>
        <p className="flex gap-2 text-ops-caption text-content-secondary"><ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />Se conserva el folio y se registra cada cambio en Auditoría.</p>
      </div>
    </aside>
  </div>
}
