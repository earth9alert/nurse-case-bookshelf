import { useCallback, useEffect, useRef, useState } from 'react'
import { Icon } from './Icon'
import { SeasonThumb } from './SeasonScene'
import { daysBetween, type OwnLook } from '../season/calendar'
import { LOOKS, SHOWN_AT } from '../season/looks'
import {
  daysIn, dropDay, fullTitle, isSealed, lettersOn, MAX_DAYS, MAX_NOTE, MAX_TITLE, nextOf, putDay, yearsOn,
  type DayDraft, type OurDay, type OurDaysDoc,
} from '../utils/ourDays'

const KINDS: OwnLook[] = ['birthday', 'anniversary', 'ourday']
const HINTS: Record<OwnLook, string> = { birthday: 'เช่น วันเกิดแม่', anniversary: 'เช่น แต่งงาน', ourday: 'เช่น วันแรกที่เจอกัน' }
const MONTHS = Array.from({ length: 12 }, (_, i) => new Date(2000, i, 1).toLocaleDateString('th-TH', { month: 'long' }))

const dateText = (d: Pick<OurDay, 'month' | 'day'>) => `${d.day} ${MONTHS[d.month - 1]}`

function untilText(d: OurDay, today: Date): string {
  const next = nextOf(d, today), days = daysBetween(today, next), years = d.kind === 'birthday' ? null : yearsOn(d, next)
  const when = days === 0 ? 'วันนี้' : days === 1 ? 'พรุ่งนี้' : `อีก ${days} วัน`
  return years ? `${when} ครบ ${years} ปี` : when
}

/** Her own days: a list, and one of them at a time to write. A letter once sealed is not shown here. */
export function OurDaysSettings({ value, onChange, herName, dark, onClose }: {
  value: OurDaysDoc
  onChange: (fn: (prev: OurDaysDoc) => OurDaysDoc) => void
  /** For the name of her own birthday */
  herName: string
  dark: boolean
  onClose: () => void
}) {
  const [now] = useState(() => new Date())
  /** The day being written: an id, or 'new' */
  const [editing, setEditing] = useState<string | null>(() => (value.days.length ? null : 'new'))
  const headRef = useRef<HTMLHeadingElement>(null)
  /** Asked before what was typed is lost */
  const leaveRef = useRef<() => boolean>(() => true)
  const day = value.days.find((d) => d.id === editing)

  const back = useCallback(() => {
    if (!leaveRef.current()) return
    leaveRef.current = () => true
    if (editing && value.days.length) setEditing(null)
    else onClose()
  }, [editing, value.days.length, onClose])

  useEffect(() => { headRef.current?.focus() }, [editing])

  useEffect(() => {
    const from = document.activeElement
    return () => { if (from instanceof HTMLElement) from.focus({ preventScroll: true }) }
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopImmediatePropagation()
      back()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [back])

  const done = () => { leaveRef.current = () => true; setEditing(null) }
  const sorted = [...value.days].sort((a, b) => nextOf(a, now).getTime() - nextOf(b, now).getTime())

  return (
    <div className="pinlock pinlock--settings" role="dialog" aria-modal="true" aria-labelledby="ourdays-title">
      <div className="pinlock__inner ourdays">
        <div className="pinlock__bar">
          {editing && value.days.length > 0 && (
            <button type="button" className="icon-btn" onClick={back} aria-label="กลับไปรายการ"><Icon name="arrowLeft" size={20} /></button>
          )}
          <h2 id="ourdays-title" ref={headRef} tabIndex={-1}>{!editing ? 'วันพิเศษของเรา' : day ? 'แก้วันพิเศษ' : 'เพิ่มวันพิเศษ'}</h2>
          <button type="button" className="icon-btn" onClick={() => { if (leaveRef.current()) onClose() }} aria-label="ปิด"><Icon name="x" size={20} /></button>
        </div>

        {editing ? (
          <DayForm
            key={editing}
            day={day}
            herName={herName}
            now={now}
            dark={dark}
            leaveRef={leaveRef}
            onSave={(draft, note) => { onChange((doc) => putDay(doc, day?.id ?? crypto.randomUUID(), draft, note)); done() }}
            onDelete={day && (() => {
              if (!window.confirm(`ลบ${fullTitle(day)}${day.note ? 'และจดหมายของวันนี้' : ''}ใช่ไหม?`)) return
              onChange((doc) => dropDay(doc, day.id))
              done()
            })}
          />
        ) : (
          <>
            <ul className="ourdays__list">
              {sorted.map((d) => (
                <li key={d.id}>
                  <button type="button" onClick={() => setEditing(d.id)}>
                    <span className="ourdays__art"><SeasonThumb look={d.kind} phase={SHOWN_AT[d.kind] ?? 'day'} dark={dark} date={now} years={yearsOn(d, nextOf(d, now))} /></span>
                    <span className="ourdays__text">
                      <strong>{fullTitle(d)}</strong>
                      <span>{dateText(d)} ({untilText(d, now)})</span>
                      <small>
                        {!d.note ? 'ยังไม่มีจดหมาย' : <><Icon name="mail" size={15} /> {!isSealed(d) ? 'จดหมายเปิดอ่านแล้ว' : lettersOn([d], now).length ? 'จดหมายเปิดได้แล้วที่หน้าหลัก' : 'จดหมายปิดผนึกอยู่'}</>}
                      </small>
                    </span>
                    <Icon name="chevronRight" size={18} />
                  </button>
                </li>
              ))}
            </ul>
            <button type="button" className="shifts__action" onClick={() => setEditing('new')} disabled={value.days.length >= MAX_DAYS}>
              <Icon name="plus" size={18} /> เพิ่มวันพิเศษ
            </button>
            <p className="pinset__note">พอถึงวัน หน้าหลักจะเป็นภาพของวันนั้นทั้งวัน แม้ปิดรูปลักษณ์ตามฤดูกาลไว้ เก็บไว้กับบัญชีนี้ สมาชิกคนอื่นไม่เห็น</p>
          </>
        )}
      </div>
    </div>
  )
}

function DayForm({ day, herName, now, dark, leaveRef, onSave, onDelete }: {
  day: OurDay | undefined
  herName: string
  now: Date
  dark: boolean
  leaveRef: React.RefObject<() => boolean>
  onSave: (draft: DayDraft, note?: string) => void
  onDelete?: () => void
}) {
  const [draft, setDraft] = useState<DayDraft>(day ?? { kind: 'birthday', title: '', month: now.getMonth() + 1, day: now.getDate(), year: null })
  /** The new letter, or null while the one already there stays */
  const [note, setNote] = useState<string | null>(day?.note ? null : '')
  const set = (patch: Partial<DayDraft>) => setDraft((d) => {
    const next = { ...d, ...patch }
    return { ...next, day: Math.min(next.day, daysIn(next.month)) }
  })

  // Left empty, the two we can guess name themselves
  const guess = draft.kind === 'birthday' ? `วันเกิด${herName}` : draft.kind === 'anniversary' ? 'วันครบรอบของเรา' : ''
  const title = draft.title.trim() || guess
  const thisYear = now.getFullYear()

  useEffect(() => {
    leaveRef.current = () => !note?.trim() || window.confirm('ยังไม่ได้บันทึกจดหมาย ออกโดยไม่บันทึกใช่ไหม?')
  }, [leaveRef, note])

  return (
    <form
      className="ourdays__form"
      onSubmit={(e) => {
        e.preventDefault()
        if (title) onSave({ ...draft, title, year: draft.kind === 'birthday' ? null : draft.year }, note === null || (!note.trim() && !day?.note) ? undefined : note)
      }}
    >
      <fieldset className="ourdays__kinds">
        <legend>ภาพของวันนั้น</legend>
        {KINDS.map((k) => (
          <label key={k} className="season-card">
            <input type="radio" name="our-kind" checked={draft.kind === k} onChange={() => set({ kind: k })} />
            <span className="season-card__art">
              <SeasonThumb look={k} phase={SHOWN_AT[k] ?? 'day'} dark={dark} date={now} years={k === 'anniversary' ? (draft.year && yearsOn(draft, nextOf(draft, now))) || null : null} />
              <Icon name="check" size={16} />
            </span>
            <strong>{LOOKS[k].name}</strong>
          </label>
        ))}
      </fieldset>

      <label className="auth__field">
        <span>ชื่อวัน</span>
        <input value={draft.title} onChange={(e) => set({ title: e.target.value })} maxLength={MAX_TITLE} placeholder={guess || HINTS[draft.kind]} aria-describedby={guess ? 'our-guess' : undefined} />
        {guess && !draft.title.trim() && <small id="our-guess">เว้นไว้จะใช้ชื่อ “{guess}”</small>}
      </label>

      <div className={`ourdays__date${draft.kind === 'birthday' ? ' is-short' : ''}`}>
        <label className="pinset__field">
          <span>วันที่</span>
          <select value={draft.day} onChange={(e) => set({ day: Number(e.target.value) })}>
            {Array.from({ length: daysIn(draft.month) }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
          </select>
        </label>
        <label className="pinset__field">
          <span>เดือน</span>
          <select value={draft.month} onChange={(e) => set({ month: Number(e.target.value) })}>
            {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </select>
        </label>
        {draft.kind !== 'birthday' && (
          <label className="pinset__field">
            <span>เริ่มนับปี</span>
            <select value={draft.year ?? ''} onChange={(e) => set({ year: Number(e.target.value) || null })}>
              <option value="">ไม่นับ</option>
              {Array.from({ length: 80 }, (_, i) => thisYear - i).map((y) => <option key={y} value={y}>{y + 543}</option>)}
            </select>
          </label>
        )}
      </div>

      {note === null && day ? (
        <div className="ourdays__sealed">
          <Icon name="mail" size={22} />
          {isSealed(day)
            ? <p><strong>มีจดหมายปิดผนึกอยู่</strong><span>{lettersOn([{ ...day, ...draft }], now).length ? 'เปิดได้แล้วที่หน้าหลัก' : `เปิดได้จากหน้าหลักในวันที่ ${dateText(draft)}`}</span></p>
            : <p><strong>จดหมายที่เปิดแล้ว</strong><span className="ourdays__read">{day.note}</span></p>}
          <button type="button" className="shifts__action shifts__action--ghost" onClick={() => setNote('')}>เขียนฉบับใหม่</button>
        </div>
      ) : (
        <label className="auth__field sweet__field">
          <span>จดหมายถึงวันนั้น (ไม่ใส่ก็ได้)</span>
          <textarea value={note ?? ''} onChange={(e) => setNote(e.target.value)} maxLength={MAX_NOTE} rows={6} placeholder="เขียนไว้ล่วงหน้า พอบันทึกแล้วจะปิดผนึกจนถึงวันนั้น" />
          {day?.note
            ? <small>จะใช้แทนฉบับเดิมเมื่อบันทึก ถ้าเว้นว่างไว้จะเอาฉบับเดิมออก <button type="button" className="ourdays__link" onClick={() => setNote(null)}>เก็บฉบับเดิม</button></small>
            : <small>บันทึกแล้วจะไม่แสดงข้อความในหน้านี้อีกจนกว่าจะเปิดอ่าน ลงชื่อท้ายจดหมายตามที่ตั้งไว้ในข้อความจากแฟน</small>}
        </label>
      )}

      <button type="submit" className="shifts__action" disabled={!title}>บันทึก</button>
      {onDelete && <button type="button" className="shifts__action shifts__action--ghost pinset__off" onClick={onDelete}>ลบวันพิเศษนี้</button>}
    </form>
  )
}
