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
    <section className="glass-card overflow-hidden rounded-3xl p-5 sm:p-6">
      <div className="mb-8 flex items-start justify-between gap-4">
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-[0.2em] text-dark-passenger-content-secondary">
            {t('serviceEyebrow')}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            {firstName ? t('hello', { name: firstName }) : t('welcome')}
          </h1>
        </div>
        <div className="soft-panel flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl">
          <Icon className={`h-5 w-5 ${cfg.color}`} aria-hidden="true" />
        </div>
      </div>

      {/* Live region: it must stay mounted across status changes for assistive
          technology to announce them, so only the inner block is keyed. */}
      <div
        className="soft-panel rounded-2xl p-4"
        role={urgent ? 'alert' : 'status'}
        aria-live={urgent ? 'assertive' : 'polite'}
        aria-atomic="true"
      >
        <div key={status} className="animate-status-in">
          <div className="mb-2 flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5">
              {cfg.pulse && <span className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-50 ${cfg.glow}`} />}
              <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${cfg.glow}`} />
            </span>
            <span className={`text-sm font-semibold ${cfg.color}`}>{t(cfg.label)}</span>
          </div>
          <p className="max-w-md text-sm leading-6 text-white/75">{t(cfg.message)}</p>
        </div>
      </div>
    </section>
  )
}
