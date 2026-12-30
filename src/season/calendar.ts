/**
 * What the app wears on a day: the festival that is on, or else what is in bloom in Thailand
 * at that time of year. Everything is worked out on the device from the date.
 */

export type FestivalLook =
  | 'newyear' | 'children' | 'cny' | 'valentine' | 'makha' | 'songkran' | 'nurse' | 'visakha' | 'phansa'
  | 'mother' | 'moon' | 'okphansa' | 'halloween' | 'krathong' | 'father' | 'christmas'
export type BloomLook =
  | 'sakura' | 'trumpet' | 'ratcha' | 'flame' | 'rice' | 'krachiao' | 'lotus' | 'goldrice' | 'buatong' | 'sunflower'
/** Of her own days (utils/ourDays.ts); not in the gallery */
export type OwnLook = 'birthday' | 'anniversary' | 'ourday'
export type LookId = FestivalLook | BloomLook | OwnLook

export type OccasionId = Exclude<FestivalLook, 'nurse'> | 'nurseIntl' | 'nurseThai'

/** A festival in one year */
export interface Occasion {
  id: OccasionId
  look: FestivalLook
  /** The day itself; `last` is later for the ones that run on (สงกรานต์) */
  day: Date
  last: Date
  /** When the app starts and stops wearing it */
  from: Date
  to: Date
}

const at = (y: number, m: number, d: number) => new Date(y, m - 1, d)
const plus = (date: Date, days: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
/** Whole days from a to b, whatever the clocks do in between */
export const daysBetween = (a: Date, b: Date) =>
  Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 86_400_000)

// ── The Thai lunar calendar ────────────────────────────────────────────────

/**
 * Years with a second eighth month (อธิกมาส) and years with a day added to the seventh (อธิกวาร).
 * Method and years: python-holidays (vacanza/holidays, MIT), after the Ministry of Interior's
 * tables. The days of 2023–2027 match the ones announced; far ahead the government's own
 * calendar may still move one by a day.
 */
const EXTRA_MONTH = [2026, 2029, 2031, 2034, 2037, 2040, 2043, 2045, 2048, 2050, 2053, 2056, 2059]
const EXTRA_DAY = [2032, 2035, 2041, 2046, 2052, 2055, 2058]
export const LUNAR_YEARS = { first: 2026, last: 2060 }

/** Days from the start of the lunar year, in years with: an extra month, an extra day, neither */
const LUNAR = {
  makha: [102, 73, 73],
  visakha: [191, 161, 161],
  asalha: [250, 221, 220],
  okphansa: [339, 310, 309],
  krathong: [368, 339, 338],
} as const

export function lunarDay(name: keyof typeof LUNAR, year: number): Date | null {
  if (year < LUNAR_YEARS.first || year > LUNAR_YEARS.last) return null
  let start = -40 // the lunar year of 2026 began on 21 November 2025
  for (let y = 2026; y < year; y++) start += 354 + (EXTRA_MONTH.includes(y) ? 30 : EXTRA_DAY.includes(y) ? 1 : 0)
  const kind = EXTRA_MONTH.includes(year) ? 0 : EXTRA_DAY.includes(year) ? 1 : 2
  return new Date(2026, 0, start + LUNAR[name][kind])
}

// ── The Chinese ones: as published, since devices disagree by a day ────────

const CHINESE_NEW_YEAR: Record<number, string> = {
  2026: '2-17', 2027: '2-6', 2028: '1-26', 2029: '2-13', 2030: '2-3', 2031: '1-23', 2032: '2-11', 2033: '1-31',
  2034: '2-19', 2035: '2-8', 2036: '1-28', 2037: '2-15', 2038: '2-4', 2039: '1-24', 2040: '2-12',
}
const MID_AUTUMN: Record<number, string> = {
  2026: '9-25', 2027: '9-15', 2028: '10-3', 2029: '9-22', 2030: '9-12', 2031: '10-1', 2032: '9-19', 2033: '9-8',
  2034: '9-27', 2035: '9-16', 2036: '10-4', 2037: '9-24', 2038: '9-13', 2039: '10-2', 2040: '9-20',
}
const listed = (table: Record<number, string>, year: number) => {
  const [m, d] = (table[year] ?? '').split('-').map(Number)
  return m ? at(year, m, d) : null
}

/** วันเด็ก: the second Saturday of January */
const childrensDay = (year: number) => at(year, 1, 14 - ((at(year, 1, 7).getDay() + 1) % 7))

// ── The festivals ──────────────────────────────────────────────────────────

interface Rule {
  id: OccasionId
  look: FestivalLook
  on: (year: number) => Date | null
  /** Days it is worn before and after, and days it lasts beyond the first */
  before: number
  after: number
  runs?: number
}

/** In the order they win when two fall on the same day */
const RULES: Rule[] = [
  { id: 'newyear', look: 'newyear', on: (y) => at(y, 1, 1), before: 5, after: 2 },
  { id: 'songkran', look: 'songkran', on: (y) => at(y, 4, 13), before: 2, after: 1, runs: 2 },
  { id: 'krathong', look: 'krathong', on: (y) => lunarDay('krathong', y), before: 2, after: 0 },
  { id: 'cny', look: 'cny', on: (y) => listed(CHINESE_NEW_YEAR, y), before: 3, after: 1 },
  { id: 'nurseThai', look: 'nurse', on: (y) => at(y, 10, 21), before: 1, after: 0 },
  { id: 'nurseIntl', look: 'nurse', on: (y) => at(y, 5, 12), before: 1, after: 0 },
  { id: 'mother', look: 'mother', on: (y) => at(y, 8, 12), before: 1, after: 0 },
  { id: 'father', look: 'father', on: (y) => at(y, 12, 5), before: 1, after: 0 },
  { id: 'makha', look: 'makha', on: (y) => lunarDay('makha', y), before: 1, after: 0 },
  { id: 'visakha', look: 'visakha', on: (y) => lunarDay('visakha', y), before: 1, after: 0 },
  // อาสาฬหบูชา, and เข้าพรรษา the day after
  { id: 'phansa', look: 'phansa', on: (y) => lunarDay('asalha', y), before: 1, after: 0, runs: 1 },
  { id: 'okphansa', look: 'okphansa', on: (y) => lunarDay('okphansa', y), before: 1, after: 0 },
  { id: 'christmas', look: 'christmas', on: (y) => at(y, 12, 25), before: 6, after: 1 },
  { id: 'valentine', look: 'valentine', on: (y) => at(y, 2, 14), before: 2, after: 0 },
  { id: 'children', look: 'children', on: childrensDay, before: 1, after: 0 },
  { id: 'moon', look: 'moon', on: (y) => listed(MID_AUTUMN, y), before: 2, after: 0 },
  { id: 'halloween', look: 'halloween', on: (y) => at(y, 10, 31), before: 2, after: 0 },
]

const years = new Map<number, Occasion[]>()

/** Every festival whose day is in the year, by date */
export function occasionsIn(year: number): Occasion[] {
  let list = years.get(year)
  if (!list) years.set(year, list = workOut(year))
  return list
}

const workOut = (year: number): Occasion[] =>
  RULES.flatMap(({ id, look, on, before, after, runs = 0 }) => {
    const day = on(year)
    if (!day) return []
    const last = plus(day, runs)
    return [{ id, look, day, last, from: plus(day, -before), to: plus(last, after) }]
  }).sort((a, b) => a.day.getTime() - b.day.getTime())

/** The festival worn on a date: one whose day it is, or else the nearest one coming or just over */
export function occasionOn(date: Date): Occasion | null {
  const on = [...occasionsIn(date.getFullYear()), ...occasionsIn(date.getFullYear() + 1).slice(0, 1)]
    .filter((o) => daysBetween(o.from, date) >= 0 && daysBetween(date, o.to) >= 0)
  const away = (o: Occasion) => Math.max(0, daysBetween(date, o.day), daysBetween(o.last, date))
  const rank = (o: Occasion) => RULES.findIndex((r) => r.id === o.id)
  return on.sort((a, b) => away(a) - away(b) || rank(a) - rank(b))[0] ?? null
}

// ── In bloom ───────────────────────────────────────────────────────────────

/** From this day on (month, day), until the next in the list. After TAT's month-by-month flower guide. */
export const BLOOMS: { look: BloomLook; from: [month: number, day: number] }[] = [
  { look: 'sakura', from: [1, 1] },
  { look: 'trumpet', from: [2, 16] },
  { look: 'ratcha', from: [4, 1] },
  { look: 'flame', from: [5, 1] },
  { look: 'rice', from: [6, 1] },
  { look: 'krachiao', from: [7, 1] },
  { look: 'lotus', from: [9, 1] },
  { look: 'goldrice', from: [10, 16] },
  { look: 'buatong', from: [11, 1] },
  { look: 'sunflower', from: [12, 1] },
]

export function bloomOn(date: Date): BloomLook {
  const md = (date.getMonth() + 1) * 100 + date.getDate()
  return BLOOMS.findLast(({ from }) => from[0] * 100 + from[1] <= md)!.look
}

/** What is worn on a date, and the festival behind it if there is one */
export function wornOn(date: Date): { look: LookId; occasion: Occasion | null } {
  const occasion = occasionOn(date)
  return { look: occasion?.look ?? bloomOn(date), occasion }
}

const short = (d: Date) => d.toLocaleDateString('th-TH', { day: 'numeric', month: 'short' })
const span = (a: Date, b: Date) =>
  daysBetween(a, b) === 0 ? short(a) : a.getMonth() === b.getMonth() ? `${a.getDate()}–${short(b)}` : `${short(a)} – ${short(b)}`

/** Every look once, in the order they come from a date on, with the days it stands for */
export function gallery(date: Date): { look: LookId; when: string }[] {
  const out = new Map<LookId, string[]>()
  for (const { look, occasion } of comingLooks(date)) {
    const i = BLOOMS.findIndex((b) => b.look === look), next = BLOOMS[(i + 1) % BLOOMS.length]
    const when = occasion
      ? span(occasion.day, occasion.last)
      : span(at(2001, ...BLOOMS[i].from), plus(at(i + 1 === BLOOMS.length ? 2002 : 2001, ...next.from), -1))
    out.set(look, [...(out.get(look) ?? []), when])
  }
  return [...out].map(([look, when]) => ({ look, when: when.join(' และ ') }))
}

/** The looks from a date on, each once, with the first day it is worn: a year's worth */
export function comingLooks(date: Date): { look: LookId; occasion: Occasion | null; from: Date }[] {
  const out: { look: LookId; occasion: Occasion | null; from: Date }[] = []
  for (let i = 0; i < 366; i++) {
    const day = plus(date, i)
    const { look, occasion } = wornOn(day)
    if (out.some((o) => (occasion ? o.occasion?.id === occasion.id : !o.occasion && o.look === look))) continue
    out.push({ look, occasion, from: day })
  }
  return out
}
