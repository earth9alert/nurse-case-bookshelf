/**
 * Her own record of the colonoscopies she assisted, for counting cases (workload, CNEU) and a
 * rough view of the team's quality numbers. Counts and times only, nothing about the patient.
 * Synced as her own document (only her account can read it); the case in progress stays on the
 * device.
 */
import {
  WITHDRAWAL_GOAL_MS, bbpsResult, clock, insertionMs, pausedMsOf, withdrawalMs,
  type Bbps, type BbpsScore, type Jar, type PolypMethod, POLYP_METHODS, type ScopeTimes,
} from './scope'

/** The case in progress */
export const SCOPE_STORAGE_KEY = 'nurse-bookshelf-scope'
/** Finished cases: on this device, and her personal cloud document */
export const SCOPE_LOG_KEY = 'nurse-bookshelf-scope-log'
export const SCOPE_LOG_DOC_KEY = 'scope-log'
/** Plenty for years of lists; the oldest go first */
const MAX_ENTRIES = 3000
/** Remembered deletions, so another device's copy does not bring them back */
const MAX_DELETED = 3000

export interface ScopeLogEntry {
  id: string
  /** When the case started (scope in), or when it was saved if the timer was not used */
  at: number
  insertionMs: number | null
  withdrawalMs: number | null
  pausedMs: number
  /** The cecum was marked as reached */
  cecum: boolean
  bbps: Bbps
  /** Jars of polyps and of biopsies */
  polypJars: number
  biopsyJars: number
  /** How the polyps came off (one per polyp jar that says) */
  methods: PolypMethod[]
}

export function entryFrom(id: string, times: ScopeTimes, bbps: Bbps, jars: Jar[], now: number): ScopeLogEntry {
  // A case saved with the clock still running ends now
  const end: ScopeTimes = times.inAt != null && times.outAt == null ? { ...times, outAt: now } : times
  return {
    id,
    at: end.inAt ?? end.cecumAt ?? now,
    insertionMs: end.cecumAt != null ? insertionMs(end, now) : null,
    withdrawalMs: withdrawalMs(end, now),
    pausedMs: pausedMsOf(end, now),
    cecum: end.cecumAt != null,
    bbps: [...bbps] as Bbps,
    polypJars: jars.filter((j) => j.kind === 'polyp').length,
    biopsyJars: jars.filter((j) => j.kind === 'biopsy').length,
    methods: jars.filter((j) => j.kind === 'polyp' && j.method).map((j) => j.method as PolypMethod),
  }
}

/* ── Storage ── */

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null)
const score = (v: unknown): BbpsScore | null => (v === 0 || v === 1 || v === 2 || v === 3 ? v : null)
const count = (v: unknown) => Math.min(99, Math.floor(num(v) ?? 0))

function parseEntry(e: unknown): ScopeLogEntry | null {
  if (!e || typeof e !== 'object') return null
  const r = e as Record<string, unknown>
  const at = num(r.at)
  if (typeof r.id !== 'string' || !r.id || at == null) return null
  const b = Array.isArray(r.bbps) ? r.bbps : []
  return {
    id: r.id.slice(0, 40),
    at,
    insertionMs: num(r.insertionMs),
    withdrawalMs: num(r.withdrawalMs),
    pausedMs: num(r.pausedMs) ?? 0,
    cecum: r.cecum === true,
    bbps: [score(b[0]), score(b[1]), score(b[2])],
    polypJars: count(r.polypJars),
    biopsyJars: count(r.biopsyJars),
    methods: (Array.isArray(r.methods) ? r.methods : [])
      .filter((m): m is PolypMethod => (POLYP_METHODS as readonly unknown[]).includes(m))
      .slice(0, 99),
  }
}

/** The finished cases, oldest first, and the ids deleted (kept so a deletion syncs too) */
export interface ScopeLogDoc {
  entries: ScopeLogEntry[]
  deleted: string[]
}

function tidy(entries: ScopeLogEntry[], deleted: string[]): ScopeLogDoc {
  const gone = new Set(deleted)
  const byId = new Map<string, ScopeLogEntry>()
  for (const e of entries) if (!gone.has(e.id)) byId.set(e.id, e)
  return {
    entries: [...byId.values()].sort((a, b) => a.at - b.at || a.id.localeCompare(b.id)).slice(-MAX_ENTRIES),
    deleted: [...gone].slice(-MAX_DELETED),
  }
}

/** From storage or the cloud (the first version on the device kept a bare list) */
export function parseScopeLog(raw: unknown): ScopeLogDoc {
  const r = (raw && typeof raw === 'object' ? raw : {}) as { entries?: unknown; deleted?: unknown }
  const list = Array.isArray(raw) ? raw : Array.isArray(r.entries) ? r.entries : []
  const deleted = Array.isArray(r.deleted) ? r.deleted.filter((x): x is string => typeof x === 'string') : []
  return tidy(list.map(parseEntry).filter((e): e is ScopeLogEntry => e !== null), deleted)
}

/** Both devices' cases, without the ones either deleted */
export function mergeScopeLog(local: ScopeLogDoc, remote: ScopeLogDoc): ScopeLogDoc {
  return tidy([...remote.entries, ...local.entries], [...remote.deleted, ...local.deleted])
}

export const addEntry = (doc: ScopeLogDoc, e: ScopeLogEntry): ScopeLogDoc => tidy([...doc.entries, e], doc.deleted)

export const removeEntry = (doc: ScopeLogDoc, id: string): ScopeLogDoc => tidy(doc.entries, [...doc.deleted, id])

/* ── Periods ── */

export type StatsPeriod = 'month' | 'last-month' | 'year' | 'all'

export const STATS_PERIODS: { id: StatsPeriod; label: string }[] = [
  { id: 'month', label: 'เดือนนี้' },
  { id: 'last-month', label: 'เดือนก่อน' },
  { id: 'year', label: 'ปีนี้' },
  { id: 'all', label: 'ทั้งหมด' },
]

const TH_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']

/** [from, to) in ms, and a name for the copied text */
export function periodRange(p: StatsPeriod, now: number): { from: number; to: number; name: string } {
  const d = new Date(now)
  const y = d.getFullYear()
  const m = d.getMonth()
  if (p === 'month') return { from: new Date(y, m, 1).getTime(), to: new Date(y, m + 1, 1).getTime(), name: `${TH_MONTHS[m]} ${y + 543}` }
  if (p === 'last-month') {
    const s = new Date(y, m - 1, 1)
    return { from: s.getTime(), to: new Date(y, m, 1).getTime(), name: `${TH_MONTHS[s.getMonth()]} ${s.getFullYear() + 543}` }
  }
  if (p === 'year') return { from: new Date(y, 0, 1).getTime(), to: new Date(y + 1, 0, 1).getTime(), name: `ปี ${y + 543}` }
  return { from: 0, to: Infinity, name: 'ทั้งหมด' }
}

/** Cases per month of this year, for the small chart */
export function monthCounts(log: ScopeLogEntry[], now: number): { label: string; n: number; current: boolean }[] {
  const d = new Date(now)
  const y = d.getFullYear()
  return TH_MONTHS.map((label, m) => ({
    label,
    current: m === d.getMonth(),
    n: log.filter((e) => {
      const t = new Date(e.at)
      return t.getFullYear() === y && t.getMonth() === m
    }).length,
  }))
}

/* ── Numbers ── */

export interface Ratio {
  n: number
  of: number
}

export interface ScopeStats {
  cases: number
  polypJars: number
  biopsyJars: number
  methods: { method: PolypMethod; n: number }[]
  /** Cases where the cecum was reached, of all cases */
  cecum: Ratio
  /** Withdrawals of 6 minutes or more, of the cases with a withdrawal time */
  withdrawalGoal: Ratio
  /** Middle withdrawal time */
  medianWithdrawalMs: number | null
  /** Middle time to reach the cecum */
  medianInsertionMs: number | null
  /** Adequate bowel preparation, of the cases fully scored */
  bbpsAdequate: Ratio
  /** Cases with at least one polyp jar */
  withPolyp: Ratio
}

function median(xs: number[]): number | null {
  if (!xs.length) return null
  const s = [...xs].sort((a, b) => a - b)
  const mid = Math.floor(s.length / 2)
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}

export function statsOf(entries: ScopeLogEntry[]): ScopeStats {
  const wd = entries.map((e) => e.withdrawalMs).filter((x): x is number => x != null)
  const ins = entries.map((e) => e.insertionMs).filter((x): x is number => x != null)
  const scored = entries.map((e) => bbpsResult(e.bbps)).filter((r) => r?.done)
  const methodCount = new Map<PolypMethod, number>()
  for (const e of entries) for (const m of e.methods) methodCount.set(m, (methodCount.get(m) ?? 0) + 1)
  return {
    cases: entries.length,
    polypJars: entries.reduce((t, e) => t + e.polypJars, 0),
    biopsyJars: entries.reduce((t, e) => t + e.biopsyJars, 0),
    methods: POLYP_METHODS.filter((m) => methodCount.has(m)).map((m) => ({ method: m, n: methodCount.get(m)! })),
    cecum: { n: entries.filter((e) => e.cecum).length, of: entries.length },
    withdrawalGoal: { n: wd.filter((x) => x >= WITHDRAWAL_GOAL_MS).length, of: wd.length },
    medianWithdrawalMs: median(wd),
    medianInsertionMs: median(ins),
    bbpsAdequate: { n: scored.filter((r) => r!.adequate).length, of: scored.length },
    withPolyp: { n: entries.filter((e) => e.polypJars > 0).length, of: entries.length },
  }
}

export const percent = (r: Ratio): number | null => (r.of ? Math.round((r.n / r.of) * 100) : null)

export function statsText(s: ScopeStats, periodName: string): string {
  const pct = (r: Ratio) => (r.of ? `${r.n}/${r.of} (${percent(r)}%)` : '–')
  const lines = [
    `ช่วยส่องลำไส้ใหญ่ ${periodName}: ${s.cases} เคส`,
    `ขวดติ่งเนื้อ ${s.polypJars} · ขวดชิ้นเนื้อ ${s.biopsyJars}`,
  ]
  if (s.methods.length) lines.push(`วิธีตัดติ่งเนื้อ: ${s.methods.map((m) => `${m.method} ${m.n}`).join(' · ')}`)
  lines.push(`ถึง cecum: ${pct(s.cecum)}`)
  if (s.withdrawalGoal.of) {
    lines.push(`ถอนกล้อง ≥ 6 นาที: ${pct(s.withdrawalGoal)}${s.medianWithdrawalMs != null ? ` · ค่ากลาง ${clock(s.medianWithdrawalMs)} นาที` : ''}`)
  }
  if (s.bbpsAdequate.of) lines.push(`Boston สะอาดพอ: ${pct(s.bbpsAdequate)}`)
  lines.push(`เคสที่พบติ่งเนื้อ: ${pct(s.withPolyp)}`)
  return lines.join('\n')
}
