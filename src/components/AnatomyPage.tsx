import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react'
import { Icon } from './Icon'
import { ToolArt } from './ToolArt'
import { toolStyle } from '../data/tools'
import { AnatomyFigure } from './AnatomyFigure'
import {
  ColonBackdrop, ColonFacts, ColonOverlay, ColonTips, MyNote, ScenarioCard, ScenarioPicker, ScopeSlider,
} from './ColonGuide'
import type { Flashcard } from '../utils/flashcardDeck'
import { useCloudDoc } from '../hooks/useCloudDoc'
import {
  ANATOMY_NOTES_DOC_KEY, ANATOMY_NOTES_STORAGE_KEY, parseAnatomyNotes, withNote,
} from '../utils/anatomyNotes'
import {
  BODY_PARTS, BODY_SYSTEMS, PART_BY_ID, SYSTEM_BY_ID, hasView, partsIn,
  type BodyPart, type BodyView, type SystemId,
} from '../data/anatomy'
import { LOOP_SCENARIOS, SCENARIO_BY_ID, segmentAt, type LoopScenario } from '../data/colon'
import { VESSEL_BACKDROP } from '../data/bodyArt'

const FULL_BODY = '0 0 200 450'
const SYSTEM_KEY = 'nurse-bookshelf-anatomy-system'
/** Below this width the details open as a sheet from the bottom */
const PHONE = '(max-width: 759px)'

/** Systems drawn over faint ribs and pelvis, so you can tell where you are */
const NEEDS_LANDMARKS: SystemId[] = ['organ', 'colon', 'vessel', 'region', 'incision']

function loadSystem(): SystemId {
  try {
    const v = localStorage.getItem(SYSTEM_KEY)
    if (v && SYSTEM_BY_ID.has(v as SystemId)) return v as SystemId
  } catch { /* ignore */ }
  return 'organ'
}

const firstView = (p: BodyPart): BodyView => (p.front?.length ? 'front' : 'back')
const isPhone = () => window.matchMedia(PHONE).matches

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
  /** Open on this system (and remember it), e.g. the colon guide from the scope helper */
  initialSystem?: SystemId
  /** Structure or loop scenario to show on arrival (from a search result) */
  initialOpenId?: string
  /** The colonoscopy helper: timer, Boston score, specimen jars */
  onOpenScope?: () => void
}

/** A tappable schematic body: pick a system, tap a structure, read what it is and why it matters */
export function AnatomyPage({ onStudy, initialSystem, initialOpenId, onOpenScope }: AnatomyPageProps) {
  // Where a search result points, if it came from one
  const startPart = initialOpenId ? PART_BY_ID.get(initialOpenId) : undefined
  const startScenario = initialOpenId ? SCENARIO_BY_ID.get(initialOpenId) : undefined
  const [system, setSystemState] = useState<SystemId>(() => {
    const start = startPart?.system ?? (startScenario ? 'colon' : initialSystem)
    if (!start) return loadSystem()
    try { localStorage.setItem(SYSTEM_KEY, start) } catch { /* ignore */ }
    return start
  })
  const [view, setView] = useState<BodyView>(() => (startPart ? firstView(startPart) : hasView(loadSystem(), 'front') ? 'front' : 'back'))
  const [selectedId, setSelectedId] = useState<string | null>(startPart?.id ?? null)
  const [scenarioId, setScenarioId] = useState<string | null>(startScenario?.id ?? null)
  const [depth, setDepth] = useState(0)
  const [query, setQuery] = useState('')
  const [expanded, setExpanded] = useState(false)
  const stageRef = useRef<HTMLDivElement>(null)
  const sheetRef = useRef<HTMLElement>(null)
  const tabRefs = useRef(new Map<SystemId, HTMLButtonElement>())
  const swipe = useRef<{ y: number; id: number } | null>(null)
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
  const open = Boolean(selected || scenario)
  const index = selected ? systemParts.indexOf(selected) : -1
  const lit = useMemo(
    () => (scenario ? new Set(scenario.highlight) : new Set(selectedId ? [selectedId] : [])),
    [scenario, selectedId],
  )
  const deck = useMemo(() => cardsForSystem(system), [system])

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

  /** Bring the active tab into view (the row scrolls sideways on phones) */
  const showTab = (id: SystemId) =>
    requestAnimationFrame(() => tabRefs.current.get(id)?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }))

  useEffect(() => {
    tabRefs.current.get(loadSystem())?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [])

  const setSystem = (id: SystemId) => {
    setSystemState(id)
    showTab(id)
    try { localStorage.setItem(SYSTEM_KEY, id) } catch { /* ignore */ }
  }

  /**
   * On a phone the details cover the lower part of the screen, so bring the picture up
   * under the header (also when picking from the list further down)
   */
  const showFigure = () => {
    if (!isPhone() || !stageRef.current) return
    const header = document.querySelector('.app-header')?.getBoundingClientRect().bottom ?? 0
    const gap = stageRef.current.getBoundingClientRect().top - header - 6
    if (Math.abs(gap) > 12) window.scrollBy({ top: gap, behavior: 'smooth' })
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
    showFigure()
    setSelectedId(p.id)
    setScenarioId(null)
    sheetRef.current?.scrollTo({ top: 0 })
  }

  const pickScenario = (s: LoopScenario | null) => {
    if (system !== 'colon') setSystem('colon')
    setView('front')
    if (s) showFigure()
    setScenarioId(s?.id ?? null)
    setSelectedId(null)
    setDepth(0)
    sheetRef.current?.scrollTo({ top: 0 })
  }

  const slide = (cm: number) => {
    setDepth(cm)
    setScenarioId(null)
    setSelectedId(cm > 0 ? segmentAt(cm).id : null)
  }

  const close = () => {
    setSelectedId(null)
    setScenarioId(null)
    setExpanded(false)
  }

  const step = (by: number) => {
    if (scenario) {
      const i = LOOP_SCENARIOS.indexOf(scenario)
      pickScenario(LOOP_SCENARIOS[(i + by + LOOP_SCENARIOS.length) % LOOP_SCENARIOS.length])
      return
    }
    const next = systemParts[(index + by + systemParts.length) % systemParts.length]
    if (next) select(next)
  }

  // ← / → step through, Escape closes the details (before the app's own Escape goes back)
  const stepRef = useRef(step)
  const closeRef = useRef(close)
  useEffect(() => {
    stepRef.current = step
    closeRef.current = close
  })
  useEffect(() => {
    if (!open) return
    const onKey = (e: globalThis.KeyboardEvent) => {
      const el = document.activeElement
      if (el instanceof HTMLElement && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))) return
      if (e.key === 'Escape') {
        // Only close the details: the app's own Escape would leave the page
        e.stopImmediatePropagation()
        closeRef.current()
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault()
        stepRef.current(e.key === 'ArrowRight' ? 1 : -1)
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [open])

  // Swipe the sheet's handle: up opens it fully, down makes it small or closes it
  const onSwipeStart = (e: ReactPointerEvent) => {
    swipe.current = { y: e.clientY, id: e.pointerId }
  }
  const onSwipeEnd = (e: ReactPointerEvent) => {
    const s = swipe.current
    swipe.current = null
    if (!s || s.id !== e.pointerId) return
    const dy = e.clientY - s.y
    if (Math.abs(dy) < 8) setExpanded((v) => !v)
    else if (dy < -30) setExpanded(true)
    else if (dy > 40) {
      if (expanded) setExpanded(false)
      else close()
    }
  }

  const noteFor = (key: string) => notesDoc.notes[key] ?? ''
  const setNote = (key: string, text: string) => updateNotes((prev) => withNote(prev, key, text))

  const sides: [string, string] = view === 'front' ? ['ขวา', 'ซ้าย'] : ['ซ้าย', 'ขวา']
  const position = scenario
    ? `${LOOP_SCENARIOS.indexOf(scenario) + 1}/${LOOP_SCENARIOS.length}`
    : `${index + 1}/${systemParts.length}`

  return (
    <main className={`app-main anat${open ? ' has-sheet' : ''}${expanded ? ' is-expanded' : ''}`} id="main">
      <div className="anat-top">
        <label className="anat-search">
          <Icon name="search" size={18} />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ค้นหา เช่น ตับ, femur, sigmoid, กดท้อง"
            aria-label="ค้นหาอวัยวะ"
          />
          {query && (
            <button type="button" className="anat-search__clear" onClick={() => setQuery('')} aria-label="ล้างคำค้น">
              <Icon name="x" size={16} />
            </button>
          )}
        </label>
        {query.trim() && (
          <div className="anat-results" role="list">
            {results.length === 0 && <p className="anat-results__none">ไม่พบ “{query.trim()}”</p>}
            {results.map((hit) =>
              hit.kind === 'part' ? (
                <button key={hit.part.id} type="button" role="listitem" onClick={() => { select(hit.part); setQuery('') }}>
                  <span className="anat-results__dot" style={{ background: hit.part.color ?? SYSTEM_BY_ID.get(hit.part.system)!.color }} />
                  <strong>{hit.part.th}</strong>
                  <span>{hit.part.en} · {SYSTEM_BY_ID.get(hit.part.system)!.label}</span>
                </button>
              ) : (
                <button key={hit.scenario.id} type="button" role="listitem" onClick={() => { pickScenario(hit.scenario); setQuery('') }}>
                  <span className="anat-results__dot" style={{ background: SYSTEM_BY_ID.get('colon')!.color }} />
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
              ref={(el) => { if (el) tabRefs.current.set(s.id, el); else tabRefs.current.delete(s.id) }}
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
      </div>

      <div className={`anat-body${isColon ? ' anat-body--colon' : ''}`}>
        <div className="anat-stage" ref={stageRef}>
          <p className="anat-hint">{sys.hint}</p>
          <AnatomyFigure
            key={`${system}-${view}`}
            base={sys.viewBox ?? FULL_BODY}
            view={view}
            parts={shown}
            lit={lit}
            selected={selected?.[view]?.length ? selected : null}
            color={sys.color}
            systemClass={`anat-layer--${system}`}
            landmarks={NEEDS_LANDMARKS.includes(system)}
            clipParts={system === 'region'}
            regionLines={system === 'region' && view === 'front'}
            sides={sides}
            label={`ร่างกาย${view === 'front' ? 'ด้านหน้า' : 'ด้านหลัง'} · ${sys.label}`}
            onSelect={(p) => select(p)}
            onClear={close}
            backdrop={isColon ? <ColonBackdrop />
              : system === 'vessel' && view === 'front' ? <path d={VESSEL_BACKDROP} className="anat-ghost" aria-hidden="true" />
              : undefined}
            overlay={isColon ? <ColonOverlay depth={depth} scenario={scenario} /> : undefined}
            hint={isColon ? undefined : 'แตะส่วนต่าง ๆ เพื่อดูชื่อ · กด + หรือแตะสองครั้งเพื่อซูม'}
            topLeft={canFront && canBack ? (
              <div className="anat-views" role="group" aria-label="มุมมอง">
                <button type="button" className={view === 'front' ? 'is-active' : ''} aria-pressed={view === 'front'} onClick={() => setView('front')}>
                  หน้า
                </button>
                <button type="button" className={view === 'back' ? 'is-active' : ''} aria-pressed={view === 'back'} onClick={() => setView('back')}>
                  หลัง
                </button>
              </div>
            ) : undefined}
          />
          {isColon && <ScopeSlider depth={scenario ? scenario.depth ?? 0 : depth} onChange={slide} />}
          <p className="anat-orient">
            {isColon ? 'ภาพหน้าท้องผู้ป่วยนอนหงาย · ' : ''}ซ้าย/ขวา คือข้างของผู้ป่วย
          </p>
        </div>

        <div className="anat-panel">
          {open ? (
            <article
              ref={sheetRef}
              className={`anat-info anat-sheet${scenario ? ' anat-info--scenario' : ''}`}
              style={{ '--sys': selected?.color ?? sys.color } as CSSProperties}
              aria-label={scenario ? scenario.title : selected!.th}
            >
              <div className="anat-sheet__bar">
                <button
                  type="button"
                  className="anat-sheet__handle"
                  onPointerDown={onSwipeStart}
                  onPointerUp={onSwipeEnd}
                  onPointerCancel={() => { swipe.current = null }}
                  aria-label={expanded ? 'ย่อ' : 'ขยายเต็มจอ'}
                  aria-expanded={expanded}
                >
                  <span />
                </button>
                <div className="anat-sheet__tools">
                  <span className="anat-info__badge">
                    {scenario ? 'ช่วยหมอเมื่อกล้องขด' : SYSTEM_BY_ID.get(selected!.system)!.label} · {position}
                  </span>
                  <button type="button" onClick={() => step(-1)} aria-label="ก่อนหน้า" title="ก่อนหน้า (←)">
                    <Icon name="arrowLeft" size={18} />
                  </button>
                  <button type="button" onClick={() => step(1)} aria-label="ถัดไป" title="ถัดไป (→)">
                    <Icon name="arrowRight" size={18} />
                  </button>
                  <button type="button" onClick={close} aria-label="ปิด" title="ปิด (Esc)">
                    <Icon name="x" size={18} />
                  </button>
                </div>
              </div>

              {scenario ? (
                <ScenarioCard
                  scenario={scenario}
                  note={noteFor(`scenario:${scenario.id}`)}
                  onNote={(t) => setNote(`scenario:${scenario.id}`, t)}
                />
              ) : selected && (
                <>
                  <header>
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
                </>
              )}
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

          <section className="anat-section" aria-labelledby="anat-list-title">
            <h3 id="anat-list-title">{sys.label} · {systemParts.length} ส่วน</h3>
            <div className="anat-list" role="list">
              {systemParts.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  role="listitem"
                  className={p.id === selectedId ? 'is-active' : ''}
                  style={{ '--chip': p.color ?? sys.color } as CSSProperties}
                  onClick={() => select(p)}
                >
                  <span className="anat-list__dot" aria-hidden="true" />
                  {p.th}
                  {!p[view]?.length && <small>{view === 'front' ? 'ด้านหลัง' : 'ด้านหน้า'}</small>}
                </button>
              ))}
            </div>
          </section>

          {isColon && <ScenarioPicker activeId={scenarioId} onPick={pickScenario} />}
          {isColon && <ColonTips />}
          {isColon && onOpenScope && (
            <button type="button" className="anat-scope-link" style={toolStyle('scope')} onClick={onOpenScope}>
              <ToolArt tool="scope" size={38} />
              <span>
                <strong>ตัวช่วยระหว่างส่อง</strong>
                <small>จับเวลาถอนกล้อง · คะแนน Boston · ขวดชิ้นเนื้อ</small>
              </span>
              <Icon name="chevronRight" size={18} />
            </button>
          )}

          <button type="button" className="anat-study" onClick={() => onStudy(`กายวิภาค · ${sys.label}`, deck)}>
            <Icon name="cards" size={18} /> ทวนแฟลชการ์ด {sys.label} ({deck.length} ใบ)
          </button>
        </div>
      </div>
    </main>
  )
}
