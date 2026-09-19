import { CalendarDays, Users, BriefcaseBusiness, Hash, StickyNote, CircleX, ChevronDown } from 'lucide-react'
import { formatBusinessDateTime, type PassengerTrip } from '@divoc/shared-types'
import { useI18n } from '@/i18n'

export default function TripDetails({ trip }: { trip: PassengerTrip }) {
  const { locale, t } = useI18n()
  const date = formatBusinessDateTime(trip.scheduledAt, locale, {
    weekday: 'short', year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
  })
  return (
    <div>
      <details className="service-details" open>
        <summary>
          <CalendarDays className="h-5 w-5 shrink-0 text-blue-300" aria-hidden="true" />
          <h2 className="text-sm font-semibold sm:text-base">{t('serviceDetails')}</h2>
          <ChevronDown className="details-chevron ml-auto h-4 w-4 shrink-0 text-blue-300" aria-hidden="true" />
        </summary>
        <dl className="details-grid">
          <DataTile icon={CalendarDays} label={t('dateTime')} value={date} />
          <DataTile icon={Users} label={t('passengers')} value={String(trip.passengers)} />
          <DataTile icon={BriefcaseBusiness} label={t('luggage')} value={t('pieces', { count: trip.luggage })} />
          <DataTile icon={Hash} label={t('folio')} value={trip.folio} mono />
        </dl>
        {trip.notes && (
          <div className="service-note">
            <p className="mb-1 flex items-center gap-2 text-xs font-semibold text-divoc-gold"><StickyNote className="h-4 w-4" aria-hidden="true" />{t('notes')}</p>
            <p className="whitespace-pre-line break-words text-sm leading-6 text-white/80">{trip.notes}</p>
          </div>
        )}
      </details>
      {trip.cancellationReason && (
        <div className="mt-3 rounded-2xl border border-red-400/25 bg-red-400/5 p-4">
          <p className="mb-1 flex items-center gap-2 text-xs font-semibold text-red-300"><CircleX className="h-4 w-4" aria-hidden="true" />{t('cancellationReason')}</p>
          <p className="whitespace-pre-line break-words text-sm leading-6 text-red-100">{trip.cancellationReason}</p>
        </div>
      )}
    </div>
  )
}

function DataTile({ icon: Icon, label, value, mono }: { icon: typeof CalendarDays; label: string; value: string; mono?: boolean }) {
  return (
    <div className="detail-item">
      <dt className="mb-2 flex items-center gap-1.5 text-[10px] text-dark-passenger-content-secondary"><Icon className="h-4 w-4 shrink-0 text-blue-300" aria-hidden="true" /><span className="detail-label">{label}</span></dt>
      <dd className={`break-words text-xs font-medium leading-relaxed text-white sm:text-sm ${mono ? 'font-mono' : ''}`}>{value}</dd>
    </div>
  )
}
