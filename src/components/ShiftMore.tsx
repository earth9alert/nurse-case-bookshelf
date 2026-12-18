import { useMemo, useState } from 'react'
import { Icon } from './Icon'
import { buildIcs, saveIcs } from '../utils/ics'
import { copyText } from '../utils/copyText'
import { widgetRosterText } from '../utils/widgetShare'
import { NumberInput } from './NumberInput'
import {
  addDays, dayKey, LEAVE_TYPES, leaveDays, leaveYear, swapLabel,
  type ExtrasMap, type LeaveSettings, type ShiftMap,
} from '../utils/shifts'

const shortDate = (key: string) => {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('th-TH', { weekday: 'short', day: 'numeric', month: 'short' })
}

// ── Shift swaps ─────────────────────────────────────────────────────────────

/** Swaps in the month on display, and who still owes whom across all months */
export function SwapsSection({ extras, monthKeys, onOpenDay }: {
  extras: ExtrasMap
  monthKeys: string[]
  onOpenDay: (key: string) => void
}) {
  const monthSwaps = monthKeys.filter((k) => extras[k]?.swap)
  const balances = useMemo(() => {
    const byName = new Map<string, number>()
    for (const ex of Object.values(extras)) {
      const name = ex.swap?.with.trim()
      if (!ex.swap || !name) continue
      byName.set(name, (byName.get(name) ?? 0) + (ex.swap.dir === 'took' ? 1 : -1))
    }
    return [...byName].filter(([, n]) => n !== 0).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
  }, [extras])

  if (monthSwaps.length === 0 && balances.length === 0) return null
  return (
    <section className="shifts__panel" aria-label="แลกเวร">
      <h2>แลกเวร</h2>
      {balances.length > 0 && (
        <ul className="swap-balance">
          {balances.map(([name, n]) => (
            <li key={name} className={n > 0 ? 'is-owed' : 'is-owing'}>
              {n > 0 ? <><strong>{name}</strong> ติดเวรเรา {n} เวร</> : <>เราติดเวร <strong>{name}</strong> {-n} เวร</>}
            </li>
          ))}
        </ul>
      )}
      {monthSwaps.length > 0 && (
        <ul className="swap-list">
          {monthSwaps.map((k) => (
            <li key={k}>
              <button type="button" onClick={() => onOpenDay(k)}>
                <span>{shortDate(k)}</span>
                <strong>{swapLabel(extras[k].swap!)}</strong>
                <Icon name="chevronRight" size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="shifts__section-hint">นับยอดจากทุกเดือน · แลกกับคนเดิม 2 ทาง ยอดจะหักกันเอง</p>
    </section>
  )
}

// ── Export to the phone's calendar ───────────────────────────────────────────

const REMIND_OPTIONS = [
  { value: 0, label: 'ไม่เตือน' },
  { value: 30, label: '30 นาที' },
  { value: 60, label: '1 ชม.' },
  { value: 120, label: '2 ชม.' },
  { value: 180, label: '3 ชม.' },
]

export function CalendarExport({ shifts, extras, month, caseTitle }: {
  shifts: ShiftMap
  extras: ExtrasMap
  /** First day of the month on display */
  month: Date
  caseTitle: (id: string) => string | undefined
}) {
  const [months, setMonths] = useState(1)
  const [remind, setRemind] = useState(60)
  const [includeOff, setIncludeOff] = useState(false)
  const [done, setDone] = useState<string | null>(null)

  const keys = useMemo(() => {
    const end = new Date(month.getFullYear(), month.getMonth() + months, 1)
    const out: string[] = []
    for (let d = month; d < end; d = addDays(d, 1)) out.push(dayKey(d))
    return out
  }, [month, months])
  const { text, events } = useMemo(
    () => buildIcs(shifts, extras, { keys, remindMinutes: remind, includeOff, caseTitle }),
    [shifts, extras, keys, remind, includeOff, caseTitle],
  )

  const exportFile = async () => {
    const stamp = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}`
    await saveIcs(text, `ตารางเวร-${stamp}.ics`)
    setDone(`ส่งออก ${events} รายการแล้ว — เปิดไฟล์แล้วกด "เพิ่มทั้งหมด" ในแอปปฏิทิน`)
  }

  return (
    <section className="shifts__panel" aria-label="ส่งออกไปปฏิทินมือถือ">
      <h2>ใส่เวรลงปฏิทินมือถือ</h2>
      <p className="shifts__section-hint">
        ได้ไฟล์ .ics เปิดด้วยปฏิทินของ iPhone หรือ Google Calendar · ตั้งให้ปฏิทินเตือนก่อนขึ้นเวรได้
      </p>
      <div className="export-form">
        <label>
          <span>ช่วง</span>
          <select value={months} onChange={(e) => setMonths(Number(e.target.value))}>
            <option value={1}>เดือนนี้</option>
            <option value={2}>เดือนนี้ + เดือนหน้า</option>
            <option value={3}>3 เดือน</option>
          </select>
        </label>
        <label>
          <span>เตือนก่อนเวร</span>
          <select value={remind} onChange={(e) => setRemind(Number(e.target.value))}>
            {REMIND_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </label>
        <label className="export-form__check">
          <input type="checkbox" checked={includeOff} onChange={(e) => setIncludeOff(e.target.checked)} />
          <span>ใส่วัน OFF ด้วย</span>
        </label>
      </div>
      <button type="button" className="shifts__action" onClick={() => void exportFile()} disabled={events === 0}>
        <Icon name="calendar" size={18} /> {events ? `ส่งออก ${events} รายการ` : 'ช่วงนี้ยังไม่มีเวร'}
      </button>
      {done && <p className="shifts__section-hint" role="status">{done}</p>}
      <p className="shifts__section-hint">
        Google Calendar ใช้การเตือนตามที่ตั้งไว้ในปฏิทินเอง · ถ้าแก้เวรทีหลัง ให้ส่งออกใหม่แล้วลบรายการเก่าในปฏิทิน
      </p>
    </section>
  )
}

// ── Roster to the Claude widget on Android ──────────────────────────────────

const ON_ANDROID = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent)
const ON_IOS = typeof navigator !== 'undefined'
  && (/iPhone|iPad|iPod/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1))

/**
 * The widget "ตารางเวร" (claude-widget-roster/) can't read the cloud, so the roster goes to it through
 * the share sheet: the widget replaces the days of the range with what it gets. Elsewhere the text is copied,
 * to paste into the widget's own box. Hidden on iPhone, where the widget doesn't exist.
 */
export function WidgetSend({ shifts }: { shifts: ShiftMap }) {
  const [done, setDone] = useState<string | null>(null)
  if (ON_IOS) return null

  const send = async () => {
    const now = new Date()
    const from = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    const { text, days } = widgetRosterText(shifts, from)
    const until = addDays(from, days - 1).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' })
    if (ON_ANDROID && typeof navigator.share === 'function') {
      try {
        await navigator.share({ text })
        setDone(`ส่งเวรวันนี้ถึง ${until} แล้ว`)
        return
      } catch (err) {
        if ((err as DOMException)?.name === 'AbortError') return
      }
    }
    setDone(await copyText(text)
      ? `คัดลอกเวรวันนี้ถึง ${until} แล้ว · แตะปุ่มดินสอบนวิดเจ็ตแล้ววาง`
      : 'คัดลอกไม่ได้ ลองเปิดแอปใน Chrome')
  }

  return (
    <section className="shifts__panel" aria-label="ส่งเวรไปวิดเจ็ต">
      <h2>วิดเจ็ตเวรบน Android</h2>
      <p className="shifts__section-hint">
        วิดเจ็ต "ตารางเวร" ของแอป Claude ไม่ได้ดึงเวรจากแอปเอง · กดส่งแล้วเลือก "ตารางเวร" ในเมนูแชร์ · แก้เวรเมื่อไรให้ส่งใหม่
      </p>
      <button type="button" className="shifts__action" onClick={() => void send()}>
        <Icon name="upload" size={18} /> ส่งเวรไปวิดเจ็ต
      </button>
      {done && <p className="shifts__section-hint" role="status">{done}</p>}
    </section>
  )
}

// ── Leave balance ────────────────────────────────────────────────────────────

const MONTHS = Array.from({ length: 12 }, (_, m) => new Date(2000, m, 1).toLocaleDateString('th-TH', { month: 'long' }))

/** Leave used and left in the leave year of the month on display; allowances are editable */
export function LeaveSection({ shifts, extras, leave, month, onChange, onOpenDay }: {
  shifts: ShiftMap
  extras: ExtrasMap
  leave: LeaveSettings
  month: Date
  onChange: (leave: LeaveSettings) => void
  onOpenDay: (key: string) => void
}) {
  const [editing, setEditing] = useState(false)
  const year = leaveYear(month, leave.yearStart)
  const taken = leaveDays(shifts, extras, year.from, year.to)

  return (
    <section className="shifts__panel" aria-label="วันลา">
      <div className="shifts__pay-head">
        <h2>วันลา · {year.label}</h2>
        <button type="button" className="shifts__pay-edit" onClick={() => setEditing((v) => !v)} aria-expanded={editing}>
          <Icon name={editing ? 'check' : 'pencil'} size={15} /> {editing ? 'เสร็จ' : 'แก้ไขสิทธิ์'}
        </button>
      </div>
      <ul className="leave-list">
        {LEAVE_TYPES.map((l) => {
          const used = taken[l.id].length
          const quota = leave[l.id]
          const left = quota - used
          return (
            <li key={l.id} style={{ '--leave-color': l.color } as React.CSSProperties}>
              <div className="leave-list__head">
                <strong>{l.label}</strong>
                <span className={left < 0 ? 'is-over' : ''}>
                  ใช้ {used} / {quota} วัน · {left >= 0 ? `เหลือ ${left}` : `เกิน ${-left}`}
                </span>
              </div>
              <span className="leave-list__bar" aria-hidden="true">
                <span style={{ width: `${quota > 0 ? Math.min(100, (used / quota) * 100) : used ? 100 : 0}%` }} />
              </span>
              {used > 0 && (
                <div className="leave-list__days">
                  {taken[l.id].map((k) => (
                    <button key={k} type="button" onClick={() => onOpenDay(k)}>{shortDate(k)}</button>
                  ))}
                </div>
              )}
            </li>
          )
        })}
      </ul>
      {editing ? (
        <div className="pay-form">
          {LEAVE_TYPES.map((l) => (
            <label key={l.id}>
              <span>{l.label}</span>
              <span className="pay-form__input">
                <NumberInput value={leave[l.id]} max={366} step="0.5" onChange={(v) => onChange({ ...leave, [l.id]: v })} />
                <small>วัน/ปี</small>
              </span>
            </label>
          ))}
          <label>
            <span>ปีวันลาเริ่มเดือน</span>
            <span className="pay-form__input">
              <select value={leave.yearStart} onChange={(e) => onChange({ ...leave, yearStart: Number(e.target.value) })}>
                {MONTHS.map((name, i) => <option key={name} value={i + 1}>{name}{i === 9 ? ' (ปีงบประมาณ)' : ''}</option>)}
              </select>
            </span>
          </label>
        </div>
      ) : (
        <p className="shifts__section-hint">แตะวัน OFF ในตาราง แล้วเลือกว่าเป็นลาพักร้อน ลาป่วย หรือลากิจ</p>
      )}
    </section>
  )
}
