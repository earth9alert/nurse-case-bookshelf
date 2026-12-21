import { useEffect, useState } from 'react'
import { Icon } from './Icon'
import { SAFETY_PHASES, type SafetyItem, type SafetyPhase, type SafetyPhaseId } from '../data/safetyChecklist'
import { readCountStatus } from '../utils/countStatus'

/** The WHO Surgical Safety Checklist for one operation: Sign in, Time out, Sign out */

const STORAGE_KEY = 'nurse-bookshelf-safety'

type Answer = 'yes' | 'na' | 'none' | 'risk'

interface SafetyState {
  procedure: string
  startedAt: string
  phase: SafetyPhaseId
  answers: Record<string, Answer>
  /** For a risk that is there: what it needs is ready */
  ready: Record<string, boolean>
  /** When each pause was completed */
  doneAt: Partial<Record<SafetyPhaseId, string>>
}

const PHASE_IDS = SAFETY_PHASES.map((p) => p.id)
const ANSWERS: Answer[] = ['yes', 'na', 'none', 'risk']

const freshState = (): SafetyState => ({
  procedure: '', startedAt: new Date().toISOString(), phase: 'signIn', answers: {}, ready: {}, doneAt: {},
})

function loadState(): SafetyState {
  try {
    const r = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Partial<SafetyState> | null
    if (!r || typeof r !== 'object') return freshState()
    const pick = <T,>(o: unknown, ok: (v: unknown) => v is T) =>
      Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([, v]) => ok(v))) as Record<string, T>
    return {
      procedure: typeof r.procedure === 'string' ? r.procedure.slice(0, 120) : '',
      startedAt: typeof r.startedAt === 'string' ? r.startedAt : new Date().toISOString(),
      phase: PHASE_IDS.includes(r.phase as SafetyPhaseId) ? (r.phase as SafetyPhaseId) : 'signIn',
      answers: pick(r.answers, (v): v is Answer => ANSWERS.includes(v as Answer)),
      ready: pick(r.ready, (v): v is boolean => v === true),
      doneAt: pick(r.doneAt, (v): v is string => typeof v === 'string'),
    }
  } catch {
    return freshState()
  }
}

const isDone = (s: SafetyState, item: SafetyItem) => {
  const a = s.answers[item.id]
  return a === 'risk' ? Boolean(s.ready[item.id]) : Boolean(a)
}
const doneIn = (s: SafetyState, phase: SafetyPhase) => phase.items.filter((i) => isDone(s, i)).length
const timeOf = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }) : '')

/** Stamps each pause that has just become complete, and clears the stamp of one that no longer is */
function stamp(s: SafetyState): SafetyState {
  const doneAt = { ...s.doneAt }
  for (const p of SAFETY_PHASES) {
    const complete = doneIn(s, p) === p.items.length
    if (complete && !doneAt[p.id]) doneAt[p.id] = new Date().toISOString()
    if (!complete) delete doneAt[p.id]
  }
  return { ...s, doneAt }
}

const CHOICES: Record<SafetyItem['kind'], { value: Answer; label: string }[]> = {
  check: [{ value: 'yes', label: 'ยืนยัน' }],
  checkNa: [{ value: 'yes', label: 'ยืนยัน' }, { value: 'na', label: 'ไม่เกี่ยวข้อง' }],
  risk: [{ value: 'none', label: 'ไม่มี' }, { value: 'risk', label: 'มี' }],
}

function CountNote({ onOpenCount }: { onOpenCount: () => void }) {
  const [status] = useState(readCountStatus)
  const text = status.state === 'ok' ? 'หน้านับของ: นับปิดตรงทุกรายการ'
    : status.state === 'off' ? `หน้านับของ: ไม่ตรง ${status.items} รายการ`
      : status.state === 'open' ? `หน้านับของ: นับปิดแล้ว ${status.closed} / ${status.total} รายการ`
        : 'ยังไม่ได้นับในหน้านับของ'
  return (
    <p className={`safety__count is-${status.state}`}>
      <span>{text}</span>
      <button type="button" onClick={onOpenCount}><Icon name="clipboard" size={16} /> เปิดหน้านับของ</button>
    </p>
  )
}

export function SafetyChecklist({ onOpenCount }: { onOpenCount: () => void }) {
  const [state, setState] = useState<SafetyState>(loadState)
  const [confirmReset, setConfirmReset] = useState(false)

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch { /* ignore */ }
  }, [state])

  const phase = SAFETY_PHASES.find((p) => p.id === state.phase) ?? SAFETY_PHASES[0]
  const phaseIndex = SAFETY_PHASES.indexOf(phase)
  const next = SAFETY_PHASES[phaseIndex + 1]
  const allDone = SAFETY_PHASES.every((p) => state.doneAt[p.id])
  const done = doneIn(state, phase)
  const risks = phase.items.filter((i) => state.answers[i.id] === 'risk')

  const answer = (item: SafetyItem, value: Answer) =>
    setState((s) => {
      const answers = { ...s.answers }
      const ready = { ...s.ready }
      if (answers[item.id] === value) delete answers[item.id]
      else answers[item.id] = value
      if (answers[item.id] !== 'risk') delete ready[item.id]
      return stamp({ ...s, answers, ready })
    })
  const setReady = (item: SafetyItem, on: boolean) =>
    setState((s) => stamp({ ...s, ready: { ...s.ready, [item.id]: on } }))
  const goTo = (id: SafetyPhaseId) => {
    setState((s) => ({ ...s, phase: id }))
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <main className="app-main shifts count safety" id="main">
      <div className="shifts__card">
        <label className="count__case">
          <span>หัตถการ</span>
          <input
            type="text"
            value={state.procedure}
            maxLength={120}
            placeholder="เช่น Lap chole (ไม่ใส่ชื่อผู้ป่วย)"
            onChange={(e) => setState((s) => ({ ...s, procedure: e.target.value }))}
          />
        </label>
        <p className="shifts__section-hint">
          ตามแบบ WHO Surgical Safety Checklist · อ่านออกเสียงกับทีม แล้วแตะตอบทีละข้อ · เป็นตัวช่วยจด ไม่แทนแบบฟอร์มของโรงพยาบาล
        </p>
      </div>

      <nav className="safety__steps" aria-label="ช่วงของเช็กลิสต์">
        {SAFETY_PHASES.map((p, i) => {
          const n = doneIn(state, p)
          const at = state.doneAt[p.id]
          return (
            <button
              key={p.id}
              type="button"
              className={`${p.id === phase.id ? 'is-current' : ''}${at ? ' is-done' : ''}`}
              aria-current={p.id === phase.id ? 'step' : undefined}
              onClick={() => goTo(p.id)}
            >
              <span className="safety__step-num" aria-hidden="true">{at ? <Icon name="check" size={14} /> : i + 1}</span>
              <strong>{p.name}</strong>
              <small>{at ? `ครบ ${timeOf(at)} น.` : `${n} / ${p.items.length}`}</small>
            </button>
          )
        })}
      </nav>

      <section className={`count__status${allDone ? ' is-good' : ''}`} role="status" aria-live="polite">
        {allDone
          ? `✅ ครบทั้ง 3 ช่วง${state.procedure.trim() ? ` · ${state.procedure.trim()}` : ''}`
          : <>{phase.name} · {phase.when} · <span className="count__status-num">ตอบแล้ว {done} / {phase.items.length}</span></>}
      </section>

      <p className="safety__who"><Icon name="user" size={16} /> {phase.who}</p>

      <ul className="safety__items">
        {phase.items.map((item) => {
          const a = state.answers[item.id]
          const ok = isDone(state, item)
          return (
            <li key={item.id} className={`${ok ? 'is-ok' : ''}${a === 'risk' ? ' is-risk' : ''}`}>
              <div className="safety__q">
                {item.hint && <small>{item.hint}</small>}
                <span>{item.text}</span>
              </div>
              <div className="safety__choices" role="group" aria-label={item.text}>
                {CHOICES[item.kind].map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    className={`${a === c.value ? 'is-on' : ''}${c.value === 'risk' ? ' is-warn' : ''}`}
                    aria-pressed={a === c.value}
                    onClick={() => answer(item, c.value)}
                  >
                    {a === c.value && <Icon name={c.value === 'risk' ? 'alert' : 'check'} size={15} />}
                    {c.label}
                  </button>
                ))}
              </div>
              {a === 'risk' && item.ready && (
                <label className="safety__ready">
                  <input type="checkbox" checked={Boolean(state.ready[item.id])} onChange={(e) => setReady(item, e.target.checked)} />
                  <span>{item.ready}</span>
                </label>
              )}
              {item.count && <CountNote onOpenCount={onOpenCount} />}
            </li>
          )
        })}
      </ul>

      {risks.length > 0 && (
        <p className="safety__risks" role="note">
          <Icon name="alert" size={16} /> มีความเสี่ยง {risks.length} ข้อในช่วงนี้ · บอกทีมให้ชัด
        </p>
      )}

      {next && (
        <button type="button" className="shifts__action safety__next" onClick={() => goTo(next.id)}>
          ไปช่วง {next.name} · {next.when} <Icon name="arrowRight" size={18} />
        </button>
      )}

      <button
        type="button"
        className={`count__reset${confirmReset ? ' is-confirm' : ''}`}
        onClick={() => {
          if (!confirmReset) {
            setConfirmReset(true)
            return
          }
          setState(freshState())
          setConfirmReset(false)
          window.scrollTo({ top: 0 })
        }}
        onBlur={() => setConfirmReset(false)}
      >
        <Icon name="rotate" size={16} /> {confirmReset ? 'แตะอีกครั้งเพื่อล้างแล้วเริ่มเคสใหม่' : 'เริ่มเคสใหม่'}
      </button>
    </main>
  )
}
