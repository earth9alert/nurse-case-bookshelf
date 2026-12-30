import { daysBetween, lunarDay } from '../season/calendar'
import { addDays, dayKey, STANDBYS, type ExtrasMap, type ShiftMap } from './shifts'

/**
 * Thai public holidays, for the roster. The days that come every year are worked out here; a day off
 * in lieu follows when one falls on a weekend. What the cabinet adds for one year only has to be
 * listed in ADDED.
 *
 * Checked against the lists for 2026 (InfoQuest, The Thaiger, Sanook) and, for 2027, against the
 * Bank of Thailand's notice 37/2569. The cabinet's own list for 2027 was not out on 30 December 2026.
 */

export interface Holiday {
  key: string
  name: string
  /** Fits a day of the calendar on a phone */
  short: string
  /** Who has it off, when not everyone: government offices only, or everyone but them */
  only?: 'gov' | 'private'
  /** A day off in lieu of one on a weekend */
  lieu?: boolean
}

type Day = Pick<Holiday, 'name' | 'short' | 'only'>

/** One holiday, or a run of days that share one day in lieu */
interface Rule {
  on: (year: number) => Date | null
  days: Day[]
}

const one = (name: string, short: string, on: Rule['on'], only?: Holiday['only']): Rule => ({ on, days: [{ name, short, only }] })

const fixed = (month: number, day: number) => (year: number) => new Date(year, month - 1, day)

const SONGKRAN: Day = { name: 'วันสงกรานต์', short: 'สงกรานต์' }

const RULES: Rule[] = [
  one('วันขึ้นปีใหม่', 'ปีใหม่', fixed(1, 1)),
  one('วันมาฆบูชา', 'มาฆบูชา', (y) => lunarDay('makha', y)),
  one('วันจักรี', 'จักรี', fixed(4, 6)),
  { on: fixed(4, 13), days: [SONGKRAN, SONGKRAN, SONGKRAN] },
  one('วันแรงงาน', 'แรงงาน', fixed(5, 1), 'private'),
  one('วันฉัตรมงคล', 'ฉัตรมงคล', fixed(5, 4)),
  one('วันวิสาขบูชา', 'วิสาขบูชา', (y) => lunarDay('visakha', y)),
  one('วันเฉลิมฯ พระราชินี', 'พระราชินี', fixed(6, 3)),
  { on: (y) => lunarDay('asalha', y), days: [{ name: 'วันอาสาฬหบูชา', short: 'อาสาฬหฯ' }, { name: 'วันเข้าพรรษา', short: 'เข้าพรรษา', only: 'gov' }] },
  one('วันเฉลิมฯ รัชกาลที่ 10', 'ร.10', fixed(7, 28)),
  one('วันแม่แห่งชาติ', 'วันแม่', fixed(8, 12)),
  one('วันนวมินทรมหาราช', 'นวมินทรฯ', fixed(10, 13)),
  one('วันปิยมหาราช', 'ปิยะฯ', fixed(10, 23)),
  one('วันพ่อแห่งชาติ', 'วันพ่อ', fixed(12, 5)),
  one('วันรัฐธรรมนูญ', 'รัฐธรรมฯ', fixed(12, 10)),
  one('วันสิ้นปี', 'สิ้นปี', fixed(12, 31)),
]

/** By cabinet resolution, for one year only */
const ADDED: Holiday[] = [
  { key: '2026-01-02', name: 'วันหยุดพิเศษ', short: 'หยุดพิเศษ' },
  { key: '2026-12-16', name: 'วันหยุดพิเศษ', short: 'หยุดพิเศษ' },
]

const isWeekend = (d: Date) => d.getDay() === 0 || d.getDay() === 6

function workOut(year: number): Map<string, Holiday> {
  const out = new Map<string, Holiday>()
  const put = (h: Holiday) => { if (!out.has(h.key)) out.set(h.key, h) }
  const owed: { day: Day; last: Date }[] = []
  for (const { on, days } of RULES) {
    const first = on(year)
    if (!first) continue
    const dates = days.map((_, i) => addDays(first, i)), last = dates[dates.length - 1]
    // อาสาฬหบูชา on a Sunday: its day in lieu is the Monday, so everyone has เข้าพรรษา off that year
    const shared = days[1]?.only === 'gov' && last.getDay() === 1
    dates.forEach((d, i) => put({ key: dayKey(d), ...days[i], ...(shared && { only: undefined }) }))
    if (dates.some(isWeekend) && !shared) owed.push({ day: days[0], last })
  }
  for (const h of ADDED) if (h.key.startsWith(`${year}-`)) put(h)
  // In lieu: the next working day that is not a holiday already
  for (const { day, last } of owed) {
    let d = addDays(last, 1)
    while (isWeekend(d) || out.has(dayKey(d))) d = addDays(d, 1)
    if (d.getFullYear() === year) put({ key: dayKey(d), name: `ชดเชย${day.name}`, short: 'ชดเชย', only: day.only, lieu: true })
  }
  return out
}

const years = new Map<number, Map<string, Holiday>>()
const inYear = (year: number) => {
  let list = years.get(year)
  if (!list) years.set(year, list = workOut(year))
  return list
}

export const holidayOn = (key: string): Holiday | undefined => inYear(Number(key.slice(0, 4))).get(key)

/** Who has it off, in words, when not everyone */
export const holidayFor = (h: Holiday) => h.only === 'gov' ? 'เฉพาะราชการ' : h.only === 'private' ? 'ราชการไม่หยุด' : ''

/** Holidays among these days, with a run under one name (สงกรานต์) as one */
export function holidaysAmong(keys: string[]): { holiday: Holiday; keys: string[] }[] {
  const out: { holiday: Holiday; keys: string[] }[] = []
  for (const key of keys) {
    const h = holidayOn(key), before = out[out.length - 1]
    if (!h) continue
    if (before?.holiday.name === h.name && daysBetween(fromKey(before.keys[before.keys.length - 1]), fromKey(key)) === 1) before.keys.push(key)
    else out.push({ holiday: h, keys: [key] })
  }
  return out
}

const fromKey = (key: string) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d) }

/** Government holidays among these days with a shift on them (วันแรงงาน is not one) */
export const workedHolidays = (shifts: ShiftMap, keys: string[]) => keys.filter((key) => {
  const h = holidayOn(key)
  return h && h.only !== 'private' && (shifts[key] ?? []).some((c) => c !== 'off')
}).length

/**
 * The longest run of days marked OFF (leave too) that touches the month, or null when under two days.
 * A day on standby is not one to travel on, and a day not filled in yet may still get a shift.
 */
export function longestRest(shifts: ShiftMap, extras: ExtrasMap, monthKeys: string[]): { from: Date; to: Date; days: number } | null {
  const rests = (d: Date) => {
    const key = dayKey(d), codes = shifts[key] ?? []
    return codes.length === 1 && codes[0] === 'off' && !STANDBYS.some((k) => extras[key]?.[k.id])
  }
  let best: { from: Date; to: Date; days: number } | null = null
  for (let i = 0; i < monthKeys.length; i++) {
    let from = fromKey(monthKeys[i]), to = from
    if (!rests(from)) continue
    while (rests(addDays(from, -1))) from = addDays(from, -1)
    while (rests(addDays(to, 1))) to = addDays(to, 1)
    const days = daysBetween(from, to) + 1
    if (days >= 2 && days > (best?.days ?? 0)) best = { from, to, days }
    i += daysBetween(fromKey(monthKeys[i]), to)
  }
  return best
}
