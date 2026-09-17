/**
 * UX-166. The skeleton is purely visual, so without a live region a screen
 * reader lands on an empty page and hears nothing at all while the trip loads.
 * `role="status"` announces the wait; the skeleton blocks themselves are hidden
 * from the accessibility tree so they do not read out as a list of empty boxes.
 */
export default function LoadingScreen() {
  const { t } = useI18n()
  return (
    <div className="cockpit-bg min-h-dvh px-5 py-6" role="status" aria-busy="true">
      <span className="sr-only">{t('loading')}</span>
      <div className="mx-auto max-w-7xl" aria-hidden="true">
        <div className="mb-8 flex items-center justify-between">
          <img src="/divoc-wordmark.svg" alt="" width={347} height={88} className="h-auto w-28 brightness-0 invert" />
          <div className="h-7 w-32 animate-pulse rounded-full bg-white/5" />
        </div>
        <div className="grid gap-4 lg:grid-cols-12 lg:gap-5">
          <div className="space-y-4 lg:col-span-5">
            <div className="glass-card h-72 animate-pulse rounded-3xl" />
            <div className="glass-card h-52 animate-pulse rounded-3xl" />
          </div>
          <div className="space-y-4 lg:col-span-7">
            <div className="glass-card h-[32rem] animate-pulse rounded-3xl" />
            <div className="glass-card h-56 animate-pulse rounded-3xl" />
          </div>
        </div>
      </div>
    </div>
  )
}
import { useI18n } from '@/i18n'
