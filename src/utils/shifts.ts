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

// ── Shift hours of another workplace ────────────────────────────────────────

/** Start and end of each shift, in hours from midnight of its date */
export type ShiftTimes = Record<WorkCode, { start: number; end: number }>

const timesNow = () => Object.fromEntries(SHIFTS.map((s) => [s.code, { start: s.start, end: s.end }])) as ShiftTimes
export const USUAL_TIMES: ShiftTimes = timesNow()

/** Earliest and latest start of each shift, so เช้า stays a morning and ดึก a night (up to 05.00 of the next day) */
const START_RANGE: Record<WorkCode, [number, number]> = { morning: [4, 12], afternoon: [11, 22], night: [17, 29] }
const hourText = (h: number) => (h === 24 ? '24.00' : dotted(h))
const goodTime = (code: WorkCode, start: number, end: number) =>
  start >= START_RANGE[code][0] && start <= START_RANGE[code][1] && end > start && end - start <= MAX_SHIFT_HOURS

/** The hours meant by two clock times ("16:00", "00:00"), or null when they don't fit that shift */
export function timeFromClock(code: WorkCode, start: string, end: string): { start: number; end: number } | null {
  if (!TIME_RE.test(start) || !TIME_RE.test(end)) return null
  const hours = (t: string) => Number(t.slice(0, 2)) + Number(t.slice(3)) / 60
  let from = hours(start), to = hours(end)
  if (from < START_RANGE[code][0]) from += 24
  while (to <= from) to += 24
  return goodTime(code, from, to) ? { start: from, end: to } : null
}

/** What timeFromClock takes, said to the person filling it in */
export const timeRule = (code: WorkCode) =>
  `เวร${SHIFT_BY_CODE[code].label}เริ่มได้ระหว่าง ${START_RANGE[code].map(dotted).join('–')} และยาวไม่เกิน ${MAX_SHIFT_HOURS} ชม.`

/** Saved hours, or undefined for the usual ones */
export function parseTimes(raw: unknown): ShiftTimes | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const out = structuredClone(USUAL_TIMES)
  for (const code of Object.keys(out) as WorkCode[]) {
    const t = (raw as Record<string, { start?: unknown; end?: unknown } | undefined>)[code]
    const { start, end } = { ...t }
    if (typeof start === 'number' && typeof end === 'number' && goodTime(code, start, end)) out[code] = { start, end }
  }
  return out
}

/** A shift at those hours */
export function shiftAt(code: WorkCode, times: ShiftTimes = USUAL_TIMES): ShiftInfo {
  const { start, end } = times[code]
  return { ...SHIFT_BY_CODE[code], start, end, time: `${hourText(start)}–${hourText(end)}` }
}

/**
 * The hours every page counts with, from the account's settings. They change only for a friend who
 * works other hours, together with the settings, so the pages draw again anyway.
 */
export function applyShiftTimes(times?: ShiftTimes): void {
  for (const s of SHIFTS) Object.assign(s, shiftAt(s.code as WorkCode, times))
}

/** The hours in use, to edit */
export const currentTimes = timesNow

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

/** Days as they stood at one moment, to put back when a change is undone */
export type DayRecords = Record<string, { codes: ShiftCode[]; extras?: DayExtras }>

/** The schedule with those days as they were; every other day stays as it is now */
export function withDays(data: { shifts: ShiftMap; extras: ExtrasMap }, days: DayRecords) {
  const shifts = { ...data.shifts }, extras = { ...data.extras }
  for (const [key, day] of Object.entries(days)) {
    if (day.codes.length) shifts[key] = day.codes
    else delete shifts[key]
    if (day.extras) extras[key] = day.extras
    else delete extras[key]
  }
  return { shifts, extras }
}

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
  /** Details of each OT case (index = case number); at most `ot` entries */
  otLog?: OtEntry[]
  /** Kind of leave, for a day marked OFF */
  leave?: LeaveType
  /** End time ("HH:MM") of a shift that ended off its usual time; only shifts that differ are kept */
  ends?: Partial<Record<WorkCode, string>>
  /** On night standby that day: place in the call order, and cases called in for */
  standby?: Standby
  /** The same for afternoon standby; a day can have both */
  standbyPm?: Standby
  /** Jobs given with that day's afternoon shift */
  duties?: PmDuty[]
}

export type WorkCode = Exclude<ShiftCode, 'off'>

/** On standby (สแตนบาย) for the afternoon or the night: called in order 1, 2, 3, 4 */
export type StandbyOrder = 1 | 2 | 3 | 4
export const STANDBY_ORDERS: StandbyOrder[] = [1, 2, 3, 4]
export interface Standby {
  order: StandbyOrder
  /** Cases called in for; 0 = not called */
  calls: number
}

export type StandbyId = 'standbyPm' | 'standby'
export interface StandbyKind {
  id: StandbyId
  /** The shift it covers: it is over when that shift is */
  shift: WorkCode
  label: string
  /** What one of them is counted in */
  unit: string
  color: string
  rate: PayRate
  callRate: PayRate
}
export const STANDBYS: StandbyKind[] = [
  { id: 'standbyPm', shift: 'afternoon', label: 'สแตนบายบ่าย', unit: 'เวร', color: '#a8432b', rate: 'standbyPmRate', callRate: 'standbyPmCallRate' },
  { id: 'standby', shift: 'night', label: 'สแตนบายดึก', unit: 'คืน', color: '#3f4fae', rate: 'standbyRate', callRate: 'standbyCallRate' },
]

/** Jobs that go with an afternoon shift (หน้าที่เวรบ่าย): one shift can have either or both */
export type PmDuty = 'board' | 'fluids'
export const PM_DUTIES: { id: PmDuty; label: string; short: string; icon: 'board' | 'drop' }[] = [
  { id: 'board', label: 'เขียนกระดาน', short: 'กระดาน', icon: 'board' },
  { id: 'fluids', label: 'เช็คน้ำเกลือ', short: 'น้ำเกลือ', icon: 'drop' },
]

/** The day's jobs; none without an afternoon shift, even if some were noted before it was taken off */
export const dutiesOn = (codes: ShiftCode[], ex?: DayExtras) =>
  codes.includes('afternoon') ? PM_DUTIES.filter(({ id }) => ex?.duties?.includes(id)) : []

/** One OT case: times as "HH:MM" (end before start = past midnight), free-text room, surgeon, procedure */
export interface OtEntry {
  start?: string
  end?: string
  room?: string
  surgeon?: string
  proc?: string
}

export type LeaveType = 'vacation' | 'sick' | 'personal'
export const LEAVE_TYPES: { id: LeaveType; label: string; short: string; color: string }[] = [
  { id: 'vacation', label: 'ลาพักร้อน', short: 'พร', color: '#2b8fb3' },
  { id: 'sick', label: 'ลาป่วย', short: 'ป่วย', color: '#c4536f' },
  { id: 'personal', label: 'ลากิจ', short: 'กิจ', color: '#8a5cc4' },
]
export const LEAVE_BY_ID = Object.fromEntries(LEAVE_TYPES.map((l) => [l.id, l])) as Record<LeaveType, (typeof LEAVE_TYPES)[number]>

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/
const OT_TEXT_MAX = { room: 40, surgeon: 80, proc: 120 } as const

function cleanOtEntry(raw: unknown): OtEntry {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const e: OtEntry = {}
  if (typeof r.start === 'string' && TIME_RE.test(r.start)) e.start = r.start
  if (typeof r.end === 'string' && TIME_RE.test(r.end)) e.end = r.end
  for (const k of ['room', 'surgeon', 'proc'] as const) {
    const v = r[k]
    // Kept as typed, like the names fields
    if (typeof v === 'string' && v.trim()) e[k] = v.slice(0, OT_TEXT_MAX[k])
  }
  return e
}

const isEmptyEntry = (e: OtEntry) => Object.keys(e).length === 0

/** A shift may end at most this many hours after it starts */
const MAX_SHIFT_HOURS = 16

/** "07:00" for an hour mark (24 → "00:00") */
export const toHHMM = (h: number) => {
  const m = Math.round(h * 60) % 1440
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

/** The usual end of a shift, as "HH:MM" ("00:00" for บ่าย) */
export const usualEnd = (code: WorkCode) => toHHMM(SHIFT_BY_CODE[code].end)

/** Quick choices for when a shift ended: the usual end first, then an hour or two off it */
export const endChoices = (code: WorkCode) =>
  ({ morning: [0, -1, -2], afternoon: [0, -1, 1], night: [0, 1, 2] })[code].map((d) => toHHMM(SHIFT_BY_CODE[code].end + d))

/** Hours as shown: 8.333… reads 8.33 */
export const hoursText = (h: number) => h.toLocaleString('th-TH', { maximumFractionDigits: 2 })

/** Hour mark of an end time "HH:MM": the first one after the shift starts (บ่าย "00:00" → 24, "01:00" → 25) */
export function endHourOf(code: WorkCode, time: string): number {
  const start = SHIFT_BY_CODE[code].start
  let h = Number(time.slice(0, 2)) + Number(time.slice(3)) / 60
  while (h <= start) h += 24
  return h
}

const dotted = (h: number) => toHHMM(h).replace(':', '.')

/** The shift as worked that day: with the end time noted on the day, if it differs from the usual one */
export function shiftOn(code: ShiftCode, ex?: DayExtras): ShiftInfo {
  const s = SHIFT_BY_CODE[code]
  const t = code === 'off' ? undefined : ex?.ends?.[code]
  if (!t) return s
  const end = endHourOf(code as WorkCode, t)
  return { ...s, end, time: `${s.start === 24 ? '24.00' : dotted(s.start)}–${dotted(end)}` }
}

/** Pay for one standby: each case called in, or the standby rate if none */
export const standbyPayOf = (kind: StandbyKind, sb: Standby, rates: PayRates) =>
  sb.calls > 0 ? sb.calls * rates[kind.callRate] : rates[kind.rate]

/** Pay for all standby noted on a day */
export const dayStandbyPay = (ex: DayExtras | undefined, rates: PayRates) =>
  STANDBYS.reduce((sum, kind) => sum + (ex?.[kind.id] ? standbyPayOf(kind, ex[kind.id]!, rates) : 0), 0)

/** "สแตนบายดึก ลำดับ 1 · โดนเรียก 2 เคส" for each standby noted on a day */
export const standbyNotes = (ex: DayExtras | undefined): string[] =>
  STANDBYS.flatMap(({ id, label }) => {
    const sb = ex?.[id]
    return sb ? [`${label} ลำดับ ${sb.order}${sb.calls ? ` · โดนเรียก ${sb.calls} เคส` : ''}`] : []
  })

/** Minutes of an OT case, or null without both times; an end before the start runs past midnight */
export function otMinutes(e: OtEntry): number | null {
  if (!e.start || !e.end) return null
  const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3))
  const d = toMin(e.end) - toMin(e.start)
  return d < 0 ? d + 1440 : d
}

export const formatMinutes = (m: number) =>
  m >= 60 ? `${Math.floor(m / 60)} ชม.${m % 60 ? ` ${m % 60} นาที` : ''}` : `${m} นาที`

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
  if (out.ot && Array.isArray(r.otLog)) {
    const log = r.otLog.slice(0, out.ot).map(cleanOtEntry)
    // Empty rows in the middle keep the case numbers; empty rows at the end are dropped
    while (log.length && isEmptyEntry(log[log.length - 1])) log.pop()
    if (log.length) out.otLog = log
  }
  if (LEAVE_TYPES.some((l) => l.id === r.leave)) out.leave = r.leave as LeaveType
  const en = r.ends as Record<string, unknown> | undefined
  if (en && typeof en === 'object') {
    const ends: Partial<Record<WorkCode, string>> = {}
    for (const code of SHIFTS.map((x) => x.code as WorkCode)) {
      const t = en[code]
      if (typeof t !== 'string' || !TIME_RE.test(t) || t === usualEnd(code)) continue
      if (endHourOf(code, t) - SHIFT_BY_CODE[code].start <= MAX_SHIFT_HOURS) ends[code] = t
    }
    if (Object.keys(ends).length) out.ends = ends
  }
  for (const { id } of STANDBYS) {
    const sb = r[id] as Record<string, unknown> | undefined
    if (sb && typeof sb === 'object' && STANDBY_ORDERS.includes(sb.order as StandbyOrder)) {
      out[id] = { order: sb.order as StandbyOrder, calls: toCount(sb.calls) ?? 0 }
    }
  }
  if (Array.isArray(r.duties)) {
    const saved = r.duties
    const duties = PM_DUTIES.map((d) => d.id).filter((id) => saved.includes(id))
    if (duties.length) out.duties = duties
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

/** Same content, whatever the key order (cleanExtras always builds keys in one order) */
const canonExtras = (e?: DayExtras) => JSON.stringify(e ? cleanExtras(e) ?? {} : {})
export const sameExtras = (a?: DayExtras, b?: DayExtras) => a === b || canonExtras(a) === canonExtras(b)

export const swapLabel = (s: ShiftSwap) =>
  s.dir === 'took' ? `ทำแทน${s.with.trim() || 'เพื่อน'}` : `${s.with.trim() || 'เพื่อน'}ทำแทนเรา`

// ── Pay settings and team names ─────────────────────────────────────────────

const SETTINGS_KEY = 'nurse-bookshelf-shift-settings'
export const SETTINGS_STORAGE_KEY = SETTINGS_KEY

export interface PaySettings {
  /** Monthly salary for the contracted hours */
  baseSalary: number
  /** Contracted hours a month, for months without their own figure */
  baseHours: number
  /** Contracted hours set for one month ('2026-12' → 144): working days differ month to month */
  monthHours?: Record<string, number>
  /**
   * Rate changes by the month they start ('2027-01' → { baseSalary: 26500 }). Each month uses the
   * latest change of each rate up to it, and the rates above before any change, so a raise never
   * rewrites the months already paid.
   */
  changes?: Record<string, Partial<PayRates>>
  /** Per hour worked beyond baseHours in a month */
  otHourly: number
  afternoonBonus: number
  nightBonus: number
  otCaseRate: number
  /** Per PR day; 0 = not paid */
  prRate: number
  /** Night standby not called in */
  standbyRate: number
  /** Per case when called in on standby (instead of the standby rate) */
  standbyCallRate: number
  /** The same for afternoon standby */
  standbyPmRate: number
  standbyPmCallRate: number
}

/** The pay rates edited as single numbers */
export type PayRate = Exclude<keyof PaySettings, 'monthHours' | 'changes'>
export type PayRates = Pick<PaySettings, PayRate>

const RATE_KEYS: PayRate[] = ['baseSalary', 'baseHours', 'otHourly', 'afternoonBonus', 'nightBonus', 'otCaseRate', 'prRate', 'standbyRate', 'standbyCallRate', 'standbyPmRate', 'standbyPmCallRate']
const isMonthKey = (k: string) => /^\d{4}-\d{2}$/.test(k)

/** The rates in force in a month ('2026-12'); `before` leaves out changes from that month itself */
export function ratesFor(pay: PaySettings, month: string, before = false): PayRates {
  const r = Object.fromEntries(RATE_KEYS.map((k) => [k, pay[k]])) as PayRates
  for (const k of Object.keys(pay.changes ?? {}).sort()) {
    if (k > month || (before && k === month)) break
    Object.assign(r, pay.changes![k])
  }
  return r
}

/** Change one rate from `month` on; earlier months keep theirs. Setting it back to what it was removes the change. */
export function setRateFrom(pay: PaySettings, month: string, key: PayRate, value: number): PaySettings {
  const changes = { ...pay.changes }
  const entry = { ...changes[month] }
  if (ratesFor(pay, month, true)[key] === value) delete entry[key]
  else entry[key] = value
  if (Object.keys(entry).length) changes[month] = entry
  else delete changes[month]
  const { changes: _old, ...rest } = pay
  return Object.keys(changes).length ? { ...rest, changes } : rest
}

/** A month's contracted hours: its own figure if set, otherwise the usual one in force then */
export const hoursFor = (pay: PaySettings, month: string) => pay.monthHours?.[month] ?? ratesFor(pay, month).baseHours

/** Most hours a month can have (31 days × 24) */
export const MAX_MONTH_HOURS = 744

/** A friend's own roster starts with no rates: what one ward pays is not a guess for another */
export const BLANK_PAY: PaySettings = {
  baseSalary: 0, baseHours: 176, otHourly: 0, afternoonBonus: 0, nightBonus: 0, otCaseRate: 0, prRate: 0,
  standbyRate: 0, standbyCallRate: 0, standbyPmRate: 0, standbyPmCallRate: 0,
}

/** No money figure was ever put in */
export const isBlankPay = (pay: PaySettings) =>
  RATE_KEYS.every((k) => k === 'baseHours' || (!pay[k] && !Object.values(pay.changes ?? {}).some((c) => c[k])))

/** One rate for every month, earlier changes of it included */
export function setRateForAll(pay: PaySettings, key: PayRate, value: number): PaySettings {
  const { changes: old, ...rest } = pay
  const changes = Object.fromEntries(Object.entries(old ?? {}).flatMap(([month, c]) => {
    const { [key]: _gone, ...others } = c
    return Object.keys(others).length ? [[month, others]] : []
  }))
  return { ...rest, [key]: value, ...(Object.keys(changes).length ? { changes } : {}) }
}

export const DEFAULT_PAY: PaySettings = {
  baseSalary: 25500,
  baseHours: 176,
  otHourly: 152,
  afternoonBonus: 200,
  nightBonus: 230,
  otCaseRate: 1200,
  prRate: 0,
  standbyRate: 300,
  standbyCallRate: 1500,
  standbyPmRate: 300,
  standbyPmCallRate: 1500,
}

/** Rates saved before afternoon standby existed: it starts out paid as the night is, raises included */
function withAfternoonStandby(rates: Record<string, unknown>): Record<string, unknown> {
  const { standbyRate, standbyCallRate } = rates
  return { standbyPmRate: standbyRate, standbyPmCallRate: standbyCallRate, ...rates }
}

/** Days of leave allowed per leave year, and the month (1–12) a leave year starts */
export interface LeaveSettings {
  vacation: number
  sick: number
  personal: number
  yearStart: number
}

export const DEFAULT_LEAVE: LeaveSettings = { vacation: 10, sick: 30, personal: 3, yearStart: 1 }

/** Name and unit printed on the monthly report */
export interface Profile {
  name: string
  unit: string
}

export interface ShiftSettings {
  pay: PaySettings
  /** Teammate names per team, free text (older data; teams are now noted per day) */
  teams: Record<TeamId, string>
  leave: LeaveSettings
  profile: Profile
  /** Shift hours, when they are not the usual ones; undefined until chosen */
  times?: ShiftTimes
}

export const DEFAULT_SETTINGS: ShiftSettings = {
  pay: DEFAULT_PAY,
  teams: { 1: '', 2: '', 3: '', pr: '' },
  leave: DEFAULT_LEAVE,
  profile: { name: '', unit: '' },
}

/** `blank`: the rates to start with where none are saved */
export function parseSettings(raw: unknown, blank: PaySettings = DEFAULT_PAY): ShiftSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as {
    pay?: Record<string, unknown>
    teams?: Record<string, unknown>
    leave?: Record<string, unknown>
    profile?: Record<string, unknown>
    times?: unknown
  }
  const pay: PaySettings = { ...blank }
  const older = r.pay?.standbyPmRate === undefined
  const savedPay = older ? withAfternoonStandby(r.pay ?? {}) : r.pay!
  for (const k of Object.keys(DEFAULT_PAY) as PayRate[]) {
    const v = savedPay[k]
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) pay[k] = v
  }
  // Every month is kept: these are her pay records
  const mh = r.pay?.monthHours
  if (mh && typeof mh === 'object') {
    const monthHours: Record<string, number> = {}
    for (const [k, v] of Object.entries(mh as Record<string, unknown>)) {
      if (isMonthKey(k) && typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= MAX_MONTH_HOURS) monthHours[k] = v
    }
    if (Object.keys(monthHours).length) pay.monthHours = monthHours
  }
  const ch = r.pay?.changes
  if (ch && typeof ch === 'object') {
    const changes: Record<string, Partial<PayRates>> = {}
    for (const [k, v] of Object.entries(ch as Record<string, unknown>)) {
      if (!isMonthKey(k) || !v || typeof v !== 'object') continue
      const entry: Partial<PayRates> = {}
      const saved = older ? withAfternoonStandby(v as Record<string, unknown>) : (v as Record<string, unknown>)
      for (const f of RATE_KEYS) {
        const n = saved[f]
        if (typeof n === 'number' && Number.isFinite(n) && n >= 0) entry[f] = n
      }
      if (Object.keys(entry).length) changes[k] = entry
    }
    if (Object.keys(changes).length) pay.changes = changes
  }
  const teams = { ...DEFAULT_SETTINGS.teams }
  for (const id of TEAM_IDS) {
    const v = r.teams?.[id]
    if (typeof v === 'string') teams[id] = v.slice(0, 500)
  }
  const leave = { ...DEFAULT_LEAVE }
  for (const k of ['vacation', 'sick', 'personal'] as const) {
    const v = r.leave?.[k]
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) leave[k] = Math.min(366, v)
  }
  const ys = r.leave?.yearStart
  if (typeof ys === 'number' && Number.isInteger(ys) && ys >= 1 && ys <= 12) leave.yearStart = ys
  const profile = { name: '', unit: '' }
  for (const k of ['name', 'unit'] as const) {
    const v = r.profile?.[k]
    if (typeof v === 'string') profile[k] = v.slice(0, 120)
  }
  const times = parseTimes(r.times)
  return { pay, teams, leave, profile, ...(times ? { times } : {}) }
}

export function loadSettings(blank?: PaySettings): ShiftSettings {
  try {
    return parseSettings(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}'), blank)
  } catch {
    return parseSettings({}, blank)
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
  /** Times on standby, cases called in for, and their pay */
  standby: Record<StandbyId, { count: number; calls: number; pay: number }>
  /** The contracted hours used for this month */
  baseHours: number
  /** The rates in force that month */
  rates: PayRates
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
  /** All standby together */
  standbyPay: number
  total: number
}

/** Local time a day's hour mark falls on; hours past 24 roll into the next day (ดึก ends 07.00 next day) */
function atHour(key: string, hour: number): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d, 0, Math.round(hour * 60))
}

/**
 * Pay for the given days. With `until`, only what is already worked by then counts:
 * shifts that have ended, and OT case / PR of days whose shifts are all over.
 * The salary then builds up with the hours done, reaching the full salary at the
 * contracted hours (or at the month's scheduled hours, when fewer are on the roster),
 * so at the end of the month it matches the full-month figure.
 */
export function computeMonthPay(keys: string[], shifts: ShiftMap, extras: ExtrasMap, pay: PaySettings, until?: Date): MonthPay {
  // Keys are one month's days, so the first one names the month
  const month = keys.length ? keys[0].slice(0, 7) : ''
  const rates = month ? ratesFor(pay, month) : ratesFor(pay, '0000-00')
  const baseHours = month ? hoursFor(pay, month) : rates.baseHours
  const counts: Record<ShiftCode, number> = { morning: 0, afternoon: 0, night: 0, off: 0 }
  let hours = 0
  let plannedHours = 0
  let workDays = 0
  let otCases = 0
  let pr = 0
  const standby: MonthPay['standby'] = { standbyPm: { count: 0, calls: 0, pay: 0 }, standby: { count: 0, calls: 0, pay: 0 } }
  for (const k of keys) {
    const codes = shifts[k] ?? []
    const ex = extras[k]
    const work = codes.filter((c) => c !== 'off')
    for (const c of work) plannedHours += shiftHours(shiftOn(c, ex))
    const done = until ? work.filter((c) => atHour(k, shiftOn(c, ex).end) <= until) : work
    const dayDone = !until || (work.length ? done.length === work.length : atHour(k, 24) <= until)
    if (done.length) workDays += 1
    for (const c of done) {
      counts[c] += 1
      hours += shiftHours(shiftOn(c, ex))
    }
    // Standby counts once the shift it covers is over (the night: 07.00 next day)
    for (const kind of STANDBYS) {
      const sb = ex?.[kind.id]
      if (!sb || (until && atHour(k, SHIFT_BY_CODE[kind.shift].end) > until)) continue
      standby[kind.id].count += 1
      standby[kind.id].calls += sb.calls
      standby[kind.id].pay += standbyPayOf(kind, sb, rates)
    }
    if (!dayDone) continue
    if (codes.includes('off')) counts.off += 1
    otCases += extras[k]?.ot ?? 0
    if (extras[k]?.team === 'pr') pr += 1
  }
  const salaryHours = Math.min(baseHours, plannedHours)
  const base = !until
    ? rates.baseSalary
    : salaryHours > 0 ? Math.round(rates.baseSalary * Math.min(1, hours / salaryHours)) : 0
  const otHours = Math.max(0, hours - baseHours)
  const otHoursPay = otHours * rates.otHourly
  const afternoonPay = counts.afternoon * rates.afternoonBonus
  const nightPay = counts.night * rates.nightBonus
  const otCasePay = otCases * rates.otCaseRate
  const prPay = pr * rates.prRate
  const standbyPay = STANDBYS.reduce((sum, { id }) => sum + standby[id].pay, 0)
  return {
    counts, hours, workDays, otCases, pr, standby, baseHours, rates,
    base,
    otHours, otHoursPay,
    hoursShort: Math.max(0, baseHours - hours),
    afternoonPay, nightPay, otCasePay, prPay, standbyPay,
    total: base + otHoursPay + afternoonPay + nightPay + otCasePay + prPay + standbyPay,
  }
}

export const baht = (n: number) => `${n.toLocaleString('th-TH', { maximumFractionDigits: 2 })} บาท`

// ── Leave ─────────────────────────────────────────────────────────────────

/** The leave year that `date` falls in: [from, to) */
export function leaveYear(date: Date, yearStart: number): { from: Date; to: Date; label: string } {
  const startMonth = yearStart - 1
  const y = date.getMonth() >= startMonth ? date.getFullYear() : date.getFullYear() - 1
  const from = new Date(y, startMonth, 1)
  const to = new Date(y + 1, startMonth, 1)
  const last = addDays(to, -1)
  const label = startMonth === 0
    ? `ปี ${y + 543}`
    : `${from.toLocaleDateString('th-TH', { month: 'short', year: '2-digit' })} – ${last.toLocaleDateString('th-TH', { month: 'short', year: '2-digit' })}`
  return { from, to, label }
}

/** Leave days taken between two dates, per type: days marked OFF with that kind of leave */
export function leaveDays(shifts: ShiftMap, extras: ExtrasMap, from: Date, to: Date): Record<LeaveType, string[]> {
  const out: Record<LeaveType, string[]> = { vacation: [], sick: [], personal: [] }
  const fromKey = dayKey(from)
  const toKey = dayKey(to)
  for (const [k, ex] of Object.entries(extras)) {
    if (!ex.leave || k < fromKey || k >= toKey || !(shifts[k] ?? []).includes('off')) continue
    out[ex.leave].push(k)
  }
  for (const list of Object.values(out)) list.sort()
  return out
}
