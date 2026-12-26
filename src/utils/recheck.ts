import { useEffect, useState, useSyncExternalStore } from 'react'
import { POSITION_SHORT, type PositionId } from '../data/positionNames'

/**
 * A timer for looking at the pressure points again during an operation. It is kept on this device
 * only, by its starting time, so it goes on counting while the app is closed; it can tell her only
 * while the app is open.
 */
const KEY = 'nurse-bookshelf-recheck'
const CHANGED = 'nurse-recheck'

export interface Recheck { id: PositionId; at: number; minutes: number }

export function parseRecheck(raw: string | null, now: number): Recheck | null {
  try {
    const v = JSON.parse(raw ?? 'null') as Partial<Recheck> | null
    if (!v || !v.id || !Object.hasOwn(POSITION_SHORT, v.id) || !Number.isFinite(v.at) || !Number.isFinite(v.minutes)) return null
    const { id, at, minutes } = v as Recheck
    // One left from an earlier day is over, and one from the future is a changed clock
    if (minutes < 1 || minutes > 600 || at > now + 60_000 || now - at > 14 * 3_600_000) return null
    return { id, at, minutes }
  } catch {
    return null
  }
}

/** Minutes and seconds left, or how long it has been due */
export function untilRecheck(t: Recheck, now: number): { due: boolean; text: string } {
  const left = Math.round((t.at + t.minutes * 60_000 - now) / 1000), s = Math.abs(left)
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60)
  return { due: left <= 0, text: h ? `${h}:${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` : `${m}:${String(s % 60).padStart(2, '0')}` }
}

const read = () => { try { return localStorage.getItem(KEY) } catch { return null } }
const listen = (tell: () => void) => {
  window.addEventListener(CHANGED, tell)
  window.addEventListener('storage', tell)
  return () => { window.removeEventListener(CHANGED, tell); window.removeEventListener('storage', tell) }
}

export function setRecheck(t: Recheck | null) {
  try {
    if (t) localStorage.setItem(KEY, JSON.stringify(t))
    else localStorage.removeItem(KEY)
  } catch { /* private mode: the timer cannot be kept */ }
  window.dispatchEvent(new Event(CHANGED))
}

/** The running timer, told anew every second */
export function useRecheck(): (Recheck & { due: boolean; text: string }) | null {
  const raw = useSyncExternalStore(listen, read)
  const [now, setNow] = useState(() => Date.now())
  const t = parseRecheck(raw, now)
  useEffect(() => {
    // By the clock of this moment: `now` stood still while nothing was running
    if (!parseRecheck(raw, Date.now())) return
    const tick = () => setNow(Date.now())
    const first = setTimeout(tick), every = setInterval(tick, 1000)
    return () => { clearTimeout(first); clearInterval(every) }
  }, [raw])
  return t && { ...t, ...untilRecheck(t, now) }
}
