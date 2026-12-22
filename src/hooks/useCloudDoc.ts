import { useCallback, useEffect, useRef, useState } from 'react'
import { downloadUserDoc, getAnonymousUserId, getCurrentUserId, isSupabaseEnabled, uploadUserDoc } from './useSupabase'

export type CloudDocStatus = 'local' | 'loading' | 'synced' | 'pending' | 'syncing' | 'error' | 'missing-table'

const PUSH_DEBOUNCE_MS = 1200
const RETRY_MS = 30_000

function readLocal<T>(storageKey: string, parse: (raw: unknown) => T): T {
  try {
    return parse(JSON.parse(localStorage.getItem(storageKey) ?? 'null'))
  } catch {
    return parse(null)
  }
}

/** False when the device's storage is full */
function writeLocal(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

function flag(key: string, on?: boolean): boolean {
  try {
    if (on === undefined) return localStorage.getItem(key) === '1'
    if (on) localStorage.setItem(key, '1')
    else localStorage.removeItem(key)
  } catch { /* ignore */ }
  return Boolean(on)
}

/** Window event: a document was written outside its page (detail: its storage key) */
const DOC_WRITTEN_EVENT = 'nurse-doc-written'

/**
 * Write a document from outside its page (importing a backup). The useCloudDoc holding it takes
 * it over and uploads it at once. False when it did not fit.
 */
export function writeCloudDoc(storageKey: string, value: unknown): boolean {
  if (!writeLocal(storageKey, value)) return false
  if (isSupabaseEnabled()) flag(`${storageKey}-pending`, true)
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(DOC_WRITTEN_EVENT, { detail: storageKey }))
  return true
}

/**
 * Make sure this device has its copy of a document before it is read or written outside its hook:
 * a device signed in a moment ago may not have it yet. False when the cloud could not be asked.
 */
export async function fetchCloudDoc(docKey: string, storageKey: string, parse: (raw: unknown) => unknown): Promise<boolean> {
  const has = () => localStorage.getItem(storageKey) !== null
  if (!isSupabaseEnabled() || has()) return true
  const owner = getCurrentUserId()
  if (!owner) return false
  const result = await downloadUserDoc(owner, docKey)
  if (!result.ok) return result.missingTable
  // Its hook may have written it in the meantime
  return !result.data || has() || writeLocal(storageKey, parse(result.data.data))
}

/**
 * One small document kept on this device and in Supabase (table user_docs, one row per key).
 * The whole document is saved at once; an edit not uploaded yet wins over the cloud copy.
 * Shared documents are seen by every signed-in member; personal ones only by the account's owner.
 * With `merge`, the cloud copy and this device's copy are merged instead of one replacing the
 * other, on download and right before each upload (for lists added to from more than one device).
 * `merge` must keep deletions itself (e.g. a list of deleted ids), or merging brings them back.
 * `parse` and `merge` must be stable (module-level) functions.
 */
export function useCloudDoc<T>(
  docKey: string,
  storageKey: string,
  parse: (raw: unknown) => T,
  personal = false,
  merge?: (local: T, remote: T) => T,
) {
  const cloud = isSupabaseEnabled()
  const ownerId = useCallback(() => (personal ? getCurrentUserId() : getAnonymousUserId()), [personal])
  const pendingKey = `${storageKey}-pending`
  const [value, setValue] = useState<T>(() => readLocal(storageKey, parse))
  const [status, setStatus] = useState<CloudDocStatus>(cloud ? 'loading' : 'local')
  const valueRef = useRef(value)
  const timer = useRef<number | undefined>(undefined)
  const busy = useRef(false)
  const missing = useRef(false)

  /** Take a merged copy as the current value (on screen and on this device) */
  const adopt = useCallback((next: T) => {
    valueRef.current = next
    writeLocal(storageKey, next)
    setValue(next)
  }, [storageKey])

  const push = useCallback(async () => {
    window.clearTimeout(timer.current)
    if (!cloud || missing.current || busy.current) return
    if (!flag(pendingKey)) {
      setStatus('synced')
      return
    }
    const owner = ownerId()
    if (!owner) {
      setStatus('error')
      return
    }
    busy.current = true
    setStatus('syncing')
    const failed = (missingTable: boolean) => {
      busy.current = false
      if (missingTable) {
        missing.current = true
        setStatus('missing-table')
      } else {
        setStatus('error')
        timer.current = window.setTimeout(() => void push(), RETRY_MS)
      }
    }
    if (merge) {
      // Another device may have added to it since this one last looked: keep both
      const remote = await downloadUserDoc(owner, docKey)
      if (!remote.ok) return failed(remote.missingTable)
      if (remote.data) adopt(merge(valueRef.current, parse(remote.data.data)))
    }
    const snap = valueRef.current
    const result = await uploadUserDoc(owner, docKey, snap)
    if (!result.ok) return failed(result.missingTable)
    busy.current = false
    if (valueRef.current === snap) {
      flag(pendingKey, false)
      setStatus('synced')
    } else void push()
  }, [adopt, cloud, docKey, merge, ownerId, parse, pendingKey])

  const pull = useCallback(async () => {
    if (!cloud || busy.current) return
    const owner = ownerId()
    if (!owner) {
      setStatus('error')
      return
    }
    const result = await downloadUserDoc(owner, docKey)
    if (!result.ok) {
      if (result.missingTable) {
        missing.current = true
        setStatus('missing-table')
      } else setStatus('error')
      return
    }
    missing.current = false
    if (flag(pendingKey) || !result.data) {
      // Local edits (or a first upload) go up; nothing in the cloud yet means this device's copy is it
      if (!result.data) flag(pendingKey, true)
      void push()
      return
    }
    const remote = parse(result.data.data)
    if (merge) {
      // Keep anything only this device has (e.g. kept from before it synced), then send it up
      const merged = merge(valueRef.current, remote)
      adopt(merged)
      if (JSON.stringify(merged) !== JSON.stringify(remote)) {
        flag(pendingKey, true)
        void push()
        return
      }
    } else adopt(remote)
    setStatus('synced')
  }, [adopt, cloud, docKey, merge, ownerId, parse, pendingKey, push])

  useEffect(() => {
    if (!cloud) return
    void pull()
    const onVisible = () => {
      if (document.visibilityState === 'visible') void pull()
    }
    const onOnline = () => void pull()
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', onOnline)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', onOnline)
      window.clearTimeout(timer.current)
    }
  }, [cloud, pull])

  useEffect(() => {
    const reload = () => {
      const next = readLocal(storageKey, parse)
      valueRef.current = next
      setValue(next)
    }
    const onStorage = (e: StorageEvent) => {
      if (e.key === storageKey) reload()
    }
    const onWritten = (e: Event) => {
      if ((e as CustomEvent<string>).detail !== storageKey) return
      reload()
      void push()
    }
    window.addEventListener('storage', onStorage)
    window.addEventListener(DOC_WRITTEN_EVENT, onWritten)
    return () => {
      window.removeEventListener('storage', onStorage)
      window.removeEventListener(DOC_WRITTEN_EVENT, onWritten)
    }
  }, [parse, push, storageKey])

  const update = useCallback((fn: (prev: T) => T) => {
    const next = fn(valueRef.current)
    if (next === valueRef.current) return
    valueRef.current = next
    writeLocal(storageKey, next)
    setValue(next)
    if (!cloud) return
    flag(pendingKey, true)
    window.clearTimeout(timer.current)
    if (missing.current) return
    setStatus('pending')
    timer.current = window.setTimeout(() => void push(), PUSH_DEBOUNCE_MS)
  }, [cloud, pendingKey, push, storageKey])

  return { value, update, status }
}
