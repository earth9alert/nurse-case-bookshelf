import { useEffect, useMemo, useRef, useState } from 'react'
import { Icon } from './Icon'
import {
  addDays, baht, computeMonthPay, dayKey, OFF_DAY, shiftHours, shiftName, SHIFT_BY_CODE, SHIFTS, TEAM_IDS, teamLabel, teamMembers,
  type DayExtras, type ExtrasMap, type PaySettings, type ShiftCode, type ShiftMap, type ShiftSettings, type TeamId,
} from '../utils/shifts'
import type { ShiftSyncStatus } from '../hooks/useShifts'

interface ShiftScheduleProps {
  shifts: ShiftMap
  extras: ExtrasMap
  settings: ShiftSettings
  onSetDay: (key: string, codes: ShiftCode[]) => void
  onToggleShift: (key: string, code: ShiftCode) => void
  onSetExtras: (key: string, patch: Partial<DayExtras>) => void
  onSetSettings: (settings: ShiftSettings) => void
  syncStatus: ShiftSyncStatus
}

const SYNC_TEXT: Record<ShiftSyncStatus, string> = {
  local: 'เก็บในเครื่องนี้',
  loading: 'กำลังโหลดจาก cloud…',
  synced: 'บันทึกบน cloud แล้ว',
  pending: 'รอบันทึกขึ้น cloud…',
  syncing: 'กำลังบันทึกขึ้น cloud…',
  error: 'ยังบันทึกขึ้น cloud ไม่ได้ — จะลองใหม่เอง (ข้อมูลในเครื่องยังอยู่)',
  'missing-table': 'ต้องรัน supabase/shifts-table.sql ใน Supabase ก่อน — ตอนนี้เก็บในเครื่องนี้ไว้ก่อน',
}

/** What a tap on a day does: open the day's sheet, or "paint" one shift onto many days */
type Brush = 'edit' | ShiftCode | 'clear'

const WEEKDAYS = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส']

function monthLabel(d: Date) {
  return d.toLocaleDateString('th-TH', { month: 'long', year: 'numeric' })
}

function longDate(d: Date) {
  return d.toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'long' })
}

function fromKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function ShiftSchedule({
  shifts, extras, settings, onSetDay, onToggleShift, onSetExtras, onSetSettings, syncStatus,
}: ShiftScheduleProps) {
  const today = new Date()
  const todayKey = dayKey(today)
  const [month, setMonth] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1))
  const [brush, setBrush] = useState<Brush>('edit')
  const [openKey, setOpenKey] = useState<string | null>(null)

  const cells = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1)
    const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
    const lead = first.getDay()
    const total = Math.ceil((lead + daysInMonth) / 7) * 7
    return Array.from({ length: total }, (_, i) => {
      const date = addDays(first, i - lead)
      return { date, key: dayKey(date), inMonth: date.getMonth() === month.getMonth() }
    })
  }, [month])

  const summary = useMemo(
    () => computeMonthPay(cells.filter((c) => c.inMonth).map((c) => c.key), shifts, extras, settings.pay),
    [cells, shifts, extras, settings.pay],
  )
  const nowMinute = Math.floor(today.getTime() / 60_000)
  const earned = useMemo(
    () => computeMonthPay(cells.filter((c) => c.inMonth).map((c) => c.key), shifts, extras, settings.pay, new Date(nowMinute * 60_000)),
    [cells, shifts, extras, settings.pay, nowMinute],
  )

  const shiftMonth = (delta: number) =>
    setMonth((m) => new Date(m.getFullYear(), m.getMonth() + delta, 1))

  const isThisMonth = month.getFullYear() === today.getFullYear() && month.getMonth() === today.getMonth()

  const tapDay = (key: string) => {
    if (brush === 'edit') setOpenKey(key)
    else if (brush === 'clear') onSetDay(key, [])
    else onToggleShift(key, brush)
  }

  const brushHint =
    brush === 'edit'
      ? 'แตะวันที่เพื่อเลือกเวร'
      : brush === 'clear'
        ? 'แตะวันที่เพื่อล้างให้ว่าง'
        : brush === 'off'
          ? 'แตะวันที่เพื่อใส่/เอาออก OFF — แตะได้ต่อเนื่องหลายวัน'
          : `แตะวันที่เพื่อเพิ่ม/เอาออก เวร${SHIFT_BY_CODE[brush].label} — แตะได้ต่อเนื่องหลายวัน`

  return (
    <main className="app-main shifts" id="main">
      <div className="shifts__card">
        <div className="shifts__month">
          <button type="button" className="shifts__nav" onClick={() => shiftMonth(-1)} aria-label="เดือนก่อน">
            <Icon name="arrowLeft" size={20} />
          </button>
          <h2 aria-live="polite">{monthLabel(month)}</h2>
          <button type="button" className="shifts__nav" onClick={() => shiftMonth(1)} aria-label="เดือนถัดไป">
            <Icon name="arrowRight" size={20} />
          </button>
          {!isThisMonth && (
            <button
              type="button"
              className="shifts__today-btn"
              onClick={() => setMonth(new Date(today.getFullYear(), today.getMonth(), 1))}
            >
              วันนี้
            </button>
          )}
        </div>

        <div className="shifts__brushes" role="radiogroup" aria-label="โหมดการเพิ่มเวร">
          <button
            type="button"
            role="radio"
            aria-checked={brush === 'edit'}
            className={`shifts__brush${brush === 'edit' ? ' is-active' : ''}`}
            onClick={() => setBrush('edit')}
          >
            <Icon name="pencil" size={16} /> เลือกทีละวัน
          </button>
          {SHIFTS.map((s) => (
            <button
              key={s.code}
              type="button"
              role="radio"
              aria-checked={brush === s.code}
              className={`shifts__brush shifts__brush--shift${brush === s.code ? ' is-active' : ''}`}
              style={{ '--shift-color': s.color } as React.CSSProperties}
              onClick={() => setBrush(s.code)}
            >
              <span aria-hidden="true">{s.emoji}</span> {s.label}
            </button>
          ))}
          <button
            type="button"
            role="radio"
            aria-checked={brush === 'off'}
            className={`shifts__brush shifts__brush--shift${brush === 'off' ? ' is-active' : ''}`}
            style={{ '--shift-color': OFF_DAY.color } as React.CSSProperties}
            onClick={() => setBrush('off')}
          >
            <span aria-hidden="true">{OFF_DAY.emoji}</span> OFF
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={brush === 'clear'}
            className={`shifts__brush shifts__brush--clear${brush === 'clear' ? ' is-active' : ''}`}
            onClick={() => setBrush('clear')}
          >
            <Icon name="broom" size={16} /> ล้าง
          </button>
        </div>
        <p className="shifts__hint">{brushHint}</p>

        <div className="shifts__grid" role="grid" aria-label={`ตารางเวร ${monthLabel(month)}`}>
          {WEEKDAYS.map((w, i) => (
            <span key={w} className={`shifts__weekday${i === 0 || i === 6 ? ' is-weekend' : ''}`} role="columnheader">{w}</span>
          ))}
          {cells.map(({ date, key, inMonth }) => {
            const codes = shifts[key] ?? []
            const ex = extras[key]
            const isToday = key === todayKey
            const label = [
              `${longDate(date)}: ${codes.length ? codes.map(shiftName).join(' ') : 'ว่าง'}`,
              ex?.ot ? `OT case ${ex.ot}` : '',
              ex?.team ? teamLabel(ex.team) : '',
            ].filter(Boolean).join(', ')
            return (
              <button
                key={key}
                type="button"
                role="gridcell"
                className={[
                  'shifts__day',
                  inMonth ? '' : 'is-outside',
                  isToday ? 'is-today' : '',
                  codes.length || ex ? 'has-shift' : '',
                  codes.includes('off') ? 'is-off' : '',
                ].filter(Boolean).join(' ')}
                onClick={() => tapDay(key)}
                aria-label={label}
                aria-current={isToday ? 'date' : undefined}
              >
                <span className="shifts__date">{date.getDate()}</span>
                <span className="shifts__pills">
                  {codes.map((c) => (
                    <span key={c} className={`shift-pill${c === 'off' ? ' shift-pill--off' : ''}`} style={{ '--shift-color': SHIFT_BY_CODE[c].color } as React.CSSProperties}>
                      {SHIFT_BY_CODE[c].short}
                    </span>
                  ))}
                </span>
                {ex && (
                  <span className="shifts__extras" aria-hidden="true">
                    {ex.ot ? <span className="extra-tag extra-tag--ot">OT{ex.ot > 1 ? ex.ot : ''}</span> : null}
                    {ex.team === 'pr' ? <span className="extra-tag extra-tag--pr">PR</span> : ex.team ? <span className="extra-tag">T{ex.team}</span> : null}
                  </span>
                )}
              </button>
            )
          })}
        </div>

        <p className={`shifts__sync is-${syncStatus}`} role="status">
          <Icon
            name={syncStatus === 'synced' ? 'cloudCheck' : syncStatus === 'local' ? 'device' : syncStatus === 'error' || syncStatus === 'missing-table' ? 'cloudOff' : 'sync'}
            size={15}
          />
          {SYNC_TEXT[syncStatus]}
        </p>

        <div className="shifts__legend" aria-hidden="true">
          {SHIFTS.map((s) => (
            <span key={s.code}>
              <span className="shift-pill" style={{ '--shift-color': s.color } as React.CSSProperties}>{s.short}</span>
              {s.label} {s.time}
            </span>
          ))}
          <span>
            <span className="shift-pill shift-pill--off" style={{ '--shift-color': OFF_DAY.color } as React.CSSProperties}>OFF</span>
            วันหยุด
          </span>
          <span><span className="extra-tag extra-tag--ot">OT</span> OT case</span>
          <span><span className="extra-tag">T1</span> ทีม</span>
          <span><span className="extra-tag extra-tag--pr">PR</span> รับคนไข้</span>
        </div>
      </div>

      <section className="shifts__summary" aria-label="สรุปเดือนนี้">
        <h2>สรุป{monthLabel(month)}</h2>
        <dl>
          {SHIFTS.map((s) => (
            <div key={s.code} style={{ '--shift-color': s.color } as React.CSSProperties}>
              <dt><span aria-hidden="true">{s.emoji}</span> เวร{s.label}</dt>
              <dd>{summary.counts[s.code]}</dd>
            </div>
          ))}
          <div style={{ '--shift-color': OFF_DAY.color } as React.CSSProperties}>
            <dt><span aria-hidden="true">{OFF_DAY.emoji}</span> OFF</dt>
            <dd>{summary.counts.off}</dd>
          </div>
          <div>
            <dt>วันทำงาน</dt>
            <dd>{summary.workDays}</dd>
          </div>
          <div>
            <dt>รวมชั่วโมง</dt>
            <dd>{summary.hours}</dd>
          </div>
          <div style={{ '--shift-color': '#c4536f' } as React.CSSProperties}>
            <dt>OT case</dt>
            <dd>{summary.otCases}</dd>
          </div>
          <div style={{ '--shift-color': '#b8691c' } as React.CSSProperties}>
            <dt>PR (วัน)</dt>
            <dd>{summary.pr}</dd>
          </div>
        </dl>
      </section>

      <PaySection monthName={monthLabel(month)} summary={summary} earned={earned} pay={settings.pay} onChange={(pay) => onSetSettings({ ...settings, pay })} />

      <section className="shifts__teams" aria-label="ทีม">
        <h2>ทีม</h2>
        <p className="shifts__section-hint">ใส่ชื่อเพื่อนร่วมทีม คั่นด้วยจุลภาค ( , ) แล้วเลือกทีมหรือ PR ของแต่ละวันในหน้าวันนั้น</p>
        {TEAM_IDS.filter((id) => id !== 'pr').map((id) => (
          <label key={id} className="shifts__team">
            <span className={`team-badge team-badge--${id}`}>{teamLabel(id)}</span>
            <input
              type="text"
              value={settings.teams[id]}
              placeholder="เช่น พี่เอ, พี่บี, น้องซี"
              maxLength={500}
              onChange={(e) => onSetSettings({ ...settings, teams: { ...settings.teams, [id]: e.target.value } })}
            />
          </label>
        ))}
      </section>

      {openKey && (
        <DaySheet
          dateKey={openKey}
          codes={shifts[openKey] ?? []}
          extras={extras[openKey]}
          teams={settings.teams}
          pay={settings.pay}
          onToggle={(code) => onToggleShift(openKey, code)}
          onSetExtras={(patch) => onSetExtras(openKey, patch)}
          onClear={() => onSetDay(openKey, [])}
          onMove={(delta) => {
            const next = addDays(fromKey(openKey), delta)
            setOpenKey(dayKey(next))
            if (next.getMonth() !== month.getMonth() || next.getFullYear() !== month.getFullYear()) {
              setMonth(new Date(next.getFullYear(), next.getMonth(), 1))
            }
          }}
          onClose={() => setOpenKey(null)}
        />
      )}
    </main>
  )
}

interface DaySheetProps {
  dateKey: string
  codes: ShiftCode[]
  extras: DayExtras | undefined
  teams: ShiftSettings['teams']
  pay: PaySettings
  onToggle: (code: ShiftCode) => void
  onSetExtras: (patch: Partial<DayExtras>) => void
  onClear: () => void
  onMove: (delta: number) => void
  onClose: () => void
}

/** Bottom sheet for one day: big toggles for each shift, and next/previous day to fill fast */
function DaySheet({ dateKey, codes, extras, teams, pay, onToggle, onSetExtras, onClear, onMove, onClose }: DaySheetProps) {
  const date = fromKey(dateKey)
  const firstRef = useRef<HTMLButtonElement>(null)
  const hours = codes.reduce((sum, c) => sum + shiftHours(SHIFT_BY_CODE[c]), 0)
  const isOff = codes.includes('off')
  const ot = extras?.ot ?? 0
  const team = extras?.team
  // PR is just a mark for the day; only teams have members
  const members = team && team !== 'pr' ? teamMembers(teams[team]) : []
  const dayExtraPay =
    (codes.includes('afternoon') ? pay.afternoonBonus : 0) +
    (codes.includes('night') ? pay.nightBonus : 0) +
    ot * pay.otCaseRate +
    (team === 'pr' ? pay.prRate : 0)

  useEffect(() => {
    firstRef.current?.focus()
  }, [])

  useEffect(() => {
    // Capture phase so the app's own Escape (go back a screen) doesn't also fire
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      } else if (e.key === 'ArrowRight') onMove(1)
      else if (e.key === 'ArrowLeft') onMove(-1)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose, onMove])

  return (
    <div className="day-sheet__overlay" onClick={onClose}>
      <div
        className="day-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="day-sheet-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="day-sheet__head">
          <button type="button" className="shifts__nav" onClick={() => onMove(-1)} aria-label="วันก่อนหน้า">
            <Icon name="arrowLeft" size={20} />
          </button>
          <div className="day-sheet__title">
            <h3 id="day-sheet-title">{longDate(date)}</h3>
            <p>
              {isOff ? 'OFF · วันหยุด 🌿' : codes.length ? `ทำงาน ${hours} ชั่วโมง` : 'ยังไม่ได้ใส่'}
              {dayExtraPay > 0 && ` · +${baht(dayExtraPay)}`}
            </p>
          </div>
          <button type="button" className="shifts__nav" onClick={() => onMove(1)} aria-label="วันถัดไป">
            <Icon name="arrowRight" size={20} />
          </button>
        </div>

        <div className="day-sheet__options">
          {[...SHIFTS, OFF_DAY].map((s, i) => {
            const on = codes.includes(s.code)
            return (
              <button
                key={s.code}
                ref={i === 0 ? firstRef : undefined}
                type="button"
                className={`day-sheet__option${on ? ' is-on' : ''}`}
                style={{ '--shift-color': s.color } as React.CSSProperties}
                aria-pressed={on}
                onClick={() => onToggle(s.code)}
              >
                <span className="day-sheet__emoji" aria-hidden="true">{s.emoji}</span>
                <span className="day-sheet__label">
                  <strong>{shiftName(s.code)}</strong>
                  <small>{s.code === 'off' ? 'วันหยุด · แทนเวรของวันนี้' : `${s.time} · ${shiftHours(s)} ชม.`}</small>
                </span>
                <span className="day-sheet__check" aria-hidden="true">
                  {on && <Icon name="check" size={18} />}
                </span>
              </button>
            )
          })}
        </div>

        <div className="day-sheet__extras">
          <div className={`day-extra${ot ? ' is-on' : ''}`}>
            <label className="day-extra__check">
              <input type="checkbox" checked={ot > 0} onChange={(e) => onSetExtras({ ot: e.target.checked ? 1 : 0 })} />
              <span>
                <strong>ได้ OT case</strong>
                <small>เคสละ {baht(pay.otCaseRate)}</small>
              </span>
            </label>
            {ot > 0 && (
              <Stepper label="จำนวนเคส OT" value={ot} onChange={(v) => onSetExtras({ ot: v })} min={1} />
            )}
          </div>

          <div className="day-extra">
            <span className="day-extra__title"><strong>ทีม / PR</strong><small>PR = รับคนไข้</small></span>
            <div className="team-picker" role="radiogroup" aria-label="ทีมหรือ PR ของวันนี้">
              <button type="button" role="radio" aria-checked={!team} className={!team ? 'is-active' : ''} onClick={() => onSetExtras({ team: undefined })}>
                ไม่ระบุ
              </button>
              {TEAM_IDS.map((id: TeamId) => (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={team === id}
                  className={`team-picker__${id}${team === id ? ' is-active' : ''}`}
                  onClick={() => onSetExtras({ team: id })}
                >
                  {teamLabel(id)}
                </button>
              ))}
            </div>
            {team && team !== 'pr' && (
              <p className="day-extra__members">
                {members.length ? members.join(' · ') : `${teamLabel(team)} ยังไม่มีชื่อ — ใส่ได้ที่ส่วน "ทีม" ท้ายหน้า`}
              </p>
            )}
          </div>
        </div>

        <div className="day-sheet__actions">
          <button type="button" className="day-sheet__clear" onClick={onClear} disabled={codes.length === 0 && !extras}>
            <Icon name="broom" size={17} /> ล้าง
          </button>
          <button type="button" className="day-sheet__next" onClick={() => onMove(1)}>
            วันถัดไป <Icon name="arrowRight" size={17} />
          </button>
          <button type="button" className="btn-primary day-sheet__done" onClick={onClose}>
            เสร็จ
          </button>
        </div>
      </div>
    </div>
  )
}

function Stepper({ label, value, onChange, min = 0 }: { label: string; value: number; onChange: (v: number) => void; min?: number }) {
  return (
    <div className="stepper" role="group" aria-label={label}>
      <button type="button" onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} aria-label="ลด">−</button>
      <output aria-live="polite">{value}</output>
      <button type="button" onClick={() => onChange(Math.min(50, value + 1))} aria-label="เพิ่ม">+</button>
    </div>
  )
}

const PAY_FIELDS: { key: keyof PaySettings; label: string; unit: string }[] = [
  { key: 'baseSalary', label: 'เงินเดือน', unit: 'บาท' },
  { key: 'baseHours', label: 'ชั่วโมงตามเงินเดือน', unit: 'ชม./เดือน' },
  { key: 'otHourly', label: 'OT ชั่วโมงที่เกิน', unit: 'บาท/ชม.' },
  { key: 'afternoonBonus', label: 'เพิ่มเวรบ่าย', unit: 'บาท/เวร' },
  { key: 'nightBonus', label: 'เพิ่มเวรดึก', unit: 'บาท/เวร' },
  { key: 'otCaseRate', label: 'OT case', unit: 'บาท/เคส' },
  { key: 'prRate', label: 'PR รับคนไข้', unit: 'บาท/วัน' },
]

function PayInput({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  // Keep what's typed (even empty) while editing; only valid numbers are saved
  const [text, setText] = useState(String(value))
  const [last, setLast] = useState(value)
  if (value !== last) {
    setLast(value)
    setText(String(value))
  }
  return (
    <input
      type="number"
      inputMode="decimal"
      min={0}
      step="any"
      value={text}
      onChange={(e) => {
        setText(e.target.value)
        const n = Number(e.target.value)
        if (e.target.value.trim() !== '' && Number.isFinite(n) && n >= 0) {
          setLast(n)
          onChange(n)
        }
      }}
      onBlur={() => setText(String(last))}
    />
  )
}

function PaySection({ monthName, summary, earned, pay, onChange }: {
  monthName: string
  summary: ReturnType<typeof computeMonthPay>
  /** The same month, counting only what has been worked so far */
  earned: ReturnType<typeof computeMonthPay>
  pay: PaySettings
  onChange: (pay: PaySettings) => void
}) {
  const [editing, setEditing] = useState(false)
  const rows: { label: string; detail: string; got: number; amount: number; show: boolean }[] = [
    { label: 'เงินเดือน', detail: `${earned.hours} / ${Math.min(pay.baseHours, summary.hours) || pay.baseHours} ชม.`, got: earned.base, amount: summary.base, show: true },
    { label: 'OT ชั่วโมงที่เกิน', detail: `${earned.otHours} / ${summary.otHours} ชม. × ${pay.otHourly}`, got: earned.otHoursPay, amount: summary.otHoursPay, show: true },
    { label: 'เพิ่มเวรบ่าย', detail: `${earned.counts.afternoon} / ${summary.counts.afternoon} เวร × ${pay.afternoonBonus}`, got: earned.afternoonPay, amount: summary.afternoonPay, show: true },
    { label: 'เพิ่มเวรดึก', detail: `${earned.counts.night} / ${summary.counts.night} เวร × ${pay.nightBonus}`, got: earned.nightPay, amount: summary.nightPay, show: true },
    { label: 'OT case', detail: `${earned.otCases} / ${summary.otCases} เคส × ${pay.otCaseRate}`, got: earned.otCasePay, amount: summary.otCasePay, show: true },
    { label: 'PR รับคนไข้', detail: `${earned.pr} / ${summary.pr} วัน × ${pay.prRate}`, got: earned.prPay, amount: summary.prPay, show: pay.prRate > 0 },
  ]
  const percent = summary.total > 0 ? Math.min(100, Math.round((earned.total / summary.total) * 100)) : 0
  return (
    <section className="shifts__pay" aria-label="ประมาณการเงินเดือน">
      <div className="shifts__pay-head">
        <h2>เงินเดือน{monthName}</h2>
        <button type="button" className="shifts__pay-edit" onClick={() => setEditing((v) => !v)} aria-expanded={editing}>
          <Icon name={editing ? 'check' : 'pencil'} size={15} /> {editing ? 'เสร็จ' : 'แก้ไขอัตรา'}
        </button>
      </div>

      <div className="shifts__pay-total">
        <small>ได้แล้ว / ทั้งเดือน</small>
        <p>
          <strong>{baht(earned.total)}</strong>
          <span className="shifts__pay-of">/ {baht(summary.total)}</span>
        </p>
        <div
          className="shifts__pay-bar"
          role="progressbar"
          aria-label="เงินที่ได้แล้วเทียบกับทั้งเดือน"
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <span style={{ width: `${percent}%` }} />
        </div>
        <small className="shifts__pay-left">
          {percent}% · {summary.total > earned.total ? `อีก ${baht(summary.total - earned.total)}` : 'ครบทั้งเดือนแล้ว'}
        </small>
      </div>
      <p className="shifts__section-hint">
        ทำไปแล้ว {earned.hours} ชม. · ลงเวรทั้งเดือน {summary.hours} / {pay.baseHours} ชม.
        {summary.otHours > 0 ? ` · เกิน ${summary.otHours} ชม. คิดเป็น OT` : summary.hoursShort > 0 ? ` · อีก ${summary.hoursShort} ชม. จะครบ` : ' · ครบพอดี'}
      </p>

      <dl className="pay-rows">
        {rows.filter((r) => r.show).map((r) => (
          <div key={r.label} className={r.amount === 0 ? 'is-zero' : ''}>
            <dt>{r.label}<small>{r.detail}</small></dt>
            <dd>{baht(r.got)}<small>/ {baht(r.amount)}</small></dd>
          </div>
        ))}
      </dl>

      {editing && (
        <div className="pay-form">
          {PAY_FIELDS.map((f) => (
            <label key={f.key}>
              <span>{f.label}</span>
              <span className="pay-form__input">
                <PayInput value={pay[f.key]} onChange={(v) => onChange({ ...pay, [f.key]: v })} />
                <small>{f.unit}</small>
              </span>
            </label>
          ))}
        </div>
      )}
    </section>
  )
}
