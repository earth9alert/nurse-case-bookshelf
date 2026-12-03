import { useCallback, useEffect, useState } from 'react'
import { loadShifts, saveShifts, sortCodes, SHIFTS_STORAGE_KEY, type ShiftCode, type ShiftMap } from '../utils/shifts'

export function useShifts() {
  const [shifts, setShifts] = useState<ShiftMap>(loadShifts)

  // Another tab changed the schedule
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === SHIFTS_STORAGE_KEY) setShifts(loadShifts())
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const update = useCallback((fn: (prev: ShiftMap) => ShiftMap) => {
    setShifts((prev) => {
      const next = fn(prev)
      saveShifts(next)
      return next
    })
  }, [])

  const setDay = useCallback((key: string, codes: ShiftCode[]) => {
    update((prev) => {
      const next = { ...prev }
      const sorted = sortCodes(codes)
      if (sorted.length) next[key] = sorted
      else delete next[key]
      return next
    })
  }, [update])

  const toggleShift = useCallback((key: string, code: ShiftCode) => {
    update((prev) => {
      const current = prev[key] ?? []
      const codes = current.includes(code) ? current.filter((c) => c !== code) : [...current, code]
      const next = { ...prev }
      const sorted = sortCodes(codes)
      if (sorted.length) next[key] = sorted
      else delete next[key]
      return next
    })
  }, [update])

  /** From a backup file: merge (the file wins on days in both) or replace everything */
  const importShifts = useCallback((map: ShiftMap, merge: boolean) => {
    update((prev) => (merge ? { ...prev, ...map } : { ...map }))
  }, [update])

  return { shifts, setDay, toggleShift, importShifts }
}
