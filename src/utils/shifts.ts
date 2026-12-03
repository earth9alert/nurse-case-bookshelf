/** Work shifts (เวร), stored on this device */
const SHIFTS_KEY = 'nurse-bookshelf-shifts'

/** A day holds work shifts, or OFF (a day off marked on the roster), never both */
export type ShiftCode = 'morning' | 'afternoon' | 'night' | 'off'

export interface ShiftInfo {
  code: ShiftCode
  label: string
  /** One-letter mark for the calendar */
  short: string
  emoji: string
  /** Hours from midnight of the shift's date. ดึก starts at 24.00 (midnight at the END of its date) */
  start: number
  end: number
  time: string
  color: string
}

export const SHIFTS: ShiftInfo[] = [
  { code: 'morning', label: 'เช้า', short: 'ช', emoji: '☀️', start: 8, end: 18, time: '08.00–18.00', color: '#e9a23b' },
  { code: 'afternoon', label: 'บ่าย', short: 'บ', emoji: '🌇', start: 18, end: 24, time: '18.00–24.00', color: '#e0705a' },
  { code: 'night', label: 'ดึก', short: 'ด', emoji: '🌙', start: 24, end: 32, time: '24.00–08.00', color: '#5d6bd3' },
]

/** Day off on the roster. Not a work shift: no hours, and it can't share a day with one. */
export const OFF_DAY: ShiftInfo = {
  code: 'off', label: 'OFF', short: 'OFF', emoji: '🌿', start: 0, end: 0, time: 'วันหยุด', color: '#3fa77a',
}

export const SHIFT_BY_CODE: Record<ShiftCode, ShiftInfo> = Object.fromEntries(
  [...SHIFTS, OFF_DAY].map((s) => [s.code, s]),
) as Record<ShiftCode, ShiftInfo>

/** "เวรเช้า", or "OFF" */
export const shiftName = (code: ShiftCode) => (code === 'off' ? 'OFF' : `เวร${SHIFT_BY_CODE[code].label}`)

export const shiftHours = (s: ShiftInfo) => s.end - s.start

/** Date key → shifts worked that day, in เช้า · บ่าย · ดึก order */
export type ShiftMap = Record<string, ShiftCode[]>

export function dayKey(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function addDays(date: Date, days: number): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  d.setDate(d.getDate() + days)
  return d
}

const ORDER: ShiftCode[] = [...SHIFTS.map((s) => s.code), 'off']

/** เช้า · บ่าย · ดึก order; OFF only stays when the day has no work shift */
export function sortCodes(codes: ShiftCode[]): ShiftCode[] {
  const sorted = ORDER.filter((c) => codes.includes(c))
  return sorted.length > 1 ? sorted.filter((c) => c !== 'off') : sorted
}

/** Keep only valid day keys and shift codes (from storage or a backup file) */
export function parseShiftMap(raw: unknown): ShiftMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out: ShiftMap = {}
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || !Array.isArray(value)) continue
    const codes = sortCodes(value.filter((c): c is ShiftCode => ORDER.includes(c as ShiftCode)))
    if (codes.length) out[key] = codes
  }
  return out
}

export function loadShifts(): ShiftMap {
  try {
    return parseShiftMap(JSON.parse(localStorage.getItem(SHIFTS_KEY) ?? '{}'))
  } catch {
    return {}
  }
}

export function saveShifts(map: ShiftMap): void {
  try {
    localStorage.setItem(SHIFTS_KEY, JSON.stringify(map))
  } catch { /* ignore */ }
}

export const SHIFTS_STORAGE_KEY = SHIFTS_KEY
