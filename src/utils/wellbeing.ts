import { addDays, dayKey, SHIFT_BY_CODE, shiftHours, type ShiftMap } from './shifts'
import { SWEET_CARE } from './sweet'

/** Gentle self-care hints from the roster: long stretches, rest after nights, heavy weeks */


/** Work intervals [start, end) in hours from midnight of `base` */
function intervals(shifts: ShiftMap, base: Date, from: number, to: number): [number, number][] {
  const out: [number, number][] = []
  for (let i = from; i <= to; i++) {
    for (const c of shifts[dayKey(addDays(base, i))] ?? []) {
      if (c === 'off') continue
      const s = SHIFT_BY_CODE[c]
      out.push([i * 24 + s.start, i * 24 + s.end])
    }
  }
  return out.sort((a, b) => a[0] - b[0])
}

/** Back-to-back shifts joined into one stretch of work */
function merge(list: [number, number][]): [number, number][] {
  const out: [number, number][] = []
  for (const [s, e] of list) {
    const last = out[out.length - 1]
    if (last && s <= last[1]) last[1] = Math.max(last[1], e)
    else out.push([s, e])
  }
  return out
}

/** Longest unbroken stretch of work that includes a shift of this day (e.g. ดึก then เช้า = 18 ชม.) */
export function longestStretch(shifts: ShiftMap, date: Date): number {
  const own = intervals(shifts, date, 0, 0)
  if (own.length === 0) return 0
  // Two days either side, so a chain like ดึก → เช้า·บ่าย·ดึก → เช้า is measured whole
  const merged = merge(intervals(shifts, date, -2, 2))
  let best = 0
  for (const [s, e] of merged) {
    if (own.some(([os, oe]) => os >= s && oe <= e)) best = Math.max(best, e - s)
  }
  return best
}

/** Above a เช้า + บ่าย day (17 ชม.), which is routine */
export const LONG_STRETCH_HOURS = 18

const isWorkDay = (shifts: ShiftMap, d: Date) => (shifts[dayKey(d)] ?? []).some((c) => c !== 'off')

/** Work days in a row up to and including `date` */
export function workStreak(shifts: ShiftMap, date: Date): number {
  let n = 0
  while (n < 60 && isWorkDay(shifts, addDays(date, -n))) n++
  return n
}

export function hoursBetween(shifts: ShiftMap, from: Date, days: number): number {
  let h = 0
  for (let i = 0; i < days; i++) {
    for (const c of shifts[dayKey(addDays(from, i))] ?? []) h += shiftHours(SHIFT_BY_CODE[c])
  }
  return h
}

export interface CareNote {
  /** 'bed': about the sleep round a night shift, which has a page of its own with the times */
  icon: 'bed' | 'alert' | 'flame'
  text: string
}

/** `sweet`: the caring voice of "ข้อความจากแฟน" (utils/sweet.ts) */
export function careNotes(shifts: ShiftMap, now: Date, sweet = false): CareNote[] {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const yesterday = addDays(today, -1)
  const hour = (now.getTime() - today.getTime()) / 3_600_000
  const todayCodes = shifts[dayKey(today)] ?? []
  const todayWork = todayCodes.filter((c) => c !== 'off')
  const notes: CareNote[] = []

  // ดึก of yesterday ended at 07.00 this morning
  const afterNight = (shifts[dayKey(yesterday)] ?? []).includes('night') && !todayCodes.includes('morning')
  if (afterNight && hour >= 7 && hour < 15) {
    notes.push({
      icon: 'bed',
      text: sweet
        ? todayWork.length ? SWEET_CARE.afterNightWork : SWEET_CARE.afterNightOff
        : todayWork.length
        ? 'ลงเวรดึกแล้ว ตอนนี้งีบก่อนขึ้นเวรถัดไปนะ ปิดม่าน ปิดเสียงโทรศัพท์ แล้วพักให้ได้มากที่สุด'
        : 'ลงเวรดึกแล้ว ไปนอนได้เลย ปิดม่านให้มืด เลี่ยงกาแฟ ตื่นมาค่อยออกไปโดนแดดนิดนึง',
    })
  }
  // ดึก tonight
  if (todayCodes.includes('night') && hour >= 9 && hour < 22) {
    notes.push({ icon: 'bed', text: sweet ? SWEET_CARE.nightTonight : 'คืนนี้มีเวรดึก หาเวลางีบ และกินมื้อหลักก่อนขึ้นเวร' })
  }

  const stretch = longestStretch(shifts, today)
  if (stretch >= LONG_STRETCH_HOURS) {
    notes.push({ icon: 'flame', text: sweet ? SWEET_CARE.stretch(stretch) : `วันนี้ทำงานติดกันยาว ${stretch} ชั่วโมง พกน้ำ พกขนม หาจังหวะนั่งพักทุกครั้งที่ได้` })
  }

  const streak = workStreak(shifts, isWorkDay(shifts, today) ? today : yesterday)
  if (streak >= 6) {
    notes.push({ icon: 'alert', text: sweet ? SWEET_CARE.streak(streak) : `ทำงานติดกันมา ${streak} วันแล้ว ไม่มีวันพักเลย ดูแลตัวเองด้วยนะครับ` })
  }

  const week = hoursBetween(shifts, today, 7)
  if (week >= 72) {
    notes.push({ icon: 'alert', text: sweet ? SWEET_CARE.week(week) : `7 วันข้างหน้าลงเวรไว้ ${week} ชั่วโมง หนักมาก วางแผนนอนให้พอระหว่างเวร` })
  }
  return notes
}

