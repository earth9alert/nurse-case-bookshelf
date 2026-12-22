import { useEffect, useMemo, useRef, useState } from 'react'
import { Icon } from './Icon'
import { ToolArt } from './ToolArt'
import { matchesSurgeon, newSurgeon, type SurgeonNote } from '../utils/surgeons'
import type { CloudDocStatus } from '../hooks/useCloudDoc'
import { DocSyncStatus } from './DocSyncStatus'

const isBlank = (s: SurgeonNote) => !s.name.trim() && !s.specialty.trim() && !s.gloves.trim() && !s.sutures.trim() && !s.notes.trim()

/** Who likes what: one card per surgeon, tap to edit */
export function SurgeonNotes({ surgeons, status, onChange, initialOpenId }: {
  surgeons: SurgeonNote[]
  status: CloudDocStatus
  onChange: (fn: (prev: SurgeonNote[]) => SurgeonNote[]) => void
  /** Card to open on arrival (from a search result) */
  initialOpenId?: string
}) {
  const [query, setQuery] = useState('')
  const [openId, setOpenId] = useState<string | null>(initialOpenId ?? null)
  const openRef = useRef<HTMLLIElement>(null)
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)

  const list = useMemo(
    () => surgeons
      .filter((s) => s.id === openId || matchesSurgeon(s, query))
      .sort((a, b) => a.name.localeCompare(b.name, 'th')),
    [surgeons, query, openId],
  )

  const patch = (id: string, p: Partial<SurgeonNote>) =>
    onChange((prev) => prev.map((s) => (s.id === id ? { ...s, ...p, updatedAt: new Date().toISOString() } : s)))

  /** Closing a card that was never filled in drops it */
  const close = () => {
    const open = surgeons.find((s) => s.id === openId)
    if (open && isBlank(open)) onChange((prev) => prev.filter((s) => s.id !== open.id))
    setOpenId(null)
    setConfirmDelete(null)
  }

  useEffect(() => {
    if (initialOpenId) openRef.current?.scrollIntoView({ block: 'center' })
  }, [initialOpenId])

  // Cards added but never filled in don't outlive the page (Back, Escape)
  useEffect(() => () => onChange((prev) => (prev.some(isBlank) ? prev.filter((s) => !isBlank(s)) : prev)), [onChange])

  const add = () => {
    const s = newSurgeon()
    onChange((prev) => [...prev.filter((x) => !isBlank(x)), s])
    setConfirmDelete(null)
    setQuery('')
    setOpenId(s.id)
  }

  return (
    <main className="app-main shifts" id="main">
      <div className="shifts__card">
        <div className="surgeons__top">
          {surgeons.length > 0 && (
            <label className="day-cases__search surgeons__search">
              <Icon name="search" size={16} />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="ค้นหาชื่อหมอ สาขา ไหม…"
                aria-label="ค้นหาโน้ตหมอ"
              />
            </label>
          )}
          <button type="button" className="shifts__action" onClick={add}>
            <Icon name="plus" size={18} /> เพิ่มหมอ
          </button>
        </div>
        <DocSyncStatus status={status} />
      </div>

      {surgeons.length === 0 && (
        <section className="shifts__panel surgeons__empty">
          <span className="tool-empty__art" aria-hidden="true"><ToolArt tool="surgeons" size={64} /></span>
          <h2>จดไว้ว่าหมอแต่ละคนชอบอะไร</h2>
          <p className="shifts__section-hint">
            เช่น ถุงมือเบอร์ไหน ใช้ไหมอะไร ชอบให้ส่งเครื่องมือแบบไหน ไม่ชอบอะไร — เปิดดูได้เร็วก่อนเข้าเคส
          </p>
        </section>
      )}

      {surgeons.length > 0 && list.length === 0 && <p className="shifts__section-hint">ไม่พบหมอที่ตรงกับ "{query}"</p>}

      <ul className="surgeons">
        {list.map((s) => {
          const open = s.id === openId
          return (
            <li key={s.id} ref={open ? openRef : undefined} className={`surgeon${open ? ' is-open' : ''}`}>
              {open ? (
                <div className="surgeon__form">
                  <label>
                    <span>ชื่อหมอ</span>
                    <input type="text" value={s.name} autoFocus={!s.name} maxLength={100} placeholder="เช่น อ.สมชาย" onChange={(e) => patch(s.id, { name: e.target.value })} />
                  </label>
                  <label>
                    <span>สาขา / แผนก</span>
                    <input type="text" value={s.specialty} maxLength={100} placeholder="เช่น Ortho" onChange={(e) => patch(s.id, { specialty: e.target.value })} />
                  </label>
                  <label>
                    <span>ถุงมือ</span>
                    <input type="text" value={s.gloves} maxLength={100} placeholder="เช่น 7.5 ใส่ 2 ชั้น" onChange={(e) => patch(s.id, { gloves: e.target.value })} />
                  </label>
                  <label>
                    <span>ไหม / เข็ม ที่ใช้</span>
                    <input type="text" value={s.sutures} maxLength={300} placeholder="เช่น Vicryl 2-0 ปิด fascia" onChange={(e) => patch(s.id, { sutures: e.target.value })} />
                  </label>
                  <label>
                    <span>ชอบ / ไม่ชอบ / อื่น ๆ</span>
                    <textarea rows={4} value={s.notes} maxLength={3000} placeholder="เช่น ชอบให้ส่งเครื่องมือก่อนขอ ไม่ชอบเสียงดังในห้อง" onChange={(e) => patch(s.id, { notes: e.target.value })} />
                  </label>
                  <div className="surgeon__actions">
                    <button
                      type="button"
                      className={`surgeon__delete${confirmDelete === s.id ? ' is-confirm' : ''}`}
                      onClick={() => {
                        if (confirmDelete !== s.id) {
                          setConfirmDelete(s.id)
                          return
                        }
                        onChange((prev) => prev.filter((x) => x.id !== s.id))
                        setOpenId(null)
                        setConfirmDelete(null)
                      }}
                    >
                      <Icon name="trash" size={16} /> {confirmDelete === s.id ? 'แตะอีกครั้งเพื่อลบ' : 'ลบ'}
                    </button>
                    <button type="button" className="btn-primary" onClick={close}>เสร็จ</button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  className="surgeon__card"
                  onClick={() => {
                    close()
                    setOpenId(s.id)
                  }}
                >
                  <span className="surgeon__head">
                    <Icon name="user" size={18} />
                    <strong>{s.name || 'ไม่มีชื่อ'}</strong>
                    {s.specialty && <span className="surgeon__tag">{s.specialty}</span>}
                  </span>
                  {(s.gloves || s.sutures) && (
                    <span className="surgeon__facts">
                      {s.gloves && <span>🧤 {s.gloves}</span>}
                      {s.sutures && <span>🧵 {s.sutures}</span>}
                    </span>
                  )}
                  {s.notes && <span className="surgeon__notes">{s.notes}</span>}
                </button>
              )}
            </li>
          )
        })}
      </ul>
    </main>
  )
}
