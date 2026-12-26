import { useCallback, useEffect, useRef, useState } from 'react'
import { Icon } from './Icon'
import { MyNote } from './MyNote'
import { From, LimitPanel, QuizPanel, RecheckTimer, StepsPanel } from './PositionPanels'
import { PositionStage } from './PositionStage'
import { POSITION_LIMITS, type Heights } from '../data/positionLimits'
import { NERVE_NAMES, POINT_KINDS, POSITIONS, POSITION_BY_ID, POSITION_RULES, POSITION_SOURCES, type PointKind, type PositionId } from '../data/positions'
import type { Flashcard } from '../utils/flashcardDeck'
import { NEW_QUIZ, positionCards } from '../utils/positionCards'
import { withPositionNote, type PositionNotes } from '../utils/positionNotes'

type Mode = 'points' | 'steps' | 'limit' | 'quiz'
const MODES: [Mode, string][] = [['points', 'จุดเสี่ยง'], ['steps', 'ทีละขั้น'], ['limit', 'ลองขยับ'], ['quiz', 'ทดสอบ']]

/** How each surgical position is set up, on a patient that can be turned, looked through and tried out */
export function PositionGuide({ notes, onNotesChange, onStudy, initialOpenId }: {
  notes: PositionNotes
  onNotesChange: (fn: (prev: PositionNotes) => PositionNotes) => void
  onStudy: (title: string, cards: Flashcard[]) => void
  /** Position to show on arrival (from a case or a search result) */
  initialOpenId?: string
}) {
  const [id, setId] = useState<PositionId>(() => (POSITION_BY_ID.has(initialOpenId as PositionId) ? (initialOpenId as PositionId) : 'supine'))
  const [mode, setMode] = useState<Mode>('points')
  const [chosen, setChosen] = useState<number | null>(null)
  const [step, setStep] = useState(0)
  const [value, setValue] = useState(0)
  const [heights, setHeights] = useState<Heights | null>(null)
  const [quiz, setQuiz] = useState(NEW_QUIZ)
  const [packed, setPacked] = useState<ReadonlySet<string>>(new Set())
  const position = POSITION_BY_ID.get(id)!, limit = POSITION_LIMITS[id]
  const tabs = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLOListElement>(null)

  // The row of positions is wider than a phone: keep the one shown in sight
  useEffect(() => {
    const row = tabs.current, on = row?.querySelector<HTMLElement>('.is-active')
    if (row && on) row.scrollTo({ left: on.offsetLeft - (row.clientWidth - on.clientWidth) / 2, behavior: 'smooth' })
  }, [id])

  const choose = (i: number | null) => {
    setChosen(i)
    if (i !== null) requestAnimationFrame(() => list.current?.children[i]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }))
  }
  /** Start a way of looking at a position from its beginning */
  const begin = (next: Mode, at: PositionId = id) => {
    setMode(next === 'limit' && !POSITION_LIMITS[at] ? 'points' : next)
    setChosen(null)
    setStep(0)
    setValue(POSITION_LIMITS[at]?.start ?? 0)
    setHeights(null)
    setQuiz(NEW_QUIZ)
  }
  const pick = (next: PositionId) => {
    if (next === id) return
    setId(next)
    setPacked(new Set())
    begin(mode, next)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const toStep = useCallback((n: number) => setStep(n), [])
  const tapped = (point: number | null) => {
    setQuiz((q) => (q.shown || q.found.length === position.points.length || (point !== null && q.found.includes(point))
      ? q
      : point === null ? { ...q, missed: q.missed + 1 } : { ...q, found: [...q.found, point] }))
  }
  const testing = mode === 'quiz' && !quiz.shown

  return (
    <main className="app-main shifts poses" id="main">
      {/* On a phone the picture stays in view through this part, then makes room for reading */}
      <div className="poses__look">
        <div className="poses__top">
          <div ref={tabs} className="poses__tabs" role="group" aria-label="ท่าผ่าตัด">
            {POSITIONS.map((p) => (
              <button key={p.id} type="button" aria-pressed={p.id === id} className={p.id === id ? 'is-active' : ''} onClick={() => pick(p.id)}>
                {p.short}
              </button>
            ))}
          </div>
          <PositionStage
            position={position}
            stage={mode === 'steps' ? step : undefined}
            value={mode === 'limit' ? value : undefined}
            chosen={chosen}
            onChoose={choose}
            only={testing ? quiz.found : mode === 'limit' ? [] : undefined}
            onTap={testing ? tapped : undefined}
            onHeights={setHeights}
          >
            <div className="pose-modes" role="group" aria-label="วิธีดู">
              {MODES.map(([m, label]) => (m === 'limit' && !limit ? null : (
                <button key={m} type="button" aria-pressed={mode === m} onClick={() => begin(m)}>{label}</button>
              )))}
            </div>
          </PositionStage>
          {mode === 'steps' && <StepsPanel position={position} step={step} onStep={toStep} />}
          {mode === 'limit' && limit && <LimitPanel limit={limit} value={value} heights={heights} onValue={setValue} />}
          {mode === 'quiz' && <QuizPanel position={position} quiz={quiz} onChange={setQuiz} />}
        </div>

        <div className="poses__text">
          <header className="poses__head">
            <h2>{position.name} <span lang="en">{position.en}</span></h2>
            <p>ใช้กับ {position.use}</p>
          </header>

          {mode === 'limit' && limit && (
            <section aria-labelledby="poses-limit">
              <h3 id="poses-limit">{limit.title}</h3>
              <p>เลื่อนแถบใต้ภาพแล้วดูว่าเปลี่ยนไปอย่างไร ระยะความสูงวัดจากหุ่นสูง 170 ซม. ผู้ป่วยจริงต่างจากนี้ ใช้ดูแนวโน้มเท่านั้น</p>
              <From ids={limit.from} />
            </section>
          )}

          {testing ? (
            <section aria-labelledby="poses-quiz">
              <h3 id="poses-quiz">หาให้ครบจากความจำ</h3>
              <p>หมุนหุ่นด้วยนิ้วเดียว ดูจากใต้เตียงได้ แตะตรงจุดที่ท่านี้ต้องรองหรือเฝ้าดู จุดที่เป็นทั้งสองข้าง แตะข้างไหนก็ได้</p>
              {quiz.found.length > 0 && <ul className="poses__found">{quiz.found.map((i) => <li key={i} className={`is-${position.points[i].kind}`}>{position.points[i].name}</li>)}</ul>}
            </section>
          ) : (
            <section aria-labelledby="poses-points">
              <h3 id="poses-points">จุดที่ต้องรองและเฝ้าดู</h3>
              <p className="poses__legend">
                {(Object.keys(POINT_KINDS) as PointKind[]).map((k) => <span key={k} className={`is-${k}`}>{POINT_KINDS[k]}</span>)}
              </p>
              <ol ref={list} className="poses__points">
                {position.points.map((p, i) => {
                  const open = chosen === i
                  return (
                    <li key={`${id}-${i}`} className={`pose-point is-${p.kind}${open ? ' is-open' : ''}`}>
                      <button type="button" aria-expanded={open} onClick={() => { if (mode === 'steps' || mode === 'limit') begin('points'); choose(open ? null : i) }}>
                        <span className="pose-point__no" aria-hidden="true">{i + 1}</span>
                        <span className="pose-point__name">
                          <strong>{p.name}</strong>
                          {open ? <small>{POINT_KINDS[p.kind]}</small> : <small>{p.how}</small>}
                        </span>
                        <Icon name="chevronRight" size={18} />
                      </button>
                      {open && (
                        <div className="pose-point__body">
                          <p><b>เพราะ</b> {p.why}</p>
                          <p><b>ทำอย่างไร</b> {p.how}</p>
                          {p.nerve && <p><b>เส้นสีส้มใต้ผิวหนัง</b> <span lang="en">{p.nerve.map((n) => NERVE_NAMES[n]).join(', ')}</span> (แนวโดยประมาณ)</p>}
                          <From ids={p.from} />
                        </div>
                      )}
                    </li>
                  )
                })}
              </ol>
            </section>
          )}

          <section aria-labelledby="poses-steps">
            <h3 id="poses-steps">ลำดับการจัดท่า</h3>
            <ol className="poses__steps">
              {position.steps.map((s, i) => (
                <li key={s} className={mode === 'steps' && step === i + 1 ? 'is-now' : ''}>
                  <button type="button" aria-current={mode === 'steps' && step === i + 1 ? 'step' : undefined} onClick={() => { if (mode !== 'steps') begin('steps'); setStep(i + 1) }}>{s}</button>
                </li>
              ))}
            </ol>
            <From ids={position.stepsFrom} />
          </section>
        </div>
      </div>

      <div className="poses__text">
        <section aria-labelledby="poses-prep">
          <h3 id="poses-prep">ของที่ต้องเตรียม</h3>
          <ul className="poses__prep">
            {position.prep.map((x) => (
              <li key={x}>
                <label>
                  <input
                    type="checkbox" checked={packed.has(x)}
                    onChange={() => setPacked((had) => { const now = new Set(had); if (!now.delete(x)) now.add(x); return now })}
                  />
                  <span>{x}</span>
                </label>
              </li>
            ))}
          </ul>
        </section>

        <RecheckTimer position={position} />

        <MyNote
          value={notes.notes[id] ?? ''}
          onChange={(text) => onNotesChange((prev) => withPositionNote(prev, id, text))}
          placeholder="เช่น หมอแต่ละคนชอบแบบไหน ของอยู่ตู้ไหน"
        />

        <button type="button" className="shifts__action shifts__action--ghost poses__study" onClick={() => onStudy(`ทวนท่า${position.name}`, positionCards([position]))}>
          <Icon name="cards" size={18} /> ทวนท่านี้ด้วยแฟลชการ์ด
        </button>

        <section aria-labelledby="poses-rules">
          <h3 id="poses-rules">ทุกท่าต้องจำ</h3>
          <ul className="poses__rules">
            {POSITION_RULES.map((r) => <li key={r.text}>{r.text} <From ids={r.from} /></li>)}
          </ul>
        </section>

        <p className="poses__note">
          <Icon name="alert" size={18} />
          <span>หุ่น กระดูก และแนวเส้นประสาทเป็นภาพโดยประมาณ สีบอกตำแหน่ง ไม่ใช่ค่าแรงกดจริง ผู้ป่วยแต่ละคนต่างกัน ให้ทำตามแนวทางของโรงพยาบาล ศัลยแพทย์ และทีมวิสัญญีก่อนเสมอ</span>
        </p>

        <details className="poses__sources">
          <summary>แหล่งที่มาทั้งหมด</summary>
          <ul>
            {Object.values(POSITION_SOURCES).map((s) => (
              <li key={s.url}><a href={s.url} target="_blank" rel="noreferrer">{s.name}</a></li>
            ))}
          </ul>
        </details>
      </div>
    </main>
  )
}
