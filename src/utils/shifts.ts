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
  { code: 'morning', label: 'เช้า', short: 'ช', emoji: '☀️', start: 7, end: 18, time: '07.00–18.00', color: '#e9a23b' },
  { code: 'afternoon', label: 'บ่าย', short: 'บ', emoji: '🌇', start: 18, end: 24, time: '18.00–24.00', color: '#e0705a' },
  { code: 'night', label: 'ดึก', short: 'ด', emoji: '🌙', start: 24, end: 31, time: '24.00–07.00', color: '#5d6bd3' },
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

// ── Per-day extras: OT cases, PR (รับคนไข้), team ────────────────────────────

const EXTRAS_KEY = 'nurse-bookshelf-shift-extras'
export const EXTRAS_STORAGE_KEY = EXTRAS_KEY

/** ทีม 1–3, or PR (รับคนไข้) — one per day */
export type TeamId = 1 | 2 | 3 | 'pr'
export const TEAM_IDS: TeamId[] = [1, 2, 3, 'pr']
export const teamLabel = (id: TeamId) => (id === 'pr' ? 'PR' : `ทีม ${id}`)

export interface DayExtras {
  /** OT cases taken that day */
  ot?: number
  team?: TeamId
  /** Who was on the team that day (teams change from day to day), free text */
  mates?: string
  /** Cases (ids from the bookshelf) scrubbed in that day, or planned for a day ahead */
  cases?: string[]
  /** A shift swapped with someone that day */
  swap?: ShiftSwap
}

/** took: we work their shift (they owe us one) · gave: they work ours (we owe them) */
export type SwapDirection = 'took' | 'gave'
export interface ShiftSwap {
  with: string
  dir: SwapDirection
}

export type ExtrasMap = Record<string, DayExtras>

const MAX_COUNT = 50
const MAX_MATES = 300
const MAX_DAY_CASES = 20
const MAX_NAME = 80

function toCount(v: unknown): number | undefined {
  const n = typeof v === 'number' ? Math.floor(v) : NaN
  return n > 0 ? Math.min(n, MAX_COUNT) : undefined
}

/** Drop empty fields; null when nothing is left */
export function cleanExtras(raw: unknown): DayExtras | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>
  const out: DayExtras = {}
  const ot = toCount(r.ot)
  if (ot) out.ot = ot
  if (TEAM_IDS.includes(r.team as TeamId)) out.team = r.team as TeamId
  // Older data counted PR separately; it is now the day's team
  else if (toCount(r.pr)) out.team = 'pr'
  // Kept as typed (a trailing space or comma while typing), only for ทีม 1–3
  if (out.team && out.team !== 'pr' && typeof r.mates === 'string' && r.mates.trim()) out.mates = r.mates.slice(0, MAX_MATES)
  if (Array.isArray(r.cases)) {
    const ids = [...new Set(r.cases.filter((id): id is string => typeof id === 'string' && id.length > 0 && id.length < 200))]
    if (ids.length) out.cases = ids.slice(0, MAX_DAY_CASES)
  }
  const sw = r.swap as Record<string, unknown> | undefined
  if (sw && typeof sw === 'object' && (sw.dir === 'took' || sw.dir === 'gave') && typeof sw.with === 'string') {
    // The name stays as typed; a swap with no name yet still records the direction
    out.swap = { with: sw.with.slice(0, MAX_NAME), dir: sw.dir }
  }
  return Object.keys(out).length ? out : null
}

export function parseExtrasMap(raw: unknown): ExtrasMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out: ExtrasMap = {}
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) continue
    const e = cleanExtras(value)
    if (e) out[key] = e
  }
  return out
}

export function loadExtras(): ExtrasMap {
  try {
    return parseExtrasMap(JSON.parse(localStorage.getItem(EXTRAS_KEY) ?? '{}'))
  } catch {
    return {}
  }
}

export function saveExtras(map: ExtrasMap): void {
  try {
    localStorage.setItem(EXTRAS_KEY, JSON.stringify(map))
  } catch { /* ignore */ }
}

export const sameExtras = (a?: DayExtras, b?: DayExtras) =>
  (a?.ot ?? 0) === (b?.ot ?? 0) && (a?.team ?? 0) === (b?.team ?? 0) && (a?.mates ?? '') === (b?.mates ?? '') &&
  (a?.cases ?? []).join() === (b?.cases ?? []).join() &&
  (a?.swap?.with ?? '') === (b?.swap?.with ?? '') && (a?.swap?.dir ?? '') === (b?.swap?.dir ?? '')

export const swapLabel = (s: ShiftSwap) =>
  s.dir === 'took' ? `ทำแทน${s.with.trim() || 'เพื่อน'}` : `${s.with.trim() || 'เพื่อน'}ทำแทนเรา`

// ── Pay settings and team names ─────────────────────────────────────────────

const SETTINGS_KEY = 'nurse-bookshelf-shift-settings'
export const SETTINGS_STORAGE_KEY = SETTINGS_KEY

export interface PaySettings {
  /** Monthly salary for the contracted hours */
  baseSalary: number
  baseHours: number
  /** Per hour worked beyond baseHours in a month */
  otHourly: number
  afternoonBonus: number
  nightBonus: number
  otCaseRate: number
  /** Per PR day; 0 = not paid */
  prRate: number
}

export const DEFAULT_PAY: PaySettings = {
  baseSalary: 25500,
  baseHours: 176,
  otHourly: 152,
  afternoonBonus: 200,
  nightBonus: 230,
  otCaseRate: 1200,
  prRate: 0,
}

export interface ShiftSettings {
  pay: PaySettings
  /** Teammate names per team, free text */
  teams: Record<TeamId, string>
}

export const DEFAULT_SETTINGS: ShiftSettings = {
  pay: DEFAULT_PAY,
  teams: { 1: '', 2: '', 3: '', pr: '' },
}

export function parseSettings(raw: unknown): ShiftSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as { pay?: Record<string, unknown>; teams?: Record<string, unknown> }
  const pay = { ...DEFAULT_PAY }
  for (const k of Object.keys(DEFAULT_PAY) as (keyof PaySettings)[]) {
    const v = r.pay?.[k]
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) pay[k] = v
  }
  const teams = { ...DEFAULT_SETTINGS.teams }
  for (const id of TEAM_IDS) {
    const v = r.teams?.[id]
    if (typeof v === 'string') teams[id] = v.slice(0, 500)
  }
  return { pay, teams }
}

export function loadSettings(): ShiftSettings {
  try {
    return parseSettings(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}'))
  } catch {
    return DEFAULT_SETTINGS
  }
}

export function saveSettings(s: ShiftSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s))
  } catch { /* ignore */ }
}

/** Team names as a list ("ก, ข" or one per line) */
export function teamMembers(text: string): string[] {
  return text.split(/[,\n]/).map((s) => s.trim()).filter(Boolean)
}

// ── Pay for a month ────────────────────────────────────────────────────────

export interface MonthPay {
  counts: Record<ShiftCode, number>
  hours: number
  workDays: number
  otCases: number
  /** Days on PR */
  pr: number
  base: number
  /** Hours beyond the contracted hours, and their pay */
  otHours: number
  otHoursPay: number
  /** Contracted hours not reached yet */
  hoursShort: number
  afternoonPay: number
  nightPay: number
  otCasePay: number
  prPay: number
  total: number
}

/** Local time a day's hour mark falls on; hours past 24 roll into the next day (ดึก ends 07.00 next day) */
function atHour(key: string, hour: number): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d, hour)
}

/**
 * Pay for the given days. With `until`, only what is already worked by then counts:
 * shifts that have ended, and OT case / PR of days whose shifts are all over.
 * The salary then builds up with the hours done, reaching the full salary at the
 * contracted hours (or at the month's scheduled hours, when fewer are on the roster),
 * so at the end of the month it matches the full-month figure.
 */
export function computeMonthPay(keys: string[], shifts: ShiftMap, extras: ExtrasMap, pay: PaySettings, until?: Date): MonthPay {
  const counts: Record<ShiftCode, number> = { morning: 0, afternoon: 0, night: 0, off: 0 }
  let hours = 0
  let plannedHours = 0
  let workDays = 0
  let otCases = 0
  let pr = 0
  for (const k of keys) {
    const codes = shifts[k] ?? []
    const work = codes.filter((c) => c !== 'off')
    for (const c of work) plannedHours += shiftHours(SHIFT_BY_CODE[c])
    const done = until ? work.filter((c) => atHour(k, SHIFT_BY_CODE[c].end) <= until) : work
    const dayDone = !until || (work.length ? done.length === work.length : atHour(k, 24) <= until)
    if (done.length) workDays += 1
    for (const c of done) {
      counts[c] += 1
      hours += shiftHours(SHIFT_BY_CODE[c])
    }
    if (!dayDone) continue
    if (codes.includes('off')) counts.off += 1
    otCases += extras[k]?.ot ?? 0
    if (extras[k]?.team === 'pr') pr += 1
  }
  const salaryHours = Math.min(pay.baseHours, plannedHours)
  const base = !until
    ? pay.baseSalary
    : salaryHours > 0 ? Math.round(pay.baseSalary * Math.min(1, hours / salaryHours)) : 0
  const otHours = Math.max(0, hours - pay.baseHours)
  const otHoursPay = otHours * pay.otHourly
  const afternoonPay = counts.afternoon * pay.afternoonBonus
  const nightPay = counts.night * pay.nightBonus
  const otCasePay = otCases * pay.otCaseRate
  const prPay = pr * pay.prRate
  return {
    counts, hours, workDays, otCases, pr,
    base,
    otHours, otHoursPay,
    hoursShort: Math.max(0, pay.baseHours - hours),
    afternoonPay, nightPay, otCasePay, prPay,
    total: base + otHoursPay + afternoonPay + nightPay + otCasePay + prPay,
  }
}

export const baht = (n: number) => `${n.toLocaleString('th-TH', { maximumFractionDigits: 2 })} บาท`
