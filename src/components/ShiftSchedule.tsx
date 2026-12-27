import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Icon } from './Icon'
import { DayCasesPicker, type CaseOption } from './DayCasesPicker'
import { NumberInput } from './NumberInput'
import { OtCaseLog } from './OtCaseLog'
import { CalendarExport, LeaveSection, SwapsSection, WidgetSend } from './ShiftMore'
import { RosterGrid, RosterKey } from './RosterGrid'
import { ShiftReminders } from './ShiftReminders'
import { LONG_STRETCH_HOURS, longestStretch } from '../utils/wellbeing'
import {
  addDays, baht, computeMonthPay, dayKey, dutiesOn, LEAVE_BY_ID, LEAVE_TYPES, MAX_MONTH_HOURS, OFF_DAY, PM_DUTIES, ratesFor, setRateFrom, shiftHours,
  shiftName, shiftOn, SHIFT_BY_CODE, SHIFTS, STANDBY_ORDERS, STANDBYS, dayStandbyPay, standbyPayOf, TEAM_IDS, teamLabel, usualEnd, type DayExtras, type ExtrasMap, type PayRate, type PayRates, type Standby, type StandbyKind, type PaySettings, type ShiftCode, type ShiftMap, type ShiftSettings, type TeamId, type WorkCode,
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
  /** Bookshelf cases, to note which were scrubbed in on a day */
  caseOptions: CaseOption[]
  onOpenCase: (id: string) => void
  onOpenYear: () => void
  /** Monthly report for HR / OT claims, for the month on display */
  onOpenReport: (month: Date) => void
  /** Names from the surgeon notes, suggested in the OT case log */
  surgeonNames: string[]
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

function monthLabel(d: Date) {
  return d.toLocaleDateString('th-TH', { month: 'long', year: 'numeric' })
}

/** '2026-12' */
const monthKeyOf = (d: Date) => dayKey(d).slice(0, 7)

function longDate(d: Date) {
  return d.toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'long' })
}

function fromKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function ShiftSchedule({
  shifts, extras, settings, onSetDay, onToggleShift, onSetExtras, onSetSettings, syncStatus,
  caseOptions, onOpenCase, onOpenYear, onOpenReport, surgeonNames,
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

  const monthKeys = useMemo(() => cells.filter((c) => c.inMonth).map((c) => c.key), [cells])
  const caseTitles = useMemo(() => new Map(caseOptions.map((c) => [c.id, c.title])), [caseOptions])
  const caseTitle = useCallback((id: string) => caseTitles.get(id), [caseTitles])

  const shiftMonth = (delta: number) =>
    setMonth((m) => new Date(m.getFullYear(), m.getMonth() + delta, 1))

  const isThisMonth = month.getFullYear() === today.getFullYear() && month.getMonth() === today.getMonth()

  const painting = brush !== 'edit'
  const tapDay = (key: string) => {
    if (brush === 'edit') setOpenKey(key)
    else if (brush === 'clear') onSetDay(key, [])
    else onToggleShift(key, brush)
  }

  const facts: [label: string, value: number, unit: string][] = [
    ['วันทำงาน', summary.workDays, 'วัน'],
    ['รวมชั่วโมง', summary.hours, 'ชม.'],
    ...([
      ['OT case', summary.otCases, 'เคส'],
      ['PR รับคนไข้', summary.pr, 'วัน'],
      ...STANDBYS.map(({ id, label, unit }) => [label, summary.standby[id].count, unit]),
      ...PM_DUTIES.map((d) => [d.label, monthKeys.filter((k) => dutiesOn(shifts[k] ?? [], extras[k]).includes(d)).length, 'เวร']),
    ] as [string, number, string][]).filter(([, value]) => value > 0),
  ]

  return (
    <main className="app-main shifts" id="main">
      <div className="shifts__card">
        <div className="roster-head">
          <div className="roster-head__title">
            <h2 aria-live="polite">
              {month.toLocaleDateString('th-TH', { month: 'long' })} <span>{month.getFullYear() + 543}</span>
            </h2>
            {!isThisMonth && (
              <button type="button" onClick={() => setMonth(new Date(today.getFullYear(), today.getMonth(), 1))}>
                กลับเดือนนี้
              </button>
            )}
          </div>
          <button
            type="button"
            className={`roster-head__fill${painting ? ' is-on' : ''}`}
            aria-expanded={painting}
            onClick={() => setBrush(painting ? 'edit' : 'morning')}
          >
            <Icon name={painting ? 'check' : 'pencil'} size={16} /> {painting ? 'เสร็จ' : 'ใส่หลายวัน'}
          </button>
          <div className="roster-head__nav">
            <button type="button" onClick={() => shiftMonth(-1)} aria-label="เดือนก่อน"><Icon name="arrowLeft" size={19} /></button>
            <button type="button" onClick={() => shiftMonth(1)} aria-label="เดือนถัดไป"><Icon name="arrowRight" size={19} /></button>
          </div>
        </div>

        {painting && (
          <div className="roster-paint">
            <div className="roster-paint__set" role="radiogroup" aria-label="เวรที่จะใส่">
              {[...SHIFTS, OFF_DAY].map((s) => (
                <button key={s.code} type="button" role="radio" aria-checked={brush === s.code} className={`tone-${s.code}`} onClick={() => setBrush(s.code)}>
                  {s.label}
                </button>
              ))}
              <button type="button" role="radio" aria-checked={brush === 'clear'} className="tone-clear" onClick={() => setBrush('clear')}>
                ล้าง
              </button>
            </div>
            <p>{brush === 'clear' ? 'แตะวันที่จะล้างให้ว่าง แตะต่อกันได้หลายวัน' : `แตะวันที่จะใส่${brush === 'off' ? ' OFF' : shiftName(brush as ShiftCode)} แตะซ้ำเพื่อเอาออก`}</p>
          </div>
        )}

        <RosterGrid
          cells={cells}
          shifts={shifts}
          extras={extras}
          todayKey={todayKey}
          label={`ตารางเวร ${monthLabel(month)}`}
          painting={painting}
          onTap={tapDay}
        />

        <p className={`shifts__sync is-${syncStatus}`} role="status">
          <Icon
            name={syncStatus === 'synced' ? 'cloudCheck' : syncStatus === 'local' ? 'device' : syncStatus === 'error' || syncStatus === 'missing-table' ? 'cloudOff' : 'sync'}
            size={15}
          />
          {SYNC_TEXT[syncStatus]}
        </p>

        <RosterKey />
      </div>

      <section className="shifts__card roster-sum" aria-label={`สรุป${monthLabel(month)}`}>
        <h2>สรุป{monthLabel(month)}</h2>
        <dl className="roster-sum__shifts">
          {[...SHIFTS, OFF_DAY].map((s) => (
            <div key={s.code} className={`tone-${s.code}`}>
              <dt>{s.label}</dt>
              <dd>{summary.counts[s.code]}</dd>
            </div>
          ))}
        </dl>
        <dl className="roster-sum__facts">
          {facts.map(([label, value, unit]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd><strong>{value.toLocaleString('th-TH')}</strong> {unit}</dd>
            </div>
          ))}
        </dl>
      </section>

      <PaySection month={monthKeyOf(month)} monthName={monthLabel(month)} summary={summary} earned={earned} pay={settings.pay} onChange={(pay) => onSetSettings({ ...settings, pay })} />

      <button type="button" className="shifts__year-link" onClick={() => onOpenReport(month)}>
        <Icon name="fileText" size={20} />
        <span>
          <strong>ใบสรุปเบิก OT / ส่ง HR</strong>
          <small>ตารางเวร ชั่วโมง OT case และเงิน ของ{monthLabel(month)} · พิมพ์หรือบันทึก PDF</small>
        </span>
        <Icon name="chevronRight" size={18} />
      </button>

      <LeaveSection
        shifts={shifts}
        extras={extras}
        leave={settings.leave}
        month={month}
        onChange={(leave) => onSetSettings({ ...settings, leave })}
        onOpenDay={setOpenKey}
      />

      <button type="button" className="shifts__year-link" onClick={onOpenYear}>
        <Icon name="chart" size={20} />
        <span>
          <strong>สรุปรายปี</strong>
          <small>ชั่วโมง เงิน และเคสที่เข้า ทุกเดือนในปี</small>
        </span>
        <Icon name="chevronRight" size={18} />
      </button>

      <SwapsSection extras={extras} monthKeys={monthKeys} onOpenDay={setOpenKey} />

      <CalendarExport shifts={shifts} extras={extras} month={month} caseTitle={caseTitle} />

      <ShiftReminders />
      <WidgetSend shifts={shifts} />

      {openKey && (
        <DaySheet
          dateKey={openKey}
          codes={shifts[openKey] ?? []}
          extras={extras[openKey]}
          pay={settings.pay}
          stretch={longestStretch(shifts, fromKey(openKey))}
          caseOptions={caseOptions}
          surgeonNames={surgeonNames}
          onOpenCase={onOpenCase}
          planned={openKey > todayKey}
          isToday={openKey === todayKey}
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
  pay: PaySettings
  /** Longest unbroken stretch of work through this day, in hours */
  stretch: number
  caseOptions: CaseOption[]
  surgeonNames: string[]
  onOpenCase: (id: string) => void
  planned: boolean
  isToday: boolean
  onToggle: (code: ShiftCode) => void
  onSetExtras: (patch: Partial<DayExtras>) => void
  onClear: () => void
  onMove: (delta: number) => void
  onClose: () => void
}

/** Bottom sheet for one day: big toggles for each shift, and next/previous day to fill fast */
function DaySheet({ dateKey, codes, extras, pay: paySettings, stretch, caseOptions, surgeonNames, onOpenCase, planned, isToday, onToggle, onSetExtras, onClear, onMove, onClose }: DaySheetProps) {
  const date = fromKey(dateKey)
  const pay = ratesFor(paySettings, dateKey.slice(0, 7))
  const firstRef = useRef<HTMLButtonElement>(null)
  const hours = codes.reduce((sum, c) => sum + shiftHours(shiftOn(c, extras)), 0)
  const isOff = codes.includes('off')
  const work = codes.filter((c): c is WorkCode => c !== 'off')
  const ot = extras?.ot ?? 0
  const team = extras?.team
  const dayExtraPay =
    (codes.includes('afternoon') ? pay.afternoonBonus : 0) +
    (codes.includes('night') ? pay.nightBonus : 0) +
    ot * pay.otCaseRate +
    (team === 'pr' ? pay.prRate : 0) +
    dayStandbyPay(extras, pay)
  const setEnd = (code: WorkCode, time: string | undefined) =>
    onSetExtras({ ends: { ...extras?.ends, [code]: time && time !== usualEnd(code) ? time : undefined } })

  useEffect(() => {
    firstRef.current?.focus()
  }, [])

  useEffect(() => {
    // Capture phase so the app's own Escape (go back a screen) doesn't also fire
    const onKey = (e: KeyboardEvent) => {
      // Arrow keys move the caret while typing names, not the day
      const typing = e.target instanceof HTMLInputElement && e.target.type !== 'checkbox'
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      } else if (typing) return
      else if (e.key === 'ArrowRight') onMove(1)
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
              {isOff ? (extras?.leave ? `${LEAVE_BY_ID[extras.leave].label} 🌿` : 'OFF · วันหยุด 🌿') : codes.length ? `ทำงาน ${hours} ชั่วโมง` : 'ยังไม่ได้ใส่'}
              {dayExtraPay > 0 && ` · +${baht(dayExtraPay)}`}
            </p>
            {stretch >= LONG_STRETCH_HOURS && (
              <p className="day-sheet__warn">⚠️ ต่อเวรติดกันยาว {stretch} ชม. รวมเวรวันข้าง ๆ</p>
            )}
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
                  <small>{s.code === 'off' ? 'วันหยุด · แทนเวรของวันนี้' : `${shiftOn(s.code, on ? extras : undefined).time} · ${shiftHours(shiftOn(s.code, on ? extras : undefined))} ชม.`}</small>
                </span>
                <span className="day-sheet__check" aria-hidden="true">
                  {on && <Icon name="check" size={18} />}
                </span>
              </button>
            )
          })}
        </div>

        <div className="day-sheet__extras">
          {work.length > 0 && (
            <div className={`day-extra${work.some((c) => extras?.ends?.[c]) ? ' is-on' : ''}`}>
              <span className="day-extra__title"><strong>เวลาลงเวร</strong><small>ลงไม่ตรงเวลาปกติ แก้ตรงนี้ ชั่วโมงคิดใหม่ให้</small></span>
              {work.map((c) => (
                <EndTimeRow key={c} code={c} value={extras?.ends?.[c] ?? usualEnd(c)} onChange={(t) => setEnd(c, t)} />
              ))}
            </div>
          )}

          {codes.includes('afternoon') && (
            <div className="day-extra">
              <span className="day-extra__title"><strong>หน้าที่เวรบ่าย</strong><small>เลือกได้ทั้งสองอย่าง</small></span>
              <div className="team-picker" role="group" aria-label="หน้าที่เวรบ่าย">
                {PM_DUTIES.map(({ id, label, icon }) => {
                  const had = extras?.duties ?? []
                  const on = had.includes(id)
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={on}
                      className={`team-picker__duty${on ? ' is-active' : ''}`}
                      onClick={() => onSetExtras({ duties: on ? had.filter((d) => d !== id) : [...had, id] })}
                    >
                      <Icon name={icon} size={16} /> {label}
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {STANDBYS.map((kind) => (
            <StandbyRow key={kind.id} kind={kind} value={extras?.[kind.id]} pay={pay} onChange={(sb) => onSetExtras({ [kind.id]: sb })} />
          ))}

          {isOff && (
            <div className="day-extra">
              <span className="day-extra__title"><strong>วันหยุดแบบไหน</strong><small>นับวันลาคงเหลือให้</small></span>
              <div className="team-picker" role="radiogroup" aria-label="ประเภทวันหยุด">
                <button type="button" role="radio" aria-checked={!extras?.leave} className={!extras?.leave ? 'is-active' : ''} onClick={() => onSetExtras({ leave: undefined })}>
                  วันหยุดปกติ
                </button>
                {LEAVE_TYPES.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    role="radio"
                    aria-checked={extras?.leave === l.id}
                    className={extras?.leave === l.id ? 'is-active' : ''}
                    style={extras?.leave === l.id ? { background: l.color, borderColor: l.color } : undefined}
                    onClick={() => onSetExtras({ leave: l.id })}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            </div>
          )}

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
            {ot > 0 && (
              <OtCaseLog
                count={ot}
                log={extras?.otLog ?? []}
                surgeonNames={surgeonNames}
                procNames={caseOptions.map((c) => c.title)}
                onChange={(otLog) => onSetExtras({ otLog })}
              />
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
              <label className="day-extra__mates">
                <span>เพื่อนร่วม{teamLabel(team)} วันนี้</span>
                <input
                  type="text"
                  value={extras?.mates ?? ''}
                  placeholder="เช่น พี่เอ, พี่บี, น้องซี"
                  maxLength={300}
                  enterKeyHint="done"
                  onChange={(e) => onSetExtras({ mates: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.currentTarget.blur()
                  }}
                />
              </label>
            )}
          </div>

          <div className={`day-extra${extras?.swap ? ' is-on' : ''}`}>
            <label className="day-extra__check">
              <input
                type="checkbox"
                checked={Boolean(extras?.swap)}
                onChange={(e) => onSetExtras({ swap: e.target.checked ? { with: '', dir: 'took' } : undefined })}
              />
              <span>
                <strong>แลกเวร</strong>
                <small>จดไว้ว่าใครติดเวรใคร</small>
              </span>
            </label>
            {extras?.swap && (
              <>
                <div className="team-picker" role="radiogroup" aria-label="แลกแบบไหน">
                  {(['took', 'gave'] as const).map((dir) => (
                    <button
                      key={dir}
                      type="button"
                      role="radio"
                      aria-checked={extras.swap?.dir === dir}
                      className={extras.swap?.dir === dir ? 'is-active' : ''}
                      onClick={() => onSetExtras({ swap: { with: extras.swap?.with ?? '', dir } })}
                    >
                      {dir === 'took' ? 'เราทำแทนเขา' : 'เขาทำแทนเรา'}
                    </button>
                  ))}
                </div>
                <label className="day-extra__mates">
                  <span>แลกกับ</span>
                  <input
                    type="text"
                    value={extras.swap.with}
                    placeholder="ชื่อเพื่อน"
                    maxLength={80}
                    enterKeyHint="done"
                    onChange={(e) => onSetExtras({ swap: { with: e.target.value, dir: extras.swap?.dir ?? 'took' } })}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.currentTarget.blur()
                    }}
                  />
                </label>
              </>
            )}
          </div>

          <DayCasesPicker
            cases={caseOptions}
            selected={extras?.cases ?? []}
            planned={planned}
            isToday={isToday}
            onChange={(ids) => onSetExtras({ cases: ids })}
            onOpenCase={onOpenCase}
          />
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

/** Quick end times for each shift; the usual one is first */
const END_PRESETS: Record<WorkCode, string[]> = {
  morning: ['18:00', '17:00', '16:00'],
  afternoon: ['00:00', '23:00', '01:00'],
  night: ['07:00', '08:00', '09:00'],
}

function EndTimeRow({ code, value, onChange }: { code: WorkCode; value: string; onChange: (t: string) => void }) {
  const name = shiftName(code)
  return (
    <div className="end-time" style={{ '--shift-color': SHIFT_BY_CODE[code].color } as React.CSSProperties}>
      <span className="end-time__name">{name} ลง</span>
      <div className="end-time__chips" role="radiogroup" aria-label={`เวลาลง${name}`}>
        {END_PRESETS[code].map((t) => (
          <button key={t} type="button" role="radio" aria-checked={value === t} className={value === t ? 'is-active' : ''} onClick={() => onChange(t)}>
            {t.replace(':', '.')}
          </button>
        ))}
      </div>
      <input
        type="time"
        className="end-time__input"
        value={value}
        aria-label={`เวลาลง${name} แบบระบุเอง`}
        onChange={(e) => {
          if (e.target.value) onChange(e.target.value)
        }}
      />
    </div>
  )
}

/** On standby for the afternoon or the night: place in the call order, and cases called in for */
function StandbyRow({ kind, value, pay, onChange }: {
  kind: StandbyKind
  value: Standby | undefined
  pay: PayRates
  onChange: (value: Standby | undefined) => void
}) {
  return (
    <div className={`day-extra${value ? ' is-on' : ''}`}>
      <label className="day-extra__check">
        <input type="checkbox" checked={Boolean(value)} onChange={(e) => onChange(e.target.checked ? { order: 1, calls: 0 } : undefined)} />
        <span>
          <strong>{kind.label}</strong>
          <small>ไม่โดนเรียก {baht(pay[kind.rate])} · โดนเรียกเคสละ {baht(pay[kind.callRate])}</small>
        </span>
      </label>
      {value && (
        <>
          <div className="team-picker" role="radiogroup" aria-label={`ลำดับ${kind.label}`}>
            {STANDBY_ORDERS.map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={value.order === n}
                className={value.order === n ? 'is-active' : ''}
                onClick={() => onChange({ ...value, order: n })}
              >
                ลำดับ {n}
              </button>
            ))}
          </div>
          <div className="standby-calls">
            <span>โดนเรียก</span>
            <Stepper label={`จำนวนเคสที่โดนเรียก ${kind.label}`} value={value.calls} onChange={(v) => onChange({ ...value, calls: v })} />
            <span>เคส</span>
          </div>
          <p className="standby-calls__pay">
            {value.calls
              ? `${value.calls} เคส × ${baht(pay[kind.callRate])} = ${baht(standbyPayOf(kind, value, pay))}`
              : `ไม่โดนเรียก ได้ ${baht(pay[kind.rate])}`}
          </p>
        </>
      )}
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

const PAY_FIELDS: { key: PayRate; label: string; unit: string }[] = [
  { key: 'baseSalary', label: 'เงินเดือน', unit: 'บาท' },
  { key: 'baseHours', label: 'ชั่วโมงตามเงินเดือน', unit: 'ชม./เดือน' },
  { key: 'otHourly', label: 'OT ชั่วโมงที่เกิน', unit: 'บาท/ชม.' },
  { key: 'afternoonBonus', label: 'เพิ่มเวรบ่าย', unit: 'บาท/เวร' },
  { key: 'nightBonus', label: 'เพิ่มเวรดึก', unit: 'บาท/เวร' },
  { key: 'otCaseRate', label: 'OT case', unit: 'บาท/เคส' },
  { key: 'prRate', label: 'PR รับคนไข้', unit: 'บาท/วัน' },
  ...STANDBYS.flatMap(({ label, unit, rate, callRate }) => [
    { key: rate, label: `${label} (ไม่โดนเรียก)`, unit: `บาท/${unit}` },
    { key: callRate, label: `${label} โดนเรียก`, unit: 'บาท/เคส' },
  ]),
]

const num = (n: number) => n.toLocaleString('th-TH')

/** 'มกราคม 2570' from '2027-01' */
const monthNameOf = (key: string) => {
  const [y, m] = key.split('-').map(Number)
  return monthLabel(new Date(y, m - 1, 1))
}

/** One rate as it stands in the month on display; a change starts there and carries on */
function RateField({ field, month, monthName, pay, onChange }: {
  field: (typeof PAY_FIELDS)[number]
  month: string
  monthName: string
  pay: PaySettings
  onChange: (pay: PaySettings) => void
}) {
  const value = ratesFor(pay, month)[field.key]
  const was = ratesFor(pay, month, true)[field.key]
  const changedHere = pay.changes?.[month]?.[field.key] !== undefined
  return (
    <div className="pay-form__field">
      <label>
        <span>{field.label}</span>
        <span className="pay-form__input">
          <NumberInput value={value} onChange={(v) => onChange(setRateFrom(pay, month, field.key, v))} ariaLabel={`${field.label} ตั้งแต่${monthName}`} />
          <small>{field.unit}</small>
        </span>
      </label>
      {changedHere && (
        <p className="pay-form__note">
          เปลี่ยนตั้งแต่{monthName} (เดิม {num(was)}) ·{' '}
          <button type="button" className="pay-form__reset" onClick={() => onChange(setRateFrom(pay, month, field.key, was))}>
            ใช้ค่าเดิม
          </button>
        </p>
      )}
    </div>
  )
}

/** Contracted hours: set for the month on display only, with the usual figure (from this month on) for months left unset */
function MonthHoursField({ month, monthName, pay, onChange }: {
  month: string
  monthName: string
  pay: PaySettings
  onChange: (pay: PaySettings) => void
}) {
  const own = pay.monthHours?.[month]
  const usual = ratesFor(pay, month).baseHours
  const setOwn = (v: number | undefined) => {
    const next = { ...pay.monthHours }
    if (v === undefined) delete next[month]
    else next[month] = v
    const { monthHours: _old, ...rest } = pay
    onChange(Object.keys(next).length ? { ...rest, monthHours: next } : rest)
  }
  return (
    <div className="pay-form__hours">
      <label>
        <span>ชั่วโมงตามเงินเดือน · เฉพาะ{monthName}</span>
        <span className="pay-form__input">
          <NumberInput value={own ?? usual} max={MAX_MONTH_HOURS} onChange={(v) => setOwn(v)} ariaLabel={`ชั่วโมงตามเงินเดือน ${monthName}`} />
          <small>ชม.</small>
        </span>
      </label>
      <p className="pay-form__note">
        {own === undefined ? (
          <>ใช้ชั่วโมงปกติอยู่ · แก้ช่องนี้เพื่อตั้งเฉพาะ{monthName}</>
        ) : (
          <>
            ตั้งเฉพาะ{monthName} ·{' '}
            <button type="button" className="pay-form__reset" onClick={() => setOwn(undefined)}>
              ใช้ชั่วโมงปกติ ({num(usual)} ชม.)
            </button>
          </>
        )}
      </p>
      <RateField
        field={{ key: 'baseHours', label: 'ชั่วโมงปกติ (เดือนที่ไม่ได้ตั้งเฉพาะ)', unit: 'ชม./เดือน' }}
        month={month}
        monthName={monthName}
        pay={pay}
        onChange={onChange}
      />
    </div>
  )
}

/** Every rate change so far, newest first: a record of raises and new rates */
function RateHistory({ pay }: { pay: PaySettings }) {
  const entries = Object.entries(pay.changes ?? {}).sort(([a], [b]) => b.localeCompare(a))
  if (!entries.length) return null
  const label = (k: PayRate) => (k === 'baseHours' ? 'ชั่วโมงปกติ' : PAY_FIELDS.find((f) => f.key === k)?.label ?? k)
  return (
    <details className="pay-history">
      <summary>ประวัติการเปลี่ยนอัตรา ({entries.length} ครั้ง)</summary>
      <ul>
        {entries.map(([m, ch]) => (
          <li key={m}>
            <strong>ตั้งแต่{monthNameOf(m)}</strong>
            <span>
              {(Object.entries(ch) as [PayRate, number][]).map(([k, v]) => `${label(k)} ${num(v)}`).join(' · ')}
            </span>
          </li>
        ))}
      </ul>
    </details>
  )
}

function PaySection({ month, monthName, summary, earned, pay, onChange }: {
  /** '2026-12': the month on display, for its own contracted hours */
  month: string
  monthName: string
  summary: ReturnType<typeof computeMonthPay>
  /** The same month, counting only what has been worked so far */
  earned: ReturnType<typeof computeMonthPay>
  pay: PaySettings
  onChange: (pay: PaySettings) => void
}) {
  const [editing, setEditing] = useState(false)
  const rows: { label: string; detail: string; got: number; amount: number; show: boolean }[] = [
    { label: 'เงินเดือน', detail: `${earned.hours} / ${Math.min(summary.baseHours, summary.hours) || summary.baseHours} ชม.`, got: earned.base, amount: summary.base, show: true },
    { label: 'OT ชั่วโมงที่เกิน', detail: `${earned.otHours} / ${summary.otHours} ชม. × ${summary.rates.otHourly}`, got: earned.otHoursPay, amount: summary.otHoursPay, show: true },
    { label: 'เพิ่มเวรบ่าย', detail: `${earned.counts.afternoon} / ${summary.counts.afternoon} เวร × ${summary.rates.afternoonBonus}`, got: earned.afternoonPay, amount: summary.afternoonPay, show: true },
    { label: 'เพิ่มเวรดึก', detail: `${earned.counts.night} / ${summary.counts.night} เวร × ${summary.rates.nightBonus}`, got: earned.nightPay, amount: summary.nightPay, show: true },
    { label: 'OT case', detail: `${earned.otCases} / ${summary.otCases} เคส × ${summary.rates.otCaseRate}`, got: earned.otCasePay, amount: summary.otCasePay, show: true },
    { label: 'PR รับคนไข้', detail: `${earned.pr} / ${summary.pr} วัน × ${summary.rates.prRate}`, got: earned.prPay, amount: summary.prPay, show: summary.rates.prRate > 0 },
    ...STANDBYS.map(({ id, label, unit }) => (
      { label, detail: `${earned.standby[id].count} / ${summary.standby[id].count} ${unit} · โดนเรียก ${summary.standby[id].calls} เคส`, got: earned.standby[id].pay, amount: summary.standby[id].pay, show: summary.standby[id].count > 0 })),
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
        ทำไปแล้ว {earned.hours} ชม. · ลงเวรทั้งเดือน {summary.hours} / {summary.baseHours} ชม.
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
          <p className="pay-form__intro">
            อัตราของ{monthName} · แก้แล้วมีผลตั้งแต่เดือนนี้เป็นต้นไป เดือนก่อนหน้ายังใช้อัตราเดิม สถิติย้อนหลังไม่เปลี่ยน
          </p>
          {PAY_FIELDS.map((f) => f.key === 'baseHours' ? (
            <MonthHoursField key={f.key} month={month} monthName={monthName} pay={pay} onChange={onChange} />
          ) : (
            <RateField key={f.key} field={f} month={month} monthName={monthName} pay={pay} onChange={onChange} />
          ))}
          <RateHistory pay={pay} />
        </div>
      )}
    </section>
  )
}
