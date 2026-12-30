import { daysBetween, type OwnLook } from '../season/calendar'
import { dayKey } from './shifts'

/**
 * "วันพิเศษของเรา": birthdays, anniversaries and other days of her own, each with a picture on the
 * home page for the day and a letter written ahead. A personal document (user_docs 'our-days').
 * The letter stays sealed in the app until its day; it is not encrypted.
 */

export const OUR_DAYS_STORAGE_KEY = 'nurse-bookshelf-our-days'
export const OUR_DAYS_DOC_KEY = 'our-days'
/** Window event: open the settings (from the menu, and from the picture on the day) */
export const OUR_DAYS_EVENT = 'nurse-our-days'

export const MAX_DAYS = 30
export const MAX_TITLE = 40
export const MAX_NOTE = 1000
/** A letter not opened on its day waits this long: she may have been on shift all day */
const LATE_DAYS = 7

export interface OurDay {
  id: string
  /** Also the picture of the day */
  kind: OwnLook
  title: string
  month: number
  day: number
  /** When it first happened, for "ครบ 3 ปี" */
  year: number | null
  note: string
  /** When the letter was written: one written after this year's day is for the next */
  noteAt: number
  /** The day ('2027-02-14') whose letter has been opened; empty while sealed */
  opened: string
  at: number
}

export interface OurDaysDoc {
  days: OurDay[]
  /** Deleted ones and when, so another device's copy does not bring them back */
  gone: Record<string, number>
}

export const EMPTY_DAYS: OurDaysDoc = { days: [], gone: {} }

export const daysIn = (month: number) => new Date(2000, month, 0).getDate()

const KINDS: OwnLook[] = ['birthday', 'anniversary', 'ourday']
const whole = (v: unknown, lo: number, hi: number) => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi

function parseDay(raw: unknown): OurDay[] {
  if (!raw || typeof raw !== 'object') return []
  const r = raw as Record<string, unknown>
  const title = typeof r.title === 'string' ? r.title.replace(/\s+/g, ' ').trim().slice(0, MAX_TITLE) : ''
  if (typeof r.id !== 'string' || !r.id || !title || !KINDS.includes(r.kind as OwnLook)) return []
  if (!whole(r.month, 1, 12) || !whole(r.day, 1, daysIn(r.month as number))) return []
  const at = whole(r.at, 0, Number.MAX_SAFE_INTEGER) ? r.at as number : 0
  return [{
    id: r.id.slice(0, 60),
    kind: r.kind as OwnLook,
    title,
    month: r.month as number,
    day: r.day as number,
    year: whole(r.year, 1900, 2200) ? r.year as number : null,
    note: typeof r.note === 'string' ? r.note.trim().slice(0, MAX_NOTE) : '',
    noteAt: whole(r.noteAt, 0, Number.MAX_SAFE_INTEGER) ? r.noteAt as number : at,
    opened: typeof r.opened === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.opened) ? r.opened : '',
    at,
  }]
}

export function parseOurDays(raw: unknown): OurDaysDoc {
  if (!raw || typeof raw !== 'object') return EMPTY_DAYS
  const r = raw as Record<string, unknown>
  const days = new Map((Array.isArray(r.days) ? r.days : []).flatMap(parseDay).map((d) => [d.id, d]))
  const gone = r.gone && typeof r.gone === 'object'
    ? Object.fromEntries(Object.entries(r.gone as Record<string, unknown>).filter(([, at]) => whole(at, 0, Number.MAX_SAFE_INTEGER)).slice(-100)) as Record<string, number>
    : {}
  return { days: [...days.values()].slice(0, MAX_DAYS), gone }
}

/** Two devices' copies: each day as changed last, and a letter opened on one is open on both */
export function mergeOurDays(local: OurDaysDoc, remote: OurDaysDoc): OurDaysDoc {
  const gone = { ...remote.gone }
  for (const [id, at] of Object.entries(local.gone)) gone[id] = Math.max(at, gone[id] ?? 0)
  const days = new Map(remote.days.map((d) => [d.id, d]))
  for (const mine of local.days) {
    const theirs = days.get(mine.id)
    if (!theirs) { days.set(mine.id, mine); continue }
    const last = mine.at > theirs.at ? mine : theirs
    const opened = mine.noteAt === theirs.noteAt && mine.opened !== theirs.opened ? [mine.opened, theirs.opened].sort()[1] : last.opened
    days.set(mine.id, opened === last.opened ? last : { ...last, opened })
  }
  return { days: [...days.values()].filter((d) => !(gone[d.id] >= d.at)).slice(0, MAX_DAYS), gone }
}

export type DayDraft = Pick<OurDay, 'kind' | 'title' | 'month' | 'day' | 'year'>

/**
 * Add a day or change one. `note` is the new letter, sealed again; leave it out to keep the one there.
 */
export function putDay(doc: OurDaysDoc, id: string, draft: DayDraft, note?: string, now = Date.now()): OurDaysDoc {
  const old = doc.days.find((d) => d.id === id)
  const letter = note === undefined
    ? { note: old?.note ?? '', noteAt: old?.noteAt ?? now, opened: old?.opened ?? '' }
    : { note: note.trim().slice(0, MAX_NOTE), noteAt: now, opened: '' }
  const next: OurDay = { ...draft, title: draft.title.replace(/\s+/g, ' ').trim().slice(0, MAX_TITLE), id, ...letter, at: Math.max(now, (old?.at ?? 0) + 1) }
  return { ...doc, days: old ? doc.days.map((d) => (d === old ? next : d)) : [...doc.days, next] }
}

export function dropDay(doc: OurDaysDoc, id: string, now = Date.now()): OurDaysDoc {
  const old = doc.days.find((d) => d.id === id)
  return old ? { days: doc.days.filter((d) => d !== old), gone: { ...doc.gone, [id]: Math.max(now, old.at) } } : doc
}

/** The letter of that day has been read. Not a change to the day itself, so `at` stays. */
export const openLetter = (doc: OurDaysDoc, id: string, key: string): OurDaysDoc =>
  ({ ...doc, days: doc.days.map((d) => (d.id === id && d.opened !== key ? { ...d, opened: key } : d)) })

// ── On the day ─────────────────────────────────────────────────────────────

/** Its date in a year; 29 February is kept on the 28th in the years without one */
export const dateIn = (d: Pick<OurDay, 'month' | 'day'>, year: number) =>
  new Date(year, d.month - 1, Math.min(d.day, new Date(year, d.month, 0).getDate()))

/** The next time it comes round, today included */
export function nextOf(d: Pick<OurDay, 'month' | 'day'>, today: Date): Date {
  const date = dateIn(d, today.getFullYear())
  return daysBetween(today, date) >= 0 ? date : dateIn(d, today.getFullYear() + 1)
}

export function yearsOn(d: Pick<OurDay, 'year'>, date: Date): number | null {
  const n = d.year === null ? 0 : date.getFullYear() - d.year
  return n > 0 ? n : null
}

/** "วันเกิดแม่" also when only "แม่" was typed */
export function fullTitle({ kind, title }: Pick<OurDay, 'kind' | 'title'>): string {
  if (kind === 'ourday' || title.startsWith('วัน')) return title
  const word = kind === 'birthday' ? 'เกิด' : 'ครบรอบ'
  return title.startsWith(word) ? `วัน${title}` : `วัน${word}${title}`
}

/** What the home page shows on a day of her own */
export interface Celebration {
  look: OwnLook
  /** In place of the greeting */
  title: string
  line: string
  /** In lights in the picture */
  years: number | null
}

const LINES: Record<OwnLook, string> = {
  birthday: 'ขอให้ปีนี้ใจดี และมีแต่เรื่องน่ายิ้ม',
  anniversary: 'ขอบคุณที่อยู่ข้างกันเสมอ',
  ourday: 'ขอให้เป็นวันที่ดีมาก ๆ',
}

export function celebrationOn(days: OurDay[], date: Date): Celebration | null {
  const [first, second] = days.filter((d) => daysBetween(dateIn(d, date.getFullYear()), date) === 0)
    .sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind))
  if (!first) return null
  // Nobody asked for an age
  const years = first.kind === 'birthday' ? null : yearsOn(first, date)
  return {
    look: first.kind,
    title: `${first.kind === 'ourday' ? '' : 'สุขสันต์'}${fullTitle(first)}`,
    line: second ? `วันนี้เป็น${fullTitle(second)}ด้วย` : `${years ? `ครบ ${years} ปีแล้ว ` : ''}${LINES[first.kind]}`,
    years,
  }
}

export interface Letter { day: OurDay; key: string; date: Date; opened: boolean }

/** Letters to open: today's (read again all day), and those of the past week still sealed */
export function lettersOn(days: OurDay[], today: Date): Letter[] {
  return days.flatMap((day) => {
    if (!day.note) return []
    let date = dateIn(day, today.getFullYear())
    if (daysBetween(today, date) > 0) date = dateIn(day, today.getFullYear() - 1)
    const late = daysBetween(date, today), key = dayKey(date), opened = day.opened === key
    if (late > LATE_DAYS || (late > 0 && opened) || daysBetween(new Date(day.noteAt), date) < 0) return []
    return [{ day, key, date, opened }]
  }).sort((a, b) => b.date.getTime() - a.date.getTime())
}

/** Whether the letter has been read since it was written, so it can be shown again in the settings */
export const isSealed = (d: Pick<OurDay, 'note' | 'opened'>) => !!d.note && !d.opened
