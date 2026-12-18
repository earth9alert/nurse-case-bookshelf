import { addDays, dayKey, sortCodes, type ShiftCode, type ShiftMap } from './shifts'

/** The Claude widget on Android (claude-widget-roster/) takes at most this many characters from the share sheet */
export const WIDGET_TEXT_MAX = 500

const LETTER: Record<ShiftCode, string> = { morning: 'ช', afternoon: 'บ', night: 'ด', off: 'OFF' }
/** A run of days longer than this is split, so the widget can't land on the same date a month early */
const LONGEST_RUN = 27

const dm = (d: Date) => `${d.getDate()}/${d.getMonth() + 1}`
const codeOf = (shifts: ShiftMap, d: Date) => sortCodes(shifts[dayKey(d)] ?? []).map((c) => LETTER[c]).join('')

function textFor(shifts: ShiftMap, from: Date, days: number): string {
  const parts: string[] = []
  for (let i = 0; i < days;) {
    const code = codeOf(shifts, addDays(from, i))
    if (!code) { i++; continue }
    let j = i
    while (j + 1 < days && j - i + 1 < LONGEST_RUN && codeOf(shifts, addDays(from, j + 1)) === code) j++
    parts.push(j > i ? `${dm(addDays(from, i))}-${addDays(from, j).getDate()} ${code}` : `${dm(addDays(from, i))} ${code}`)
    i = j + 1
  }
  return `ตารางเวร ${dm(from)}-${dm(addDays(from, days - 1))}: ${parts.join(' ')}`.trim()
}

/**
 * The roster from `from` on, as the widget reads it: "ตารางเวร 18/12-31/1: 19/12 ช 20/12 บด 21/12-23 ด 24/12 OFF".
 * The widget first clears every day of the range, so a shift taken off the roster goes from the widget too.
 * Days in a row with the same shifts are one run. The range is as long as fits, up to `most` days.
 */
export function widgetRosterText(shifts: ShiftMap, from: Date, most = 62): { text: string; days: number } {
  for (let days = most; days > 1; days--) {
    const text = textFor(shifts, from, days)
    if (text.length <= WIDGET_TEXT_MAX) return { text, days }
  }
  return { text: textFor(shifts, from, 1), days: 1 }
}
