import { useId } from 'react'
import { formatMinutes, otMinutes, type OtEntry } from '../utils/shifts'

/** Times, room, surgeon and procedure for each OT case of a day (all optional) */
export function OtCaseLog({ count, log, surgeonNames, procNames, onChange }: {
  count: number
  log: OtEntry[]
  /** Suggestions from the surgeon notes */
  surgeonNames: string[]
  /** Suggestions from the bookshelf's case titles */
  procNames: string[]
  onChange: (log: OtEntry[]) => void
}) {
  const id = useId()
  const set = (i: number, patch: Partial<OtEntry>) => {
    const next = Array.from({ length: Math.max(log.length, i + 1) }, (_, j) => ({ ...log[j] }))
    next[i] = { ...next[i], ...patch }
    onChange(next)
  }
  const total = log.slice(0, count).reduce((sum, e) => sum + (otMinutes(e) ?? 0), 0)

  return (
    <div className="ot-log">
      <datalist id={`${id}-surgeons`}>
        {surgeonNames.map((n) => <option key={n} value={n} />)}
      </datalist>
      <datalist id={`${id}-procs`}>
        {procNames.map((n) => <option key={n} value={n} />)}
      </datalist>
      {Array.from({ length: count }, (_, i) => {
        const e = log[i] ?? {}
        const mins = otMinutes(e)
        return (
          <fieldset key={i} className="ot-log__case">
            <legend>
              เคส OT {count > 1 ? i + 1 : ''}
              {mins != null && <span className="ot-log__dur">{formatMinutes(mins)}</span>}
            </legend>
            <div className="ot-log__times">
              <label>
                <span>เริ่ม</span>
                <input type="time" value={e.start ?? ''} onChange={(ev) => set(i, { start: ev.target.value || undefined })} />
              </label>
              <label>
                <span>เสร็จ</span>
                <input type="time" value={e.end ?? ''} onChange={(ev) => set(i, { end: ev.target.value || undefined })} />
              </label>
              <label className="ot-log__room">
                <span>ห้อง</span>
                <input type="text" value={e.room ?? ''} maxLength={40} placeholder="OR 3" onChange={(ev) => set(i, { room: ev.target.value })} />
              </label>
            </div>
            <label className="ot-log__wide">
              <span>หมอ</span>
              <input type="text" list={`${id}-surgeons`} value={e.surgeon ?? ''} maxLength={80} placeholder="ชื่อหมอ" onChange={(ev) => set(i, { surgeon: ev.target.value })} />
            </label>
            <label className="ot-log__wide">
              <span>หัตถการ</span>
              <input type="text" list={`${id}-procs`} value={e.proc ?? ''} maxLength={120} placeholder="เช่น Appendectomy" onChange={(ev) => set(i, { proc: ev.target.value })} />
            </label>
          </fieldset>
        )
      })}
      {count > 1 && total > 0 && <p className="day-extra__note">รวมเวลา OT case {formatMinutes(total)}</p>}
      <p className="day-extra__note">ไม่ต้องกรอกครบทุกช่อง · ใช้ทำใบสรุปเบิก OT</p>
    </div>
  )
}
