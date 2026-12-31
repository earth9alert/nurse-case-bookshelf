import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { TRAY_BY_ID } from '../data/tray'
import type { ModelId } from '../table3d/models'
import type { TableShow } from '../table3d/show'
import type { InstrumentSet } from '../utils/instruments'
import { ALL, ROUND, type AskHow, type TableDoc } from '../utils/table'
import { asksFor, deal, isBetter, LEAST, modelsIn, patience, sumUp, type Answer, type Ask } from '../utils/tray'
import { Icon } from './Icon'
import { Shot, type Picture } from './TablePage'

const HOW: [AskHow, string, string][] = [['name', 'เรียกชื่อ', 'เช่น "Metzenbaum"'], ['task', 'บอกว่าจะทำอะไร', 'เช่น "จะเลาะเนื้อเยื่อบาง ๆ"']]

/** late: time is up and the right one is shown; helped: handed over after that, so it does not count */
type Phase = 'asking' | 'given' | 'late' | 'helped'

/** "What does the surgeon want?": find it on the tray and hand it over in time */
export function TableGame({ show, picture, doc, onChange, sets, initialSetId, playing, onPlaying, onLook }: {
  show: TableShow | null
  picture: Picture | null
  doc: TableDoc
  onChange: (fn: (prev: TableDoc) => TableDoc) => void
  sets: InstrumentSet[]
  initialSetId?: string
  playing: boolean
  onPlaying: (on: boolean) => void
  onLook: (ids: ModelId[]) => void
}) {
  const pools = useMemo(() => [
    { id: '', name: 'ทุกชิ้นบนโต๊ะ', ids: ALL },
    ...sets.map((s) => ({ id: s.id, name: s.name.trim() || 'เซ็ตไม่มีชื่อ', ids: modelsIn(s.items) })).filter((p) => p.ids.length >= LEAST),
  ], [sets])
  const [poolId, setPoolId] = useState(initialSetId ?? '')
  const pool = pools.find((p) => p.id === poolId) ?? pools[0]
  const missing = initialSetId && poolId === initialSetId && pool.id !== initialSetId
  const [how, setHow] = useState<AskHow>('name')
  const [timed, setTimed] = useState(true)

  const [tray, setTray] = useState<ModelId[]>([])
  const [asks, setAsks] = useState<Ask[]>([])
  const [answers, setAnswers] = useState<Answer[]>([])
  const [phase, setPhase] = useState<Phase>('asking')
  /** What was taken by mistake for this request */
  const [took, setTook] = useState<ModelId[]>([])
  const [result, setResult] = useState<(ReturnType<typeof sumUp> & { best: boolean; how: AskHow }) | null>(null)
  const ask = playing ? asks[answers.length] : undefined
  const streak = useMemo(() => { let n = 0; for (let i = answers.length - 1; i >= 0 && answers[i].right; i--) n++; return n }, [answers])
  const allowed = patience(streak, how)
  const spent = useRef(0)
  const barRef = useRef<HTMLSpanElement>(null)

  const start = () => {
    const ids = deal(pool.ids, doc.weak)
    setTray(ids)
    setAsks(asksFor(ids, how))
    setAnswers([])
    setTook([])
    setPhase('asking')
    setResult(null)
    onPlaying(true)
  }
  // The stage grows when the round begins, so the tray is laid out for its new shape
  useEffect(() => {
    if (!show || !playing || !tray.length) return
    const lay = requestAnimationFrame(() => { show.deal(tray, show.stage.camera.aspect); show.ask(true) })
    return () => cancelAnimationFrame(lay)
  }, [show, playing, tray])

  const next = useCallback((answer: Answer) => {
    const all = [...answers, answer]
    setTook([])
    setPhase('asking')
    show?.show1(null)
    if (all.length < asks.length) {
      setAnswers(all)
      show?.ask(true)
      return
    }
    const sum = sumUp(all), better = timed && sum.right > 0 && isBetter(sum, doc.best[how])
    setAnswers(all)
    setResult({ ...sum, best: better, how })
    onPlaying(false)
    onChange((d) => ({ ...d, weak: sum.again.map((a) => a.id), best: better ? { ...d.best, [how]: { right: sum.right, seconds: sum.seconds } } : d.best }))
  }, [answers, asks.length, show, timed, how, doc.best, onPlaying, onChange])

  // The clock runs only while the page is looked at
  useEffect(() => {
    if (!ask || phase !== 'asking') return
    spent.current = 0
    let last = performance.now()
    const beat = setInterval(() => {
      const now = performance.now()
      if (!document.hidden) spent.current += Math.min(now - last, 400) / 1000
      last = now
      if (!timed) return
      const left = Math.max(0, 1 - spent.current / allowed)
      barRef.current?.style.setProperty('--left', String(left))
      show?.urge(left < 0.55 ? (0.55 - left) / 0.55 : 0)
      if (left > 0) return
      setPhase('late')
      show?.urge(0)
      show?.show1(ask.id)
    }, 80)
    return () => clearInterval(beat)
  }, [ask, phase, timed, allowed, show])

  const take = useCallback((id: ModelId | null) => {
    if (!ask || !id || phase === 'given' || phase === 'helped') return
    if (phase === 'late') {
      if (!ask.ok.includes(id)) return show?.wrong(id)
      setPhase('helped')
      return show?.give(id, () => next({ ask, seconds: spent.current, right: false, took }))
    }
    if (!ask.ok.includes(id)) {
      setTook((t) => (t.includes(id) ? t : [...t, id]))
      show?.wrong(id)
      return
    }
    setPhase('given')
    const seconds = spent.current, right = took.length === 0
    show?.give(id, () => next({ ask, seconds, right, took }))
  }, [ask, phase, took, show, next])
  useEffect(() => { if (show && playing) show.onPick = take }, [show, playing, take])

  if (playing && ask) {
    const wrong = took.at(-1), name = TRAY_BY_ID.get(ask.id)!
    return (
      <section className="tray-game">
        <p className="tray-game__count">{answers.length + 1} จาก {asks.length}{streak > 1 && <span> ถูกติดกัน {streak}</span>}</p>
        <p className="tray-game__ask" aria-live="assertive">“{ask.text}”</p>
        {timed && <div className="tray-game__time" aria-hidden="true"><span ref={barRef} className={phase === 'asking' ? '' : 'is-still'} /></div>}
        <p className={`tray-game__say${phase === 'late' || wrong ? ' is-wrong' : ''}`} aria-live="polite">
          {phase === 'given' ? (took.length ? `ใช่ ชิ้นนี้คือ ${name.name}` : 'ถูกต้อง')
            : phase === 'helped' ? `ชิ้นนี้คือ ${name.name} รอบหน้าจะถามอีก`
            : phase === 'late' ? <><b>หมดเวลา</b> หมอขอ {name.name}: {name.mark} แตะชิ้นที่มีกรอบเพื่อส่ง</>
              : wrong ? <><b>นั่น {TRAY_BY_ID.get(wrong)!.name}</b> {TRAY_BY_ID.get(wrong)!.mark}</>
                : 'แตะเครื่องมือบนถาดเพื่อส่งให้หมอ'}
        </p>
        <details className="tray-game__list">
          <summary>เลือกจากปุ่มแทนภาพ</summary>
          <div>{tray.map((id, i) => <button key={id} type="button" onClick={() => take(id)} aria-label={`ชิ้นที่ ${i + 1}: ${TRAY_BY_ID.get(id)!.mark}`}><Shot id={id} picture={picture} /></button>)}</div>
        </details>
        <button type="button" className="tray-game__stop" onClick={() => onPlaying(false)}>เลิกรอบนี้</button>
      </section>
    )
  }

  const best = doc.best[how]
  return (
    <section className="tray-game">
      {result && (
        <div className="tray-game__result" role="status">
          <h2>ส่งถูกตั้งแต่ชิ้นแรก {result.right} จาก {ROUND}</h2>
          <p>{result.right > 0 && `เฉลี่ยชิ้นละ ${result.seconds} วินาที `}{result.best && 'ดีที่สุดเท่าที่เล่นมา'}</p>
          {result.again.length > 0 && (
            <>
              <h3>ดูอีกทีก่อนเล่นรอบหน้า</h3>
              <ul>
                {result.again.map(({ id, took: by }) => {
                  const t = TRAY_BY_ID.get(id)!
                  return (
                    <li key={id}>
                      <button type="button" onClick={() => onLook(by && by !== id ? [id, by] : [id])}>
                        <Shot id={id} picture={picture} />
                        <span><strong>{t.name}</strong><small>{t.mark}</small>{by && <small>หยิบ {TRAY_BY_ID.get(by)!.name} มาแทน แตะเพื่อดูเทียบกัน</small>}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </>
          )}
        </div>
      )}
      {!result && <p className="tray-game__intro">หมอขอเครื่องมือทีละชิ้น หาบนถาดแล้วแตะเพื่อส่ง รอบละ {ROUND} ครั้ง ชิ้นที่พลาดจะกลับมาก่อนในรอบหน้า</p>}
      {missing && <p className="tray-game__intro">เซ็ตที่เลือกมีเครื่องมือที่ปั้นไว้ไม่ถึง {LEAST} ชิ้น รอบนี้จึงใช้ทุกชิ้นบนโต๊ะ</p>}

      <fieldset className="tray-game__pick">
        <legend>หมอขอแบบไหน</legend>
        {HOW.map(([id, label, eg]) => (
          <label key={id}><input type="radio" name="tray-how" checked={how === id} onChange={() => setHow(id)} /><span><strong>{label}</strong><small>{eg}</small></span></label>
        ))}
      </fieldset>
      {pools.length > 1 && (
        <label className="tray-game__set">
          <span>ฝึกกับ</span>
          <select value={pool.id} onChange={(e) => setPoolId(e.target.value)}>
            {pools.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.ids.length} ชิ้น)</option>)}
          </select>
        </label>
      )}
      <label className="tray-game__clock"><input type="checkbox" checked={timed} onChange={(e) => setTimed(e.target.checked)} /> จับเวลา</label>
      <button type="button" className="btn-primary tray-game__go" onClick={start} disabled={!show}><Icon name="play" size={18} filled /> {result ? 'เล่นอีกรอบ' : 'เริ่ม'}</button>
      {best && <p className="tray-game__best">ดีที่สุด: ถูก {best.right} จาก {ROUND} เฉลี่ย {best.seconds} วินาที</p>}
    </section>
  )
}
