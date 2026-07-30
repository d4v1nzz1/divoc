import { useEffect, useRef } from 'react'

interface TimeWheelPickerProps {
  value: string
  onChange: (next: string) => void
}

const ROW_HEIGHT = 40
const VISIBLE_ROWS = 5
const PAD_ROWS = (VISIBLE_ROWS - 1) / 2

const HOURS = Array.from({ length: 24 }, (_, i) => i)
const MINUTES = Array.from({ length: 60 }, (_, i) => i)

function pad(n: number) {
  return n.toString().padStart(2, '0')
}

function WheelColumn({ values, selected, onSelect }: { values: number[]; selected: number; onSelect: (v: number) => void }) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const scrollTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const isSyncingRef = useRef(false)

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    isSyncingRef.current = true
    el.scrollTop = selected * ROW_HEIGHT
    const reset = setTimeout(() => { isSyncingRef.current = false }, 50)
    return () => clearTimeout(reset)
    // Only re-sync when the selected value changes externally (initial mount / value prop change),
    // not on every scroll-driven onSelect call, to avoid fighting the user's scroll.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function handleScroll() {
    if (isSyncingRef.current) return
    if (scrollTimer.current) clearTimeout(scrollTimer.current)
    scrollTimer.current = setTimeout(() => {
      const el = scrollRef.current
      if (!el) return
      const idx = Math.round(el.scrollTop / ROW_HEIGHT)
      const clamped = Math.max(0, Math.min(values.length - 1, idx))
      const next = values[clamped]
      if (next !== undefined) onSelect(next)
    }, 120)
  }

  function handleClick(v: number) {
    const el = scrollRef.current
    if (!el) return
    el.scrollTo({ top: v * ROW_HEIGHT, behavior: 'smooth' })
    onSelect(v)
  }

  return (
    <div
      ref={scrollRef}
      onScroll={handleScroll}
      className="h-[200px] w-16 overflow-y-auto snap-y snap-mandatory scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      <div style={{ height: PAD_ROWS * ROW_HEIGHT }} />
      {values.map(v => (
        <button
          key={v}
          type="button"
          onClick={() => handleClick(v)}
          className={`flex items-center justify-center w-full snap-center transition-colors ${
            v === selected ? 'text-divoc-ink font-semibold' : 'text-slate-300'
          }`}
          style={{ height: ROW_HEIGHT }}
        >
          {pad(v)}
        </button>
      ))}
      <div style={{ height: PAD_ROWS * ROW_HEIGHT }} />
    </div>
  )
}

export default function TimeWheelPicker({ value, onChange }: TimeWheelPickerProps) {
  const now = new Date()
  const [hStr, mStr] = value.split(':')
  const parsedHour = hStr !== undefined ? parseInt(hStr, 10) : NaN
  const parsedMinute = mStr !== undefined ? parseInt(mStr, 10) : NaN
  const hour = Number.isFinite(parsedHour) ? parsedHour : now.getHours()
  const minute = Number.isFinite(parsedMinute) ? parsedMinute : now.getMinutes()

  function setHour(next: number) {
    onChange(`${pad(next)}:${pad(minute)}`)
  }
  function setMinute(next: number) {
    onChange(`${pad(hour)}:${pad(next)}`)
  }

  return (
    <div className="relative flex items-center justify-center gap-1 rounded-2xl border border-slate-200 bg-white px-4 py-2 mt-2">
      <div
        className="pointer-events-none absolute left-2 right-2 border-y border-divoc-gold/40 bg-divoc-gold/5"
        style={{ top: PAD_ROWS * ROW_HEIGHT + 8, height: ROW_HEIGHT }}
      />
      <WheelColumn values={HOURS} selected={hour} onSelect={setHour} />
      <span className="text-lg font-semibold text-divoc-ink pb-0.5">:</span>
      <WheelColumn values={MINUTES} selected={minute} onSelect={setMinute} />
    </div>
  )
}
