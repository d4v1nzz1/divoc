import { CalendarDays, Users, BriefcaseBusiness, Hash, StickyNote, CircleX } from 'lucide-react'
import { formatBusinessDateTime, type PassengerTrip } from '@divoc/shared-types'
import { useI18n } from '@/i18n'

interface Props {
  trip: PassengerTrip
}

function fmt(iso: string, locale: string) {
  return formatBusinessDateTime(iso, locale, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export default function TripDetails({ trip }: Props) {
  const { locale, t } = useI18n()
  return (
    <section className="glass-card rounded-3xl p-5 sm:p-6">
      <div className="mb-5">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-dark-passenger-content-secondary">{t('information')}</p>
        <h2 className="mt-1 text-lg font-semibold text-white">{t('serviceDetails')}</h2>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <DataTile icon={CalendarDays} label={t('dateTime')} value={fmt(trip.scheduledAt, locale)} wide />
        <DataTile icon={Hash} label={t('folio')} value={trip.folio} mono />
        <DataTile icon={Users} label={t('passengers')} value={String(trip.passengers)} />
        <DataTile icon={BriefcaseBusiness} label={t('luggage')} value={t('pieces', { count: trip.luggage })} />
      </div>

      {trip.notes && (
        <div className="soft-panel mt-3 rounded-2xl p-4">
          <div className="mb-2 flex items-center gap-2 text-divoc-gold">
            <StickyNote className="h-4 w-4" aria-hidden="true" />
            <p className="text-xs font-semibold uppercase tracking-[0.14em]">{t('notes')}</p>
          </div>
          <p className="whitespace-pre-line text-sm leading-6 text-white/75">{trip.notes}</p>
        </div>
      )}

      {trip.cancellationReason && (
        <div className="mt-3 rounded-2xl border border-red-400/15 bg-red-400/5 p-4">
          <div className="mb-2 flex items-center gap-2 text-red-300">
            <CircleX className="h-4 w-4" aria-hidden="true" />
            <p className="text-xs font-semibold uppercase tracking-[0.14em]">{t('cancellationReason')}</p>
          </div>
          <p className="text-sm leading-6 text-red-100">{trip.cancellationReason}</p>
        </div>
      )}
    </section>
  )
}

interface DataTileProps {
  icon: typeof CalendarDays
  label: string
  value: string
  mono?: boolean
  wide?: boolean
}

function DataTile({ icon: Icon, label, value, mono, wide }: DataTileProps) {
  return (
    <div className={`soft-panel rounded-2xl p-4 ${wide ? 'col-span-2 sm:col-span-1' : ''}`}>
      <Icon className="mb-5 h-4 w-4 text-divoc-blue" aria-hidden="true" />
      <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-dark-passenger-content-secondary">{label}</p>
      <p className={`text-sm font-medium leading-5 text-white ${mono ? 'font-mono' : ''}`}>{value}</p>
    </div>
  )
}
