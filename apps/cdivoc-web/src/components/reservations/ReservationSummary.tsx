import { CalendarDays, Clock3, Users, BriefcaseBusiness, CarFront, Pencil } from 'lucide-react'
import { useI18n } from '@/i18n'
import { reservationDay, type ReservationForm } from '@/lib/reservation-request'

interface Props {
  form: ReservationForm
  preferredVehicle: string
  onEdit?: () => void
  busy?: boolean
  received?: boolean
}

export default function ReservationSummary({ form, preferredVehicle, onEdit, busy, received }: Props) {
  const { t, locale } = useI18n()
  const day = reservationDay(form.fecha, locale)
  const count = (value: string, min: number) => {
    const number = Number(value)
    return value.trim() && Number.isInteger(number) && number >= min && number <= 20 ? String(number) : '—'
  }
  return (
    <aside aria-label={t('Resumen de su solicitud')} className="overflow-hidden rounded-[24px] bg-divoc-navy text-white">
      <div className="flex items-start justify-between gap-4 border-b border-white/15 px-6 py-6 sm:px-7">
        <div>
          <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-divoc-gold">DIVOC · {t('Su traslado')}</p>
          <h3 className="mt-2 text-xl font-medium tracking-tight">{t(received ? 'Detalles enviados' : 'Resumen de su solicitud')}</h3>
        </div>
        {onEdit && <button type="button" disabled={busy} onClick={onEdit} aria-label={t('Editar traslado')} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/30 text-white/85 hover:bg-white/10 focus-visible:outline-divoc-gold disabled:opacity-40"><Pencil aria-hidden="true" className="h-4 w-4" /></button>}
      </div>
      <div className="px-6 py-6 sm:px-7">
        <ol className="space-y-5 border-l border-divoc-gold/50 pl-5">
          {[['Punto de recogida', form.origen, 'Añada el punto de recogida'], ['Destino', form.destino, 'Añada su destino']].map(([label, value, placeholder], index) => (
            <li key={label} className="relative">
              <span aria-hidden="true" className={`absolute -left-[25px] top-1 h-[9px] w-[9px] border border-divoc-gold ${index ? 'bg-divoc-gold' : 'rounded-full bg-divoc-navy'}`} />
              <p className="text-[10px] uppercase tracking-[0.13em] text-white/60">{t(label)}</p>
              <p className={`mt-1 break-words text-sm leading-relaxed ${value.trim() ? 'text-white' : 'text-white/55'}`}>{value.trim() || t(placeholder)}</p>
            </li>
          ))}
        </ol>
        <dl className="mt-6 grid grid-cols-2 gap-x-5 gap-y-5 border-t border-white/15 pt-6">
          {[
            { Icon: CalendarDays, label: 'Fecha del servicio', value: day || t('Por definir') },
            { Icon: Clock3, label: 'Hora de recogida', value: form.hora || t('Por definir') },
            { Icon: Users, label: 'Pasajeros', value: count(form.pasajeros, 1) },
            { Icon: BriefcaseBusiness, label: 'Maletas / bultos', value: count(form.maletas, 0) },
          ].map(({ Icon, label, value }) => (
            <div key={label}>
              <dt className="flex items-center gap-2 text-[11px] text-white/65"><Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-divoc-gold" />{t(label)}</dt>
              <dd className="mt-2 break-words text-sm font-medium capitalize">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-[11px] text-white/60">{t('Hora local de Ciudad Juárez.')}</p>
        <div className="mt-6 border-t border-white/15 pt-5">
          <p className="flex items-center gap-2 text-xs text-white/65"><CarFront aria-hidden="true" className="h-4 w-4 text-divoc-gold" />{t('Unidad de preferencia')}</p>
          <p className="mt-2 break-words text-sm leading-relaxed">{preferredVehicle || t('Le ayudamos a elegir la unidad.')}</p>
          {form.vuelo.trim() && <p className="mt-3 break-words text-xs text-white/75">{t('Vuelo')}: {form.vuelo.trim()}</p>}
        </div>
        <p className="mt-6 rounded-xl bg-white/[0.06] px-4 py-3 text-xs leading-relaxed text-white/75">
          {t(received ? 'Su solicitud está en revisión. Le contactaremos con la disponibilidad y la cotización.' : 'Disponibilidad y tarifa por confirmar. Enviar esta solicitud no genera un cobro.')}
        </p>
      </div>
    </aside>
  )
}
