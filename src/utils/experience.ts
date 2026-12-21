import { newId } from './id'
import { isDayKey } from './license'

/**
 * The experience log: which operations she has been part of, and in which role,
 * for competency reviews and promotion. Procedure and role only: no patient name or HN.
 */

export const EXPERIENCE_STORAGE_KEY = 'nurse-bookshelf-experience'
export const EXPERIENCE_DOC_KEY = 'experience'

export type ExperienceRole = 'scrub' | 'circulate' | 'scope' | 'other'

export const ROLES: { id: ExperienceRole; label: string; short: string }[] = [
  { id: 'scrub', label: 'Scrub', short: 'Scrub' },
  { id: 'circulate', label: 'Circulate', short: 'Circ' },
  { id: 'scope', label: 'ช่วยส่องกล้อง', short: 'Scope' },
  { id: 'other', label: 'อื่น ๆ', short: 'อื่น ๆ' },
]

export interface ExperienceEntry {
  id: string
  /** YYYY-MM-DD */
  date: string
  /** The operation, as she names it */
  procedure: string
  /** The case in the bookshelf it came from, if any */
  caseId: string
  role: ExperienceRole
  /** Anything to remember: what went well, what was new. No patient details */
  note: string
}

export interface ExperienceDoc {
  entries: ExperienceEntry[]
  /** Roster cases she chose not to log, as "YYYY-MM-DD|caseId" */
  skipped: string[]
}

export const MAX_ENTRIES = 5000

/** Key of one roster case on one day, for the list of skipped suggestions */
export const rosterKey = (date: string, caseId: string) => `${date}|${caseId}`

const ROLE_IDS = new Set<string>(ROLES.map((r) => r.id))
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')

export function parseExperience(raw: unknown): ExperienceDoc {
  const list = raw && typeof raw === 'object' && Array.isArray((raw as { entries?: unknown }).entries)
    ? (raw as { entries: unknown[] }).entries
    : []
  const seen = new Set<string>()
  const entries: ExperienceEntry[] = []
  for (const item of list) {
    if (!item || typeof item !== 'object') continue
    const r = item as Record<string, unknown>
    if (typeof r.id !== 'string' || !r.id || seen.has(r.id) || !isDayKey(r.date)) continue
    const procedure = str(r.procedure, 150).trim()
    if (!procedure) continue
    seen.add(r.id)
    entries.push({
      id: r.id,
      date: r.date,
      procedure,
      caseId: str(r.caseId, 100),
      role: typeof r.role === 'string' && ROLE_IDS.has(r.role) ? (r.role as ExperienceRole) : 'scrub',
      note: str(r.note, 500),
    })
  }
  const rawSkipped = raw && typeof raw === 'object' ? (raw as { skipped?: unknown }).skipped : undefined
  const skipped = Array.isArray(rawSkipped)
    ? rawSkipped.filter((k): k is string => typeof k === 'string' && k.length <= 120).slice(-2000)
    : []
  return { entries: entries.slice(0, MAX_ENTRIES), skipped }
}

export function newEntry(p: Omit<ExperienceEntry, 'id'>): ExperienceEntry {
  return { id: newId('exp'), ...p }
}

/** Newest first; same day keeps the order they were added */
export const byDateDesc = (a: ExperienceEntry, b: ExperienceEntry) => b.date.localeCompare(a.date)

/** Same operation however it was typed ("Lap chole" = "lap  Chole") */
export const procedureKey = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim()

export interface ProcedureTally {
  name: string
  total: number
  byRole: Record<ExperienceRole, number>
  last: string
}

/** How many of each operation, most first */
export function tallyProcedures(entries: ExperienceEntry[]): ProcedureTally[] {
  const map = new Map<string, ProcedureTally>()
  for (const e of entries) {
    const key = procedureKey(e.procedure)
    let t = map.get(key)
    if (!t) {
      t = { name: e.procedure, total: 0, byRole: { scrub: 0, circulate: 0, scope: 0, other: 0 }, last: e.date }
      map.set(key, t)
    }
    t.total++
    t.byRole[e.role]++
    if (e.date > t.last) {
      t.last = e.date
      t.name = e.procedure
    }
  }
  return [...map.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, 'th'))
}

export function countRoles(entries: ExperienceEntry[]): Record<ExperienceRole, number> {
  const out: Record<ExperienceRole, number> = { scrub: 0, circulate: 0, scope: 0, other: 0 }
  for (const e of entries) out[e.role]++
  return out
}

/** Plain text of the tally, to paste into an evaluation form */
export function summaryText(label: string, entries: ExperienceEntry[]): string {
  const roles = countRoles(entries)
  const lines = [
    `สรุปประสบการณ์ผ่าตัด ${label}`,
    `รวม ${entries.length} เคส · ${ROLES.filter((r) => roles[r.id]).map((r) => `${r.label} ${roles[r.id]}`).join(' · ')}`,
    '',
    ...tallyProcedures(entries).map((t, i) =>
      `${i + 1}. ${t.name} — ${t.total} ครั้ง (${ROLES.filter((r) => t.byRole[r.id]).map((r) => `${r.short} ${t.byRole[r.id]}`).join(', ')})`),
  ]
  return lines.join('\n')
}
