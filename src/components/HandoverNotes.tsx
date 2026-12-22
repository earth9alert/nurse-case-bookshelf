import { useEffect, useMemo, useState } from 'react'
import { Icon } from './Icon'
import { ToolArt } from './ToolArt'
import { DocSyncStatus } from './DocSyncStatus'
import type { CloudDocStatus } from '../hooks/useCloudDoc'
import { dayKey, SHIFTS, type ShiftMap } from '../utils/shifts'
import { keyDate } from '../utils/license'
import { copyText } from '../utils/copyText'
import {
  MAX_NOTES, isBlankNote, newNote, newTodo, noteHasId, noteText, shiftLabel, sortNotes,
  type HandoverDoc, type HandoverNote, type HandoverShift,
} from '../utils/handover'

const WORK_SHIFTS = SHIFTS.filter((s) => s.code !== 'off')
const dateLabel = (key: string) => keyDate(key).toLocaleDateString('th-TH', { weekday: 'short', day: 'numeric', month: 'short' })

/** Today's shift on the roster; with two, the one on now */
function shiftNow(shifts: ShiftMap, today: string): HandoverShift {
  const codes = (shifts[today] ?? []).filter((c) => c !== 'off') as HandoverShift[]
  if (codes.length <= 1) return codes[0] ?? ''
  const hour = new Date().getHours()
  const on = WORK_SHIFTS.find((s) => codes.includes(s.code as HandoverShift) && hour >= s.start && hour < s.end)
  return (on?.code as HandoverShift | undefined) ?? codes[codes.length - 1]
}

/** What the next shift needs to know: work left, broken equipment, things to restock */
export function HandoverNotes({ doc, status, onChange, shifts, initialOpenId }: {
  doc: HandoverDoc
  status: CloudDocStatus
  onChange: (fn: (prev: HandoverDoc) => HandoverDoc) => void
  shifts: ShiftMap
  /** Note to open on arrival (from a search result) */
  initialOpenId?: string
}) {
  const [openId, setOpenId] = useState<string | null>(initialOpenId ?? null)
  const [todoDraft, setTodoDraft] = useState('')
  const [copied, setCopied] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const notes = doc.notes
  const open = notes.find((n) => n.id === openId)
  const others = useMemo(() => notes.filter((n) => n.id !== openId), [notes, openId])

  const patch = (id: string, fn: (n: HandoverNote) => HandoverNote) =>
    onChange((prev) => ({ notes: prev.notes.map((n) => (n.id === id ? { ...fn(n), updatedAt: new Date().toISOString() } : n)) }))

  // A note opened but never written in does not outlive the page
  useEffect(() => () => onChange((prev) => (prev.notes.some(isBlankNote) ? { notes: prev.notes.filter((n) => !isBlankNote(n)) } : prev)), [onChange])

  const close = () => {
    if (open && isBlankNote(open)) onChange((prev) => ({ notes: prev.notes.filter((n) => n.id !== open.id) }))
    setOpenId(null)
    setTodoDraft('')
    setConfirmDelete(false)
    setCopied(false)
  }

  const create = () => {
    const today = dayKey(new Date())
    const note = newNote(today, shiftNow(shifts, today), notes.find((n) => !isBlankNote(n)))
    onChange((prev) => ({ notes: sortNotes([note, ...prev.notes.filter((n) => !isBlankNote(n))]).slice(0, MAX_NOTES) }))
    setOpenId(note.id)
    setTodoDraft('')
    setConfirmDelete(false)
  }

  const addTodo = () => {
    const text = todoDraft.trim()
    if (!open || !text || open.todos.length >= 50) return
    patch(open.id, (n) => ({ ...n, todos: [...n.todos, newTodo(text)] }))
    setTodoDraft('')
  }

  const copyNote = async (n: HandoverNote) => {
    if (await copyText(noteText(n, dateLabel(n.date)))) {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    }
  }

  return (
    <main className="app-main shifts handover" id="main">
      <div className="shifts__card handover__top">
        <button type="button" className="shifts__action" onClick={open ? close : create}>
          {open ? <><Icon name="check" size={18} /> เสร็จ</> : <><Icon name="plus" size={18} /> เขียนส่งเวร</>}
        </button>
        <p className="handover__privacy"><Icon name="lock" size={14} /> เรื่องห้องและของ ไม่ใส่ชื่อหรือ HN ของคนไข้</p>
        <DocSyncStatus status={status} />
      </div>

      {open && (
        <section className="shifts__panel handover__editor" aria-label="ส่งเวร">
          <div className="handover__when">
            <label>
              <span>วันที่</span>
              <input type="date" value={open.date} onChange={(e) => e.target.value && patch(open.id, (n) => ({ ...n, date: e.target.value }))} />
            </label>
            <fieldset className="handover__shift">
              <legend>เวร</legend>
              {WORK_SHIFTS.map((s) => (
                <button
                  key={s.code}
                  type="button"
                  aria-pressed={open.shift === s.code}
                  className={open.shift === s.code ? 'is-active' : ''}
                  onClick={() => patch(open.id, (n) => ({ ...n, shift: n.shift === s.code ? '' : (s.code as HandoverShift) }))}
                >
                  {s.label}
                </button>
              ))}
            </fieldset>
          </div>

          <h2>งานค้าง</h2>
          {open.todos.length > 0 && (
            <ul className="handover__todos">
              {open.todos.map((t) => (
                <li key={t.id} className={t.done ? 'is-done' : ''}>
                  <label>
                    <input
                      type="checkbox"
                      checked={t.done}
                      onChange={(e) => patch(open.id, (n) => ({ ...n, todos: n.todos.map((x) => (x.id === t.id ? { ...x, done: e.target.checked } : x)) }))}
                    />
                    <span>{t.text}</span>
                  </label>
                  <button
                    type="button"
                    className="handover__todo-x"
                    aria-label={`ลบ ${t.text}`}
                    onClick={() => patch(open.id, (n) => ({ ...n, todos: n.todos.filter((x) => x.id !== t.id) }))}
                  >
                    <Icon name="x" size={16} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <form
            className="handover__todo-add"
            onSubmit={(e) => {
              e.preventDefault()
              addTodo()
            }}
          >
            <input type="text" value={todoDraft} maxLength={300} placeholder="เช่น ส่งเซ็ต lap ไปนึ่ง" aria-label="งานค้างใหม่" onChange={(e) => setTodoDraft(e.target.value)} />
            <button type="submit" className="shifts__action" disabled={!todoDraft.trim() || open.todos.length >= 50} aria-label="เพิ่มงานค้าง">
              <Icon name="plus" size={18} />
            </button>
          </form>

          <label className="handover__field">
            <span>เครื่องมือ / เครื่องที่มีปัญหา</span>
            <textarea rows={2} value={open.equipment} maxLength={2000} placeholder="เช่น จอ lap ห้อง 3 ภาพกระพริบ แจ้งช่างแล้ว" onChange={(e) => patch(open.id, (n) => ({ ...n, equipment: e.target.value }))} />
          </label>
          <label className="handover__field">
            <span>ของที่ต้องเติม / สั่ง</span>
            <textarea rows={2} value={open.restock} maxLength={2000} placeholder="เช่น Vicryl 2-0 เหลือ 2 ซอง" onChange={(e) => patch(open.id, (n) => ({ ...n, restock: e.target.value }))} />
          </label>
          <label className="handover__field">
            <span>อื่น ๆ</span>
            <textarea rows={3} value={open.other} maxLength={3000} placeholder="เรื่องที่เวรต่อไปควรรู้" onChange={(e) => patch(open.id, (n) => ({ ...n, other: e.target.value }))} />
          </label>

          {noteHasId(open) && (
            <p className="handover__warn" role="alert">
              <Icon name="alert" size={16} /> มีตัวเลขยาวคล้าย HN หรือเบอร์โทร ถ้าเป็นข้อมูลคนไข้ให้ลบออก
            </p>
          )}

          <div className="handover__actions">
            <button type="button" className="shifts__action shifts__action--ghost" disabled={isBlankNote(open)} onClick={() => copyNote(open)}>
              <Icon name={copied ? 'check' : 'copy'} size={18} /> {copied ? 'คัดลอกแล้ว' : 'คัดลอกไปวางในแชต'}
            </button>
            <button
              type="button"
              className={`surgeon__delete${confirmDelete ? ' is-confirm' : ''}`}
              onClick={() => {
                if (!confirmDelete) {
                  setConfirmDelete(true)
                  return
                }
                onChange((prev) => ({ notes: prev.notes.filter((n) => n.id !== open.id) }))
                setOpenId(null)
                setConfirmDelete(false)
              }}
            >
              <Icon name="trash" size={16} /> {confirmDelete ? 'แตะอีกครั้งเพื่อลบ' : 'ลบ'}
            </button>
          </div>
        </section>
      )}

      {!open && notes.length === 0 && (
        <section className="shifts__panel handover__empty">
          <span className="tool-empty__art" aria-hidden="true"><ToolArt tool="handover" size={64} /></span>
          <h2>จดสิ่งที่เวรต่อไปต้องรู้</h2>
          <p className="shifts__section-hint">งานค้าง เครื่องที่เสีย ของที่ต้องเติม แล้วคัดลอกไปวางในแชตกลุ่มได้ งานที่ยังไม่เสร็จจะยกไปส่งเวรครั้งถัดไปให้เอง</p>
        </section>
      )}

      {others.length > 0 && (
        <section className="handover__past" aria-label="ส่งเวรก่อนหน้า">
          <h2 className="handover__past-title">{open ? 'ครั้งก่อน ๆ' : 'ส่งเวรล่าสุด'}</h2>
          <ul>
            {others.map((n) => {
              const left = n.todos.filter((t) => t.text.trim() && !t.done).length
              const preview = [n.equipment, n.restock, n.other].map((s) => s.trim()).find(Boolean)
              return (
                <li key={n.id}>
                  <button
                    type="button"
                    className="handover__card"
                    onClick={() => {
                      close()
                      setOpenId(n.id)
                    }}
                  >
                    <span className="handover__card-head">
                      <strong>{dateLabel(n.date)}</strong>
                      {n.shift && <span className="surgeon__tag">เวร{shiftLabel(n.shift)}</span>}
                      <span className={`handover__left${left ? '' : ' is-clear'}`}>{left ? `ค้าง ${left}` : 'ไม่มีงานค้าง'}</span>
                    </span>
                    {preview && <span className="handover__preview">{preview}</span>}
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </main>
  )
}
