import { useCallback, useEffect, useRef, useState } from 'react'
import { loadShifts, parseShiftMap, saveShifts, sortCodes, SHIFTS_STORAGE_KEY, type ShiftCode, type ShiftMap } from '../utils/shifts'
import {
  downloadShiftsFromSupabase,
  getAnonymousUserId,
  isSupabaseEnabled,
  saveShiftDaysToSupabase,
} from './useSupabase'

/** Days changed on this device that the cloud has not confirmed yet (survives reloads) */
const PENDING_KEY = 'nurse-bookshelf-shifts-pending'
/** Set after the first successful sync, so schedules made before cloud sync get uploaded once */
const SYNCED_ONCE_KEY = 'nurse-bookshelf-shifts-synced-once'
const PUSH_DEBOUNCE_MS = 1200
const RETRY_MS = 30_000

/**
 * local: no Supabase configured · missing-table: the `shifts` table hasn't been created yet
 * (the schedule keeps working on this device)
 */
export type ShiftSyncStatus = 'local' | 'loading' | 'synced' | 'pending' | 'syncing' | 'error' | 'missing-table'

function loadPending(): Set<string> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(PENDING_KEY) ?? '[]')
    return new Set(Array.isArray(parsed) ? parsed.filter((k): k is string => typeof k === 'string') : [])
  } catch {
    return new Set()
  }
}

function savePending(keys: Set<string>) {
  try {
    if (keys.size) localStorage.setItem(PENDING_KEY, JSON.stringify([...keys]))
    else localStorage.removeItem(PENDING_KEY)
  } catch { /* ignore */ }
}

const sameCodes = (a?: ShiftCode[], b?: ShiftCode[]) => (a ?? []).join() === (b ?? []).join()

export function useShifts() {
  const cloud = isSupabaseEnabled()
  const [shifts, setShifts] = useState<ShiftMap>(loadShifts)
  const [syncStatus, setSyncStatus] = useState<ShiftSyncStatus>(cloud ? 'loading' : 'local')

  const shiftsRef = useRef(shifts)
  const pendingRef = useRef<Set<string>>(loadPending())
  const pushTimer = useRef<number | undefined>(undefined)
  const pushing = useRef(false)
  const missingTable = useRef(false)

  const commit = useCallback((next: ShiftMap) => {
    shiftsRef.current = next
    saveShifts(next)
    setShifts(next)
  }, [])

  // ── Cloud ──

  const push = useCallback(async () => {
    window.clearTimeout(pushTimer.current)
    if (!cloud || missingTable.current || pushing.current) return
    const keys = [...pendingRef.current]
    if (keys.length === 0) {
      setSyncStatus('synced')
      return
    }
    pushing.current = true
    setSyncStatus('syncing')
    const snapshot = shiftsRef.current
    const upserts = keys.filter((k) => snapshot[k]?.length).map((k) => ({ day: k, codes: snapshot[k] }))
    const deletes = keys.filter((k) => !snapshot[k]?.length)
    const result = await saveShiftDaysToSupabase(getAnonymousUserId(), upserts, deletes)
    pushing.current = false

    if (!result.ok) {
      if (result.missingTable) {
        missingTable.current = true
        setSyncStatus('missing-table')
      } else {
        console.warn('[useShifts] Upload failed:', result.message)
        setSyncStatus('error')
        pushTimer.current = window.setTimeout(() => void push(), RETRY_MS)
      }
      return
    }

    // Only days not edited again while uploading are confirmed
    for (const k of keys) {
      if (sameCodes(shiftsRef.current[k], snapshot[k])) pendingRef.current.delete(k)
    }
    savePending(pendingRef.current)
    try { localStorage.setItem(SYNCED_ONCE_KEY, '1') } catch { /* ignore */ }
    if (pendingRef.current.size) void push()
    else setSyncStatus('synced')
  }, [cloud])

  const schedulePush = useCallback(() => {
    if (!cloud) return
    window.clearTimeout(pushTimer.current)
    if (missingTable.current) return
    setSyncStatus('pending')
    pushTimer.current = window.setTimeout(() => void push(), PUSH_DEBOUNCE_MS)
  }, [cloud, push])

  /** Cloud copy, with days changed here and not yet uploaded kept as they are on this device */
  const pull = useCallback(async () => {
    if (!cloud || pushing.current) return
    const result = await downloadShiftsFromSupabase(getAnonymousUserId())
    if (!result.ok) {
      if (result.missingTable) {
        missingTable.current = true
        setSyncStatus('missing-table')
      } else {
        console.warn('[useShifts] Download failed:', result.message)
        setSyncStatus('error')
      }
      return
    }
    missingTable.current = false

    // First sync on this device: everything already here counts as unsynced work
    let firstSync = false
    try { firstSync = localStorage.getItem(SYNCED_ONCE_KEY) !== '1' } catch { /* ignore */ }
    if (firstSync) {
      for (const k of Object.keys(shiftsRef.current)) pendingRef.current.add(k)
      savePending(pendingRef.current)
    }

    const remote = parseShiftMap(Object.fromEntries(result.data.map((r) => [r.day, r.codes])))
    const merged: ShiftMap = { ...remote }
    for (const k of pendingRef.current) {
      const local = shiftsRef.current[k]
      if (local?.length) merged[k] = local
      else delete merged[k]
    }
    commit(merged)

    if (pendingRef.current.size) void push()
    else {
      try { localStorage.setItem(SYNCED_ONCE_KEY, '1') } catch { /* ignore */ }
      setSyncStatus('synced')
    }
  }, [cloud, commit, push])

  useEffect(() => {
    if (!cloud) return
    void pull()
    // Pick up changes made on other devices when coming back to the app
    const onVisible = () => {
      if (document.visibilityState === 'visible') void pull()
    }
    const onOnline = () => void pull()
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', onOnline)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', onOnline)
      window.clearTimeout(pushTimer.current)
    }
  }, [cloud, pull])

  // Another tab changed the schedule
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === SHIFTS_STORAGE_KEY) {
        const next = loadShifts()
        shiftsRef.current = next
        setShifts(next)
      } else if (e.key === PENDING_KEY) {
        pendingRef.current = loadPending()
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  // ── Edits ──

  const update = useCallback((fn: (prev: ShiftMap) => ShiftMap) => {
    const prev = shiftsRef.current
    const next = fn(prev)
    let changed = false
    for (const k of new Set([...Object.keys(prev), ...Object.keys(next)])) {
      if (!sameCodes(prev[k], next[k])) {
        pendingRef.current.add(k)
        changed = true
      }
    }
    if (!changed) return
    savePending(pendingRef.current)
    commit(next)
    schedulePush()
  }, [commit, schedulePush])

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
      // OFF replaces the day's shifts, and a shift replaces OFF
      const codes = current.includes(code)
        ? current.filter((c) => c !== code)
        : code === 'off' ? ['off' as const] : [...current.filter((c) => c !== 'off'), code]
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

  return { shifts, setDay, toggleShift, importShifts, syncStatus }
}
