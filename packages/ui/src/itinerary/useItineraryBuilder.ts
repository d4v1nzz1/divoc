import { useCallback, useMemo, useState } from 'react'
import { daysInRange } from './dateUtils'
import type { IsoDate, SegmentDraft, SegmentLocation, SegmentsByDay } from './types'

function makeLocalId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return `seg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export function useItineraryBuilder() {
  const [rangeStart, setRangeStart] = useState<IsoDate | null>(null)
  const [rangeEnd, setRangeEnd] = useState<IsoDate | null>(null)
  const [selectedDay, setSelectedDayState] = useState<IsoDate | null>(null)
  const [segmentsByDay, setSegmentsByDay] = useState<SegmentsByDay>({})

  const days = useMemo(
    () => (rangeStart && rangeEnd ? daysInRange(rangeStart, rangeEnd) : []),
    [rangeStart, rangeEnd],
  )

  const setRange = useCallback((start: IsoDate | null, end: IsoDate | null) => {
    setRangeStart(start)
    setRangeEnd(end)
    setSelectedDayState(start)
    if (start && end) {
      const valid = new Set(daysInRange(start, end))
      setSegmentsByDay(prev => {
        const next: SegmentsByDay = {}
        for (const [day, segs] of Object.entries(prev)) {
          if (valid.has(day)) next[day] = segs
        }
        return next
      })
    } else {
      setSegmentsByDay({})
    }
  }, [])

  const selectDay = useCallback((day: IsoDate) => setSelectedDayState(day), [])

  const addSegment = useCallback((day: IsoDate, segment: Omit<SegmentDraft, 'localId' | 'date'> & { localId?: string }) => {
    setSegmentsByDay(prev => ({
      ...prev,
      [day]: [...(prev[day] ?? []), { ...segment, localId: segment.localId ?? makeLocalId(), date: day }]
        .sort((a, b) => a.time.localeCompare(b.time)),
    }))
  }, [])

  const updateSegment = useCallback((day: IsoDate, localId: string, patch: Partial<SegmentDraft>) => {
    setSegmentsByDay(prev => ({
      ...prev,
      [day]: (prev[day] ?? [])
        .map(s => (s.localId === localId ? { ...s, ...patch } : s))
        .sort((a, b) => a.time.localeCompare(b.time)),
    }))
  }, [])

  const removeSegment = useCallback((day: IsoDate, localId: string) => {
    setSegmentsByDay(prev => ({
      ...prev,
      [day]: (prev[day] ?? []).filter(s => s.localId !== localId),
    }))
  }, [])

  const copyDay = useCallback((fromDay: IsoDate, toDay: IsoDate) => {
    setSegmentsByDay(prev => {
      const source = prev[fromDay] ?? []
      if (source.length === 0) return prev
      const clones = source
        .map(s => ({ ...s, localId: makeLocalId(), date: toDay }))
        .sort((a, b) => a.time.localeCompare(b.time))
      return {
        ...prev,
        [toDay]: clones,
      }
    })
  }, [])

  const lastDropoffOf = useCallback((day: IsoDate): SegmentLocation | null => {
    const segs = segmentsByDay[day]
    if (!segs || segs.length === 0) return null
    const segment = segs[segs.length - 1]
    if (!segment?.dropoff) return null
    return {
      address: segment.dropoff,
      lat: segment.dropoffLat,
      lng: segment.dropoffLng,
      countryCode: segment.dropoffCountryCode,
      placeId: segment.dropoffPlaceId,
      verificationToken: segment.dropoffVerificationToken,
    }
  }, [segmentsByDay])

  const totalSegmentCount = useMemo(
    () => Object.values(segmentsByDay).reduce((sum, segs) => sum + segs.length, 0),
    [segmentsByDay],
  )

  const reset = useCallback(() => {
    setRangeStart(null)
    setRangeEnd(null)
    setSelectedDayState(null)
    setSegmentsByDay({})
  }, [])

  return {
    rangeStart,
    rangeEnd,
    setRange,
    days,
    selectedDay,
    selectDay,
    segmentsByDay,
    addSegment,
    updateSegment,
    removeSegment,
    copyDay,
    lastDropoffOf,
    totalSegmentCount,
    reset,
  }
}

export type ItineraryBuilderApi = ReturnType<typeof useItineraryBuilder>
