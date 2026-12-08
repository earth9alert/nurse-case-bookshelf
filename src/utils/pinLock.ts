/**
 * App lock with a 6-digit code, like a phone's lock screen. The code is kept on this device only,
 * as a salted PBKDF2 hash; each device sets its own. It keeps someone who picks up the phone or
 * tablet from opening the app; it does not encrypt the data stored by the app.
 */

const PIN_KEY = 'nurse-bookshelf-pin'
const FAILS_KEY = 'nurse-bookshelf-pin-fails'
const DELAY_KEY = 'nurse-bookshelf-lock-delay'

export const PIN_LENGTH = 6
const ITERATIONS = 150_000

/** Window events between the menu, the settings dialog and the lock */
export const LOCK_NOW_EVENT = 'nurse-lock-now'
export const PIN_SETTINGS_EVENT = 'nurse-pin-settings'

interface PinRecord {
  v: 1
  salt: string
  hash: string
  iter: number
}

const toB64 = (buf: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(buf)))
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

function readRecord(): PinRecord | null {
  try {
    const r = JSON.parse(localStorage.getItem(PIN_KEY) ?? 'null') as Partial<PinRecord> | null
    if (r && r.v === 1 && typeof r.salt === 'string' && typeof r.hash === 'string' && typeof r.iter === 'number') return r as PinRecord
  } catch { /* ignore */ }
  return null
}

export const hasPin = () => readRecord() !== null

export const isValidPin = (pin: string) => new RegExp(`^\\d{${PIN_LENGTH}}$`).test(pin)

async function derive(pin: string, salt: Uint8Array, iter: number): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations: iter }, key, 256)
  return toB64(bits)
}

export async function setPin(pin: string): Promise<void> {
  if (!isValidPin(pin)) throw new Error('invalid pin')
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const record: PinRecord = { v: 1, salt: toB64(salt), hash: await derive(pin, salt, ITERATIONS), iter: ITERATIONS }
  localStorage.setItem(PIN_KEY, JSON.stringify(record))
  resetFails()
}

export async function checkPin(pin: string): Promise<boolean> {
  const r = readRecord()
  if (!r || !isValidPin(pin)) return false
  return (await derive(pin, fromB64(r.salt), r.iter)) === r.hash
}

export function clearPin(): void {
  localStorage.removeItem(PIN_KEY)
  resetFails()
}

// ── Wrong tries: after 5 in a row, wait 30 s, doubling with each further miss (up to 15 min) ──

const FREE_TRIES = 5

export function lockedUntil(): number {
  try {
    const r = JSON.parse(localStorage.getItem(FAILS_KEY) ?? 'null') as { fails?: number; until?: number } | null
    return typeof r?.until === 'number' ? r.until : 0
  } catch {
    return 0
  }
}

function failCount(): number {
  try {
    const r = JSON.parse(localStorage.getItem(FAILS_KEY) ?? 'null') as { fails?: number } | null
    return typeof r?.fails === 'number' ? r.fails : 0
  } catch {
    return 0
  }
}

/** Count a wrong code; returns how many tries are left before a wait (0 once waiting) */
export function recordFail(now = Date.now()): number {
  const fails = failCount() + 1
  const until = fails >= FREE_TRIES ? now + Math.min(15 * 60_000, 30_000 * 2 ** (fails - FREE_TRIES)) : 0
  localStorage.setItem(FAILS_KEY, JSON.stringify({ fails, until }))
  return Math.max(0, FREE_TRIES - fails)
}

export function resetFails(): void {
  localStorage.removeItem(FAILS_KEY)
}

// ── When to lock again after leaving the app ──

/** Minutes away before the app locks again; 0 = as soon as it's left */
export const DELAY_OPTIONS = [0, 1, 5, 15, 60]

export function lockDelay(): number {
  const n = Number(localStorage.getItem(DELAY_KEY))
  return DELAY_OPTIONS.includes(n) && localStorage.getItem(DELAY_KEY) !== null ? n : 1
}

export function setLockDelay(minutes: number): void {
  if (DELAY_OPTIONS.includes(minutes)) localStorage.setItem(DELAY_KEY, String(minutes))
}

export const delayLabel = (m: number) => (m === 0 ? 'ทันทีที่ออกจากแอป' : m === 60 ? 'ออกจากแอปเกิน 1 ชั่วโมง' : `ออกจากแอปเกิน ${m} นาที`)
