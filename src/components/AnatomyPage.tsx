import { useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { Icon } from './Icon'
import {
  ColonBackdrop, ColonFacts, ColonOverlay, ColonTips, MyNote, ScenarioCard, ScenarioPicker, ScopeSlider,
} from './ColonGuide'
import type { Flashcard } from '../utils/flashcardDeck'
import { useCloudDoc } from '../hooks/useCloudDoc'
import {
  ANATOMY_NOTES_DOC_KEY, ANATOMY_NOTES_STORAGE_KEY, parseAnatomyNotes, withNote,
} from '../utils/anatomyNotes'
import {
  BODY_OUTLINE, BODY_PARTS, BODY_SYSTEMS, LANDMARKS, PART_BY_ID, SYSTEM_BY_ID, hasView, partsIn,
  type BodyPart, type BodyShape, type BodyView, type SystemId,
} from '../data/anatomy'
import { LOOP_SCENARIOS, SCENARIO_BY_ID, segmentAt, type LoopScenario } from '../data/colon'

const MIRROR = 'matrix(-1 0 0 1 200 0)'
const FULL_BODY = '0 0 200 450'
const SYSTEM_KEY = 'nurse-bookshelf-anatomy-system'

/** Systems drawn over faint ribs and pelvis, so you can tell where you are */
const NEEDS_LANDMARKS: SystemId[] = ['organ', 'colon', 'vessel', 'region', 'incision']

function loadSystem(): SystemId {
  try {
    const v = localStorage.getItem(SYSTEM_KEY)
    if (v && SYSTEM_BY_ID.has(v as SystemId)) return v as SystemId
  } catch { /* ignore */ }
  return 'organ'
}

function Shapes({ shapes }: { shapes: BodyShape[] }) {
  return (
    <>
      {shapes.flatMap((s, i) => {
        const copies = s.mirror === 'both' ? [undefined, MIRROR] : s.mirror === 'flip' ? [MIRROR] : [undefined]
        return copies.map((transform, j) => (
          <g key={`${i}-${j}`} transform={transform}>
            {(s.line || s.tube) && <path d={s.d} className="anat-hit" />}
            {s.tube ? (
              <>
                <path d={s.d} className="anat-tube-edge" style={{ strokeWidth: s.tube + 1.4 }} />
                <path d={s.d} className="anat-tube" style={{ strokeWidth: s.tube }} />
              </>
            ) : (
              <path d={s.d} className={s.line ? 'anat-line' : 'anat-fill'} />
            )}
          </g>
        ))
      })}
    </>
  )
}

const firstView = (p: BodyPart): BodyView => (p.front?.length ? 'front' : 'back')

function cardsForSystem(system: SystemId): Flashcard[] {
  const sys = SYSTEM_BY_ID.get(system)!
  const base = { caseId: 'anatomy', caseTitle: `กายวิภาค · ${sys.label}`, color: sys.color, kind: 'anatomy' as const }
  const parts: Flashcard[] = BODY_PARTS.filter((p) => p.system === system).map((p) => ({
    ...base,
    id: `anatomy-${p.id}`,
    label: sys.label,
    question: p.en,
    answer: [
      p.th,
      ...(p.cm ? [`ระยะจากปากทวาร ประมาณ ${p.cm[0]}–${p.cm[1]} ซม.`] : []),
      p.info,
      ...(p.facts ?? []).map((f) => `${f.label}: ${f.text}`),
      ...(p.note ? [p.note] : []),
    ],
  }))
  if (system !== 'colon') return parts
  const loops: Flashcard[] = LOOP_SCENARIOS.map((s) => ({
    ...base,
    id: `anatomy-loop-${s.id}`,
    label: 'ช่วยเมื่อกล้องขด',
    question: `${s.title} — พยาบาลช่วยอย่างไร?`,
    answer: [...s.nurse, `ท่า: ${s.position}`],
  }))
  return [...parts, ...loops]
}

type SearchHit = { kind: 'part'; part: BodyPart } | { kind: 'scenario'; scenario: LoopScenario }

interface AnatomyPageProps {
  onStudy: (title: string, cards: Flashcard[]) => void
}

/** A tappable schematic body: pick a system, tap a structure, read what it is and why it matters */
export function AnatomyPage({ onStudy }: AnatomyPageProps) {
  const [system, setSystemState] = useState<SystemId>(loadSystem)
  const [view, setView] = useState<BodyView>(() => (hasView(loadSystem(), 'front') ? 'front' : 'back'))
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [scenarioId, setScenarioId] = useState<string | null>(null)
  const [depth, setDepth] = useState(0)
  const [query, setQuery] = useState('')
  const infoRef = useRef<HTMLElement>(null)
  const { value: notesDoc, update: updateNotes } =
    useCloudDoc(ANATOMY_NOTES_DOC_KEY, ANATOMY_NOTES_STORAGE_KEY, parseAnatomyNotes, true)

  const sys = SYSTEM_BY_ID.get(system)!
  const isColon = system === 'colon'
  const canFront = hasView(system, 'front')
  const canBack = hasView(system, 'back')
  const shown = partsIn(system, view)
  const systemParts = useMemo(() => BODY_PARTS.filter((p) => p.system === system), [system])
  const selected = selectedId ? PART_BY_ID.get(selectedId) ?? null : null
  const scenario = isColon && scenarioId ? SCENARIO_BY_ID.get(scenarioId) ?? null : null
  const index = selected ? systemParts.indexOf(selected) : -1
  const lit = scenario ? new Set(scenario.highlight) : new Set(selectedId ? [selectedId] : [])

  const results = useMemo<SearchHit[]>(() => {
    const q = query.trim().toLowerCase()
    if (!q) return []
    const byName = BODY_PARTS.filter((p) => p.th.toLowerCase().includes(q) || p.en.toLowerCase().includes(q))
    const loops = LOOP_SCENARIOS.filter((s) =>
      `${s.title} ${s.short} ${s.signs} ${s.nurse.join(' ')}`.toLowerCase().includes(q),
    )
    // Then structures that only mention it, e.g. "McBurney" in the appendix's note
    const byText = BODY_PARTS.filter((p) =>
      !byName.includes(p) &&
      `${p.info} ${p.note ?? ''} ${(p.facts ?? []).map((f) => f.text).join(' ')}`.toLowerCase().includes(q),
    )
    return [
      ...byName.map((part) => ({ kind: 'part' as const, part })),
      ...loops.map((scenario) => ({ kind: 'scenario' as const, scenario })),
      ...byText.map((part) => ({ kind: 'part' as const, part })),
    ].slice(0, 12)
  }, [query])

  const setSystem = (id: SystemId) => {
    setSystemState(id)
    try { localStorage.setItem(SYSTEM_KEY, id) } catch { /* ignore */ }
  }

  const pickSystem = (id: SystemId) => {
    setSystem(id)
    setSelectedId(null)
    setScenarioId(null)
    if (!hasView(id, view)) setView(view === 'front' ? 'back' : 'front')
  }

  const select = (p: BodyPart) => {
    if (p.system !== system) setSystem(p.system)
    if (!p[view]?.length) setView(firstView(p))
    setSelectedId(p.id)
    setScenarioId(null)
  }

  const pickScenario = (s: LoopScenario | null) => {
    if (system !== 'colon') setSystem('colon')
    setView('front')
    setScenarioId(s?.id ?? null)
    setSelectedId(null)
    setDepth(0)
  }

  const slide = (cm: number) => {
    setDepth(cm)
    setScenarioId(null)
    setSelectedId(cm > 0 ? segmentAt(cm).id : null)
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

  const clearSelection = () => {
    setSelectedId(null)
    setScenarioId(null)
  }

  const noteFor = (key: string) => notesDoc.notes[key] ?? ''
  const setNote = (key: string, text: string) => updateNotes((prev) => withNote(prev, key, text))

  const left = view === 'front' ? 'ขวา' : 'ซ้าย'
  const right = view === 'front' ? 'ซ้าย' : 'ขวา'
  const showInfo = () => infoRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  return (
    <main className="app-main anat" id="main">
      <label className="anat-search">
        <Icon name="search" size={18} />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="ค้นหา เช่น ตับ, femur, sigmoid, กดท้อง"
          aria-label="ค้นหาอวัยวะ"
        />
      </label>
      {query.trim() && (
        <div className="anat-results" role="list">
          {results.length === 0 && <p className="anat-results__none">ไม่พบ “{query.trim()}”</p>}
          {results.map((hit) =>
            hit.kind === 'part' ? (
              <button key={hit.part.id} type="button" role="listitem" onClick={() => { select(hit.part); setQuery('') }}>
                <strong>{hit.part.th}</strong>
                <span>{hit.part.en} · {SYSTEM_BY_ID.get(hit.part.system)!.label}</span>
              </button>
            ) : (
              <button key={hit.scenario.id} type="button" role="listitem" onClick={() => { pickScenario(hit.scenario); setQuery('') }}>
                <strong>{hit.scenario.title}</strong>
                <span>ช่วยหมอเมื่อกล้องขด · ส่องลำไส้ใหญ่</span>
              </button>
            ),
          )}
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

      <div className={`anat-body${isColon ? ' anat-body--colon' : ''}`}>
        <div className="anat-stage">
          {canFront && canBack && (
            <div className="anat-views" role="group" aria-label="มุมมอง">
              <button type="button" className={view === 'front' ? 'is-active' : ''} onClick={() => setView('front')}>
                ด้านหน้า
              </button>
              <button type="button" className={view === 'back' ? 'is-active' : ''} onClick={() => setView('back')}>
                ด้านหลัง
              </button>
            </div>
          )}

          <div className="anat-figure-wrap">
            <span className="anat-side anat-side--left">{left}</span>
            <svg
              className={`anat-figure${lit.size ? ' has-selection' : ''}${isColon ? ' anat-figure--zoom' : ''}`}
              viewBox={sys.viewBox ?? FULL_BODY}
              role="img"
              aria-label={`ร่างกาย${view === 'front' ? 'ด้านหน้า' : 'ด้านหลัง'} · ${sys.label}`}
              style={{ '--sys': sys.color } as CSSProperties}
              onClick={(e) => { if (e.target === e.currentTarget) clearSelection() }}
            >
              <defs>
                <clipPath id="anat-body-clip">
                  <path d={BODY_OUTLINE} />
                </clipPath>
              </defs>
              <path d={BODY_OUTLINE} className="anat-outline" onClick={clearSelection} />
              {NEEDS_LANDMARKS.includes(system) && (
                <g className="anat-landmarks" aria-hidden="true">
                  <Shapes shapes={LANDMARKS} />
                </g>
              )}
              {isColon && <ColonBackdrop />}
              <g className={`anat-layer anat-layer--${system}`} clipPath={system === 'region' ? 'url(#anat-body-clip)' : undefined}>
                {shown.map((p) => (
                  <g
                    key={p.id}
                    className={`anat-part${lit.has(p.id) ? ' is-selected' : ''}`}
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
              {isColon && <ColonOverlay depth={depth} scenario={scenario} />}
            </svg>
            <span className="anat-side anat-side--right">{right}</span>
          </div>

          {isColon && <ScopeSlider depth={scenario ? scenario.depth ?? 0 : depth} onChange={slide} />}

          {scenario ? (
            <button type="button" className="anat-caption" onClick={showInfo}>
              <strong>{scenario.title}</strong>
              <span>กดตรงวงกลมตามเลข · ลูกศรคือทิศที่ดัน</span>
              <small>อ่านวิธีช่วย ↓</small>
            </button>
          ) : selected ? (
            <button type="button" className="anat-caption" onClick={showInfo}>
              <strong>{selected.th}</strong>
              <span lang="en">{selected.en}</span>
              <small>อ่านต่อ ↓</small>
            </button>
          ) : (
            <p className="anat-orient">
              {isColon ? 'ภาพหน้าท้องผู้ป่วยนอนหงาย · ' : ''}ซ้าย/ขวา คือข้างของผู้ป่วย
              {isColon ? '' : ` · ${view === 'front' ? 'มองจากด้านหน้า' : 'มองจากด้านหลัง'}`}
            </p>
          )}
        </div>

        <div className="anat-panel">
          {scenario ? (
            <article ref={infoRef} className="anat-info anat-info--scenario" style={{ '--sys': sys.color } as CSSProperties}>
              <ScenarioCard
                scenario={scenario}
                note={noteFor(`scenario:${scenario.id}`)}
                onNote={(t) => setNote(`scenario:${scenario.id}`, t)}
              />
            </article>
          ) : selected ? (
            <article ref={infoRef} className="anat-info" style={{ '--sys': selected.color ?? sys.color } as CSSProperties}>
              <header>
                <span className="anat-info__badge">{SYSTEM_BY_ID.get(selected.system)!.label} · {index + 1}/{systemParts.length}</span>
                <h2>{selected.th}</h2>
                <p className="anat-info__en" lang="en">{selected.en}</p>
              </header>
              <p>{selected.info}</p>
              {(selected.cm || selected.facts?.length || selected.scopeView) && <ColonFacts part={selected} />}
              {selected.note && (
                <p className="anat-info__note">
                  <strong>ในงานพยาบาล</strong>
                  {selected.note}
                </p>
              )}
              <MyNote
                value={noteFor(selected.id)}
                onChange={(t) => setNote(selected.id, t)}
                placeholder="จดสิ่งที่อยากจำเกี่ยวกับส่วนนี้"
              />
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
              <p>
                {isColon
                  ? 'แตะส่วนของลำไส้ ลากแถบจำลองสอดกล้อง หรือเลือกสถานการณ์ "กล้องขด" ด้านล่าง เพื่อดูว่าต้องช่วยกดตรงไหน'
                  : 'แตะส่วนต่าง ๆ บนภาพ หรือเลือกจากรายชื่อด้านล่าง เพื่อดูชื่อไทย–อังกฤษ หน้าที่ และข้อควรรู้ในห้องผ่าตัด'}
              </p>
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

          {isColon && <ScenarioPicker activeId={scenarioId} onPick={pickScenario} />}
          {isColon && <ColonTips />}

          <button
            type="button"
            className="anat-study"
            onClick={() => onStudy(`กายวิภาค · ${sys.label}`, cardsForSystem(system))}
          >
            <Icon name="cards" size={18} /> ทวนแฟลชการ์ด {sys.label} ({cardsForSystem(system).length} ใบ)
          </button>
        </div>
      </div>
    </main>
  )
}
