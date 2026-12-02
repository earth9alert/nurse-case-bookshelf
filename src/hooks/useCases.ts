import { useCallback, useEffect, useRef, useState } from 'react'
import { sampleCases } from '../data/sampleCases'
import type { SurgicalCase } from '../types/case'
import {
  uploadCasesToSupabase,
  downloadCasesFromSupabase,
  deleteCasesFromSupabase,
  isSupabaseEnabled,
  getAnonymousUserId,
} from './useSupabase'
import { migrateCasesToStorageUrls } from '../utils/imageMigration'

const STORAGE_KEY = 'nurse-case-bookshelf-cases'
const UPLOAD_DEBOUNCE_MS = 2000
const CACHE_DEBOUNCE_MS = 400
const SKIP_FLUSH_KEY = 'nurse-case-bookshelf-skip-flush'
/** Ids edited/deleted on this device that the cloud has not confirmed yet (survives reloads) */
const PENDING_KEY = 'nurse-case-bookshelf-pending'
/** One-time copy of this device's cases taken before the cloud copy replaced them */
export const LOCAL_BACKUP_KEY = 'nurse-case-bookshelf-local-backup'
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export type SyncStatus = 'local' | 'loading' | 'synced' | 'pending' | 'syncing' | 'error'

// ── Helpers ────────────────────────────────────────────────────────────────

/** Supabase `cases.id` is a UUID column — give legacy/sample/imported string IDs a UUID. */
function ensureUuidIds(cases: SurgicalCase[]): SurgicalCase[] {
  return cases.map((c) => (UUID_RE.test(c.id) ? c : { ...c, id: crypto.randomUUID() }))
}

function freshSampleCases(): SurgicalCase[] {
  return sampleCases.map((c) => ({ ...c, id: crypto.randomUUID() }))
}

function loadCasesFromCache(): SurgicalCase[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed: unknown = JSON.parse(raw)
      if (Array.isArray(parsed)) return ensureUuidIds(parsed as SurgicalCase[])
    }
  } catch (err) {
    console.error('[useCases] Failed to load from cache:', err)
  }
  return freshSampleCases()
}

let quotaWarningShown = false

function saveCasesToCache(cases: SurgicalCase[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cases))
  } catch (err) {
    console.error('[useCases] Failed to cache cases:', err)
    if (err instanceof DOMException && err.name === 'QuotaExceededError' && !quotaWarningShown) {
      // Show once per session — this runs on every edit, so don't spam alerts.
      quotaWarningShown = true
      alert('⚠️ พื้นที่เก็บข้อมูลในเครื่องเต็ม!\n\nแนะนำ:\n1. ลบเคสที่ไม่ใช้\n2. ลดจำนวนรูปภาพ\n3. ส่งออกข้อมูลเป็นไฟล์ backup')
    }
  }
}

interface PendingChanges {
  dirty: Set<string>
  deleted: Set<string>
}

function loadPending(): PendingChanges {
  try {
    const raw = localStorage.getItem(PENDING_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as { dirty?: unknown; deleted?: unknown }
      const ids = (v: unknown) => new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])
      return { dirty: ids(parsed.dirty), deleted: ids(parsed.deleted) }
    }
  } catch {
    // ignore corrupt data
  }
  return { dirty: new Set(), deleted: new Set() }
}

function savePending(p: PendingChanges): void {
  try {
    localStorage.setItem(PENDING_KEY, JSON.stringify({ dirty: [...p.dirty], deleted: [...p.deleted] }))
  } catch {
    // storage full — sync still works for this session
  }
}

/**
 * Combine the cloud copy with this device's unsynced work: cases edited here while
 * offline win over the cloud version, and cases deleted here stay deleted.
 */
function mergeWithPending(remote: SurgicalCase[], local: SurgicalCase[], pending: PendingChanges): SurgicalCase[] {
  const localById = new Map(local.map((c) => [c.id, c]))
  const remoteIds = new Set(remote.map((c) => c.id))
  const merged = remote
    .filter((c) => !pending.deleted.has(c.id))
    .map((c) => (pending.dirty.has(c.id) ? localById.get(c.id) ?? c : c))
  for (const id of pending.dirty) {
    const c = localById.get(id)
    if (c && !remoteIds.has(id)) merged.push(c)
  }
  return merged
}

/**
 * Cases are replaced (never mutated) on every edit, so a different object than the one
 * loaded from the cache means it was edited while the cloud copy was loading.
 */
function applyEditsMadeDuringLoad(
  loaded: SurgicalCase[],
  cached: SurgicalCase[],
  current: SurgicalCase[],
  pending: PendingChanges,
): SurgicalCase[] {
  const cachedById = new Map(cached.map((c) => [c.id, c]))
  const currentById = new Map(current.map((c) => [c.id, c]))
  const edited = current.filter((c) => cachedById.get(c.id) !== c)
  const deleted = cached.filter((c) => !currentById.has(c.id)).map((c) => c.id)
  if (edited.length === 0 && deleted.length === 0) return loaded

  for (const c of edited) pending.dirty.add(c.id)
  for (const id of deleted) {
    pending.deleted.add(id)
    pending.dirty.delete(id)
  }
  const editedById = new Map(edited.map((c) => [c.id, c]))
  const deletedIds = new Set(deleted)
  const result = loaded
    .filter((c) => !deletedIds.has(c.id))
    .map((c) => editedById.get(c.id) ?? c)
  const resultIds = new Set(result.map((c) => c.id))
  for (const c of edited) if (!resultIds.has(c.id)) result.push(c)
  return result
}

// ── Hook ────────────────────────────────────────────────────────────────────

export function useCases() {
  const [cases, setCases] = useState<SurgicalCase[]>([])
  const [isInitialized, setIsInitialized] = useState(false)
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() => (isSupabaseEnabled() ? 'loading' : 'local'))

  // Remote sync bookkeeping:
  //  - syncedJson: id → JSON last confirmed in Supabase (only changed cases get uploaded)
  //  - remoteIds:  ids believed to exist in Supabase (removed ones get deleted)
  const syncedJson = useRef(new Map<string, string>())
  const remoteIds = useRef(new Set<string>())
  const latestCases = useRef<SurgicalCase[]>([])
  const loadStarted = useRef(false)
  const pending = useRef<PendingChanges>(loadPending())
  const syncing = useRef(false)
  /** True until the cloud has been reached once this session (keeps the badge honest) */
  const cloudUnreachable = useRef(false)

  useEffect(() => {
    latestCases.current = cases
  }, [cases])

  // Initial load (guarded so StrictMode's double effect doesn't migrate/upload twice)
  useEffect(() => {
    if (loadStarted.current) return
    loadStarted.current = true
    sessionStorage.removeItem(SKIP_FLUSH_KEY)

    if (!isSupabaseEnabled()) {
      setCases(loadCasesFromCache())
      setIsInitialized(true)
      return
    }

    // Show the cached copy immediately while the cloud copy loads
    const hadCache = localStorage.getItem(STORAGE_KEY) !== null
    const hadPendingRecord = localStorage.getItem(PENDING_KEY) !== null
    const cached = loadCasesFromCache()
    latestCases.current = cached
    setCases(cached)

    const userId = getAnonymousUserId()
    downloadCasesFromSupabase(userId)
      .then(async (remote) => {
        if (remote.length > 0) {
          for (const c of remote) {
            syncedJson.current.set(c.id, JSON.stringify(c))
            remoteIds.current.add(c.id)
          }
          const merged = mergeWithPending(remote, cached, pending.current)
          // Devices updated from an older version have no record of unsynced edits, so keep a
          // one-time copy of what was here before the cloud copy replaces it.
          if (hadCache && !hadPendingRecord && !localStorage.getItem(LOCAL_BACKUP_KEY)) {
            const mergedJson = new Map(merged.map((c) => [c.id, JSON.stringify(c)]))
            const differs = cached.some((c) => mergedJson.get(c.id) !== JSON.stringify(c))
            if (differs) {
              try {
                localStorage.setItem(LOCAL_BACKUP_KEY, JSON.stringify({ savedAt: new Date().toISOString(), cases: cached }))
              } catch (err) {
                console.error('[useCases] Could not keep a pre-sync copy:', err)
              }
            }
          }
          savePending(pending.current)
          // Migrate base64 images to Storage; changed cases are uploaded by the sync effect.
          const migrated = await migrateCasesToStorageUrls(merged, userId)
          // The cached list was on screen (and editable) while downloading/migrating: keep
          // anything changed in the meantime instead of overwriting it with the cloud copy.
          setCases(applyEditsMadeDuringLoad(migrated, cached, latestCases.current, pending.current))
          savePending(pending.current)
        } else {
          console.log('[useCases] Supabase empty - seeding from local cache')
        }
        setSyncStatus('synced')
      })
      .catch((err) => {
        console.error('[useCases] Failed to load from Supabase, using cache:', err)
        // Treat the cache as the last cloud state: only edits made from now on are uploaded,
        // and deletions made while offline still propagate.
        for (const c of cached) {
          remoteIds.current.add(c.id)
          if (!pending.current.dirty.has(c.id)) syncedJson.current.set(c.id, JSON.stringify(c))
        }
        cloudUnreachable.current = true
        setSyncStatus('error')
      })
      .finally(() => setIsInitialized(true))
  }, [])

  // Cache locally (debounced — stringify on every keystroke is wasteful)
  useEffect(() => {
    if (!isInitialized) return
    const timer = setTimeout(() => saveCasesToCache(cases), CACHE_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [cases, isInitialized])

  const syncNow = useCallback(async () => {
    if (!isSupabaseEnabled()) return
    const userId = getAnonymousUserId()
    const current = latestCases.current

    const currentIds = new Set(current.map((c) => c.id))
    const removed = [...remoteIds.current].filter((id) => !currentIds.has(id))
    const changed: { c: SurgicalCase; json: string }[] = []
    for (const c of current) {
      const json = JSON.stringify(c)
      if (syncedJson.current.get(c.id) !== json) changed.push({ c, json })
    }
    if (removed.length === 0 && changed.length === 0) {
      if (!syncing.current) setSyncStatus(cloudUnreachable.current ? 'error' : 'synced')
      return
    }

    // Record unsynced work first, so it survives the app being closed or the upload failing
    for (const { c } of changed) pending.current.dirty.add(c.id)
    for (const id of removed) {
      pending.current.deleted.add(id)
      pending.current.dirty.delete(id)
    }
    savePending(pending.current)
    if (syncing.current) return

    syncing.current = true
    setSyncStatus('syncing')
    let ok = true
    try {
      if (changed.length > 0) {
        const uploaded = await uploadCasesToSupabase(userId, changed.map((x) => x.c))
        if (uploaded) {
          cloudUnreachable.current = false
          const latestJson = new Map(latestCases.current.map((c) => [c.id, c]))
          for (const { c, json } of changed) {
            syncedJson.current.set(c.id, json)
            remoteIds.current.add(c.id)
            const latest = latestJson.get(c.id)
            // Still dirty if it was edited again while uploading
            if (!latest || JSON.stringify(latest) === json) pending.current.dirty.delete(c.id)
          }
        } else ok = false
      }

      if (removed.length > 0) {
        const deleted = await deleteCasesFromSupabase(userId, removed)
        if (deleted) {
          for (const id of removed) {
            remoteIds.current.delete(id)
            syncedJson.current.delete(id)
            pending.current.deleted.delete(id)
          }
        } else ok = false
      }
    } finally {
      syncing.current = false
      savePending(pending.current)
    }

    // If more edits arrived mid-sync, the debounced effect will pick them up.
    setSyncStatus(ok ? (latestCases.current === current ? 'synced' : 'pending') : 'error')
  }, [])

  // Flush cache + cloud immediately (used when backgrounding and before page unload)
  const flush = useCallback(() => {
    if (sessionStorage.getItem(SKIP_FLUSH_KEY)) return // cache was just cleared on purpose
    saveCasesToCache(latestCases.current)
    void syncNow()
  }, [syncNow])

  // Debounced sync to Supabase whenever cases change
  useEffect(() => {
    if (!isInitialized || !isSupabaseEnabled()) return
    setSyncStatus((s) => (s === 'syncing' ? s : 'pending'))
    const timer = setTimeout(() => void syncNow(), UPLOAD_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [cases, isInitialized, syncNow])

  // Flush pending changes when the app is backgrounded/closed (common on phones)
  useEffect(() => {
    if (!isInitialized) return
    const onHide = () => {
      if (document.visibilityState === 'hidden') flush()
    }
    const onOnline = () => void syncNow()
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', flush)
    window.addEventListener('online', onOnline)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', flush)
      window.removeEventListener('online', onOnline)
    }
  }, [isInitialized, syncNow, flush])

  const resetToSample = useCallback(() => {
    setCases(freshSampleCases())
  }, [])

  const upsertCase = useCallback((surgicalCase: SurgicalCase) => {
    setCases((prev) => {
      const idx = prev.findIndex((c) => c.id === surgicalCase.id)
      if (idx >= 0) {
        const next = [...prev]
        next[idx] = surgicalCase
        return next
      }
      return [...prev, surgicalCase]
    })
  }, [])

  const updateManyCases = useCallback((ids: Set<string>, change: (c: SurgicalCase) => SurgicalCase) => {
    setCases((prev) => prev.map((c) => (ids.has(c.id) ? change(c) : c)))
  }, [])

  /** Put a deleted case back at its old position (undo) */
  const restoreCase = useCallback((surgicalCase: SurgicalCase, index: number) => {
    setCases((prev) => {
      if (prev.some((c) => c.id === surgicalCase.id)) return prev
      const next = [...prev]
      next.splice(Math.min(Math.max(index, 0), next.length), 0, surgicalCase)
      return next
    })
  }, [])

  const deleteCase = useCallback((id: string) => {
    // Removal is propagated to Supabase by the sync effect.
    setCases((prev) => prev.filter((c) => c.id !== id))
  }, [])

  const importCases = useCallback((incoming: SurgicalCase[], merge?: boolean) => {
    const normalized = ensureUuidIds(incoming)
    setCases((prev) => {
      if (!merge) return normalized
      // Merge: incoming cases override existing ones with same id, new ones appended
      const existingMap = new Map(prev.map((c) => [c.id, c]))
      for (const c of normalized) existingMap.set(c.id, c)
      return Array.from(existingMap.values())
    })
  }, [])

  const duplicateCase = useCallback((id: string) => {
    setCases((prev) => {
      const idx = prev.findIndex((c) => c.id === id)
      if (idx < 0) return prev
      const original = prev[idx]
      const copy: SurgicalCase = {
        ...structuredClone(original),
        id: crypto.randomUUID(),
        title: `${original.title} (สำเนา)`,
        updatedAt: new Date().toISOString(),
      }
      const next = [...prev]
      next.splice(idx + 1, 0, copy)
      return next
    })
  }, [])

  const toggleFavorite = useCallback((id: string) => {
    setCases((prev) => prev.map((c) => (c.id === id ? { ...c, isFavorite: !c.isFavorite } : c)))
  }, [])

  return {
    cases,
    resetToSample,
    upsertCase,
    updateManyCases,
    deleteCase,
    restoreCase,
    importCases,
    duplicateCase,
    toggleFavorite,
    isInitialized,
    syncStatus,
  }
}
