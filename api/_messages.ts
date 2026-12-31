/** The words of a shift reminder, for push-tick.ts */
import { parseTimes, SHIFT_BY_CODE, shiftAt, shiftName, sortCodes, type ShiftCode, type WorkCode } from '../src/utils/shifts.js'
import type { PushMessage } from '../src/utils/pushKey.js'
import type { PushTarget } from './_push.js'

export interface DueRow extends PushTarget {
  kind: 'lead' | 'evening'
  day: string
  codes: ShiftCode[]
  lead_minutes: number
  cases: string[] | null
  /** The shift hours of a friend who works other hours, as saved */
  times?: unknown
}

const leadText = (m: number) => (m % 60 === 0 ? `${m / 60} ชม.` : m > 60 ? `${Math.floor(m / 60)} ชม. ${m % 60} นาที` : `${m} นาที`)

/** The day's work shifts in order, at the hours of that roster */
const workOf = (row: DueRow) =>
  sortCodes(row.codes).filter((c): c is WorkCode => c !== 'off' && Boolean(SHIFT_BY_CODE[c])).map((c) => shiftAt(c, parseTimes(row.times)))

const caseLine = (row: DueRow) => (row.cases?.length ? `เคส: ${row.cases.filter(Boolean).slice(0, 4).join(', ')}` : '')

/** The next shift to start, for a "lead" reminder: the first one of the day's that has not begun */
export function leadMessage(row: DueRow, now: number): PushMessage | null {
  const [y, m, d] = row.day.split('-').map(Number)
  // Midnight in Thailand (UTC+7) of the shift's date
  const midnight = Date.UTC(y, m - 1, d) - 7 * 3_600_000
  const info = workOf(row).find((s) => midnight + s.start * 3_600_000 > now - 60_000)
  if (!info) return null
  return {
    title: `อีก ${leadText(row.lead_minutes)} ขึ้น${shiftName(info.code)} ${info.emoji}`,
    body: [info.time, caseLine(row), 'สู้ ๆ นะครับ'].filter(Boolean).join(' · '),
    tag: `shift-${row.day}-${info.code}`,
    url: '/',
  }
}

export function eveningMessage(row: DueRow): PushMessage | null {
  const work = workOf(row)
  if (!work.length) return null
  const first = work[0]
  return {
    title: `พรุ่งนี้${work.map((s) => shiftName(s.code)).join(' + ')} ${first.emoji}`,
    body: [first.time, caseLine(row) || 'เตรียมของไว้ก่อนนอนนะครับ'].filter(Boolean).join(' · '),
    tag: `evening-${row.day}`,
    url: '/',
  }
}
