import { useState } from 'react'
import { Icon } from './Icon'
import {
  hoursText, SHIFTS, shiftHours, shiftName, timeFromClock, timeRule, toHHMM, USUAL_TIMES,
  type ShiftTimes as Times, type WorkCode,
} from '../utils/shifts'

/** Rounds most wards work, to start from */
const ROUNDS: { label: string; times: Times }[] = [
  { label: '08–16–24–08', times: { morning: { start: 8, end: 16 }, afternoon: { start: 16, end: 24 }, night: { start: 24, end: 32 } } },
  { label: '07–18–24–07', times: USUAL_TIMES },
]

const sameTimes = (a: Times, b: Times) => (Object.keys(a) as WorkCode[]).every((c) => a[c].start === b[c].start && a[c].end === b[c].end)

/** One shift's start and end, passed on once the two make sense together (null: they do not) */
function TimeRow({ code, value, onChange }: { code: WorkCode; value: Times[WorkCode]; onChange: (t: Times[WorkCode] | null) => void }) {
  const [draft, setDraft] = useState({ start: toHHMM(value.start), end: toHHMM(value.end) })
  const fits = timeFromClock(code, draft.start, draft.end)
  const set = (next: typeof draft) => {
    setDraft(next)
    onChange(timeFromClock(code, next.start, next.end))
  }
  const name = shiftName(code)
  return (
    <div className={`ward-time tone-${code}`}>
      <span className="ward-time__name">{name}</span>
      <small>{fits ? `${hoursText(fits.end - fits.start)} ชม.` : ''}</small>
      <input type="time" className="end-time__input" value={draft.start} aria-label={`${name}เริ่ม`} onChange={(e) => set({ ...draft, start: e.target.value })} />
      <span>ถึง</span>
      <input type="time" className="end-time__input" value={draft.end} aria-label={`${name}ลง`} onChange={(e) => set({ ...draft, end: e.target.value })} />
      {!fits && <p className="ward-time__bad" role="alert">{timeRule(code)}</p>}
    </div>
  )
}

/**
 * The hours of each shift where this person works: asked before the first use, since every total,
 * the calendar and the reminders are counted from them.
 */
export function ShiftTimes({ times, onChange }: { times: Times | undefined; onChange: (times: Times) => void }) {
  const [editing, setEditing] = useState(false)
  /** The first time: kept here until confirmed as a whole */
  const [draft, setDraft] = useState<Times>(USUAL_TIMES)
  const [bad, setBad] = useState<WorkCode[]>([])
  /** Starts the rows over when a whole round is picked */
  const [round, setRound] = useState(0)
  const now = times ?? draft
  const open = editing || !times
  const change = times ? onChange : setDraft

  return (
    <section className="shifts__panel" aria-label="เวลาเข้าเวร">
      <div className="shifts__pay-head">
        <h2>{times ? 'เวลาเข้าเวร' : 'ที่ทำงานเข้าเวรกี่โมง'}</h2>
        {times && (
          <button type="button" className="shifts__pay-edit" onClick={() => { setEditing(!editing); setBad([]) }} aria-expanded={editing}>
            <Icon name={editing ? 'check' : 'pencil'} size={15} /> {editing ? 'เสร็จ' : 'แก้เวลา'}
          </button>
        )}
      </div>

      {open ? (
        <>
          <p className="shifts__section-hint">
            ใช้คิดชั่วโมง เงิน ปฏิทิน และการเตือน · {times ? 'แก้แล้วมีผลกับทุกเดือน' : 'แก้ทีหลังได้'}
          </p>
          <div className="team-picker" role="group" aria-label="เลือกรอบเวลา">
            {ROUNDS.map((r) => (
              <button
                key={r.label}
                type="button"
                aria-pressed={sameTimes(now, r.times)}
                className={sameTimes(now, r.times) ? 'is-active' : ''}
                onClick={() => {
                  change(r.times)
                  setRound(round + 1)
                  setBad([])
                }}
              >
                {r.label}
              </button>
            ))}
          </div>
          <div className="ward-times">
            {(Object.keys(now) as WorkCode[]).map((code) => (
              <TimeRow
                key={`${code}-${round}`}
                code={code}
                value={now[code]}
                onChange={(t) => {
                  setBad([...bad.filter((c) => c !== code), ...(t ? [] : [code])])
                  if (t) change({ ...now, [code]: t })
                }}
              />
            ))}
          </div>
          <p className="shifts__section-hint">
            เวรดึกนับเป็นของคืนวันนั้น: ดึกวันที่ 5 คือคืนวันที่ 5 ต่อเช้าวันที่ 6
          </p>
          {!times && <button type="button" className="shifts__action" disabled={bad.length > 0} onClick={() => onChange(now)}>ใช้เวลานี้</button>}
        </>
      ) : (
        <ul className="ward-times__list">
          {SHIFTS.map((s) => (
            <li key={s.code} className={`tone-${s.code}`}><strong>{s.label}</strong> {s.time} <small>{hoursText(shiftHours(s))} ชม.</small></li>
          ))}
        </ul>
      )}
    </section>
  )
}
