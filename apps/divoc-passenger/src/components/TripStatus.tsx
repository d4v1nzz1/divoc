import type { ReservationStatus } from '@divoc/shared-types'
import { Check, Clock3, Navigation, ShieldCheck, X, UserCheck } from 'lucide-react'
import { useI18n } from '@/i18n'

const CONFIG: Record<ReservationStatus, {
  label: Parameters<ReturnType<typeof useI18n>['t']>[0]
  message: Parameters<ReturnType<typeof useI18n>['t']>[0]
  color: string
  glow: string
  icon: typeof Clock3
  pulse?: boolean
}> = {
  merged: {
    label: 'mergedLabel', message: 'mergedMessage',
    color: 'text-slate-200',
    glow: 'bg-slate-300',
    icon: Navigation,
  },
  pending: {
    label: 'pendingLabel', message: 'pendingMessage',
    color: 'text-slate-200',
    glow: 'bg-slate-300',
    icon: Clock3,
  },
  confirmed: {
    label: 'confirmedLabel', message: 'confirmedMessage',
    color: 'text-divoc-blue',
    glow: 'bg-divoc-blue',
    icon: ShieldCheck,
  },
  assigned: {
    label: 'assignedLabel', message: 'assignedMessage',
    color: 'text-divoc-gold',
    glow: 'bg-divoc-gold',
    icon: UserCheck,
  },
  in_progress: {
    label: 'inProgressLabel', message: 'inProgressMessage',
    color: 'text-emerald-300',
    glow: 'bg-emerald-400',
    icon: Navigation,
    pulse: true,
  },
  completed: {
    label: 'completedLabel', message: 'completedMessage',
    color: 'text-emerald-300',
    glow: 'bg-emerald-400',
    icon: Check,
  },
  cancelled: {
    label: 'cancelledLabel', message: 'cancelledMessage',
    color: 'text-red-300',
    glow: 'bg-red-400',
    icon: X,
  },
  no_show: {
    label: 'noShowLabel', message: 'noShowMessage',
    color: 'text-orange-300',
    glow: 'bg-orange-400',
    icon: X,
  },
}

interface Props {
  status: ReservationStatus
  passengerName?: string
}

export default function TripStatus({ status, passengerName }: Props) {
  const { t } = useI18n()
  const cfg = CONFIG[status]
  const Icon = cfg.icon
  const firstName = passengerName?.trim().split(/\s+/)[0]

  const urgent = status === 'cancelled' || status === 'no_show'

  return (
    <section className="trip-greeting">
      <div className="min-w-0">
          <h1 className="greeting-title">
            {firstName ? t('hello', { name: firstName }) : t('welcome')}
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-dark-passenger-content-secondary sm:text-base">{t(cfg.message)}</p>
      </div>

      {/* Live region: it must stay mounted across status changes for assistive
          technology to announce them, so only the inner block is keyed. */}
      <div
        className={`service-status ${cfg.color}`}
        role={urgent ? 'alert' : 'status'}
        aria-live={urgent ? 'assertive' : 'polite'}
        aria-atomic="true"
      >
        <div key={status} className="flex animate-status-in items-center gap-2">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5">
              {cfg.pulse && <span className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-50 ${cfg.glow}`} />}
              <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${cfg.glow}`} />
            </span>
            <span className="text-xs font-semibold sm:text-sm">{t(cfg.label)}</span>
          </div>
          <Icon className="hidden h-4 w-4 sm:block" aria-hidden="true" />
        </div>
      </div>
    </section>
  )
}
