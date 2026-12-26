import { useEffect, useState } from 'react'
import { POSITION_SOURCES, type Position, type SourceId } from '../data/positions'
import type { Heights, Limit } from '../data/positionLimits'
import { NEW_QUIZ, type QuizState } from '../utils/positionCards'
import { setRecheck, useRecheck } from '../utils/recheck'
import { Icon } from './Icon'

/** What goes right under the model: playing the steps, trying a limit, finding the points */

export function From({ ids }: { ids: SourceId[] }) {
  return (
    <p className="pose-from">
      ที่มา{' '}
      {ids.map((id, i) => (
        <span key={id}>
          {i > 0 && ', '}
          <a href={POSITION_SOURCES[id].url} target="_blank" rel="noreferrer">{POSITION_SOURCES[id].short}</a>
        </span>
      ))}
    </p>
  )
}

/** One step at a time, or one after another by itself */
export function StepsPanel({ position, step, onStep }: { position: Position; step: number; onStep: (n: number) => void }) {
  const [playing, setPlaying] = useState(false)
  const last = position.steps.length
  const text = step === 0 ? `เตรียมให้ครบก่อน: ${position.prep.join(', ')}` : position.steps[step - 1]
  useEffect(() => {
    if (!playing) return
    // Long enough to read the line and to see it done
    const next = setTimeout(() => {
      if (step >= last) setPlaying(false)
      else onStep(step + 1)
    }, 2800 + text.length * 48)
    return () => clearTimeout(next)
  }, [playing, step, last, text, onStep])
  const go = (n: number) => { setPlaying(false); onStep(n) }
  return (
    <div className="pose-panel" role="group" aria-label="ลำดับการจัดท่า">
      <p className="pose-panel__line" aria-live="polite">
        <b>{step === 0 ? 'เตรียมของ' : `ขั้นที่ ${step} จาก ${last}`}</b> {text}
      </p>
      <div className="pose-panel__row">
        <button type="button" className="pose-panel__round" onClick={() => go(step - 1)} disabled={step === 0} aria-label="ขั้นก่อนหน้า"><Icon name="arrowLeft" size={20} /></button>
        <div className="pose-panel__bar" aria-hidden="true"><span style={{ width: `${(step / last) * 100}%` }} /></div>
        <button type="button" className="pose-panel__round" onClick={() => { if (step >= last) onStep(0); setPlaying(!playing) }} aria-label={playing ? 'หยุดเล่น' : 'เล่นต่อเนื่อง'}><Icon name={playing ? 'pause' : 'play'} size={20} /></button>
        <button type="button" className="pose-panel__round is-main" onClick={() => go(step + 1)} disabled={step === last} aria-label="ขั้นถัดไป"><Icon name="arrowRight" size={20} /></button>
      </div>
    </div>
  )
}

/** Move an arm, a leg or the table, and read where the danger begins */
export function LimitPanel({ limit, value, heights, onValue }: { limit: Limit; value: number; heights: Heights | null; onValue: (v: number) => void }) {
  const { level, text } = limit.read(value, heights ?? { calf: 0, ear: 0 })
  const at = limit.stops.indexOf(value)
  return (
    <div className={`pose-panel is-${level}`} role="group" aria-label={limit.title}>
      <div className="pose-panel__row">
        <label className="pose-panel__slide">
          <span>{limit.label} <b>{value}°</b></span>
          <input
            type="range" min={0} max={limit.stops.length - 1} step={1} value={at}
            aria-valuetext={`${value} องศา`}
            style={{ '--at': at / (limit.stops.length - 1) } as React.CSSProperties}
            onChange={(e) => onValue(limit.stops[Number(e.target.value)])}
          />
        </label>
      </div>
      <p className="pose-panel__line" aria-live="polite">{heights ? text : 'กำลังวัดจากหุ่น…'}</p>
    </div>
  )
}

/** Find every point on the model by touch */
export function QuizPanel({ position, quiz, onChange }: { position: Position; quiz: QuizState; onChange: (q: QuizState) => void }) {
  const total = position.points.length, done = quiz.found.length === total, last = quiz.found.at(-1)
  return (
    <div className="pose-panel" role="group" aria-label="หาจุดที่ต้องรองและเฝ้าดู">
      <p className="pose-panel__line" aria-live="polite">
        {quiz.shown
          ? <><b>เฉลยแล้ว</b> หาเองได้ {quiz.found.length} จาก {total} จุด ตัวเลขบนหุ่นคือจุดทั้งหมด</>
          : done
            ? <><b>ครบ {total} จุด</b> {quiz.missed ? `แตะพลาดไป ${quiz.missed} ครั้ง` : 'ไม่พลาดเลยสักครั้ง'}</>
            : last === undefined
              ? <><b>มี {total} จุด</b> หมุนหุ่นแล้วแตะตรงที่ต้องรองหรือเฝ้าดู</>
              : <><b>เจอ {quiz.found.length} จาก {total}</b> {position.points[last].name}: {position.points[last].how}</>}
      </p>
      <div className="pose-panel__row">
        <div className="pose-panel__bar" aria-hidden="true"><span style={{ width: `${(quiz.found.length / total) * 100}%` }} /></div>
        {!done && !quiz.shown && <button type="button" className="pose-panel__text" onClick={() => onChange({ ...quiz, shown: true })}>ดูเฉลย</button>}
        {(done || quiz.shown || quiz.missed > 0 || quiz.found.length > 0) && <button type="button" className="pose-panel__text" onClick={() => onChange(NEW_QUIZ)}>เริ่มใหม่</button>}
      </div>
    </div>
  )
}

/** A clock for looking at the pressure points again */
export function RecheckTimer({ position }: { position: Position }) {
  const t = useRecheck(), { minutes, what, from } = position.recheck
  const mine = t?.id === position.id
  const every = minutes % 60 === 0 ? `${minutes / 60} ชั่วโมง` : `${minutes} นาที`
  const start = () => setRecheck({ id: position.id, at: Date.now(), minutes })
  return (
    <section aria-labelledby="poses-recheck">
      <h3 id="poses-recheck">ตรวจซ้ำระหว่างผ่าตัด</h3>
      <div className={`pose-recheck${mine && t.due ? ' is-due' : ''}`}>
        <p>ทุก {every}: {what}</p>
        {/* Said once when it is time, not again with every second */}
        {mine && <p className="pose-recheck__clock"><span role="alert">{t.due && 'ถึงเวลาตรวจแล้ว'}</span> <span role="timer">{t.due ? `เลยมา ${t.text}` : t.text}</span></p>}
        <div className="pose-recheck__row">
          <button type="button" className="shifts__action" onClick={start}><Icon name="clock" size={18} /> {mine ? 'ตรวจแล้ว เริ่มรอบใหม่' : `จับเวลา ${every}`}</button>
          {mine && <button type="button" className="shifts__action shifts__action--ghost" onClick={() => setRecheck(null)}>หยุด</button>}
        </div>
        {t && !mine && <small>กำลังจับเวลาของท่าอื่นอยู่ กดแล้วจะเริ่มนับใหม่เป็นท่านี้</small>}
        <small>นับต่อแม้ปิดแอป แต่เตือนได้เฉพาะตอนเปิดแอปอยู่ อย่าใช้แทนนาฬิกาในห้องผ่าตัด</small>
        <From ids={from} />
      </div>
    </section>
  )
}
