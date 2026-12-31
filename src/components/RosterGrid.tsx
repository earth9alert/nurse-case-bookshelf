import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Icon } from './Icon'
import { holidayFor, holidayOn, holidaysAmong } from '../utils/holidays'
import { dayAfterKey } from '../utils/rosterKeys'
import {
  dayKey, dutiesOn, LEAVE_BY_ID, PM_DUTIES, SHIFT_BY_CODE, SHIFTS, STANDBYS, shiftName, shiftOn, standbyNotes, teamLabel,
  type DayExtras, type ExtrasMap, type Standby, type ShiftCode, type ShiftMap, type WorkCode,
} from '../utils/shifts'

export interface RosterCell {
  date: Date
  key: string
  inMonth: boolean
}

const WEEKDAYS = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส']
const LANES = SHIFTS.map((s) => s.code as WorkCode)

/** The letter of the shift it covers and the call order: "ด1", or "ด1·2" when called in for 2 cases */
const standbyMark = (code: WorkCode, sb: Standby) => `${SHIFT_BY_CODE[code].short}${sb.order}${sb.calls ? `·${sb.calls}` : ''}`

const spoken = (date: Date, codes: ShiftCode[], ex?: DayExtras, holiday?: string) => [
  `${date.toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'long' })}: ${codes.length ? codes.map(shiftName).join(' ') : 'ว่าง'}`,
  holiday,
  ex?.ot ? `OT case ${ex.ot}` : '',
  ex?.team ? teamLabel(ex.team) : '',
  ...dutiesOn(codes, ex).map((d) => d.label),
  ex?.swap ? 'แลกเวร' : '',
  ...standbyNotes(ex),
  ...codes.filter((c) => c !== 'off' && ex?.ends?.[c]).map((c) => `${shiftName(c)} ${shiftOn(c, ex).time}`),
  ex?.leave && codes.includes('off') ? LEAVE_BY_ID[ex.leave].label : '',
  ex?.cases?.length ? `${ex.cases.length} เคส` : '',
].filter(Boolean).join(', ')

/**
 * One day, laid out like the paper roster: เช้า always on the top line, บ่าย in the middle, ดึก at
 * the bottom, so a week reads by position. Back-to-back shifts join into one block, and standby is
 * an open frame on the line of the shift it covers.
 */
function RosterDay({ cell: { date, key, inMonth }, codes, ex, todayKey, isStop, onFocus, onTap }: {
  cell: RosterCell
  codes: ShiftCode[]
  ex: DayExtras | undefined
  todayKey: string
  /** The one day Tab stops at; the arrow keys go on from there */
  isStop: boolean
  onFocus: (key: string) => void
  onTap: (key: string) => void
}) {
  const off = codes.includes('off')
  const leave = off && ex?.leave ? LEAVE_BY_ID[ex.leave] : null
  const standbyOn = (code: WorkCode) => {
    const kind = STANDBYS.find((k) => k.shift === code)
    return kind && ex?.[kind.id]
  }
  const holiday = holidayOn(key)
  const duties = dutiesOn(codes, ex)
  // OFF fills the day, down to the first line with standby on it
  const firstStandby = LANES.findIndex(standbyOn)
  const offLines = firstStandby < 1 ? LANES.length : firstStandby
  return (
    <button
      type="button"
      role="gridcell"
      className={[
        'roster-day',
        inMonth ? '' : 'is-outside',
        holiday ? 'is-holiday' : '',
        key === todayKey ? 'is-today' : key < todayKey ? 'is-past' : '',
      ].filter(Boolean).join(' ')}
      data-day={key}
      tabIndex={isStop ? 0 : -1}
      onFocus={() => onFocus(key)}
      onClick={() => onTap(key)}
      aria-label={spoken(date, codes, ex, holiday?.name)}
      aria-current={key === todayKey ? 'date' : undefined}
    >
      <span className="roster-day__top">
        <span className="roster-day__date">{date.getDate()}</span>
        {ex?.swap && <Icon name="swap" size={12} />}
      </span>
      <span className="roster-day__lines">
        {off && (
          <span
            className={`roster-off${offLines === 1 ? ' is-one-line' : ''}`}
            style={{ gridRow: `1 / span ${offLines}`, '--off-color': leave?.color } as React.CSSProperties}
          >
            {!leave ? 'OFF' : offLines === 1 ? leave.label.replace('ลาพัก', 'พัก') : <><span>ลา</span><span>{leave.label.replace(/^ลา/, '')}</span></>}
          </span>
        )}
        {LANES.map((code, i) => {
          const works = codes.includes(code)
          const sb = standbyOn(code)
          if (!works && !sb) return off ? null : <span key={code} className="roster-line" style={{ gridRow: i + 1 }} />
          return (
            <span
              key={code}
              className={[
                `roster-line tone-${code}`,
                works ? 'is-work' : 'is-standby',
                works && codes.includes(LANES[i - 1]) ? 'joins-up' : '',
                works && codes.includes(LANES[i + 1]) ? 'joins-down' : '',
              ].filter(Boolean).join(' ')}
              style={{ gridRow: i + 1 }}
            >
              {works && SHIFT_BY_CODE[code].label}
              {works && ex?.ends?.[code] && <Icon name="clock" size={10} />}
              {sb && <span className={works ? 'is-roomy' : ''}>{!works && <span className="is-roomy">สแตนบาย </span>}{standbyMark(code, sb)}</span>}
            </span>
          )
        })}
      </span>
      <span className="roster-day__marks">
        {holiday && <span className="roster-mark--holiday">{holiday.short}</span>}
        {/* Working and on standby for the same hours: a phone has no room for both on the line */}
        {LANES.map((code) => {
          const sb = codes.includes(code) && standbyOn(code)
          return sb && <span key={code} className={`roster-mark--standby tone-${code} is-tight`}>{standbyMark(code, sb)}</span>
        })}
        {ex?.ot ? <span className="roster-mark--ot">OT{ex.ot > 1 ? ex.ot : ''}</span> : null}
        {ex?.team === 'pr' ? <span className="roster-mark--pr">PR</span>
          : ex?.team ? <span><span className="is-tight">T{ex.team}</span><span className="is-roomy">ทีม {ex.team}</span></span> : null}
        {duties.length > 0 && (
          <span className="roster-mark--duty">
            {duties.map((d) => (
              <span key={d.id}><Icon name={d.icon} size={14} className="is-tight" /><span className="is-roomy">{d.short}</span></span>
            ))}
          </span>
        )}
        {ex?.cases?.length ? <span className="roster-mark--case">{ex.cases.length} เคส</span> : null}
      </span>
    </button>
  )
}

export function RosterGrid({ cells, shifts, extras, todayKey, label, painting, onTap, onShowMonth }: {
  cells: RosterCell[]
  shifts: ShiftMap
  extras: ExtrasMap
  todayKey: string
  label: string
  /** Taps put a shift straight onto the day: the empty lines show where it will go */
  painting: boolean
  onTap: (key: string) => void
  /** The arrow keys went past the end of the month */
  onShowMonth: (date: Date) => void
}) {
  const gridRef = useRef<HTMLDivElement>(null)
  const [focused, setFocused] = useState(todayKey)
  const inMonth = cells.filter((c) => c.inMonth)
  const stop = (cells.find((c) => c.key === focused) ?? inMonth.find((c) => c.key === todayKey) ?? inMonth[0]).key

  /** The day the arrow keys are going to, once its month is on screen */
  const goingTo = useRef<string | null>(null)
  const focusDay = (key: string) => gridRef.current?.querySelector<HTMLElement>(`[data-day="${key}"]`)?.focus()
  useEffect(() => {
    if (!goingTo.current) return
    focusDay(goingTo.current)
    goingTo.current = null
  }, [cells])

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
    const from = cells.find((c) => c.key === (e.target as HTMLElement).dataset.day)
    const to = from && dayAfterKey(from.date, e.key)
    if (!to) return
    e.preventDefault()
    const key = dayKey(to)
    if (inMonth.some((c) => c.key === key)) return focusDay(key)
    goingTo.current = key
    onShowMonth(to)
  }

  const weeks = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7))
  return (
    <div ref={gridRef} className={`roster${painting ? ' is-painting' : ''}`} role="grid" aria-label={label} onKeyDown={onKeyDown}>
      <div className="roster__week" role="row">
        {WEEKDAYS.map((w, i) => (
          <span key={w} className={`roster__weekday${i === 0 || i === 6 ? ' is-weekend' : ''}`} role="columnheader">{w}</span>
        ))}
      </div>
      {weeks.map((week) => (
        <div key={week[0].key} className="roster__week" role="row">
          {week.map((cell) => (
            <RosterDay
              key={cell.key}
              cell={cell}
              codes={shifts[cell.key] ?? []}
              ex={extras[cell.key]}
              todayKey={todayKey}
              isStop={cell.key === stop}
              onFocus={setFocused}
              onTap={onTap}
            />
          ))}
        </div>
      ))}
    </div>
  )
}

/** The month's holidays by name, as under the days of a paper calendar */
export function RosterHolidays({ monthKeys }: { monthKeys: string[] }) {
  const list = holidaysAmong(monthKeys)
  if (!list.length) return null
  const day = (key: string) => Number(key.slice(8))
  return (
    <ul className="roster-holidays" aria-label="วันหยุดราชการเดือนนี้">
      {list.map(({ holiday, keys }) => (
        <li key={keys[0]}>
          <strong>{day(keys[0])}{keys.length > 1 && `–${day(keys[keys.length - 1])}`}</strong> {holiday.name}
          {holiday.only && <small> ({holidayFor(holiday)})</small>}
        </li>
      ))}
    </ul>
  )
}

/** What the marks on a day mean, for the ones that are not words */
export function RosterKey({ cases }: { cases: boolean }) {
  return (
    <details className="shifts__legend-box">
      <summary>ความหมายของสัญลักษณ์</summary>
      <dl className="roster-key">
        <div><dt><span className="roster-line tone-afternoon is-standby">บ1</span></dt><dd>สแตนบายบ่าย ลำดับ 1</dd></div>
        <div><dt><span className="roster-line tone-night is-standby">ด1·2</span></dt><dd>สแตนบายดึก ลำดับ 1 โดนเรียก 2 เคส</dd></div>
        <div><dt className="roster-mark--ot">OT2</dt><dd>OT case 2 เคส</dd></div>
        <div><dt>T1</dt><dd>ทีม 1</dd></div>
        <div><dt className="roster-mark--pr">PR</dt><dd>รับคนไข้</dd></div>
        {PM_DUTIES.map((d) => (
          <div key={d.id}><dt className="roster-mark--duty"><Icon name={d.icon} size={15} /></dt><dd>เวรบ่าย {d.label}</dd></div>
        ))}
        {cases && <div><dt className="roster-mark--case">2 เคส</dt><dd>เคสที่เข้าวันนั้น</dd></div>}
        <div><dt className="roster-mark--swap"><Icon name="swap" size={15} /></dt><dd>แลกเวร</dd></div>
        <div><dt><Icon name="clock" size={14} /></dt><dd>ลงเวรไม่ตรงเวลาปกติ</dd></div>
        <div><dt className="roster-mark--holiday">13</dt><dd>วันหยุดราชการ</dd></div>
      </dl>
      <p className="roster-key__note">วันหยุดที่ ครม. ประกาศเพิ่มทีหลังจะยังไม่ขึ้นที่นี่ และแต่ละโรงพยาบาลอาจหยุดไม่เหมือนกัน</p>
    </details>
  )
}
