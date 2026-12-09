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
  /** Real income from the pay slip, by month ('2026-12') */
  actual: Record<string, number>
}

export const DEFAULT_MONEY: MoneyDoc = { deduct: 750, allowances: 0, withheld: true, actual: {} }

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
  tax: TaxEstimate
  /** What reaches the bank: tax is taken off only when the employer withholds it */
  net: number
}

/** What the roster says the month pays, less the usual deductions */
export function estimateIncome(month: Date, shifts: ShiftMap, extras: ExtrasMap, pay: PaySettings, doc: MoneyDoc): IncomeEstimate {
  const p = computeMonthPay(monthDays(month), shifts, extras, pay)
  const tax = estimateTax(p.total, doc.deduct, doc.allowances)
  return {
    gross: p.total,
    base: p.base,
    ot: p.otHoursPay + p.otCasePay + p.prPay,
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
  /** This month's pay × 12 */
  yearIncome: number
  /** What the tax is worked out on, after deductions */
  taxable: number
  year: number
  month: number
  /** Top band reached, % */
  rate: number
}

/** Roughly what the year's tax comes to if every month paid like this one */
export function estimateTax(monthGross: number, monthDeduct: number, allowances: number): TaxEstimate {
  const yearIncome = monthGross * 12
  const expense = Math.min(EXPENSE_MAX, yearIncome * EXPENSE_RATE)
  const social = Math.min(SOCIAL_SECURITY_MAX, monthDeduct * 12)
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
  return { yearIncome, taxable: Math.round(taxable), year, month: Math.round(year / 12), rate }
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
