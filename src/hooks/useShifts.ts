import { useCallback, useEffect, useRef, useState } from 'react'
import {
  applyShiftTimes, BLANK_PAY, cleanExtras, loadExtras, loadSettings, loadShifts, parseExtrasMap, parseSettings, parseShiftMap,
  sameExtras, saveExtras, saveSettings, saveShifts, sortCodes, withDays,
  EXTRAS_STORAGE_KEY, SETTINGS_STORAGE_KEY, SHIFTS_STORAGE_KEY,
  type DayExtras, type DayRecords, type ExtrasMap, type ShiftCode, type ShiftMap, type ShiftSettings,
} from '../utils/shifts'
import {
  downloadShiftSettings,
  downloadShiftsFromSupabase,
  isFriend,
  isSupabaseEnabled,
  rosterOwnerId,
  saveShiftDaysToSupabase,
  uploadShiftSettings,
} from './useSupabase'

/** Days changed on this device that the cloud has not confirmed yet (survives reloads) */
const PENDING_KEY = 'nurse-bookshelf-shifts-pending'
/** Settings changed on this device and not uploaded yet */
const SETTINGS_PENDING_KEY = 'nurse-bookshelf-shift-settings-pending'
/** Set after the first successful sync, so schedules made before cloud sync get uploaded once */
const SYNCED_ONCE_KEY = 'nurse-bookshelf-shifts-synced-once'
const PUSH_DEBOUNCE_MS = 1200
const RETRY_MS = 30_000

/**
 * local: no Supabase configured · missing-table: the tables/columns from
 * supabase/shifts-table.sql aren't there yet (the schedule keeps working on this device)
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

function flag(key: string, on?: boolean): boolean {
  try {
    if (on === undefined) return localStorage.getItem(key) === '1'
    if (on) localStorage.setItem(key, '1')
    else localStorage.removeItem(key)
  } catch { /* ignore */ }
  return Boolean(on)
}

const sameCodes = (a?: ShiftCode[], b?: ShiftCode[]) => (a ?? []).join() === (b ?? []).join()

/** Rates to start with: a friend's roster has none until they put theirs in */
const blankPay = () => (isFriend() ? BLANK_PAY : undefined)

/** The hours of the shifts come with the settings, and everything else is counted with them */
function withTimes(s: ShiftSettings): ShiftSettings {
  applyShiftTimes(s.times)
  return s
}

interface Data {
  shifts: ShiftMap
  extras: ExtrasMap
}

export function useShifts() {
  const cloud = isSupabaseEnabled()
  // First: the extras are read against the usual end of each shift
  const [settings, setSettingsState] = useState<ShiftSettings>(() => withTimes(loadSettings(blankPay())))
  const [data, setData] = useState<Data>(() => ({ shifts: loadShifts(), extras: loadExtras() }))
  const [syncStatus, setSyncStatus] = useState<ShiftSyncStatus>(cloud ? 'loading' : 'local')

  const dataRef = useRef(data)
  const settingsRef = useRef(settings)
  const pendingRef = useRef<Set<string>>(loadPending())
  const pushTimer = useRef<number | undefined>(undefined)
  const pushing = useRef(false)
  const missingTable = useRef(false)

  const commit = useCallback((next: Data) => {
    dataRef.current = next
    saveShifts(next.shifts)
    saveExtras(next.extras)
    setData(next)
  }, [])

  // ── Cloud ──

  const push = useCallback(async () => {
    window.clearTimeout(pushTimer.current)
    if (!cloud || missingTable.current || pushing.current) return
    const keys = [...pendingRef.current]
    const settingsDirty = flag(SETTINGS_PENDING_KEY)
    if (keys.length === 0 && !settingsDirty) {
      setSyncStatus('synced')
      return
    }
    pushing.current = true
    setSyncStatus('syncing')
    const snap = dataRef.current
    const hasData = (k: string) => Boolean(snap.shifts[k]?.length || snap.extras[k])
    const upserts = keys.filter(hasData).map((k) => ({ day: k, codes: snap.shifts[k] ?? [], extras: snap.extras[k] ?? {} }))
    const deletes = keys.filter((k) => !hasData(k))
    const userId = rosterOwnerId()
    const settingsSnap = settingsRef.current
    let result = await saveShiftDaysToSupabase(userId, upserts, deletes)
    if (result.ok && settingsDirty) result = await uploadShiftSettings(userId, settingsSnap)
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

    // Only what was not edited again while uploading is confirmed
    const now = dataRef.current
    for (const k of keys) {
      if (sameCodes(now.shifts[k], snap.shifts[k]) && sameExtras(now.extras[k], snap.extras[k])) pendingRef.current.delete(k)
    }
    savePending(pendingRef.current)
    if (settingsDirty && settingsRef.current === settingsSnap) flag(SETTINGS_PENDING_KEY, false)
    flag(SYNCED_ONCE_KEY, true)
    if (pendingRef.current.size || flag(SETTINGS_PENDING_KEY)) void push()
    else setSyncStatus('synced')
  }, [cloud])

  const schedulePush = useCallback(() => {
    if (!cloud) return
    window.clearTimeout(pushTimer.current)
    if (missingTable.current) return
    setSyncStatus('pending')
    pushTimer.current = window.setTimeout(() => void push(), PUSH_DEBOUNCE_MS)
  }, [cloud, push])

  /** Cloud copy, with what was changed here and not yet uploaded kept as it is on this device */
  const pull = useCallback(async () => {
    if (!cloud || pushing.current) return
    const userId = rosterOwnerId()
    const [result, settingsResult] = await Promise.all([downloadShiftsFromSupabase(userId), downloadShiftSettings(userId)])
    for (const r of [result, settingsResult]) {
      if (!r.ok) {
        if (r.missingTable) {
          missingTable.current = true
          setSyncStatus('missing-table')
        } else {
          console.warn('[useShifts] Download failed:', r.message)
          setSyncStatus('error')
        }
        return
      }
    }
    if (!result.ok || !settingsResult.ok) return
    missingTable.current = false

    // First sync on this device: everything already here counts as unsynced work
    if (!flag(SYNCED_ONCE_KEY)) {
      const local = dataRef.current
      for (const k of [...Object.keys(local.shifts), ...Object.keys(local.extras)]) pendingRef.current.add(k)
      savePending(pendingRef.current)
      if (!settingsResult.data) flag(SETTINGS_PENDING_KEY, true)
    }

    if (settingsResult.data && !flag(SETTINGS_PENDING_KEY)) {
      const s = withTimes(parseSettings(settingsResult.data.data, blankPay()))
      settingsRef.current = s
      saveSettings(s)
      setSettingsState(s)
    }

    const remoteShifts = parseShiftMap(Object.fromEntries(result.data.map((r) => [r.day, r.codes])))
    const remoteExtras = parseExtrasMap(Object.fromEntries(result.data.map((r) => [r.day, r.extras])))
    const local = dataRef.current
    for (const k of pendingRef.current) {
      if (local.shifts[k]?.length) remoteShifts[k] = local.shifts[k]
      else delete remoteShifts[k]
      if (local.extras[k]) remoteExtras[k] = local.extras[k]
      else delete remoteExtras[k]
    }
    commit({ shifts: remoteShifts, extras: remoteExtras })

    if (pendingRef.current.size || flag(SETTINGS_PENDING_KEY)) void push()
    else {
      flag(SYNCED_ONCE_KEY, true)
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
      if (e.key === SHIFTS_STORAGE_KEY || e.key === EXTRAS_STORAGE_KEY) {
        const next = { shifts: loadShifts(), extras: loadExtras() }
        dataRef.current = next
        setData(next)
      } else if (e.key === SETTINGS_STORAGE_KEY) {
        const s = withTimes(loadSettings(blankPay()))
        settingsRef.current = s
        setSettingsState(s)
      } else if (e.key === PENDING_KEY) {
        pendingRef.current = loadPending()
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  // ── Edits ──

  const update = useCallback((fn: (prev: Data) => Data) => {
    const prev = dataRef.current
    const next = fn(prev)
    let changed = false
    const keys = new Set([
      ...Object.keys(prev.shifts), ...Object.keys(next.shifts),
      ...Object.keys(prev.extras), ...Object.keys(next.extras),
    ])
    for (const k of keys) {
      if (!sameCodes(prev.shifts[k], next.shifts[k]) || !sameExtras(prev.extras[k], next.extras[k])) {
        pendingRef.current.add(k)
        changed = true
      }
    }
    if (!changed) return
    savePending(pendingRef.current)
    commit(next)
    schedulePush()
  }, [commit, schedulePush])

  const withCodes = (shifts: ShiftMap, key: string, codes: ShiftCode[]): ShiftMap => {
    const next = { ...shifts }
    const sorted = sortCodes(codes)
    if (sorted.length) next[key] = sorted
    else delete next[key]
    return next
  }

  /** Clearing a day (no codes) also clears its OT, PR and team */
  const setDay = useCallback((key: string, codes: ShiftCode[]) => {
    update((prev) => {
      const extras = { ...prev.extras }
      if (codes.length === 0) delete extras[key]
      return { shifts: withCodes(prev.shifts, key, codes), extras }
    })
  }, [update])

  const toggleShift = useCallback((key: string, code: ShiftCode) => {
    update((prev) => {
      const current = prev.shifts[key] ?? []
      // OFF replaces the day's shifts, and a shift replaces OFF
      const codes = current.includes(code)
        ? current.filter((c) => c !== code)
        : code === 'off' ? ['off' as const] : [...current.filter((c) => c !== 'off'), code]
      return { ...prev, shifts: withCodes(prev.shifts, key, codes) }
    })
  }, [update])

  const setExtras = useCallback((key: string, patch: Partial<DayExtras>) => {
    update((prev) => {
      const merged = cleanExtras({ ...prev.extras[key], ...patch })
      const extras = { ...prev.extras }
      if (merged) extras[key] = merged
      else delete extras[key]
      return { ...prev, extras }
    })
  }, [update])

  /** Undo: put days back as they were, with their OT, standby and the rest */
  const restoreDays = useCallback((days: DayRecords) => update((prev) => withDays(prev, days)), [update])

  /** From a backup file: merge (the file wins on days in both) or replace everything */
  const importShifts = useCallback((shifts: ShiftMap, extras: ExtrasMap, merge: boolean) => {
    update((prev) => (merge
      ? { shifts: { ...prev.shifts, ...shifts }, extras: { ...prev.extras, ...extras } }
      : { shifts: { ...shifts }, extras: { ...extras } }))
  }, [update])

  const setSettings = useCallback((next: ShiftSettings) => {
    withTimes(next)
    settingsRef.current = next
    saveSettings(next)
    setSettingsState(next)
    flag(SETTINGS_PENDING_KEY, true)
    schedulePush()
  }, [schedulePush])

  return {
    shifts: data.shifts,
    extras: data.extras,
    settings,
    setDay,
    restoreDays,
    toggleShift,
    setExtras,
    setSettings,
    importShifts,
    syncStatus,
  }
}
