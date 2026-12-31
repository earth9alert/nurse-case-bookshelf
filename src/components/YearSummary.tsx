import { useMemo, useState } from 'react'
import { Icon } from './Icon'
import { addDays, baht, computeMonthPay, dayKey, hoursText, isBlankPay, type ExtrasMap, type PaySettings, type ShiftMap } from '../utils/shifts'
import type { CaseOption } from './DayCasesPicker'

function monthKeys(year: number, month: number): string[] {
  const out: string[] = []
  const end = new Date(year, month + 1, 1)
  for (let d = new Date(year, month, 1); d < end; d = addDays(d, 1)) out.push(dayKey(d))
  return out
}

const NO_CASES: CaseOption[] = []

/** A year at a glance: hours and pay per month, and which cases were scrubbed in most (none for a roster on its own) */
export function YearSummary({ shifts, extras, pay, caseOptions = NO_CASES, onOpenCase }: {
  shifts: ShiftMap
  extras: ExtrasMap
  pay: PaySettings
  caseOptions?: CaseOption[]
  onOpenCase?: (id: string) => void
}) {
  const now = new Date()
  const currentYear = now.getFullYear()
  const thisMonth = new Date(currentYear, now.getMonth(), 1).getTime()
  const [year, setYear] = useState(currentYear)

  const months = useMemo(() => Array.from({ length: 12 }, (_, m) => {
    const keys = monthKeys(year, m)
    const hasData = keys.some((k) => shifts[k]?.length)
    const isFuture = new Date(year, m, 1).getTime() > thisMonth
    return { m, keys, hasData, isFuture, pay: computeMonthPay(keys, shifts, extras, pay) }
  }), [year, shifts, extras, pay, thisMonth])

  const filled = months.filter((x) => x.hasData)
  const totals = filled.reduce(
    (t, x) => ({
      hours: t.hours + x.pay.hours,
      otHours: t.otHours + x.pay.otHours,
      money: t.money + x.pay.total,
      afternoon: t.afternoon + x.pay.counts.afternoon,
      night: t.night + x.pay.counts.night,
      otCases: t.otCases + x.pay.otCases,
      off: t.off + x.pay.counts.off,
    }),
    { hours: 0, otHours: 0, money: 0, afternoon: 0, night: 0, otCases: 0, off: 0 },
  )
  /** No rates put in: the bars show the hours instead */
  const noPay = isBlankPay(pay)
  const size = (p: { total: number; hours: number }) => (noPay ? p.hours : p.total)
  const biggest = Math.max(1, ...filled.map((x) => size(x.pay)))

  const caseCounts = useMemo(() => {
    const byId = new Map(caseOptions.map((c) => [c.id, c]))
    const counts = new Map<string, number>()
    const today = dayKey(new Date())
    for (const [k, ex] of Object.entries(extras)) {
      if (!k.startsWith(`${year}-`) || k > today) continue
      for (const id of ex.cases ?? []) counts.set(id, (counts.get(id) ?? 0) + 1)
    }
    return [...counts].map(([id, n]) => ({ c: byId.get(id), id, n })).filter((x) => x.c).sort((a, b) => b.n - a.n)
  }, [extras, year, caseOptions])
  const neverDone = caseOptions.length - caseCounts.length

  const yearsWithData = useMemo(() => {
    const ys = new Set(Object.keys(shifts).map((k) => Number(k.slice(0, 4))))
    ys.add(currentYear)
    return [...ys].sort()
  }, [shifts, currentYear])

  return (
    <main className="app-main shifts" id="main">
      <div className="shifts__card">
        <div className="shifts__month">
          <button type="button" className="shifts__nav" onClick={() => setYear((y) => y - 1)} aria-label="ปีก่อน" disabled={year <= yearsWithData[0]}>
            <Icon name="arrowLeft" size={20} />
          </button>
          <h2 aria-live="polite">ปี {year + 543}</h2>
          <button type="button" className="shifts__nav" onClick={() => setYear((y) => y + 1)} aria-label="ปีถัดไป" disabled={year >= Math.max(...yearsWithData)}>
            <Icon name="arrowRight" size={20} />
          </button>
        </div>

        {filled.length === 0 ? (
          <p className="shifts__section-hint">ปีนี้ยังไม่มีเวรในตาราง</p>
        ) : (
          <>
            <dl className="year-totals">
              {!noPay && <div><dt>รายได้รวม (ประมาณ)</dt><dd>{baht(totals.money)}</dd></div>}
              <div><dt>ชั่วโมงรวม</dt><dd>{hoursText(totals.hours)} ชม.</dd></div>
              <div><dt>OT ชั่วโมง</dt><dd>{hoursText(totals.otHours)} ชม.</dd></div>
              <div><dt>เวรบ่าย · ดึก</dt><dd>{totals.afternoon} · {totals.night}</dd></div>
              <div><dt>OT case</dt><dd>{totals.otCases} เคส</dd></div>
              <div><dt>วัน OFF</dt><dd>{totals.off} วัน</dd></div>
            </dl>
            <p className="shifts__section-hint">
              {noPay
                ? `เฉลี่ย ${hoursText(totals.hours / filled.length)} ชม. ต่อเดือน จาก ${filled.length} เดือนที่มีเวร`
                : `เฉลี่ย ${baht(Math.round(totals.money / filled.length))} ต่อเดือน จาก ${filled.length} เดือนที่มีเวร · ยังไม่หักภาษี/ประกันสังคม`}
            </p>
          </>
        )}
      </div>

      {filled.length > 0 && (
        <section className="shifts__panel" aria-label="รายเดือน">
          <h2>รายเดือน</h2>
          <ol className="year-bars">
            {months.map((x) => (
              <li key={x.m} className={x.hasData ? '' : 'is-empty'}>
                <span className="year-bars__month">
                  {new Date(year, x.m, 1).toLocaleDateString('th-TH', { month: 'short' })}
                </span>
                <span className="year-bars__track">
                  {x.hasData && (
                    <span
                      className={`year-bars__fill${x.isFuture ? ' is-plan' : ''}`}
                      style={{ width: `${Math.max(4, (size(x.pay) / biggest) * 100)}%` }}
                    />
                  )}
                </span>
                <span className="year-bars__value">
                  {x.hasData ? (
                    <>
                      {!noPay && <strong>{baht(x.pay.total)}</strong>}
                      <small>{hoursText(x.pay.hours)} ชม.{x.pay.otHours ? ` · OT ${hoursText(x.pay.otHours)}` : ''}</small>
                    </>
                  ) : '–'}
                </span>
              </li>
            ))}
          </ol>
          <p className="shifts__section-hint">แถบจางคือเดือนที่ยังมาไม่ถึง (ตามเวรที่ลงไว้)</p>
        </section>
      )}

      {onOpenCase && <section className="shifts__panel" aria-label="เคสที่เข้า">
        <h2>เคสที่เข้าในปีนี้</h2>
        {caseCounts.length === 0 ? (
          <p className="shifts__section-hint">ยังไม่ได้จดเคส — แตะวันที่ในตารางเวร แล้วเพิ่ม "เคสที่เข้าวันนี้"</p>
        ) : (
          <>
            <ol className="case-tally">
              {caseCounts.slice(0, 15).map(({ c, id, n }) => (
                <li key={id}>
                  <button type="button" onClick={() => onOpenCase(id)}>
                    <span className="day-cases__dot" style={{ background: c!.color }} aria-hidden="true" />
                    <span className="case-tally__title">{c!.title}</span>
                    <strong>{n} ครั้ง</strong>
                  </button>
                </li>
              ))}
            </ol>
            {neverDone > 0 && (
              <p className="shifts__section-hint">อีก {neverDone} เคสในห้องสมุดยังไม่ได้เข้าเลยในปีนี้</p>
            )}
          </>
        )}
      </section>}
    </main>
  )
}
