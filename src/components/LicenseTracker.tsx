import { useState } from 'react'
import { Icon } from './Icon'
import { DocSyncStatus } from './DocSyncStatus'
import { NumberInput } from './NumberInput'
import type { CloudDocStatus } from '../hooks/useCloudDoc'
import { buildDayEventIcs, saveIcs } from '../utils/ics'
import { dayKey } from '../utils/shifts'
import {
  entriesByYear, isDayKey, newEntry, roundUnits, summarize, thaiDate,
  type CneuEntry, type LicenseDoc,
} from '../utils/license'

const REMIND_OPTIONS = [1, 2, 3, 6, 9, 12]

/** "1.5" → 1.5; anything else → null */
function parseUnits(text: string): number | null {
  const t = text.trim().replace(',', '.')
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(t)) return null
  const n = Number(t)
  return n > 0 && n <= 100 ? roundUnits(n) : null
}

/** Licence expiry and CNEU credits for the current licence period */
export function LicenseTracker({ doc, status, onChange }: {
  doc: LicenseDoc
  status: CloudDocStatus
  onChange: (fn: (prev: LicenseDoc) => LicenseDoc) => void
}) {
  const [editRules, setEditRules] = useState(false)
  const [draft, setDraft] = useState(() => ({ date: dayKey(new Date()), title: '', units: '', provider: '' }))
  const [openId, setOpenId] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)
  const [icsNote, setIcsNote] = useState<string | null>(null)

  const s = summarize(doc)
  const pct = Math.min(100, Math.round((s.earned / doc.required) * 100))
  const groups = entriesByYear(doc.entries)
  const draftUnits = parseUnits(draft.units)
  const canAdd = isDayKey(draft.date) && draft.title.trim() !== '' && draftUnits !== null

  const set = (p: Partial<LicenseDoc>) => onChange((prev) => ({ ...prev, ...p }))
  const patchEntry = (id: string, p: Partial<CneuEntry>) =>
    onChange((prev) => ({ ...prev, entries: prev.entries.map((e) => (e.id === id ? { ...e, ...p } : e)) }))

  const addEntry = () => {
    if (!canAdd || draftUnits === null) return
    const entry: CneuEntry = { ...newEntry(draft.date), title: draft.title.trim().slice(0, 200), units: draftUnits, provider: draft.provider.trim().slice(0, 150) }
    onChange((prev) => ({ ...prev, entries: [...prev.entries, entry] }))
    // Keep the date and provider: several sessions of one meeting are often entered together
    setDraft((d) => ({ ...d, title: '', units: '' }))
  }

  const addToCalendar = async () => {
    if (!doc.expiry) return
    const text = buildDayEventIcs({
      uid: `license-expiry-${doc.expiry}@nurse-case-bookshelf`,
      date: doc.expiry,
      summary: 'ใบประกอบวิชาชีพการพยาบาลหมดอายุ',
      description: `ยื่นต่ออายุให้ทัน · CNEU ต้องครบ ${doc.required} หน่วยในรอบ ${doc.periodYears} ปี`,
      alarmDays: [Math.round(doc.remindMonths * 30.44), 90, 30],
    })
    await saveIcs(text, 'license-expiry.ics')
    setIcsNote('เปิดไฟล์เพื่อเพิ่มลงปฏิทิน · Google Calendar ไม่นำการเตือนในไฟล์ไปใช้ ต้องตั้งเตือนในแอปเอง')
  }

  const statusLine =
    s.daysLeft === null
      ? 'ใส่วันหมดอายุ แล้วจะนับ CNEU ตามรอบใบประกอบ และเตือนก่อนหมดอายุ'
      : s.status === 'expired'
        ? `หมดอายุแล้ว ${-s.daysLeft} วัน`
        : s.daysLeft === 0
          ? 'หมดอายุวันนี้'
          : `เหลืออีก ${s.daysLeft.toLocaleString('th-TH')} วัน${s.daysLeft > 60 ? ` (ราว ${(s.daysLeft / 30.44).toFixed(0)} เดือน)` : ''}`

  return (
    <main className="app-main shifts license" id="main">
      <section className={`shifts__card license__summary is-${s.status}`}>
        <div className="license__meter-head">
          <h2>CNEU รอบนี้</h2>
          <span className="license__score">
            <b>{s.earned.toLocaleString('th-TH')}</b> / {doc.required} หน่วย
          </span>
        </div>
        <div
          className={`license__meter${s.remaining === 0 ? ' is-done' : ''}`}
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={doc.required}
          aria-valuenow={s.earned}
          aria-label={`ได้ CNEU ${s.earned} จาก ${doc.required} หน่วย`}
        >
          <span style={{ width: `${pct}%` }} />
        </div>
        <p className="license__line">
          {s.remaining === 0 ? '✅ ครบตามเกณฑ์แล้ว' : `ยังขาด ${s.remaining} หน่วย`}
          {s.perYear !== null && ` · ต้องเก็บอีกราว ${s.perYear} หน่วยต่อปี`}
          {s.perYear === null && s.remaining > 0 && s.daysLeft !== null && s.daysLeft > 0 && ` · ต้องได้ภายใน ${s.daysLeft} วัน`}
        </p>
        <p className="shifts__section-hint">
          {s.hasExpiry
            ? `นับกิจกรรมตั้งแต่ ${thaiDate(s.from)} ถึง ${thaiDate(s.to)} (รอบใบประกอบ ${doc.periodYears} ปี)`
            : `ยังไม่ได้ใส่วันหมดอายุ · ตอนนี้นับ ${doc.periodYears} ปีล่าสุด (${thaiDate(s.from)} – ${thaiDate(s.to)})`}
        </p>
        <DocSyncStatus status={status} />
      </section>

      <section className="shifts__panel license__card">
        <div className="shifts__pay-head">
          <h2><Icon name="idCard" size={20} /> ใบประกอบวิชาชีพ</h2>
          <button type="button" className="shifts__pay-edit" onClick={() => setEditRules((v) => !v)} aria-expanded={editRules}>
            <Icon name={editRules ? 'check' : 'pencil'} size={15} /> {editRules ? 'เสร็จ' : 'แก้เกณฑ์'}
          </button>
        </div>
        <label className="license__expiry">
          <span>วันหมดอายุ</span>
          <input type="date" value={doc.expiry} onChange={(e) => set({ expiry: isDayKey(e.target.value) ? e.target.value : '' })} />
        </label>
        <p className={`license__status is-${s.status}`}>{statusLine}</p>
        {doc.expiry && (
          <>
            <button type="button" className="shifts__action shifts__action--ghost" onClick={() => void addToCalendar()}>
              <Icon name="calendar" size={18} /> เตือนในปฏิทินมือถือ
            </button>
            {icsNote && <p className="day-extra__note">{icsNote}</p>}
          </>
        )}
        {editRules && (
          <div className="pay-form license__rules">
            <label>
              <span>CNEU ที่ต้องได้</span>
              <span className="pay-form__input">
                <NumberInput value={doc.required} max={500} step="0.5" ariaLabel="จำนวน CNEU ที่ต้องได้" onChange={(v) => v >= 1 && set({ required: roundUnits(v) })} />
                <small>หน่วย</small>
              </span>
            </label>
            <label>
              <span>ในรอบ</span>
              <span className="pay-form__input">
                <NumberInput value={doc.periodYears} max={10} step="1" ariaLabel="รอบใบประกอบ (ปี)" onChange={(v) => v >= 1 && set({ periodYears: Math.round(v) })} />
                <small>ปี</small>
              </span>
            </label>
            <label>
              <span>เตือนก่อนหมดอายุ</span>
              <span className="pay-form__input">
                <select value={doc.remindMonths} onChange={(e) => set({ remindMonths: Number(e.target.value) })}>
                  {REMIND_OPTIONS.map((m) => <option key={m} value={m}>{m} เดือน</option>)}
                </select>
              </span>
            </label>
            <p className="day-extra__note">
              ตั้งไว้ที่ 50 หน่วยใน 5 ปี ตามเกณฑ์ต่ออายุของสภาการพยาบาล ถ้าเกณฑ์เปลี่ยน แก้ตัวเลขตรงนี้ได้ · แอปไม่เก็บเลขที่ใบประกอบ
            </p>
          </div>
        )}
      </section>

      <section className="shifts__panel license__add">
        <h2>บันทึกกิจกรรมที่ได้ CNEU</h2>
        <form
          className="license__form"
          onSubmit={(e) => {
            e.preventDefault()
            addEntry()
          }}
        >
          <label className="license__wide">
            <span>ชื่อการอบรม / ประชุม</span>
            <input type="text" value={draft.title} maxLength={200} placeholder="เช่น ประชุมวิชาการพยาบาลห้องผ่าตัด" onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))} />
          </label>
          <label>
            <span>วันที่</span>
            <input type="date" value={draft.date} onChange={(e) => setDraft((d) => ({ ...d, date: e.target.value }))} />
          </label>
          <label>
            <span>หน่วย CNEU</span>
            <input
              type="text"
              inputMode="decimal"
              value={draft.units}
              placeholder="เช่น 6.5"
              aria-invalid={draft.units.trim() !== '' && draftUnits === null}
              onChange={(e) => setDraft((d) => ({ ...d, units: e.target.value }))}
            />
          </label>
          <label className="license__wide">
            <span>ผู้จัด (ไม่ใส่ก็ได้)</span>
            <input type="text" value={draft.provider} maxLength={150} placeholder="เช่น สมาคมพยาบาลห้องผ่าตัด" onChange={(e) => setDraft((d) => ({ ...d, provider: e.target.value }))} />
          </label>
          <button type="submit" className="shifts__action license__wide" disabled={!canAdd}>
            <Icon name="plus" size={18} /> เพิ่ม{draftUnits ? ` ${draftUnits} หน่วย` : ''}
          </button>
          {draft.units.trim() !== '' && draftUnits === null && (
            <p className="day-extra__note license__wide">ใส่หน่วยเป็นตัวเลข เช่น 3 หรือ 1.5</p>
          )}
        </form>
      </section>

      {groups.length === 0 ? (
        <p className="shifts__section-hint license__empty">ยังไม่มีกิจกรรม · ดูหน่วยได้จากใบประกาศหรือระบบสะสมหน่วยของสภาการพยาบาล</p>
      ) : (
        groups.map((g) => (
          <section key={g.year} className="shifts__panel license__year">
            <div className="shifts__pay-head">
              <h2>พ.ศ. {g.year}</h2>
              <span className="surgeon__tag">{g.units} หน่วย</span>
            </div>
            <ul className="license__entries">
              {g.entries.map((e) => {
                const counted = e.date > s.from && e.date <= s.to
                if (openId === e.id) {
                  return (
                    <li key={e.id} className="license__entry is-open">
                      <div className="license__form">
                        <label className="license__wide">
                          <span>ชื่อการอบรม / ประชุม</span>
                          <input type="text" value={e.title} maxLength={200} onChange={(ev) => patchEntry(e.id, { title: ev.target.value })} />
                        </label>
                        <label>
                          <span>วันที่</span>
                          <input type="date" value={e.date} onChange={(ev) => isDayKey(ev.target.value) && patchEntry(e.id, { date: ev.target.value })} />
                        </label>
                        <label>
                          <span>หน่วย CNEU</span>
                          <NumberInput value={e.units} max={100} step="0.5" ariaLabel="หน่วย CNEU" onChange={(v) => patchEntry(e.id, { units: roundUnits(v) })} />
                        </label>
                        <label className="license__wide">
                          <span>ผู้จัด</span>
                          <input type="text" value={e.provider} maxLength={150} onChange={(ev) => patchEntry(e.id, { provider: ev.target.value })} />
                        </label>
                        <div className="surgeon__actions license__wide">
                          <button
                            type="button"
                            className={`surgeon__delete${confirmDelete === e.id ? ' is-confirm' : ''}`}
                            onClick={() => {
                              if (confirmDelete !== e.id) {
                                setConfirmDelete(e.id)
                                return
                              }
                              onChange((prev) => ({ ...prev, entries: prev.entries.filter((x) => x.id !== e.id) }))
                              setOpenId(null)
                              setConfirmDelete(null)
                            }}
                            onBlur={() => setConfirmDelete(null)}
                          >
                            <Icon name="trash" size={16} /> {confirmDelete === e.id ? 'แตะอีกครั้งเพื่อลบ' : 'ลบ'}
                          </button>
                          <button type="button" className="btn-primary" onClick={() => setOpenId(null)}>เสร็จ</button>
                        </div>
                      </div>
                    </li>
                  )
                }
                return (
                  <li key={e.id} className={`license__entry${counted ? '' : ' is-outside'}`}>
                    <button
                      type="button"
                      onClick={() => {
                        setOpenId(e.id)
                        setConfirmDelete(null)
                      }}
                    >
                      <span className="license__entry-date">{thaiDate(e.date)}</span>
                      <span className="license__entry-main">
                        <strong>{e.title || 'ไม่มีชื่อ'}</strong>
                        {(e.provider || !counted) && (
                          <small>{[e.provider, counted ? '' : 'นอกรอบนี้ ไม่นับ'].filter(Boolean).join(' · ')}</small>
                        )}
                      </span>
                      <span className="license__units">{e.units}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        ))
      )}
    </main>
  )
}
