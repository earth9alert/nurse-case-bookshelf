/**
 * Sign-in for the shared library. There is no open sign-up. Every full member sees and edits the
 * shared data; the licence / CNEU tracker, the treadmill plan and "ข้อความจากแฟน" belong to each
 * account. A friend (made with a link from the roster page, see friends.ts) has their own roster
 * and nothing else. The database holds everyone to that: supabase/secure-access.sql.
 */
import { disableReminders } from './push'
import { getSupabase, type Role } from '../hooks/useSupabase'
import { LICENSE_STORAGE_KEY } from './license'
import { MONEY_STORAGE_KEY } from './money'
import { EXPERIENCE_STORAGE_KEY } from './experience'
import { HANDOVER_STORAGE_KEY } from './handover'
import { ANATOMY_NOTES_STORAGE_KEY } from './anatomyNotes'
import { WEIGHT_STORAGE_KEY, WORKOUT_STORAGE_KEY } from './workout'
import { SWEET_STORAGE_KEY } from './sweet'
import { OUR_DAYS_STORAGE_KEY } from './ourDays'
import { WEATHER_CACHE_KEY, WEATHER_SETTINGS_KEY } from './weather'
import { SCOPE_LOG_KEY, SCOPE_STORAGE_KEY } from '../data/scopeLog'
import { CASE_DRAFTS_KEY } from './caseDraft'
import { LEGACY_ROOMS_KEY, ROOMS_STORAGE_KEY } from './rooms'
import { STUDY_STORAGE_KEY } from './studyMemory'
import { AQUARIUM_STORAGE_KEY } from './aquarium'
import { POSITION_NOTES_STORAGE_KEY } from './positionNotes'
import { TABLE_STORAGE_KEY } from './table'
import { SLEEP_PREFS_KEY } from './sleepPlan'

/** Which account this device's personal data belongs to */
const ACCOUNT_KEY = 'nurse-bookshelf-account'
/** What that account was the last time the database was asked (public/theme-init.js reads it too, to name the app) */
const ROLE_KEY = 'nurse-bookshelf-role'

/** Window event: open the account dialog (from the menu) */
export const ACCOUNT_SETTINGS_EVENT = 'nurse-account-settings'

/** The page goes by "ตารางเวร", as a friend's app does (set by public/theme-init.js) */
export const isRosterDoor = () => document.documentElement.dataset.app === 'roster'

export const MIN_PASSWORD = 8

/** Kept on sign-out: settings of the device itself, not anyone's data */
const KEEP_ON_SIGN_OUT = new Set([
  'nurse-bookshelf-theme',
  'nurse-bookshelf-season',
  'nurse-bookshelf-pin',
  'nurse-bookshelf-pin-fails',
  'nurse-bookshelf-lock-delay',
  'nurse-bookshelf-reading-settings',
])

/** One account's own data on this device (the weather place is close to where she lives or works) */
const PERSONAL_KEYS = [
  LICENSE_STORAGE_KEY, WORKOUT_STORAGE_KEY, WEIGHT_STORAGE_KEY, SWEET_STORAGE_KEY, OUR_DAYS_STORAGE_KEY, WEATHER_SETTINGS_KEY, WEATHER_CACHE_KEY,
  MONEY_STORAGE_KEY, ANATOMY_NOTES_STORAGE_KEY, SCOPE_STORAGE_KEY, SCOPE_LOG_KEY,
  EXPERIENCE_STORAGE_KEY, HANDOVER_STORAGE_KEY, CASE_DRAFTS_KEY, ROOMS_STORAGE_KEY, LEGACY_ROOMS_KEY,
  STUDY_STORAGE_KEY, AQUARIUM_STORAGE_KEY, POSITION_NOTES_STORAGE_KEY, SLEEP_PREFS_KEY, TABLE_STORAGE_KEY,
]

/** Cache Storage name for case and instrument photos (see vite.config.ts) */
export const PHOTO_CACHE = 'case-photos'

/** Thai messages for the errors people actually meet */
export function authErrorText(err: { message?: string; status?: number; code?: string } | null | undefined): string {
  const m = (err?.message ?? '').toLowerCase()
  if (err?.code === 'invalid_credentials' || m.includes('invalid login')) return 'อีเมลหรือรหัสผ่านไม่ถูกต้อง'
  if (m.includes('email not confirmed')) return 'อีเมลนี้ยังไม่ได้ยืนยัน — เปิดลิงก์ในอีเมลเชิญก่อน'
  if (err?.status === 429 || m.includes('rate limit') || m.includes('too many')) return 'ลองหลายครั้งเกินไป รอสักครู่แล้วลองใหม่'
  if (m.includes('same') && m.includes('password')) return 'รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสเดิม'
  if (m.includes('weak') || m.includes('at least')) return `รหัสผ่านสั้นหรือง่ายเกินไป (อย่างน้อย ${MIN_PASSWORD} ตัว)`
  if (m.includes('fetch') || m.includes('network')) return 'เชื่อมต่ออินเทอร์เน็ตไม่ได้'
  if (m.includes('expired') || m.includes('invalid') && m.includes('link')) return 'ลิงก์หมดอายุแล้ว ขอลิงก์ใหม่'
  return err?.message || 'เกิดข้อผิดพลาด ลองใหม่อีกครั้ง'
}

export async function signIn(email: string, password: string): Promise<string | null> {
  const client = getSupabase()
  if (!client) return 'ยังไม่ได้ตั้งค่า cloud'
  const { error } = await client.auth.signInWithPassword({ email: email.trim().toLowerCase(), password })
  return error ? authErrorText(error) : null
}

/** Email a link to set a new password (only works for invited accounts) */
export async function sendPasswordReset(email: string): Promise<string | null> {
  const client = getSupabase()
  if (!client) return 'ยังไม่ได้ตั้งค่า cloud'
  const { error } = await client.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: location.origin + '/' })
  return error ? authErrorText(error) : null
}

export async function changePassword(password: string): Promise<string | null> {
  const client = getSupabase()
  if (!client) return 'ยังไม่ได้ตั้งค่า cloud'
  if (password.length < MIN_PASSWORD) return `รหัสผ่านต้องยาวอย่างน้อย ${MIN_PASSWORD} ตัว`
  const { error } = await client.auth.updateUser({ password })
  return error ? authErrorText(error) : null
}

/** True when this device's personal data already belongs to this account */
export function isDeviceAccount(userId: string): boolean {
  try {
    return localStorage.getItem(ACCOUNT_KEY) === userId
  } catch {
    return false
  }
}

/** The role known on this device; an account from before there were friends is a member */
export function savedRole(): Role {
  try {
    return localStorage.getItem(ROLE_KEY) === 'friend' ? 'friend' : 'member'
  } catch {
    return 'member'
  }
}

/** The library and a friend's roster use the same places on the device, so one has to go for the other */
const changesHands = (userId: string, role: Role) =>
  !isDeviceAccount(userId) ? role === 'friend' || savedRole() === 'friend' : role !== savedRole()

/** Signing this account in would drop edits of another one that never reached the cloud */
export const wouldLoseEdits = (userId: string, role: Role) => changesHands(userId, role) && hasUnsyncedChanges()

/**
 * A different account on this device: drop what the previous one must not pass on, so it is neither
 * shown to nor uploaded into the new account. Between two members that is their personal data (the
 * shared data stays: they see the same). With a friend on either side it is everything.
 */
export function adoptAccount(userId: string, role: Role): void {
  try {
    if (changesHands(userId, role)) clearDevice()
    else if (!isDeviceAccount(userId)) {
      for (const k of PERSONAL_KEYS) {
        localStorage.removeItem(k)
        localStorage.removeItem(`${k}-pending`)
      }
    }
    localStorage.setItem(ACCOUNT_KEY, userId)
    localStorage.setItem(ROLE_KEY, role)
  } catch { /* ignore */ }
}

/** Everything the app keeps on this device, apart from its own settings (and the sign-in itself) */
function clearDevice(signIn = false): void {
  const keys: string[] = []
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i) ?? ''
    if ((k.startsWith('nurse-') || (signIn && k.startsWith('sb-'))) && !KEEP_ON_SIGN_OUT.has(k)) keys.push(k)
  }
  keys.forEach((k) => localStorage.removeItem(k))
  if (typeof caches !== 'undefined') void caches.delete(PHOTO_CACHE).catch(() => undefined)
}

/** A pending marker: '1', a list of keys, or { dirty: [], deleted: [] } for cases */
function isPending(raw: string | null): boolean {
  if (!raw) return false
  try {
    const v: unknown = JSON.parse(raw)
    if (Array.isArray(v)) return v.length > 0
    if (v && typeof v === 'object') return Object.values(v).some((x) => (Array.isArray(x) ? x.length > 0 : Boolean(x)))
    return Boolean(v)
  } catch {
    return true
  }
}

/** Edits on this device not uploaded yet (would be lost by signing out) */
export function hasUnsyncedChanges(): boolean {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) ?? ''
      if (k.startsWith('nurse-') && k.endsWith('-pending') && isPending(localStorage.getItem(k))) return true
    }
  } catch { /* ignore */ }
  return false
}

/** Sign out and remove the app's data from this device (the cloud copy stays) */
export async function signOutAndClear(): Promise<void> {
  const client = getSupabase()
  // Shift reminders of this account stop on this device (while still signed in, so the row can go too)
  await Promise.race([disableReminders().catch(() => undefined), new Promise((r) => setTimeout(r, 4000))])
  try {
    await client?.auth.signOut({ scope: 'local' })
  } catch { /* offline: the local session is removed anyway */ }
  try {
    clearDevice(true)
    sessionStorage.clear()
  } catch { /* ignore */ }
  try {
    await caches.delete(PHOTO_CACHE)
  } catch { /* ignore */ }
}
