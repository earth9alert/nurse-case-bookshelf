import { useEffect, useMemo, useRef, useState } from 'react'
import { Icon } from './Icon'
import {
  addDays, baht, computeMonthPay, dayKey, formatMinutes, hoursText, isBlankPay, LEAVE_BY_ID, LEAVE_TYPES, leaveDays, otMinutes,
  SHIFT_BY_CODE, shiftHours, shiftOn, swapLabel, teamLabel,
  type ExtrasMap, type Profile, type ShiftMap, type ShiftSettings,
  STANDBYS, standbyNotes,
} from '../utils/shifts'

const monthLabel = (d: Date) => d.toLocaleDateString('th-TH', { month: 'long', year: 'numeric' })

/** Width the paper is laid out at (matches .report-doc min-width); narrower screens see it scaled down */
const PAPER_WIDTH = 640

/** One month on paper: every day's shifts, OT cases with times, totals and pay — for HR or an OT claim */
export function MonthReport({ month, shifts, extras, settings, onChangeMonth, onSetProfile }: {
  /** First day of the month */
  month: Date
  shifts: ShiftMap
  extras: ExtrasMap
  settings: ShiftSettings
  onChangeMonth: (month: Date) => void
  onSetProfile: (profile: Profile) => void
}) {
  const docRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const [saving, setSaving] = useState(false)
  const [fit, setFit] = useState(1)
  const { pay, profile } = settings

  // Shrink the paper preview to the screen width on phones, like a page preview
  useEffect(() => {
    const el = scrollRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(([entry]) => setFit(Math.min(1, entry.contentRect.width / PAPER_WIDTH)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const days = useMemo(() => {
    const out: Date[] = []
    const end = new Date(month.getFullYear(), month.getMonth() + 1, 1)
    for (let d = month; d < end; d = addDays(d, 1)) out.push(d)
    return out
  }, [month])
  const keys = useMemo(() => days.map(dayKey), [days])
  // settings.times: the hours of the shifts are counted in (utils/shifts → applyShiftTimes)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const summary = useMemo(() => computeMonthPay(keys, shifts, extras, pay), [keys, shifts, extras, pay, settings.times])
  const leave = leaveDays(shifts, extras, month, new Date(month.getFullYear(), month.getMonth() + 1, 1))
  const otTotalMinutes = keys.reduce(
    (sum, k) => sum + (extras[k]?.otLog ?? []).reduce((s, e) => s + (otMinutes(e) ?? 0), 0),
    0,
  )

  const rate = (n: number) => n.toLocaleString('th-TH')
  const r = summary.rates
  const payRows = [
    { label: `เงินเดือน (${hoursText(summary.baseHours)} ชม.)`, amount: summary.base },
    { label: `OT ชั่วโมงที่เกิน ${hoursText(summary.otHours)} ชม. × ${rate(r.otHourly)}`, amount: summary.otHoursPay },
    { label: `เพิ่มเวรบ่าย ${summary.counts.afternoon} เวร × ${rate(r.afternoonBonus)}`, amount: summary.afternoonPay },
    { label: `เพิ่มเวรดึก ${summary.counts.night} เวร × ${rate(r.nightBonus)}`, amount: summary.nightPay },
    { label: `OT case ${summary.otCases} เคส × ${rate(r.otCaseRate)}`, amount: summary.otCasePay },
    ...(r.prRate > 0 ? [{ label: `PR รับคนไข้ ${summary.pr} วัน × ${rate(r.prRate)}`, amount: summary.prPay }] : []),
    ...STANDBYS.filter(({ id }) => summary.standby[id].count > 0).map(({ id, label, unit }) => (
      { label: `${label} ${summary.standby[id].count} ${unit} · โดนเรียก ${summary.standby[id].calls} เคส`, amount: summary.standby[id].pay })),
  ]

  const stamp = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}`

  const savePdf = async () => {
    if (!docRef.current) return
    setSaving(true)
    try {
      // Loaded on demand, like the case PDF
      const { default: html2pdf } = await import('html2pdf.js')
      // `pagebreak` works at runtime but is missing from the library's types
      const options = {
        margin: [8, 8, 8, 8] as [number, number, number, number],
        filename: `สรุปเวร-${stamp}.pdf`,
        image: { type: 'jpeg' as const, quality: 0.95 },
        html2canvas: { scale: 2, useCORS: true, logging: false, windowWidth: 820 },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' as const },
        pagebreak: { mode: ['css', 'legacy'], avoid: ['tr', '.report-doc__block'] },
      }
      await html2pdf()
        .set(options)
        .from(docRef.current)
        .save()
    } catch (err) {
      console.error('[MonthReport] PDF failed:', err)
      alert('สร้าง PDF ไม่สำเร็จ ลองกด "พิมพ์" แล้วเลือกบันทึกเป็น PDF แทนได้')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div id="report-view">
      <main className="app-main shifts report" id="main">
        <div className="shifts__card no-print">
          <div className="shifts__month">
            <button type="button" className="shifts__nav" onClick={() => onChangeMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} aria-label="เดือนก่อน">
              <Icon name="arrowLeft" size={20} />
            </button>
            <h2 aria-live="polite">{monthLabel(month)}</h2>
            <button type="button" className="shifts__nav" onClick={() => onChangeMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} aria-label="เดือนถัดไป">
              <Icon name="arrowRight" size={20} />
            </button>
          </div>
          <div className="report__profile">
            <label>
              <span>ชื่อ-สกุล</span>
              <input type="text" value={profile.name} maxLength={120} placeholder="ใส่ครั้งเดียว จำไว้ให้" onChange={(e) => onSetProfile({ ...profile, name: e.target.value })} />
            </label>
            <label>
              <span>หน่วยงาน</span>
              <input type="text" value={profile.unit} maxLength={120} placeholder="เช่น ห้องผ่าตัด รพ.…" onChange={(e) => onSetProfile({ ...profile, unit: e.target.value })} />
            </label>
          </div>
          <div className="report__actions">
            <button type="button" className="shifts__action" onClick={() => void savePdf()} disabled={saving}>
              <Icon name="download" size={18} /> {saving ? 'กำลังสร้าง PDF…' : 'บันทึก PDF'}
            </button>
            <button type="button" className="shifts__action shifts__action--ghost" onClick={() => window.print()}>
              <Icon name="printer" size={18} /> พิมพ์
            </button>
          </div>
          <p className="shifts__section-hint">ตัวเลขเงินเป็นประมาณการจากอัตราที่ตั้งไว้ ตรวจกับเงื่อนไขของโรงพยาบาลก่อนส่ง</p>
        </div>

        <div className="report__scroll" ref={scrollRef}>
          <div className="report__fit" style={fit < 1 ? { zoom: fit } : undefined}>
            <div className="report-doc" ref={docRef}>
              <header className="report-doc__head">
                <h1>สรุปการปฏิบัติงานและค่าตอบแทน</h1>
                <p>ประจำเดือน{monthLabel(month)}</p>
                <dl>
                  <div><dt>ชื่อ-สกุล</dt><dd>{profile.name.trim() || '……………………………………'}</dd></div>
                  <div><dt>หน่วยงาน</dt><dd>{profile.unit.trim() || '……………………………………'}</dd></div>
                </dl>
              </header>

              <table className="report-doc__table">
                <thead>
                  <tr>
                    <th>วันที่</th>
                    <th>เวร</th>
                    <th>ชม.</th>
                    <th>OT case</th>
                    <th>หมายเหตุ</th>
                  </tr>
                </thead>
                <tbody>
                  {days.map((d, i) => {
                    const k = keys[i]
                    const codes = shifts[k] ?? []
                    const ex = extras[k]
                    const work = codes.filter((c) => c !== 'off')
                    const hours = work.reduce((s, c) => s + shiftHours(shiftOn(c, ex)), 0)
                    const weekend = d.getDay() === 0 || d.getDay() === 6
                    const notes = [
                      ex?.team ? teamLabel(ex.team) : '',
                      ex?.swap ? `แลกเวร: ${swapLabel(ex.swap)}` : '',
                      ...standbyNotes(ex),
                    ].filter(Boolean)
                    return (
                      <tr key={k} className={weekend ? 'is-weekend' : ''}>
                        <td className="report-doc__date">
                          {d.toLocaleDateString('th-TH', { weekday: 'short' })} {d.getDate()}
                        </td>
                        <td>
                          {codes.includes('off')
                            ? ex?.leave ? LEAVE_BY_ID[ex.leave].label : 'OFF'
                            : work.map((c) => `${SHIFT_BY_CODE[c].label} ${shiftOn(c, ex).time}`).join(', ')}
                        </td>
                        <td className="report-doc__num">{hours ? hoursText(hours) : ''}</td>
                        <td>
                          {ex?.ot ? (
                            <>
                              <strong>{ex.ot} เคส</strong>
                              {(ex.otLog ?? []).map((e, j) => {
                                const mins = otMinutes(e)
                                const bits = [
                                  e.start || e.end ? `${e.start ?? '?'}–${e.end ?? '?'}${mins != null ? ` (${formatMinutes(mins)})` : ''}` : '',
                                  e.room?.trim() ?? '',
                                  e.surgeon?.trim() ?? '',
                                  e.proc?.trim() ?? '',
                                ].filter(Boolean)
                                return bits.length ? <div key={j} className="report-doc__ot">{ex.ot! > 1 ? `${j + 1}) ` : ''}{bits.join(' · ')}</div> : null
                              })}
                            </>
                          ) : ''}
                        </td>
                        <td>{notes.join(' · ')}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>

              <div className="report-doc__block report-doc__totals">
                <h2>สรุป</h2>
                <ul>
                  <li>เวรเช้า {summary.counts.morning} · บ่าย {summary.counts.afternoon} · ดึก {summary.counts.night} · OFF {summary.counts.off} วัน · ทำงาน {summary.workDays} วัน</li>
                  <li>ชั่วโมงรวม {hoursText(summary.hours)} ชม. (เกณฑ์ {hoursText(summary.baseHours)} ชม.){summary.otHours ? ` · เกิน ${hoursText(summary.otHours)} ชม.` : ''}</li>
                  <li>OT case {summary.otCases} เคส{otTotalMinutes ? ` · รวมเวลาที่จดไว้ ${formatMinutes(otTotalMinutes)}` : ''}</li>
                  {LEAVE_TYPES.some((l) => leave[l.id].length) && (
                    <li>วันลา: {LEAVE_TYPES.filter((l) => leave[l.id].length).map((l) => `${l.label} ${leave[l.id].length} วัน`).join(' · ')}</li>
                  )}
                </ul>
              </div>

              {!isBlankPay(pay) && <div className="report-doc__block">
                <h2>ค่าตอบแทน (ประมาณการ)</h2>
                <table className="report-doc__pay">
                  <tbody>
                    {payRows.map((r) => (
                      <tr key={r.label}>
                        <td>{r.label}</td>
                        <td className="report-doc__num">{baht(r.amount)}</td>
                      </tr>
                    ))}
                    <tr className="report-doc__sum">
                      <td>รวม</td>
                      <td className="report-doc__num">{baht(summary.total)}</td>
                    </tr>
                  </tbody>
                </table>
                <p className="report-doc__note">ยังไม่หักภาษีและประกันสังคม</p>
              </div>}

              <div className="report-doc__block report-doc__sign">
                <div>
                  <span>ลงชื่อ ……………………………………</span>
                  <span>({profile.name.trim() || '……………………………………'})</span>
                  <span>ผู้ปฏิบัติงาน</span>
                </div>
                <div>
                  <span>ลงชื่อ ……………………………………</span>
                  <span>(……………………………………)</span>
                  <span>หัวหน้าหน่วยงาน</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
