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
  const syncing = useRef(false)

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
          // Migrate base64 images to Storage; changed cases are re-uploaded by the sync effect.
          const migrated = await migrateCasesToStorageUrls(remote, userId)
          setCases(migrated)
        } else {
          console.log('[useCases] Supabase empty - seeding from local cache')
        }
        setSyncStatus('synced')
      })
      .catch((err) => {
        console.error('[useCases] Failed to load from Supabase, using cache:', err)
        // Assume cached cases exist remotely so deletions made while offline still propagate.
        for (const c of cached) remoteIds.current.add(c.id)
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
    if (!isSupabaseEnabled() || syncing.current) return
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
      setSyncStatus('synced')
      return
    }

    syncing.current = true
    setSyncStatus('syncing')
    let ok = true
    try {
      if (changed.length > 0) {
        const uploaded = await uploadCasesToSupabase(userId, changed.map((x) => x.c))
        if (uploaded) {
          for (const { c, json } of changed) {
            syncedJson.current.set(c.id, json)
            remoteIds.current.add(c.id)
          }
        } else ok = false
      }

      if (removed.length > 0) {
        const deleted = await deleteCasesFromSupabase(userId, removed)
        if (deleted) {
          for (const id of removed) {
            remoteIds.current.delete(id)
            syncedJson.current.delete(id)
          }
        } else ok = false
      }
    } finally {
      syncing.current = false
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
    importCases,
    duplicateCase,
    toggleFavorite,
    isInitialized,
    syncStatus,
  }
}
