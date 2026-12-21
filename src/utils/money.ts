/**
 * Money for the month: what comes in (estimated from the roster, or the real figure from the pay
 * slip) and how much is worth saving. One account's own document (user_docs 'money'): other
 * members never see it. A rule of thumb for saving, not investment advice.
 */
import { computeMonthPay, dayKey, type ExtrasMap, type PaySettings, type ShiftMap } from './shifts'

export const MONEY_STORAGE_KEY = 'nurse-bookshelf-money'
export const MONEY_DOC_KEY = 'money'

export interface MoneyDoc {
  /** Taken off the pay each month, apart from tax: social security, provident fund… */
  deduct: number
  /** Other tax allowances for the year: life insurance, SSF/RMF, parents… (baht) */
  allowances: number
  /** The employer takes the tax off each month's pay */
  withheld: boolean
  /** Day of the month the pay comes in (31 = the last day); 0 = not set, no reminder */
  payday: number
  /** The month whose payday reminder was closed ('2026-12') */
  nudged: string
  /** Real income from the pay slip, by month ('2026-12') */
  actual: Record<string, number>
}

export const DEFAULT_MONEY: MoneyDoc = { deduct: 750, allowances: 0, withheld: true, payday: 0, nudged: '', actual: {} }

const MAX_BAHT = 10_000_000
const money = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.min(MAX_BAHT, Math.round(v * 100) / 100) : null

export function parseMoney(raw: unknown): MoneyDoc {
  if (!raw || typeof raw !== 'object') return DEFAULT_MONEY
  const r = raw as Record<string, unknown>
  const actual: Record<string, number> = {}
  if (r.actual && typeof r.actual === 'object') {
    for (const [k, v] of Object.entries(r.actual as Record<string, unknown>)) {
      const n = money(v)
      if (/^\d{4}-\d{2}$/.test(k) && n !== null) actual[k] = n
    }
  }
  return {
    deduct: money(r.deduct) ?? DEFAULT_MONEY.deduct,
    allowances: money(r.allowances) ?? 0,
    withheld: r.withheld !== false,
    payday: typeof r.payday === 'number' && Number.isInteger(r.payday) && r.payday >= 0 && r.payday <= 31 ? r.payday : 0,
    nudged: typeof r.nudged === 'string' && /^\d{4}-\d{2}$/.test(r.nudged) ? r.nudged : '',
    actual,
  }
}

/** '2026-12' */
export const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`

function monthDays(d: Date): string[] {
  const n = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
  return Array.from({ length: n }, (_, i) => dayKey(new Date(d.getFullYear(), d.getMonth(), i + 1)))
}

export interface IncomeEstimate {
  /** Before anything is taken off */
  gross: number
  base: number
  /** OT hours, OT cases and PR */
  ot: number
  /** Afternoon and night shift allowances */
  allowance: number
  deduct: number
  tax: YearTax
  /** What reaches the bank: tax is taken off only when the employer withholds it */
  net: number
}

/** What the roster says the month pays, less the usual deductions and (if withheld) its share of the year's tax */
export function estimateIncome(month: Date, shifts: ShiftMap, extras: ExtrasMap, pay: PaySettings, doc: MoneyDoc): IncomeEstimate {
  const p = computeMonthPay(monthDays(month), shifts, extras, pay)
  const tax = yearTax(month.getFullYear(), shifts, extras, pay, doc)
  return {
    gross: p.total,
    base: p.base,
    ot: p.otHoursPay + p.otCasePay + p.prPay + p.standbyPay,
    allowance: p.afternoonPay + p.nightPay,
    deduct: doc.deduct,
    tax,
    net: Math.max(0, p.total - doc.deduct - (doc.withheld ? tax.month : 0)),
  }
}

/** Thai personal income tax bands (upper limit of each band, rate) */
const TAX_BANDS: [number, number][] = [
  [150_000, 0], [300_000, 0.05], [500_000, 0.1], [750_000, 0.15],
  [1_000_000, 0.2], [2_000_000, 0.25], [5_000_000, 0.3], [Infinity, 0.35],
]
/** Salary expense deduction: 50%, at most 100,000 a year */
const EXPENSE_RATE = 0.5
const EXPENSE_MAX = 100_000
const PERSONAL_ALLOWANCE = 60_000
/** Social security a year can count up to 5% of a 17,500 wage */
const SOCIAL_SECURITY_MAX = 10_500

export interface TaxEstimate {
  /** The year's pay before anything is taken off */
  yearIncome: number
  /** What the tax is worked out on, after deductions */
  taxable: number
  year: number
  month: number
  /** Top band reached, % */
  rate: number
}

export interface YearTax extends TaxEstimate {
  /** Months worked out from the roster or a pay slip */
  known: number
  /** Of those, months that use the real pay slip */
  slips: number
}

/**
 * The year's tax from the whole year: months with shifts entered come from the roster, or from
 * the pay slip when one was typed in; the other months get the salary plus the average extra pay
 * of the known months.
 */
export function yearTax(year: number, shifts: ShiftMap, extras: ExtrasMap, pay: PaySettings, doc: MoneyDoc): YearTax {
  const months = Array.from({ length: 12 }, (_, m) => {
    const d = new Date(year, m, 1)
    const keys = monthDays(d)
    const p = computeMonthPay(keys, shifts, extras, pay)
    // A month with no shifts entered (before she started using the roster, or still ahead) is estimated
    const planned = keys.some((k) => (shifts[k] ?? []).some((c) => c !== 'off'))
    return { key: monthKey(d), gross: p.total, extra: p.total - p.base, base: p.base, known: planned }
  })
  const known = months.filter((m) => m.known)
  const avgExtra = known.length ? known.reduce((s, m) => s + m.extra, 0) / known.length : 0
  const roster = months.map((m) => (m.known ? m.gross : m.base + avgExtra))
  // A slip shows what reached the bank: add back what was taken off to get the pay before deductions
  const first = estimateTax(roster.reduce((a, b) => a + b, 0), doc.deduct * 12, doc.allowances)
  let slips = 0
  const gross = months.map((m, i) => {
    const got = doc.actual[m.key]
    if (got === undefined) return roster[i]
    slips += 1
    return got + doc.deduct + (doc.withheld ? first.month : 0)
  })
  const t = slips ? estimateTax(gross.reduce((a, b) => a + b, 0), doc.deduct * 12, doc.allowances) : first
  return { ...t, known: new Set([...known.map((m) => m.key), ...months.filter((m) => doc.actual[m.key] !== undefined).map((m) => m.key)]).size, slips }
}

/** The tax on a year's pay, with the usual salary deductions */
export function estimateTax(yearIncome: number, yearDeduct: number, allowances: number): TaxEstimate {
  const expense = Math.min(EXPENSE_MAX, yearIncome * EXPENSE_RATE)
  const social = Math.min(SOCIAL_SECURITY_MAX, yearDeduct)
  const taxable = Math.max(0, yearIncome - expense - PERSONAL_ALLOWANCE - social - allowances)
  let year = 0
  let from = 0
  let rate = 0
  for (const [to, r] of TAX_BANDS) {
    if (taxable <= from) break
    year += (Math.min(taxable, to) - from) * r
    if (r > 0) rate = r * 100
    from = to
  }
  year = Math.round(year)
  return { yearIncome: Math.round(yearIncome), taxable: Math.round(taxable), year, month: Math.round(year / 12), rate }
}

const round100 = (n: number) => Math.round(n / 100) * 100

export interface SaveAdvice {
  /** 10%: at least this */
  min: number
  /** 20%: the usual advice */
  save: number
  /** 30%: for a good month */
  stretch: number
  /** Left to spend after saving `save`, per day of the month */
  perDay: number
  /** Half of this month's extra pay (OT and allowances), when that beats the usual 20% */
  extraHalf: number
}

/** The 10 / 20 / 30% rule of thumb, and what is left to live on each day */
export function saveAdvice(income: number, month: Date, extra: number): SaveAdvice {
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  const save = round100(income * 0.2)
  const extraHalf = round100(extra / 2)
  return {
    min: round100(income * 0.1),
    save,
    stretch: round100(income * 0.3),
    perDay: income > 0 ? Math.floor((income - save) / days / 10) * 10 : 0,
    extraHalf: extraHalf > save ? extraHalf : 0,
  }
}

export const bahtShort = (n: number) => `${Math.round(n).toLocaleString('th-TH')} บาท`

/** The payday in the month `d` falls in */
export function paydayOf(d: Date, payday: number): Date {
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
  return new Date(d.getFullYear(), d.getMonth(), Math.min(payday, last))
}

/** How many days the payday reminder stays up */
const NUDGE_DAYS = 3

/** The month ('2026-12') whose pay just came in, when the reminder should show; null otherwise */
export function paydayNudge(doc: MoneyDoc, now = new Date()): Date | null {
  if (!doc.payday) return null
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  for (const m of [new Date(now.getFullYear(), now.getMonth(), 1), new Date(now.getFullYear(), now.getMonth() - 1, 1)]) {
    const key = monthKey(m)
    const day = paydayOf(m, doc.payday).getTime()
    const within = today >= day && today < day + NUDGE_DAYS * 86_400_000
    if (within && doc.actual[key] === undefined && doc.nudged !== key) return m
  }
  return null
}
