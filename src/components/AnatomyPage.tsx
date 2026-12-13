import { useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { Icon } from './Icon'
import type { Flashcard } from '../utils/flashcardDeck'
import {
  BODY_OUTLINE, BODY_PARTS, BODY_SYSTEMS, LANDMARKS, PART_BY_ID, SYSTEM_BY_ID, hasView, partsIn,
  type BodyPart, type BodyShape, type BodyView, type SystemId,
} from '../data/anatomy'

const MIRROR = 'matrix(-1 0 0 1 200 0)'

/** Systems drawn over faint ribs and pelvis, so you can tell where you are */
const NEEDS_LANDMARKS: SystemId[] = ['organ', 'vessel', 'region', 'incision']

function Shapes({ shapes, className }: { shapes: BodyShape[]; className?: string }) {
  return (
    <>
      {shapes.flatMap((s, i) => {
        const copies = s.mirror === 'both' ? [undefined, MIRROR] : s.mirror === 'flip' ? [MIRROR] : [undefined]
        return copies.map((transform, j) => (
          <g key={`${i}-${j}`} transform={transform} className={className}>
            {s.line && <path d={s.d} className="anat-hit" />}
            <path d={s.d} className={s.line ? 'anat-line' : 'anat-fill'} />
          </g>
        ))
      })}
    </>
  )
}

const firstView = (p: BodyPart): BodyView => (p.front?.length ? 'front' : 'back')

function cardsForSystem(system: SystemId): Flashcard[] {
  const sys = SYSTEM_BY_ID.get(system)!
  return BODY_PARTS.filter((p) => p.system === system).map((p) => ({
    id: `anatomy-${p.id}`,
    caseId: 'anatomy',
    caseTitle: `กายวิภาค · ${sys.label}`,
    color: sys.color,
    label: sys.label,
    question: p.en,
    answer: [p.th, p.info, ...(p.note ? [p.note] : [])],
    kind: 'anatomy',
  }))
}

interface AnatomyPageProps {
  onStudy: (title: string, cards: Flashcard[]) => void
}

/** A tappable schematic body: pick a system, tap a structure, read what it is and why it matters */
export function AnatomyPage({ onStudy }: AnatomyPageProps) {
  const [system, setSystem] = useState<SystemId>('organ')
  const [view, setView] = useState<BodyView>('front')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const infoRef = useRef<HTMLElement>(null)

  const sys = SYSTEM_BY_ID.get(system)!
  const canFront = hasView(system, 'front')
  const canBack = hasView(system, 'back')
  const shown = partsIn(system, view)
  const systemParts = useMemo(() => BODY_PARTS.filter((p) => p.system === system), [system])
  const selected = selectedId ? PART_BY_ID.get(selectedId) ?? null : null
  const index = selected ? systemParts.indexOf(selected) : -1

  const results = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return []
    const byName = BODY_PARTS.filter((p) => p.th.toLowerCase().includes(q) || p.en.toLowerCase().includes(q))
    // Then structures that only mention it, e.g. "McBurney" in the appendix's note
    const byText = BODY_PARTS.filter(
      (p) => !byName.includes(p) && `${p.info} ${p.note ?? ''}`.toLowerCase().includes(q),
    )
    return [...byName, ...byText].slice(0, 12)
  }, [query])

  const pickSystem = (id: SystemId) => {
    setSystem(id)
    setSelectedId(null)
    if (!hasView(id, view)) setView(view === 'front' ? 'back' : 'front')
  }

  const select = (p: BodyPart) => {
    setSystem(p.system)
    if (!p[view]?.length) setView(firstView(p))
    setSelectedId(p.id)
  }

  const step = (by: number) => {
    const next = systemParts[(index + by + systemParts.length) % systemParts.length]
    if (next) select(next)
  }

  const onPartKey = (e: KeyboardEvent, p: BodyPart) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      select(p)
    }
  }

  const left = view === 'front' ? 'ขวา' : 'ซ้าย'
  const right = view === 'front' ? 'ซ้าย' : 'ขวา'

  return (
    <main className="app-main anat" id="main">
      <label className="anat-search">
        <Icon name="search" size={18} />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="ค้นหา เช่น ตับ, femur, McBurney"
          aria-label="ค้นหาอวัยวะ"
        />
      </label>
      {query.trim() && (
        <div className="anat-results" role="list">
          {results.length === 0 && <p className="anat-results__none">ไม่พบ “{query.trim()}”</p>}
          {results.map((p) => (
            <button
              key={p.id}
              type="button"
              role="listitem"
              onClick={() => { select(p); setQuery('') }}
            >
              <strong>{p.th}</strong>
              <span>{p.en} · {SYSTEM_BY_ID.get(p.system)!.label}</span>
            </button>
          ))}
        </div>
      )}

      <div className="anat-systems" role="tablist" aria-label="ระบบ">
        {BODY_SYSTEMS.map((s) => (
          <button
            key={s.id}
            type="button"
            role="tab"
            aria-selected={s.id === system}
            className={s.id === system ? 'is-active' : ''}
            style={{ '--sys': s.color } as CSSProperties}
            onClick={() => pickSystem(s.id)}
          >
            <span className="anat-systems__dot" aria-hidden="true" />
            {s.label}
          </button>
        ))}
      </div>
      <p className="anat-hint">{sys.hint}</p>

      <div className="anat-body">
        <div className="anat-stage">
          <div className="anat-views" role="group" aria-label="มุมมอง">
            <button type="button" className={view === 'front' ? 'is-active' : ''} disabled={!canFront} onClick={() => setView('front')}>
              ด้านหน้า
            </button>
            <button type="button" className={view === 'back' ? 'is-active' : ''} disabled={!canBack} onClick={() => setView('back')}>
              ด้านหลัง
            </button>
          </div>

          <div className="anat-figure-wrap">
            <span className="anat-side anat-side--left">{left}</span>
            <svg
              className={`anat-figure${selected ? ' has-selection' : ''}`}
              viewBox="0 0 200 450"
              role="img"
              aria-label={`ร่างกาย${view === 'front' ? 'ด้านหน้า' : 'ด้านหลัง'} · ${sys.label}`}
              style={{ '--sys': sys.color } as CSSProperties}
              onClick={(e) => { if (e.target === e.currentTarget) setSelectedId(null) }}
            >
              <defs>
                <clipPath id="anat-body-clip">
                  <path d={BODY_OUTLINE} />
                </clipPath>
              </defs>
              <path d={BODY_OUTLINE} className="anat-outline" onClick={() => setSelectedId(null)} />
              {NEEDS_LANDMARKS.includes(system) && (
                <g className="anat-landmarks" aria-hidden="true">
                  <Shapes shapes={LANDMARKS} />
                </g>
              )}
              <g className={`anat-layer anat-layer--${system}`} clipPath={system === 'region' ? 'url(#anat-body-clip)' : undefined}>
                {shown.map((p) => (
                  <g
                    key={p.id}
                    className={`anat-part${p.id === selectedId ? ' is-selected' : ''}`}
                    style={p.color ? ({ '--part': p.color } as CSSProperties) : undefined}
                    role="button"
                    tabIndex={0}
                    aria-label={`${p.th} (${p.en})`}
                    aria-pressed={p.id === selectedId}
                    onClick={() => select(p)}
                    onKeyDown={(e) => onPartKey(e, p)}
                  >
                    <title>{p.th}</title>
                    <Shapes shapes={p[view]!} />
                  </g>
                ))}
              </g>
              {system === 'region' && view === 'front' && (
                <g className="anat-region-lines" aria-hidden="true">
                  <path d="M82 154 V264 M118 154 V264 M56 186 H144 M56 222 H144" />
                </g>
              )}
            </svg>
            <span className="anat-side anat-side--right">{right}</span>
          </div>
          {selected ? (
            <button
              type="button"
              className="anat-caption"
              onClick={() => infoRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            >
              <strong>{selected.th}</strong>
              <span lang="en">{selected.en}</span>
              <small>อ่านต่อ ↓</small>
            </button>
          ) : (
            <p className="anat-orient">ซ้าย/ขวา คือข้างของผู้ป่วย · {view === 'front' ? 'มองจากด้านหน้า' : 'มองจากด้านหลัง'}</p>
          )}
        </div>

        <div className="anat-panel">
          {selected ? (
            <article ref={infoRef} className="anat-info" style={{ '--sys': selected.color ?? sys.color } as CSSProperties}>
              <header>
                <span className="anat-info__badge">{SYSTEM_BY_ID.get(selected.system)!.label} · {index + 1}/{systemParts.length}</span>
                <h2>{selected.th}</h2>
                <p className="anat-info__en" lang="en">{selected.en}</p>
              </header>
              <p>{selected.info}</p>
              {selected.note && (
                <p className="anat-info__note">
                  <strong>ในงานพยาบาล</strong>
                  {selected.note}
                </p>
              )}
              <div className="anat-info__nav">
                <button type="button" onClick={() => step(-1)} aria-label="ก่อนหน้า">
                  <Icon name="arrowLeft" size={18} /> ก่อนหน้า
                </button>
                <button type="button" onClick={() => step(1)} aria-label="ถัดไป">
                  ถัดไป <Icon name="arrowRight" size={18} />
                </button>
              </div>
            </article>
          ) : (
            <div className="anat-info anat-info--empty">
              <Icon name="body" size={28} />
              <p>แตะส่วนต่าง ๆ บนภาพ หรือเลือกจากรายชื่อด้านล่าง เพื่อดูชื่อไทย–อังกฤษ หน้าที่ และข้อควรรู้ในห้องผ่าตัด</p>
            </div>
          )}

          <div className="anat-list" role="list" aria-label={`รายชื่อ${sys.label}`}>
            {systemParts.map((p) => (
              <button
                key={p.id}
                type="button"
                role="listitem"
                className={p.id === selectedId ? 'is-active' : ''}
                onClick={() => select(p)}
              >
                {p.th}
                {!p[view]?.length && <small>{view === 'front' ? 'ด้านหลัง' : 'ด้านหน้า'}</small>}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="anat-study"
            onClick={() => onStudy(`กายวิภาค · ${sys.label}`, cardsForSystem(system))}
          >
            <Icon name="cards" size={18} /> ทวนแฟลชการ์ด {sys.label} ({systemParts.length} ใบ)
          </button>
        </div>
      </div>
    </main>
  )
}
