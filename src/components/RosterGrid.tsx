import { Icon } from './Icon'
import {
  dutiesOn, LEAVE_BY_ID, PM_DUTIES, SHIFT_BY_CODE, SHIFTS, STANDBYS, shiftName, shiftOn, standbyNotes, teamLabel,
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

const spoken = (date: Date, codes: ShiftCode[], ex?: DayExtras) => [
  `${date.toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'long' })}: ${codes.length ? codes.map(shiftName).join(' ') : 'ว่าง'}`,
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
function RosterDay({ cell: { date, key, inMonth }, codes, ex, todayKey, onTap }: {
  cell: RosterCell
  codes: ShiftCode[]
  ex: DayExtras | undefined
  todayKey: string
  onTap: (key: string) => void
}) {
  const off = codes.includes('off')
  const leave = off && ex?.leave ? LEAVE_BY_ID[ex.leave] : null
  const standbyOn = (code: WorkCode) => {
    const kind = STANDBYS.find((k) => k.shift === code)
    return kind && ex?.[kind.id]
  }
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
        key === todayKey ? 'is-today' : key < todayKey ? 'is-past' : '',
      ].filter(Boolean).join(' ')}
      onClick={() => onTap(key)}
      aria-label={spoken(date, codes, ex)}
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
            {leave ? <><span>ลา</span><span>{leave.label.replace(/^ลา/, '')}</span></> : 'OFF'}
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
                works && sb ? 'is-both' : '',
                works && codes.includes(LANES[i - 1]) ? 'joins-up' : '',
                works && codes.includes(LANES[i + 1]) ? 'joins-down' : '',
              ].filter(Boolean).join(' ')}
              style={{ gridRow: i + 1 }}
            >
              {works && SHIFT_BY_CODE[code].label}
              {works && ex?.ends?.[code] && <Icon name="clock" size={10} />}
              {sb && <span>{!works && <span className="is-roomy">สแตนบาย </span>}{standbyMark(code, sb)}</span>}
            </span>
          )
        })}
      </span>
      <span className="roster-day__marks">
        {ex?.ot ? <span className="roster-mark--ot">OT{ex.ot > 1 ? ex.ot : ''}</span> : null}
        {ex?.team === 'pr' ? <span className="roster-mark--pr">PR</span>
          : ex?.team ? <span><span className="is-tight">T{ex.team}</span><span className="is-roomy">ทีม {ex.team}</span></span> : null}
        {dutiesOn(codes, ex).map((d) => (
          <span key={d.id} className="roster-mark--duty">
            <Icon name={d.icon} size={13} className="is-tight" /><span className="is-roomy">{d.short}</span>
          </span>
        ))}
        {ex?.cases?.length ? <span className="roster-mark--case">{ex.cases.length} เคส</span> : null}
      </span>
    </button>
  )
}

export function RosterGrid({ cells, shifts, extras, todayKey, label, painting, onTap }: {
  cells: RosterCell[]
  shifts: ShiftMap
  extras: ExtrasMap
  todayKey: string
  label: string
  /** Taps put a shift straight onto the day: the empty lines show where it will go */
  painting: boolean
  onTap: (key: string) => void
}) {
  return (
    <div className={`roster${painting ? ' is-painting' : ''}`} role="grid" aria-label={label}>
      {WEEKDAYS.map((w, i) => (
        <span key={w} className={`roster__weekday${i === 0 || i === 6 ? ' is-weekend' : ''}`} role="columnheader">{w}</span>
      ))}
      {cells.map((cell) => (
        <RosterDay key={cell.key} cell={cell} codes={shifts[cell.key] ?? []} ex={extras[cell.key]} todayKey={todayKey} onTap={onTap} />
      ))}
    </div>
  )
}

/** What the marks on a day mean, for the ones that are not words */
export function RosterKey() {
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
        <div><dt className="roster-mark--case">2 เคส</dt><dd>เคสที่เข้าวันนั้น</dd></div>
        <div><dt className="roster-mark--swap"><Icon name="swap" size={15} /></dt><dd>แลกเวร</dd></div>
        <div><dt><Icon name="clock" size={14} /></dt><dd>ลงเวรไม่ตรงเวลาปกติ</dd></div>
      </dl>
    </details>
  )
}
