import { useEffect, useMemo, useRef, useState } from 'react'
import { Icon } from './Icon'
import { NEEDLE_CODES, NEEDLE_POINTS, NEEDLE_SHAPES, SUTURE_SIZES, SUTURES, type NeedleFact, type Suture } from '../data/sutures'
import type { SurgeonNote } from '../utils/surgeons'
import type { Flashcard } from '../utils/flashcardDeck'

type Filter = 'all' | 'absorbable' | 'permanent'

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'ทั้งหมด' },
  { id: 'absorbable', label: 'ละลาย' },
  { id: 'permanent', label: 'ไม่ละลาย' },
]

const matches = (s: Suture, q: string) =>
  !q || [s.name, s.brands, s.structure, ...s.uses, ...s.keywords].some((t) => t.toLowerCase().includes(q))

/** Surgeons whose note names this suture */
const surgeonsUsing = (s: Suture, surgeons: SurgeonNote[]) =>
  surgeons.filter((d) => {
    const text = `${d.sutures} ${d.notes}`.toLowerCase()
    return s.keywords.some((k) => text.includes(k))
  })

function suturesDeck(list: Suture[]): Flashcard[] {
  return list.map((s) => ({
    id: `suture-${s.id}`,
    caseId: '',
    caseTitle: 'คู่มือไหมและเข็ม',
    color: s.absorbable ? '#7b5cc4' : '#3b6f9e',
    label: s.absorbable ? 'ไหมละลาย' : 'ไหมไม่ละลาย',
    question: `${s.brands} (${s.name}) เป็นไหมแบบไหน ใช้ทำอะไร?`,
    answer: [
      `${s.absorbable ? 'ละลาย' : 'ไม่ละลาย'} · ${s.structure} · ${s.origin}`,
      s.strength,
      `ใช้: ${s.uses.join(', ')}`,
    ],
    kind: 'suture',
  }))
}

function FactList({ title, facts }: { title: string; facts: NeedleFact[] }) {
  return (
    <section className="shifts__panel sutures__facts">
      <h2>{title}</h2>
      <dl>
        {facts.map((f) => (
          <div key={f.name}>
            <dt>{f.name}</dt>
            <dd>{f.detail}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

/** Which suture is which, and which needle goes where */
export function SutureGuide({ surgeons, onStudy, onOpenSurgeons, initialOpenId }: {
  surgeons: SurgeonNote[]
  onStudy: (title: string, cards: Flashcard[]) => void
  onOpenSurgeons: () => void
  /** Suture to open on arrival, or 'needles' for that tab (from a search result) */
  initialOpenId?: string
}) {
  const [tab, setTab] = useState<'sutures' | 'needles'>(initialOpenId === 'needles' ? 'needles' : 'sutures')
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const [openId, setOpenId] = useState<string | null>(initialOpenId ?? null)
  const openRef = useRef<HTMLLIElement>(null)
  useEffect(() => {
    if (initialOpenId) openRef.current?.scrollIntoView({ block: 'center' })
  }, [initialOpenId])

  const list = useMemo(() => {
    const q = query.trim().toLowerCase()
    return SUTURES.filter((s) =>
      (filter === 'all' || (filter === 'absorbable') === s.absorbable) && matches(s, q))
  }, [filter, query])

  return (
    <main className="app-main shifts sutures" id="main">
      <div className="sutures__tabs" role="tablist" aria-label="หมวด">
        <button type="button" role="tab" aria-selected={tab === 'sutures'} className={tab === 'sutures' ? 'is-active' : ''} onClick={() => setTab('sutures')}>
          ชนิดไหม
        </button>
        <button type="button" role="tab" aria-selected={tab === 'needles'} className={tab === 'needles' ? 'is-active' : ''} onClick={() => setTab('needles')}>
          เข็มและเบอร์ไหม
        </button>
      </div>

      {tab === 'sutures' ? (
        <>
          <div className="shifts__card sutures__tools">
            <label className="day-cases__search">
              <Icon name="search" size={16} />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="ค้นหา เช่น Vicryl, fascia, ผิวหนัง"
                aria-label="ค้นหาไหม"
              />
            </label>
            <div className="sutures__filters" role="group" aria-label="กรองชนิดไหม">
              {FILTERS.map((f) => (
                <button key={f.id} type="button" aria-pressed={filter === f.id} className={filter === f.id ? 'is-active' : ''} onClick={() => setFilter(f.id)}>
                  {f.label}
                </button>
              ))}
            </div>
            <button type="button" className="shifts__action shifts__action--ghost" disabled={list.length === 0} onClick={() => onStudy('ทวนจำไหม', suturesDeck(list))}>
              <Icon name="cards" size={18} /> ทวนจำด้วยแฟลชการ์ด ({list.length})
            </button>
          </div>

          {list.length === 0 && <p className="shifts__section-hint">ไม่พบไหมที่ตรงกับ "{query}"</p>}

          <ul className="sutures__list">
            {list.map((s) => {
              const open = s.id === openId
              const doctors = open ? surgeonsUsing(s, surgeons) : []
              return (
                <li key={s.id} ref={open ? openRef : undefined} className={`suture${open ? ' is-open' : ''}${s.absorbable ? ' is-absorbable' : ''}`}>
                  <button type="button" className="suture__head" aria-expanded={open} onClick={() => setOpenId(open ? null : s.id)}>
                    <span className="suture__kind">{s.absorbable ? 'ละลาย' : 'ไม่ละลาย'}</span>
                    <span className="suture__names">
                      <strong>{s.brands}</strong>
                      <small>{s.name} · {s.structure}</small>
                    </span>
                    <Icon name="chevronRight" size={18} className={open ? 'is-open' : ''} />
                  </button>
                  {open && (
                    <div className="suture__body">
                      <p><b>แรงดึง</b> {s.strength}</p>
                      <p><b>ที่มา</b> {s.origin}</p>
                      <h3>ใช้บ่อยกับ</h3>
                      <ul>{s.uses.map((u) => <li key={u}>{u}</li>)}</ul>
                      <h3>ข้อควรรู้ตอนส่ง</h3>
                      <ul>{s.tips.map((t) => <li key={t}>{t}</li>)}</ul>
                      <h3>หมอที่จดว่าใช้ไหมนี้</h3>
                      {doctors.length > 0 ? (
                        <ul className="suture__doctors">
                          {doctors.map((d) => (
                            <li key={d.id}><Icon name="user" size={16} /> <b>{d.name || 'ไม่มีชื่อ'}</b> {d.sutures}</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="shifts__section-hint">
                          ยังไม่มี · <button type="button" className="suture__link" onClick={onOpenSurgeons}>จดในโน้ตหมอ</button>
                        </p>
                      )}
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </>
      ) : (
        <>
          <FactList title="รูปทรงเข็ม (ความโค้ง)" facts={NEEDLE_SHAPES} />
          <FactList title="ปลายเข็ม" facts={NEEDLE_POINTS} />
          <section className="shifts__panel sutures__facts">
            <h2>เบอร์ไหม: ยิ่งเลขศูนย์มาก เส้นยิ่งเล็ก</h2>
            <div className="sutures__scale" aria-hidden="true">
              {SUTURE_SIZES.map((_, i) => <i key={i} style={{ height: `${Math.max(2, 14 - i * 2.4)}px` }} />)}
            </div>
            <dl>
              {SUTURE_SIZES.map((f) => (
                <div key={f.name}>
                  <dt>{f.name}</dt>
                  <dd>{f.detail}</dd>
                </div>
              ))}
            </dl>
          </section>
          <FactList title="อักษรบนซองเข็ม (ชื่อแบบ Ethicon)" facts={NEEDLE_CODES} />
          <p className="shifts__section-hint">ตัวเลขต่อท้ายรหัส เช่น CT-1, CT-2 มักบอกขนาดเข็ม เลขยิ่งมากเข็มยิ่งเล็ก ดูขนาดจริงบนซองทุกครั้ง</p>
        </>
      )}

      <p className="sutures__note">ข้อมูลทั่วไปจากเอกสารของผู้ผลิต แต่ละโรงพยาบาลและหมอใช้ต่างกัน ยึดตามที่หมอสั่งและซองที่ใช้จริง</p>
    </main>
  )
}
