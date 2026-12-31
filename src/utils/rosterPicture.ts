import { holidayOn } from './holidays'
import {
  addDays, dayKey, dutiesOn, SHIFT_BY_CODE, SHIFTS, shiftOn, STANDBYS, teamLabel, toHHMM,
  type DayExtras, type ExtrasMap, type ShiftCode, type ShiftMap, type WorkCode,
} from './shifts'

/**
 * What goes on the picture of a month's roster, to send to family or friends (drawn in
 * rosterCanvas.ts). It leaves the phone, so it never holds money, OT cases, the kind of leave, or
 * anyone's name but the one typed for it; teams and swaps only when asked for.
 */
export interface PictureOptions {
  /** Whose roster it is, as typed; nothing written when empty */
  name: string
  /** Team or PR, and the jobs of an afternoon shift */
  team: boolean
  /** Days with a swapped shift (never with whom) */
  swap: boolean
}

export const NO_OPTIONS: PictureOptions = { name: '', team: false, swap: false }
export const MAX_NAME = 40

export type MarkTone = 'holiday' | 'team' | 'pr' | 'duty' | 'swap' | WorkCode

export interface PictureLine {
  code: WorkCode
  kind: 'work' | 'standby'
  text: string
  /** Straight on from, or into, the shift on the next line: drawn as one block */
  joinsUp: boolean
  joinsDown: boolean
}

export interface PictureDay {
  date: number
  weekend: boolean
  holiday: boolean
  /** เช้า, บ่าย, ดึก from the top, as on the paper roster */
  lines: (PictureLine | null)[]
  off: { text: string; lines: number } | null
  marks: { text: string; tone: MarkTone }[]
}

export interface RosterPicture {
  title: string
  owner: string
  /** null: a day of the month before or after */
  weeks: (PictureDay | null)[][]
  /** Each kind of day in the month: how many, and its hours */
  totals: { code: ShiftCode; label: string; count: string; about: string }[]
  /** What someone outside the ward would not know */
  notes: string[]
  stamp: string
  /** Nothing on the roster this month */
  empty: boolean
}

const LANES = SHIFTS.map((s) => s.code as WorkCode)
const clock = (h: number) => (h === 24 ? '24.00' : toHHMM(h).replace(':', '.'))

function dayOf(date: Date, codes: ShiftCode[], ex: DayExtras | undefined, options: PictureOptions): PictureDay {
  const holiday = holidayOn(dayKey(date))
  const standbyOn = (code: WorkCode) => {
    const kind = STANDBYS.find((k) => k.shift === code)
    return kind && ex?.[kind.id]
  }
  const lines = LANES.map((code, i): PictureLine | null => {
    const sb = standbyOn(code)
    if (codes.includes(code)) {
      return {
        code,
        kind: 'work',
        // Ended off its usual time: until when
        text: `${SHIFT_BY_CODE[code].label}${ex?.ends?.[code] ? ` ถึง ${clock(shiftOn(code, ex).end)}` : ''}`,
        joinsUp: codes.includes(LANES[i - 1]),
        joinsDown: codes.includes(LANES[i + 1]),
      }
    }
    return sb ? { code, kind: 'standby', text: `สแตนบาย ${sb.order}`, joinsUp: false, joinsDown: false } : null
  })
  // OFF fills the day, down to the first line with standby on it
  const firstStandby = LANES.findIndex(standbyOn)
  return {
    date: date.getDate(),
    weekend: date.getDay() === 0 || date.getDay() === 6,
    holiday: Boolean(holiday),
    lines,
    off: codes.includes('off') ? { text: ex?.leave ? 'ลา' : 'OFF', lines: firstStandby < 1 ? LANES.length : firstStandby } : null,
    marks: [
      ...(holiday ? [{ text: holiday.short, tone: 'holiday' as const }] : []),
      // On standby for the same hours as a shift: the line is taken
      ...LANES.flatMap((code) => {
        const sb = codes.includes(code) && standbyOn(code)
        return sb ? [{ text: `สแตนบาย ${sb.order}`, tone: code }] : []
      }),
      ...(options.team && ex?.team ? [{ text: teamLabel(ex.team), tone: ex.team === 'pr' ? 'pr' as const : 'team' as const }] : []),
      ...(options.team ? dutiesOn(codes, ex).map((d) => ({ text: d.short, tone: 'duty' as const })) : []),
      ...(options.swap && ex?.swap ? [{ text: 'แลกเวร', tone: 'swap' as const }] : []),
    ],
  }
}

export function rosterPicture(month: Date, shifts: ShiftMap, extras: ExtrasMap, options: PictureOptions, now = new Date()): RosterPicture {
  const first = new Date(month.getFullYear(), month.getMonth(), 1)
  const days = Array.from({ length: new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate() }, (_, i) => addDays(first, i))
  const codesOn = (d: Date) => shifts[dayKey(d)] ?? []
  const extrasOn = (d: Date) => extras[dayKey(d)]

  const cells: (PictureDay | null)[] = [
    ...Array.from({ length: first.getDay() }, () => null),
    ...days.map((d) => dayOf(d, codesOn(d), extrasOn(d), options)),
  ]
  while (cells.length % 7) cells.push(null)

  const count = (code: ShiftCode) => days.filter((d) => codesOn(d).includes(code)).length
  const leave = days.filter((d) => codesOn(d).includes('off') && extrasOn(d)?.leave).length
  const off = count('off')
  const standbys = STANDBYS.map(({ id, label, unit }) => ({ label, unit, n: days.filter((d) => extrasOn(d)?.[id]).length })).filter((s) => s.n)

  const night = days.find((d) => codesOn(d).includes('night'))
  const { start, end } = SHIFT_BY_CODE.night
  const dayAt = (d: Date, hour: number) => addDays(d, hour > 24 ? 1 : 0).getDate()

  return {
    title: `${first.toLocaleDateString('th-TH', { month: 'long' })} ${first.getFullYear() + 543}`,
    owner: options.name.trim() ? `ตารางเวรของ ${options.name.trim()}` : 'ตารางเวร',
    weeks: Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7)),
    totals: [
      ...LANES.map((code) => ({ code, label: SHIFT_BY_CODE[code].label, n: count(code) })).filter((t) => t.n)
        .map(({ code, label, n }) => ({ code, label, count: `${n} เวร`, about: SHIFT_BY_CODE[code].time })),
      ...(off ? [{ code: 'off' as const, label: 'OFF', count: `${off} วัน`, about: leave ? `รวมวันลา ${leave} วัน` : 'วันหยุด' }] : []),
    ],
    notes: [
      // A night belongs to the day before the morning it ends on
      ...(night && end > 24
        ? [`ดึกวันที่ ${night.getDate()} คือ ${clock(start)} น. ของวันที่ ${dayAt(night, start)} ถึง ${clock(end)} น. ของวันที่ ${dayAt(night, end)}`]
        : []),
      ...(standbys.length ? [`${standbys.map((s) => `${s.label} ${s.n} ${s.unit}`).join(' · ')} · ตัวเลขคือลำดับที่โดนเรียก`] : []),
    ],
    stamp: `ข้อมูลวันที่ ${now.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' })}`,
    empty: !days.some((d) => codesOn(d).length || STANDBYS.some(({ id }) => extrasOn(d)?.[id])),
  }
}

/** "ตารางเวร-มกราคม-2570.png" */
export const pictureFileName = (p: RosterPicture) => `ตารางเวร-${p.title.replace(' ', '-')}.png`

/** The picture in words, for a screen reader */
export const pictureAlt = (p: RosterPicture) => `รูป${p.owner} ${p.title}: ${p.totals.map((t) => `${t.label} ${t.count}`).join(' ')}`

// ── What was chosen last, on this device ───────────────────────────────────

export const PICTURE_STORAGE_KEY = 'nurse-bookshelf-roster-picture'

export function loadPictureOptions(): PictureOptions {
  try {
    const raw = JSON.parse(localStorage.getItem(PICTURE_STORAGE_KEY) ?? 'null') as Partial<PictureOptions> | null
    if (!raw || typeof raw !== 'object') return NO_OPTIONS
    return {
      name: typeof raw.name === 'string' ? raw.name.slice(0, MAX_NAME) : '',
      team: raw.team === true,
      swap: raw.swap === true,
    }
  } catch {
    return NO_OPTIONS
  }
}

export function savePictureOptions(options: PictureOptions): void {
  try {
    localStorage.setItem(PICTURE_STORAGE_KEY, JSON.stringify(options))
  } catch { /* storage blocked: for this visit only */ }
}
