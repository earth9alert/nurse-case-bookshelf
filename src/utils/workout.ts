import { addDays, dayKey, type ExtrasMap, type ShiftMap } from './shifts'
import { newId } from './id'

/**
 * Treadmill plan for a nurse on shifts: sessions go on the days the roster leaves room for
 * (OFF days and afternoon-shift mornings), light walks on long-shift days, and rest after nights.
 * Speeds are the runner's own, so every workout fits her pace.
 */

export const WORKOUT_STORAGE_KEY = 'nurse-bookshelf-workouts'
export const WORKOUT_DOC_KEY = 'workouts'
/** Body weight stays on this device only (used for a calorie estimate) */
export const WEIGHT_STORAGE_KEY = 'nurse-bookshelf-weight'

export type Zone = 'warm' | 'walk' | 'brisk' | 'jog' | 'run' | 'fast' | 'cool'

export const ZONES: Record<Zone, { label: string; color: string; running: boolean }> = {
  warm: { label: 'วอร์มอัพ', color: '#8fb8a8', running: false },
  walk: { label: 'เดิน', color: '#5fae8b', running: false },
  brisk: { label: 'เดินเร็ว', color: '#3f9a8f', running: false },
  jog: { label: 'วิ่งเหยาะ', color: '#e0a03b', running: true },
  run: { label: 'วิ่ง', color: '#e0705a', running: true },
  fast: { label: 'วิ่งเร็ว', color: '#c4536f', running: true },
  cool: { label: 'คูลดาวน์', color: '#8fa3c8', running: false },
}

export type Speeds = Record<'walk' | 'brisk' | 'jog' | 'run' | 'fast', number>

/** A comfortable start for most beginners; each runner sets her own */
export const DEFAULT_SPEEDS: Speeds = { walk: 5, brisk: 6, jog: 7.5, run: 9, fast: 10.5 }

export function zoneSpeed(zone: Zone, speeds: Speeds): number {
  if (zone === 'warm' || zone === 'cool') return Math.max(3, Math.round((speeds.walk - 0.5) * 10) / 10)
  return speeds[zone]
}

export interface Segment {
  zone: Zone
  minutes: number
  /** Treadmill incline, % */
  incline: number
}

export type WorkoutKind = 'easy' | 'incline' | 'interval' | 'steady' | 'long'

export interface Workout {
  id: string
  name: string
  kind: WorkoutKind
  /** 1 เริ่มต้น · 2 กลาง · 3 ฟิต */
  level: 1 | 2 | 3
  blurb: string
  segments: Segment[]
}

const seg = (zone: Zone, minutes: number, incline = 1): Segment => ({ zone, minutes, incline })
const reps = (n: number, ...parts: Segment[]) => Array.from({ length: n }, () => parts).flat()
const warm = seg('warm', 5, 1)
const cool = seg('cool', 5, 0)

export const WORKOUTS: Workout[] = [
  {
    id: 'easy-walk', name: 'เดินเบาฟื้นตัว', kind: 'easy', level: 1,
    blurb: 'เดินสบาย ๆ ให้เลือดไหลเวียน วันเหนื่อยหรือวันที่อยากพัก',
    segments: [seg('warm', 3, 0), seg('walk', 17, 1)],
  },
  {
    id: 'incline-walk', name: 'เดินชันเผาผลาญ', kind: 'incline', level: 1,
    blurb: 'เดินเร็วบนทางชัน หัวใจได้ทำงานโดยไม่กระแทกเข่า · อย่าจับราว',
    segments: [warm, seg('brisk', 20, 6), cool],
  },
  {
    id: 'walk-jog', name: 'เดินสลับวิ่งเหยาะ', kind: 'interval', level: 1,
    blurb: 'ก้าวแรกสู่การวิ่ง เดินเร็ว 2 นาที วิ่งเหยาะ 1 นาที',
    segments: [warm, ...reps(6, seg('brisk', 2), seg('jog', 1)), cool],
  },
  {
    id: 'walk-long', name: 'เดินยาววันหยุด', kind: 'long', level: 1,
    blurb: 'เดินเร็วต่อเนื่อง สร้างความอึด ฟังเพลงหรือพอดแคสต์ไปด้วย',
    segments: [warm, seg('brisk', 30, 2), cool],
  },
  {
    id: 'jog-intervals', name: 'วิ่งเหยาะเป็นช่วง', kind: 'interval', level: 2,
    blurb: 'วิ่งเหยาะ 3 นาที เดินเร็ว 2 นาที 5 รอบ',
    segments: [warm, ...reps(5, seg('jog', 3), seg('brisk', 2)), cool],
  },
  {
    id: 'hill-walk', name: 'เดินขึ้นเนิน', kind: 'incline', level: 2,
    blurb: 'สลับชัน 8% กับเดินพัก ได้ทั้งก้นและน่อง',
    segments: [warm, ...reps(4, seg('brisk', 3, 8), seg('walk', 2, 2)), cool],
  },
  {
    id: 'steady-jog', name: 'วิ่งเหยาะต่อเนื่อง', kind: 'steady', level: 2,
    blurb: 'วิ่งเพซที่ยังพูดเป็นประโยคได้ 20 นาที',
    segments: [warm, seg('jog', 20), cool],
  },
  {
    id: 'long-jog', name: 'วิ่งยาววันหยุด', kind: 'long', level: 2,
    blurb: 'วิ่งเหยาะสลับเดินสั้น ๆ รวมเกือบชั่วโมง',
    segments: [warm, ...reps(4, seg('jog', 8), seg('walk', 2)), cool],
  },
  {
    id: 'run-intervals', name: 'อินเทอร์วัลวิ่งเร็ว', kind: 'interval', level: 3,
    blurb: 'วิ่งเร็ว 2 นาที วิ่งเหยาะ 2 นาที 6 รอบ',
    segments: [warm, ...reps(6, seg('fast', 2), seg('jog', 2)), cool],
  },
  {
    id: 'hill-run', name: 'วิ่งขึ้นเนิน', kind: 'incline', level: 3,
    blurb: 'วิ่งเหยาะชัน 5% สลับเดินพัก เพิ่มแรงขา',
    segments: [warm, ...reps(6, seg('jog', 2, 5), seg('walk', 2, 1)), cool],
  },
  {
    id: 'tempo', name: 'วิ่งเทมโป', kind: 'steady', level: 3,
    blurb: 'วิ่งเพซหนักแต่คุมได้ 20 นาที',
    segments: [warm, seg('run', 20), cool],
  },
  {
    id: 'long-run', name: 'วิ่งยาว', kind: 'long', level: 3,
    blurb: 'วิ่งเหยาะยาว ๆ สร้างความอึด',
    segments: [warm, seg('jog', 40), cool],
  },
]

export const WORKOUT_BY_ID: Record<string, Workout> = Object.fromEntries(WORKOUTS.map((w) => [w.id, w]))

export const LEVELS: { id: 1 | 2 | 3; label: string; hint: string }[] = [
  { id: 1, label: 'เริ่มต้น', hint: 'เดินเร็ว เดินชัน และวิ่งเหยาะสั้น ๆ' },
  { id: 2, label: 'กลาง', hint: 'วิ่งเหยาะต่อเนื่องได้ 15–20 นาที' },
  { id: 3, label: 'ฟิต', hint: 'วิ่งต่อเนื่องได้ 30 นาทีขึ้นไป' },
]

export const totalMinutes = (w: Workout) => w.segments.reduce((n, s) => n + s.minutes, 0)

export const roundKm = (n: number) => Math.round(n * 100) / 100

export function workoutKm(w: Workout, speeds: Speeds, upToMinutes = Infinity): number {
  let left = upToMinutes
  let km = 0
  for (const s of w.segments) {
    if (left <= 0) break
    const m = Math.min(s.minutes, left)
    km += (zoneSpeed(s.zone, speeds) * m) / 60
    left -= m
  }
  return roundKm(km)
}

/**
 * Energy from the ACSM walking / running equations (ml O2 per kg per minute; 5 kcal per litre).
 * Walking for walk zones, running for run zones; a rough estimate, not a measurement.
 */
export function segmentKcal(zone: Zone, kmh: number, incline: number, minutes: number, weightKg: number): number {
  const mPerMin = (kmh * 1000) / 60
  const grade = incline / 100
  const vo2 = ZONES[zone].running ? 0.2 * mPerMin + 0.9 * mPerMin * grade + 3.5 : 0.1 * mPerMin + 1.8 * mPerMin * grade + 3.5
  return (vo2 * weightKg * minutes * 5) / 1000
}

export function workoutKcal(w: Workout, speeds: Speeds, weightKg: number, upToMinutes = Infinity): number {
  if (!weightKg) return 0
  let left = upToMinutes
  let kcal = 0
  for (const s of w.segments) {
    if (left <= 0) break
    const m = Math.min(s.minutes, left)
    kcal += segmentKcal(s.zone, zoneSpeed(s.zone, speeds), s.incline, m, weightKg)
    left -= m
  }
  return Math.round(kcal)
}

// ── The saved document ──

export type Feel = 1 | 2 | 3
export const FEELS: { id: Feel; label: string; emoji: string }[] = [
  { id: 1, label: 'สบาย', emoji: '😊' },
  { id: 2, label: 'กำลังดี', emoji: '💪' },
  { id: 3, label: 'เหนื่อยมาก', emoji: '🥵' },
]

export interface WorkoutLog {
  id: string
  /** YYYY-MM-DD */
  date: string
  /** A workout id, or '' for one entered by hand */
  workoutId: string
  name: string
  minutes: number
  km: number
  feel: Feel | 0
  note: string
}

/** A day's plan picked by hand: a workout id, or 'rest' */
export type PlanOverrides = Record<string, string>

export interface WorkoutDoc {
  level: 1 | 2 | 3
  /** Sessions a week to aim for */
  perWeek: number
  speeds: Speeds
  overrides: PlanOverrides
  log: WorkoutLog[]
}

export const DEFAULT_WORKOUT_DOC: WorkoutDoc = { level: 1, perWeek: 3, speeds: DEFAULT_SPEEDS, overrides: {}, log: [] }

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const num = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')

export function parseWorkoutDoc(raw: unknown): WorkoutDoc {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ...DEFAULT_WORKOUT_DOC, speeds: { ...DEFAULT_SPEEDS }, overrides: {}, log: [] }
  const r = raw as Record<string, unknown>
  const sp = (r.speeds && typeof r.speeds === 'object' ? r.speeds : {}) as Record<string, unknown>
  const speeds = Object.fromEntries(
    (Object.keys(DEFAULT_SPEEDS) as (keyof Speeds)[]).map((k) => [k, Math.round(num(sp[k], 2, 20, DEFAULT_SPEEDS[k]) * 10) / 10]),
  ) as Speeds

  const overrides: PlanOverrides = {}
  if (r.overrides && typeof r.overrides === 'object' && !Array.isArray(r.overrides)) {
    for (const [k, v] of Object.entries(r.overrides as Record<string, unknown>)) {
      if (DATE_RE.test(k) && typeof v === 'string' && (v === 'rest' || WORKOUT_BY_ID[v])) overrides[k] = v
    }
  }

  const seen = new Set<string>()
  const log: WorkoutLog[] = []
  for (const item of Array.isArray(r.log) ? r.log : []) {
    if (!item || typeof item !== 'object') continue
    const e = item as Record<string, unknown>
    if (typeof e.date !== 'string' || !DATE_RE.test(e.date)) continue
    const minutes = Math.round(num(e.minutes, 0, 600, 0))
    if (!minutes) continue
    const id = typeof e.id === 'string' && e.id && !seen.has(e.id) ? e.id : newId('w')
    seen.add(id)
    const workoutId = typeof e.workoutId === 'string' && WORKOUT_BY_ID[e.workoutId] ? e.workoutId : ''
    const feel = e.feel === 1 || e.feel === 2 || e.feel === 3 ? e.feel : 0
    log.push({
      id,
      date: e.date,
      workoutId,
      name: str(e.name, 80) || (workoutId ? WORKOUT_BY_ID[workoutId].name : 'วิ่งลู่'),
      minutes,
      km: roundKm(num(e.km, 0, 100, 0)),
      feel,
      note: str(e.note, 300),
    })
    if (log.length >= 2000) break
  }

  const level = r.level === 2 || r.level === 3 ? r.level : 1
  return { level, perWeek: Math.round(num(r.perWeek, 1, 7, DEFAULT_WORKOUT_DOC.perWeek)), speeds, overrides, log }
}

export function newLog(p: Omit<WorkoutLog, 'id'>): WorkoutLog {
  return { id: newId('w'), ...p }
}

/** Hand-picked plans older than a few weeks are no longer needed */
export function pruneOverrides(o: PlanOverrides, today = new Date()): PlanOverrides {
  const cutoff = dayKey(addDays(today, -21))
  return Object.fromEntries(Object.entries(o).filter(([k]) => k >= cutoff))
}

export function loadWeight(): number {
  try {
    const n = Number(localStorage.getItem(WEIGHT_STORAGE_KEY))
    return Number.isFinite(n) && n >= 25 && n <= 250 ? n : 0
  } catch {
    return 0
  }
}

export function saveWeight(kg: number): void {
  try {
    if (kg >= 25 && kg <= 250) localStorage.setItem(WEIGHT_STORAGE_KEY, String(kg))
    else localStorage.removeItem(WEIGHT_STORAGE_KEY)
  } catch { /* ignore */ }
}

// ── Weekly plan from the roster ──

/** How much room the roster leaves on a day: 0 rest · 1 light only · 2 a session · 3 a long or hard session */
export interface DayRoom {
  room: 0 | 1 | 2 | 3
  reason: string
}

export function dayRoom(key: string, shifts: ShiftMap, extras: ExtrasMap): DayRoom {
  const codes = shifts[key] ?? []
  const prev = shifts[dayKey(addDays(new Date(`${key}T00:00:00`), -1))] ?? []
  const work = codes.filter((c) => c !== 'off')
  if (extras[key]?.leave === 'sick') return { room: 0, reason: 'ลาป่วย พักให้หาย' }
  if (prev.includes('night')) return { room: 0, reason: 'เพิ่งลงดึก นอนก่อน การนอนสำคัญกว่าการซ้อม' }
  if (work.length >= 2) return { room: 0, reason: 'ควบเวร พักเถอะ' }
  if (codes.includes('morning')) return { room: 1, reason: 'เวรเช้ายาว ถ้ายังไหวเดินเบา ๆ หลังเลิกงาน' }
  if (codes.includes('night')) return { room: 1, reason: 'คืนนี้ขึ้นดึก เบา ๆ พอ เก็บแรงไว้' }
  if (codes.includes('afternoon')) return { room: 2, reason: 'ขึ้นบ่าย ซ้อมช่วงเช้าได้สบาย' }
  if (codes.includes('off')) return { room: 3, reason: 'วันหยุด เหมาะกับวันซ้อมหลัก' }
  return { room: 3, reason: 'ยังไม่มีเวรในตาราง' }
}

export interface PlanDay {
  key: string
  room: DayRoom
  /** Workout to do, or null for rest */
  workout: Workout | null
  /** Chosen by hand rather than by the plan */
  picked: boolean
  /** Sessions logged that day (past days show only these) */
  logged: WorkoutLog[]
  past: boolean
}

/** Monday of the week holding the date */
export function weekStart(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  return addDays(d, -((d.getDay() + 6) % 7))
}

/** Order the level's sessions are handed out in: the important ones first */
function sessionOrder(level: 1 | 2 | 3): Workout[] {
  const mine = WORKOUTS.filter((w) => w.level === level)
  const pick = (kind: WorkoutKind) => mine.find((w) => w.kind === kind)
  const order: (Workout | undefined)[] =
    level === 1
      ? [pick('incline'), pick('interval'), pick('long'), pick('incline'), pick('interval')]
      : [pick('interval'), pick('long'), pick('incline'), pick('steady'), pick('interval')]
  return order.filter((w): w is Workout => Boolean(w))
}

export const EASY = WORKOUT_BY_ID['easy-walk']

/**
 * The week's plan. Days already done count toward the target; days gone by without a session
 * are let go, and what's left of the target goes to the days still ahead.
 */
export function weekPlan(start: Date, doc: WorkoutDoc, shifts: ShiftMap, extras: ExtrasMap, today = new Date()): PlanDay[] {
  const todayKey = dayKey(today)
  const days = Array.from({ length: 7 }, (_, i) => {
    const key = dayKey(addDays(start, i))
    return { key, i, room: dayRoom(key, shifts, extras), logged: doc.log.filter((e) => e.date === key) }
  })
  const done = days.filter((d) => d.logged.length)
  // Days still ahead picked by hand: a picked workout counts toward the week, a picked rest day is left alone
  const pickedDays = days.filter((d) => d.key >= todayKey && !d.logged.length && doc.overrides[d.key])
  const pickedWorkouts = pickedDays.filter((d) => doc.overrides[d.key] !== 'rest')

  // Best days first; skip a day right next to one already chosen (or done) while others are left
  const ranked = days
    .filter((d) => d.room.room > 0 && d.key >= todayKey && !d.logged.length && !doc.overrides[d.key])
    .sort((a, b) => b.room.room - a.room.room || a.i - b.i)
  const target = Math.min(Math.max(0, doc.perWeek - done.length - pickedWorkouts.length), ranked.length)
  const chosen: typeof days = []
  for (const d of ranked) {
    if (chosen.length >= target) break
    if ([...chosen, ...done, ...pickedWorkouts].some((c) => Math.abs(c.i - d.i) === 1)) continue
    chosen.push(d)
  }
  for (const d of ranked) {
    if (chosen.length >= target) break
    if (!chosen.includes(d)) chosen.push(d)
  }

  // Main sessions to the roomiest days; light days get an easy walk
  const order = sessionOrder(doc.level)
  const plan = new Map<string, Workout>()
  let next = done.filter((d) => d.logged.some((e) => e.workoutId && e.workoutId !== EASY.id)).length % Math.max(1, order.length)
  for (const d of [...chosen].sort((a, b) => b.room.room - a.room.room || a.i - b.i)) {
    if (d.room.room >= 2) plan.set(d.key, order[next++ % order.length])
    else plan.set(d.key, EASY)
  }

  return days.map((d) => {
    const base = { key: d.key, room: d.room, logged: d.logged, past: d.key < todayKey }
    const o = doc.overrides[d.key]
    if (o && !base.past) return { ...base, workout: o === 'rest' ? null : WORKOUT_BY_ID[o], picked: true }
    if (base.past) {
      const first = d.logged.find((e) => e.workoutId)
      return { ...base, workout: first ? WORKOUT_BY_ID[first.workoutId] : null, picked: false }
    }
    return { ...base, workout: plan.get(d.key) ?? null, picked: false }
  })
}

export interface WeekTotals {
  sessions: number
  minutes: number
  km: number
}

export function totalsFor(log: WorkoutLog[], from: string, to: string): WeekTotals {
  const inRange = log.filter((e) => e.date >= from && e.date <= to)
  return {
    sessions: new Set(inRange.map((e) => e.date)).size,
    minutes: inRange.reduce((n, e) => n + e.minutes, 0),
    km: roundKm(inRange.reduce((n, e) => n + e.km, 0)),
  }
}

/** Weeks in a row (ending this week or last) that met the weekly target */
export function weekStreak(doc: WorkoutDoc, today = new Date()): number {
  let start = weekStart(today)
  const thisWeek = totalsFor(doc.log, dayKey(start), dayKey(addDays(start, 6)))
  // This week still counts once it's met; otherwise start from last week
  if (thisWeek.sessions < doc.perWeek) start = addDays(start, -7)
  let streak = 0
  for (let i = 0; i < 104; i++) {
    const t = totalsFor(doc.log, dayKey(start), dayKey(addDays(start, 6)))
    if (t.sessions < doc.perWeek) break
    streak += 1
    start = addDays(start, -7)
  }
  return streak
}

export const TIPS = [
  'มีประจำเดือนก็ซ้อมได้ ถ้าปวดท้องหรืออ่อนเพลีย กด "ขอเบา ๆ วันนี้" แล้วเดินสบาย ๆ แทน',
  'สปอร์ตบราที่กระชับช่วยลดการกระเพื่อมและอาการเจ็บหน้าอกเวลาวิ่ง',
  'เดินชันอย่าจับราว ไม่งั้นแรงที่ใช้จะลดลงมากและหลังจะงอ',
  'เพิ่มความชันหรือเวลาทีละน้อย ราวไม่เกิน 10% ต่อสัปดาห์ เข่าและข้อเท้าจะได้ปรับตัวทัน',
  'ผู้หญิงขาดธาตุเหล็กได้ง่าย ถ้าเหนื่อยง่ายผิดปกติ หน้ามืด ลองปรึกษาแพทย์ตรวจเลือด',
  'หลังวิ่งยืดน่อง ต้นขาหลัง และสะโพก ค้างท่าละ 20–30 วินาที',
  'ดื่มน้ำก่อนซ้อมราวครึ่งแก้ว ถ้าซ้อมเกิน 45 นาทีจิบน้ำระหว่างทางด้วย',
  'ลงเวรดึกแล้วนอนก่อน ร่างกายฟื้นตัวตอนหลับ การซ้อมตอนอดนอนเสี่ยงบาดเจ็บ',
  'ยืนนาน ๆ ในห้องผ่าตัดทุกวันขาล้าสะสมได้ รองเท้าวิ่งที่รองรับดีช่วยลดแรงกระแทกตอนซ้อม',
  'วิ่งเหยาะที่ดีคือยังพูดเป็นประโยคได้ ถ้าหอบจนพูดไม่ได้ ลดความเร็วลงหน่อย',
]
