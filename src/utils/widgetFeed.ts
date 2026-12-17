// '.js' because api/calendar.ts also runs this on the server, where Node needs the extension
import { OFF_DAY, SHIFTS, type ShiftCode, type ShiftMap } from './shifts.js'

/**
 * The roster for the home-screen widget (src/widget/shift-widget.js, run by the Scriptable app on
 * iPhone). Same secret link and same data as the calendar link: dates and shift codes, plus the
 * names and colours the app uses, so the widget looks like the roster.
 */

/** Ask api/calendar.ts for this instead of a calendar file */
export const WIDGET_FORMAT = 'widget'

/**
 * Bump when src/widget/shift-widget.js changes: widgets with an older copy then say there is a
 * new one to copy from the app.
 */
export const WIDGET_SCRIPT_VERSION = 1

/** Days before and after today (Thai) the widget gets: its 5 weeks, and a cache for days offline */
const DAYS_BEFORE = 7
const DAYS_AFTER = 62

export interface WidgetShift {
  label: string
  short: string
  time: string
  /** Hours from midnight of the shift's date; ดึก runs 24–31 */
  start: number
  end: number
  color: string
}

export type WidgetFeed =
  | { v: 1; state: 'active'; script: number; shifts: Record<ShiftCode, WidgetShift>; days: ShiftMap }
  | { v: 1; state: 'cancelled'; script: number }

const shiftKey = (key: string, days: number) => {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

/** `today` is YYYY-MM-DD in Thailand */
export function buildWidgetFeed(shifts: ShiftMap, today: string): WidgetFeed {
  const from = shiftKey(today, -DAYS_BEFORE)
  const to = shiftKey(today, DAYS_AFTER)
  const days: ShiftMap = {}
  for (const key of Object.keys(shifts).sort()) {
    if (key >= from && key <= to) days[key] = shifts[key]
  }
  const defs = Object.fromEntries([...SHIFTS, OFF_DAY].map((s) => [
    s.code,
    { label: s.label, short: s.short, time: s.time, start: s.start, end: s.end, color: s.color },
  ])) as Record<ShiftCode, WidgetShift>
  return { v: 1, state: 'active', script: WIDGET_SCRIPT_VERSION, shifts: defs, days }
}

export const cancelledWidgetFeed = (): WidgetFeed => ({ v: 1, state: 'cancelled', script: WIDGET_SCRIPT_VERSION })
