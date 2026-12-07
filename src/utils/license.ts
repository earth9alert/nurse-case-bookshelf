import { dayKey } from './shifts'
import { newId } from './id'

/**
 * Nursing licence: its expiry date and the CNEU credits earned in the current licence period.
 * The renewal rule (credits needed per period) is a setting, so a change in the council's rule
 * only needs a new number. No licence number is stored.
 */

export const LICENSE_STORAGE_KEY = 'nurse-bookshelf-license'
export const LICENSE_DOC_KEY = 'license'

export interface CneuEntry {
  id: string
  /** Day of the course or meeting, YYYY-MM-DD */
  date: string
  title: string
  units: number
  /** Who ran it */
  provider: string
}

export interface LicenseDoc {
  /** Licence expiry, YYYY-MM-DD; '' = not entered */
  expiry: string
  /** Credits needed to renew */
  required: number
  /** Licence period in years (credits count inside it) */
  periodYears: number
  /** Start reminding this many months before expiry */
  remindMonths: number
  entries: CneuEntry[]
}

export const DEFAULT_LICENSE: LicenseDoc = { expiry: '', required: 50, periodYears: 5, remindMonths: 6, entries: [] }

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/

/** A real calendar day in YYYY-MM-DD form */
export function isDayKey(v: unknown): v is string {
  if (typeof v !== 'string') return false
  const m = v.match(DATE_RE)
  if (!m) return false
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return d.getFullYear() === Number(m[1]) && d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[3])
}

export function keyDate(key: string): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

const num = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback

/** Credits are kept to 2 decimals (0.5, 1.25 …) */
export const roundUnits = (n: number) => Math.round(n * 100) / 100

export function parseLicense(raw: unknown): LicenseDoc {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_LICENSE, entries: [] }
  const r = raw as Record<string, unknown>
  const seen = new Set<string>()
  const entries: CneuEntry[] = []
  for (const item of Array.isArray(r.entries) ? r.entries : []) {
    if (!item || typeof item !== 'object') continue
    const e = item as Record<string, unknown>
    if (!isDayKey(e.date)) continue
    const id = typeof e.id === 'string' && e.id && !seen.has(e.id) ? e.id : newId('c')
    seen.add(id)
    entries.push({
      id,
      date: e.date,
      title: typeof e.title === 'string' ? e.title.slice(0, 200) : '',
      units: roundUnits(num(e.units, 0, 100, 0)),
      provider: typeof e.provider === 'string' ? e.provider.slice(0, 150) : '',
    })
    if (entries.length >= 1000) break
  }
  return {
    expiry: isDayKey(r.expiry) ? r.expiry : '',
    required: roundUnits(num(r.required, 1, 500, DEFAULT_LICENSE.required)),
    periodYears: Math.round(num(r.periodYears, 1, 10, DEFAULT_LICENSE.periodYears)),
    remindMonths: Math.round(num(r.remindMonths, 0, 24, DEFAULT_LICENSE.remindMonths)),
    entries,
  }
}

export function newEntry(date = dayKey(new Date())): CneuEntry {
  return { id: newId('c'), date, title: '', units: 0, provider: '' }
}

const yearsBefore = (d: Date, years: number) => new Date(d.getFullYear() - years, d.getMonth(), d.getDate())

export interface LicenseSummary {
  /** Credits count for days after `from` up to and including `to` */
  from: string
  to: string
  /** The window is the licence period (expiry known) or the last N years (estimate) */
  hasExpiry: boolean
  earned: number
  remaining: number
  /** Days until expiry; negative once expired; null without an expiry date */
  daysLeft: number | null
  status: 'none' | 'ok' | 'soon' | 'expired'
  /** Credits a year still needed to finish in time (only with a year or more left) */
  perYear: number | null
}

export function summarize(doc: LicenseDoc, today = new Date()): LicenseSummary {
  const now = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  const end = doc.expiry ? keyDate(doc.expiry) : now
  const from = dayKey(yearsBefore(end, doc.periodYears))
  const to = dayKey(end)
  const earned = roundUnits(doc.entries.filter((e) => e.date > from && e.date <= to).reduce((s, e) => s + e.units, 0))
  const remaining = roundUnits(Math.max(0, doc.required - earned))
  const daysLeft = doc.expiry ? Math.round((end.getTime() - now.getTime()) / 86_400_000) : null
  const remindDays = Math.round(doc.remindMonths * 30.44)
  const status = daysLeft === null ? 'none' : daysLeft < 0 ? 'expired' : daysLeft <= remindDays ? 'soon' : 'ok'
  const perYear = daysLeft !== null && daysLeft >= 365 && remaining > 0 ? Math.ceil(remaining / (daysLeft / 365.25)) : null
  return { from, to, hasExpiry: Boolean(doc.expiry), earned, remaining, daysLeft, status, perYear }
}

export const thaiDate = (key: string, month: 'short' | 'long' = 'short') =>
  keyDate(key).toLocaleDateString('th-TH', { day: 'numeric', month, year: month === 'short' ? '2-digit' : 'numeric' })

/** A line for the home screen once the licence is close to expiry (or past it) */
export function licenseAlert(doc: LicenseDoc, today = new Date()): { tone: 'warn' | 'bad'; text: string } | null {
  const s = summarize(doc, today)
  if (s.status === 'expired') return { tone: 'bad', text: `ใบประกอบวิชาชีพหมดอายุแล้วเมื่อ ${thaiDate(doc.expiry)}` }
  if (s.status !== 'soon' || s.daysLeft === null) return null
  const when = s.daysLeft === 0 ? 'หมดอายุวันนี้' : `หมดอายุอีก ${s.daysLeft} วัน`
  const credits = s.remaining > 0 ? `CNEU ยังขาด ${s.remaining} หน่วย` : 'CNEU ครบแล้ว'
  return { tone: s.remaining > 0 || s.daysLeft <= 30 ? 'bad' : 'warn', text: `ใบประกอบวิชาชีพ${when} · ${credits}` }
}

/** Entries newest first, grouped by Buddhist-era year */
export function entriesByYear(entries: CneuEntry[]): { year: number; units: number; entries: CneuEntry[] }[] {
  const sorted = [...entries].sort((a, b) => b.date.localeCompare(a.date))
  const groups: { year: number; units: number; entries: CneuEntry[] }[] = []
  for (const e of sorted) {
    const year = Number(e.date.slice(0, 4)) + 543
    let g = groups[groups.length - 1]
    if (!g || g.year !== year) {
      g = { year, units: 0, entries: [] }
      groups.push(g)
    }
    g.entries.push(e)
    g.units = roundUnits(g.units + e.units)
  }
  return groups
}
