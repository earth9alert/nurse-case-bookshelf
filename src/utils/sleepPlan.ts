import type { SleepSourceId } from '../data/sleepSources'
import { addDays, dayKey, shiftOn, type ExtrasMap, type ShiftCode, type ShiftMap } from './shifts'

/** When to nap, drink the last coffee and sleep around a night shift, worked out from the roster */

const MIN = 60_000
const HOUR = 60 * MIN

/** Washing and dressing before leaving for a shift */
const GET_READY = 30 * MIN
/** Substantial caffeine this close to bed still costs more than an hour of sleep (Drake 2013) */
const COFFEE_BEFORE_BED = 6 * HOUR
const FULL_DAY_SLEEP = 7 * HOUR
/** After the last night: a short sleep, so that the next one can be at night again (BMA: 1–2 hours before midday) */
const SHORT_DAY_SLEEP = 2 * HOUR

// ── What she can set ──────────────────────────────────────────────────────────

export interface SleepPrefs {
  /** Drinks coffee or tea on shift */
  coffee: boolean
  /** Minutes from getting home to falling asleep */
  settle: number
}
export const SLEEP_PREFS_KEY = 'nurse-bookshelf-sleep'
export const SETTLE_CHOICES = [15, 30, 45, 60, 90]
export const DEFAULT_SLEEP_PREFS: SleepPrefs = { coffee: true, settle: 30 }

export function parseSleepPrefs(raw: unknown): SleepPrefs {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  return {
    coffee: r.coffee !== false,
    settle: SETTLE_CHOICES.includes(r.settle as number) ? (r.settle as number) : DEFAULT_SLEEP_PREFS.settle,
  }
}

export function loadSleepPrefs(): SleepPrefs {
  try {
    return parseSleepPrefs(JSON.parse(localStorage.getItem(SLEEP_PREFS_KEY) ?? 'null'))
  } catch {
    return DEFAULT_SLEEP_PREFS
  }
}

export function saveSleepPrefs(prefs: SleepPrefs): void {
  try {
    localStorage.setItem(SLEEP_PREFS_KEY, JSON.stringify(prefs))
  } catch { /* ignore */ }
}

// ── Runs of work ──────────────────────────────────────────────────────────────

/** Back-to-back shifts: one stretch away from home */
export interface WorkRun {
  start: number
  end: number
  codes: ShiftCode[]
  /** Day (dayKey) of the first night shift in it */
  nightKey?: string
}

const atHour = (day: Date, hour: number) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, Math.round(hour * 60)).getTime()

export function workRuns(shifts: ShiftMap, extras: ExtrasMap, now: Date, back = 3, ahead = 15): WorkRun[] {
  const runs: WorkRun[] = []
  for (let i = -back; i <= ahead; i++) {
    const day = addDays(now, i), key = dayKey(day)
    for (const code of shifts[key] ?? []) {
      if (code === 'off') continue
      const s = shiftOn(code, extras[key])
      const start = atHour(day, s.start), end = atHour(day, s.end), last = runs[runs.length - 1]
      const nightKey = code === 'night' ? key : undefined
      if (last && start <= last.end) {
        last.end = Math.max(last.end, end)
        last.codes.push(code)
        last.nightKey ??= nightKey
      } else runs.push({ start, end, codes: [code], nightKey })
    }
  }
  return runs
}

// ── The plan ──────────────────────────────────────────────────────────────────

export type SlotKind = 'nap' | 'go' | 'work' | 'coffee' | 'break' | 'home' | 'sleep' | 'bed'

export interface Slot {
  kind: SlotKind
  /** Same as `to` for a moment, not a stretch */
  from: number
  to: number
  title: string
  /** What to do */
  how: string
  why?: string
  sources: SleepSourceId[]
}

export interface NightPlan {
  /** Day of the night shift, as on the roster */
  id: string
  run: WorkRun
  slots: Slot[]
  /** Another night shift follows the sleep after this one */
  again: boolean
  hours: number
}

const slotOf = (kind: SlotKind, from: number, to: number, title: string, how: string, sources: SleepSourceId[], why?: string): Slot => ({ kind, from, to, title, how, why, sources })

/** Waking from about an hour of sleep is waking from its deepest part, so naps are 20 minutes, 90 minutes or 2½ hours */
const NAPS = [150, 90, 20].map((m) => m * MIN)

function napBefore(run: WorkRun, prev: WorkRun | undefined, leave: number, home: number, wokeAt: number | null): Slot | null {
  const latest = leave - GET_READY
  // Slept through the day after another night: a second nap in the evening tops it up
  if (wokeAt !== null) {
    const to = Math.min(latest - 30 * MIN, atHour(new Date(latest), 22)), from = to - 90 * MIN
    if (from - wokeAt < 4 * HOUR) return null
    return slotOf('nap', from, to, 'งีบเติมก่อนขึ้นเวร', 'ถ้ากลางวันนอนได้ไม่ครบ เอนหลังอีกรอบ', ['after'], 'NIOSH แนะให้งีบเพิ่มก่อนกลับไปขึ้นเวรดึกคืนถัดไป ถ้าทำได้')
  }
  const day = new Date(run.start - HOUR)
  const free = prev && prev.end > atHour(day, 0) ? home + 45 * MIN : atHour(day, 9)
  // An afternoon off: the 15.30–17.00 nap that was tried on nurses, or earlier when the shift starts early
  const target = Math.min(atHour(day, 17), latest - 30 * MIN)
  if (target - 90 * MIN >= free) {
    const early = target < atHour(day, 17)
    return slotOf('nap', target - 90 * MIN, target, 'งีบก่อนขึ้นเวร',
      'เช้านี้ตื่นสายได้ ไม่ต้องตั้งนาฬิกา แล้วค่อยงีบบ่าย ห้องมืดและเย็น ตั้งปลุกไว้ด้วย', ['nap', 'bma'],
      early
        ? 'งีบ 90 นาทีจบหนึ่งรอบการนอนพอดี ตื่นแล้วมึนน้อยกว่างีบราวหนึ่งชั่วโมง'
        : 'พยาบาลที่งีบช่วง 15.30–17.00 ก่อนเวรดึกคืนแรก ตื่นตัวกว่าในครึ่งหลังของเวร')
  }
  // Home from a day shift: whatever fits in the evening
  for (const length of NAPS) {
    const from = Math.max(free, length === NAPS[0] ? atHour(day, 19.5) : free)
    if (from + length <= latest) {
      return slotOf('nap', from, from + length, 'งีบก่อนขึ้นเวร', 'ถึงบ้านแล้วกินข้าว อาบน้ำ แล้วรีบเอนหลัง ตั้งปลุกไว้ด้วย', ['nap'],
        length === NAPS[0] ? 'มีการทดลองให้งีบ 19.30–22.00 ก่อนเวรดึก แล้วตื่นตัวดีขึ้นระหว่างเวร' : 'เวลามีน้อย งีบเท่านี้ก็ยังช่วย ตื่นแล้วเผื่อเวลาให้หายมึนก่อนออกจากบ้าน')
    }
  }
  return null
}

function planOf(run: WorkRun, prev: WorkRun | undefined, next: WorkRun | undefined, ride: number, prefs: SleepPrefs): NightPlan {
  const rideMs = ride * MIN, settle = prefs.settle * MIN
  const leave = run.start - rideMs
  const slots: Slot[] = []
  const hours = (run.end - run.start) / HOUR

  // Before
  const prevSleep = prev ? sleepAfter(prev, run, rideMs, settle) : null
  const wokeAt = prev?.nightKey && prevSleep && prevSleep.long ? prevSleep.to : null
  const nap = napBefore(run, prev, leave, (prev?.end ?? 0) + rideMs, wokeAt)
  if (nap) slots.push(nap)
  slots.push(slotOf('go', leave, run.start, 'ไปทำงาน', 'กินมื้อหลักก่อนออกจากบ้าน ระหว่างเวรค่อยกินมื้อเบา', ['mps', 'bma']))

  // On shift
  slots.push(slotOf('work', run.start, run.end, '', '', []))
  const after = sleepAfter(run, next, rideMs, settle)
  if (prefs.coffee) {
    const last = Math.min(after.from - COFFEE_BEFORE_BED, run.end)
    slots.push(slotOf('coffee', Math.max(last, run.start), Math.max(last, run.start), last > run.start ? 'กาแฟแก้วสุดท้าย' : 'กาแฟก่อนขึ้นเวรเท่านั้น',
      'ดื่มช่วงต้นเวรได้ หลังจากนี้เปลี่ยนเป็นน้ำเปล่า ชาและน้ำอัดลมบางอย่างก็มีคาเฟอีน', ['drake', 'mps'],
      'คาเฟอีน 400 มก. ก่อนนอน 6 ชั่วโมง ยังทำให้หลับสั้นลงกว่าหนึ่งชั่วโมง โดยที่คนดื่มไม่รู้ตัว'))
  }
  const night = nightHours(run)
  if (night) {
    const long = hours >= 12
    slots.push(slotOf('break', night + 2 * HOUR, night + 4 * HOUR, 'งีบตอนพัก 20 นาที',
      `ถ้าเวรเงียบและมีเพื่อนเฝ้าแทน${long ? ' เวรยาวแบบนี้งีบได้ 2–3 ชั่วโมงยิ่งดี' : ''} ตื่นแล้วเผื่อ 15–30 นาทีให้หายมึนก่อนกลับไปจับงานสำคัญ`, ['bma', 'nioshNap', 'inertia'],
      'ร่างกายง่วงที่สุดราวตี 2 ถึงตี 5 เรื่องสำคัญช่วงนี้ให้เช็กซ้ำสองรอบ'))
  }

  // After
  slots.push(slotOf('home', run.end, run.end + rideMs, 'กลับบ้าน',
    'ง่วงมากอย่าเพิ่งขี่รถ งีบที่ทำงานก่อน 15–20 นาที หรือให้คนมารับ แว่นดำใส่เฉพาะตอนที่คนอื่นขับ', ['drive', 'glasses', 'bma'],
    'แว่นดำช่วยให้กลับไปหลับง่าย แต่ทำให้คนขับง่วงกว่าเดิม'))
  slots.push(slotOf('sleep', after.from, after.to, after.long ? 'นอนยาว' : after.day ? 'นอนสั้น' : 'เข้านอน', after.how, after.sources, after.why))
  if (!after.long && after.day) {
    const wake = next ? next.start - rideMs - GET_READY - 30 * MIN : Infinity
    const usual = atHour(new Date(after.from), 22), bed = Math.min(usual, wake - 8 * HOUR)
    if (bed > after.to) {
      slots.push(slotOf('bed', bed, bed, 'เข้านอนเหมือนวันปกติ', next && next.start < after.from + 30 * HOUR ? 'พรุ่งนี้มีเวรเช้า เข้านอนเร็วหน่อย' : 'บ่ายนี้ออกไปโดนแดดสัก 20 นาที แล้วไม่งีบอีก', ['bma', 'grampian'],
        'มักใช้การนอนกลางคืนปกติสองคืน กว่านาฬิการ่างกายจะกลับมาเหมือนเดิม'))
    }
  }
  slots.sort((a, b) => a.from - b.from || a.to - b.to)
  return { id: run.nightKey!, run, slots, again: after.long && Boolean(next?.nightKey), hours }
}

/** Midnight of the first night shift in a run */
function nightHours(run: WorkRun): number | null {
  if (!run.nightKey) return null
  const [y, m, d] = run.nightKey.split('-').map(Number)
  return new Date(y, m - 1, d + 1).getTime()
}

interface After { from: number; to: number; long: boolean; day: boolean; how: string; why: string; sources: SleepSourceId[] }

/** The first sleep after a run of work, and how long it should be with what comes next */
function sleepAfter(run: WorkRun, next: WorkRun | undefined, rideMs: number, settle: number): After {
  const from = run.end + rideMs + settle
  const hour = new Date(run.end).getHours()
  const ready = next ? next.start - rideMs - GET_READY : Infinity
  if (hour < 4 || hour >= 13) {
    // Home in the evening: a normal night
    const to = Math.min(from + 8 * HOUR, ready)
    return { from, to, long: false, day: false, how: 'ถึงบ้านแล้วพักให้ผ่อนคลาย แล้วเข้านอนเลย', why: 'ทำงานยาวติดกันมา ร่างกายต้องการนอนคืนนี้ให้เต็มที่', sources: ['bma'] }
  }
  // Working again tonight or before the night is over: sleep all that fits
  const long = Boolean(next) && next!.start - run.end <= 20 * HOUR
  const to = Math.min(from + (long ? FULL_DAY_SLEEP : SHORT_DAY_SLEEP), ready - HOUR)
  return long
    ? { from, to, long, day: true, how: 'ถึงบ้านแล้วเข้านอนเลย ห้องมืดสนิท เย็น เงียบ ปิดเสียงโทรศัพท์ หิวให้กินเบา ๆ ก่อนนอน', why: 'ยิ่งได้นอนก่อนบ่ายสองมากเท่าไร ยิ่งได้นอนรวมมากขึ้น', sources: ['after', 'bma'] }
    : { from, to, long, day: true, how: 'นอน 1–2 ชั่วโมง ถ้ายังล้ามากนอนต่อได้ แต่ให้ตื่นก่อนเที่ยง', why: 'คืนนี้ไม่มีดึกต่อ นอนกลางวันสั้น ๆ จะได้หลับตอนกลางคืนเหมือนเดิม', sources: ['bma', 'grampian'] }
}

/** Plans for the night shifts from the one still being slept off to two weeks ahead */
export function nightPlans(shifts: ShiftMap, extras: ExtrasMap, now: Date, ride: number, prefs: SleepPrefs): NightPlan[] {
  const runs = workRuns(shifts, extras, now)
  return runs.flatMap((run, i) => {
    if (!run.nightKey) return []
    const plan = planOf(run, runs[i - 1], runs[i + 1], ride, prefs)
    const main = plan.slots.findLast((s) => s.kind === 'sleep')!
    return main.to > now.getTime() ? [plan] : []
  })
}

/** What to be doing now, or else what comes next (a stretch of work counts only when nothing else is left to say) */
export function stepAt(plan: NightPlan, at: number): { slot: Slot; now: boolean } | null {
  const said = plan.slots.filter((s) => s.kind !== 'work')
  const on = said.find((s) => s.from <= at && at < s.to)
  if (on) return { slot: on, now: true }
  const next = said.find((s) => s.from > at)
  return next ? { slot: next, now: false } : null
}

/** "15.30", with midnight as the roster writes it */
export function clockOf(at: number): string {
  const d = new Date(at), h = d.getHours(), m = d.getMinutes()
  return `${String(h === 0 && m === 0 ? 24 : h).padStart(2, '0')}.${String(m).padStart(2, '0')}`
}

export const spanOf = (s: Slot) => (s.from === s.to ? clockOf(s.from) : `${clockOf(s.from)}–${clockOf(s.to)}`)

/** One line for the home screen: the times that still matter. Null when no night shift is near. */
export function sleepLine(plans: NightPlan[], at: number): { id: string; text: string } | null {
  const plan = plans[0]
  if (!plan || plan.slots[0].from - at > 24 * HOUR) return null
  const find = (kind: SlotKind) => plan.slots.find((s) => s.kind === kind && s.to >= at)
  const nap = find('nap'), coffee = find('coffee'), sleep = find('sleep')
  const parts = [
    nap && `งีบ ${spanOf(nap)}`,
    coffee && `กาแฟได้ถึง ${clockOf(coffee.to)}`,
    sleep && `${sleep.title} ${spanOf(sleep)}`,
  ].filter(Boolean)
  return parts.length ? { id: plan.id, text: parts.slice(0, 2).join(' ') } : null
}
