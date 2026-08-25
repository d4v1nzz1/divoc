import { useEffect, useRef, useState } from 'react'
import { getBusinessDateTimeParts } from '@divoc/shared-types'

interface TimeWheelPickerProps {
  value: string
  onChange: (next: string) => void
  variant?: 'default' | 'compact'
}

const DEFAULT_ROW_HEIGHT = 48
const COMPACT_ROW_HEIGHT = 42
const VISIBLE_ROWS = 3
const PAD_ROWS = (VISIBLE_ROWS - 1) / 2

const HOURS = Array.from({ length: 24 }, (_, i) => i)
const MINUTES = Array.from({ length: 60 }, (_, i) => i)

function pad(n: number) {
  return n.toString().padStart(2, '0')
}

function WheelColumn({
  values,
  selected,
  onSelect,
  rowHeight,
  compact,
}: {
  values: number[]
  selected: number
  onSelect: (v: number) => void
  rowHeight: number
  compact: boolean
}) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const scrollTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const isSyncingRef = useRef(false)
  const [isEditing, setIsEditing] = useState(false)
  const [draft, setDraft] = useState('')

  useEffect(() => {
    const el = scrollRef.current
    if (!el || isEditing) return
    isSyncingRef.current = true
    el.scrollTop = selected * rowHeight
    const reset = setTimeout(() => { isSyncingRef.current = false }, 50)
    return () => clearTimeout(reset)
  }, [selected, isEditing, rowHeight])

  useEffect(() => {
    if (!isEditing) return
    setDraft(pad(selected))
    window.setTimeout(() => inputRef.current?.select(), 0)
  }, [isEditing, selected])

  function handleScroll() {
    if (isSyncingRef.current || isEditing) return
    if (scrollTimer.current) clearTimeout(scrollTimer.current)
    scrollTimer.current = setTimeout(() => {
      const el = scrollRef.current
      if (!el) return
      const idx = Math.round(el.scrollTop / rowHeight)
      const clamped = Math.max(0, Math.min(values.length - 1, idx))
      const next = values[clamped]
      if (next !== undefined) onSelect(next)
    }, 120)
  }

  function handleClick(v: number) {
    if (v === selected) {
      setIsEditing(true)
      return
    }
    const el = scrollRef.current
    if (!el) return
    el.scrollTo({ top: v * rowHeight, behavior: 'smooth' })
    onSelect(v)
  }

  function commitDraft() {
    if (!draft) {
      setIsEditing(false)
      return
    }
    const parsed = parseInt(draft, 10)
    const next = Math.max(values[0] ?? 0, Math.min(values[values.length - 1] ?? 0, parsed))
    onSelect(next)
    setIsEditing(false)
  }

  return (
    <div
      ref={scrollRef}
      onScroll={handleScroll}
      className={`${compact ? 'w-16' : 'w-20'} overflow-y-auto snap-y snap-mandatory scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden`}
      style={{ height: rowHeight * VISIBLE_ROWS }}
    >
      <div style={{ height: PAD_ROWS * rowHeight }} />
      {values.map(v => (
        isEditing && v === selected ? (
          <div
            key={v}
            className="flex w-full snap-center items-center justify-center"
            style={{ height: rowHeight }}
          >
            <input
              ref={inputRef}
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={2}
              value={draft}
              onChange={event => setDraft(event.target.value.replace(/\D/g, '').slice(0, 2))}
              onBlur={commitDraft}
              onClick={event => event.stopPropagation()}
              onKeyDown={event => {
                if (event.key === 'Enter') commitDraft()
                if (event.key === 'Escape') setIsEditing(false)
              }}
              className={`${compact ? 'h-9 w-12 text-xl' : 'h-10 w-14 text-2xl'} rounded-lg border border-divoc-gold/50 bg-white text-center font-semibold text-divoc-ink outline-none ring-2 ring-divoc-gold/20`}
            />
          </div>
        ) : (
          <button
            key={v}
            type="button"
            onClick={() => handleClick(v)}
            className={`flex w-full snap-center items-center justify-center transition-colors ${
              v === selected
                ? `${compact ? 'text-xl' : 'text-2xl'} font-semibold text-divoc-ink`
                : `${compact ? 'text-lg' : 'text-xl'} text-slate-300`
            }`}
            style={{ height: rowHeight }}
          >
            {pad(v)}
          </button>
        )
      ))}
      <div style={{ height: PAD_ROWS * rowHeight }} />
    </div>
  )
}

export default function TimeWheelPicker({ value, onChange, variant = 'default' }: TimeWheelPickerProps) {
  const now = getBusinessDateTimeParts(new Date())
  const compact = variant === 'compact'
  const rowHeight = compact ? COMPACT_ROW_HEIGHT : DEFAULT_ROW_HEIGHT
  const [hStr, mStr] = value.split(':')
  const parsedHour = hStr !== undefined ? parseInt(hStr, 10) : NaN
  const parsedMinute = mStr !== undefined ? parseInt(mStr, 10) : NaN
  const hour = Number.isFinite(parsedHour) ? parsedHour : now.hour
  const minute = Number.isFinite(parsedMinute) ? parsedMinute : now.minute

  function setHour(next: number) {
    onChange(`${pad(next)}:${pad(minute)}`)
  }
  function setMinute(next: number) {
    onChange(`${pad(hour)}:${pad(next)}`)
  }

  return (
    <div className={`${compact ? 'relative mt-2 flex h-[126px] items-center justify-center gap-2 overflow-hidden rounded-2xl border border-slate-200 bg-white px-3 py-0' : 'relative mt-2 flex items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-1'}`}>
      <div
        className="pointer-events-none absolute left-2 right-2 border-y border-divoc-gold/40 bg-divoc-gold/5"
        style={{ top: PAD_ROWS * rowHeight + (compact ? 0 : 4), height: rowHeight }}
      />
      <WheelColumn values={HOURS} selected={hour} onSelect={setHour} rowHeight={rowHeight} compact={compact} />
      <span className={`${compact ? 'text-xl' : 'text-2xl'} pb-0.5 font-semibold text-divoc-ink`}>:</span>
      <WheelColumn values={MINUTES} selected={minute} onSelect={setMinute} rowHeight={rowHeight} compact={compact} />
    </div>
  )
}
