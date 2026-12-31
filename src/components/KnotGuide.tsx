import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { KNOT_BY_ID, KNOT_SOURCES, KNOTS, stretchOf, THROW_COUNTS, type KnotSourceId } from '../data/knots'
import type { KnotId } from '../knot3d/tying'
import type { KnotPlayer } from '../knot3d/player'
import { Icon } from './Icon'

/** The thread and the steel come in their own file, once this tab is open */
const loadPlayer = () => import('../knot3d/player').then((m) => m.thePlayer())

const prefersStill = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const KEYS: Record<string, [number, number]> = { ArrowLeft: [0.25, 0], ArrowRight: [-0.25, 0], ArrowUp: [0, 0.2], ArrowDown: [0, -0.2] }

function From({ ids }: { ids: KnotSourceId[] }) {
  return (
    <p className="pose-from">
      ที่มา{' '}
      {ids.map((id, i) => (
        <span key={id}>{i > 0 && ', '}<a href={KNOT_SOURCES[id].url} target="_blank" rel="noreferrer">{KNOT_SOURCES[id].short}</a></span>
      ))}
    </p>
  )
}

/** Watch a thread being tied: from any side, step by step, slowly if wanted */
export function KnotGuide() {
  const [id, setId] = useState<KnotId>('square')
  const [step, setStep] = useState(0)
  /** One step, or on to the end */
  const [playing, setPlaying] = useState<'no' | 'step' | 'all'>('no')
  const [slow, setSlow] = useState(false)
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [away, setAway] = useState(false)
  const [marks, setMarks] = useState<number[]>([])
  const hostRef = useRef<HTMLDivElement>(null)
  const barRef = useRef<HTMLInputElement>(null)
  const player = useRef<KnotPlayer | null>(null)
  const knot = KNOT_BY_ID.get(id)!
  const last = knot.steps.length - 1, now = knot.steps[step]

  const live = useRef({ step, playing, knot })
  useEffect(() => { live.current = { step, playing, knot } })

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    let gone = false
    void loadPlayer().then((p) => {
      if (gone) return
      player.current = p
      p.onAway = setAway
      p.onTime = (t, end) => {
        const bar = barRef.current
        if (bar && end) { bar.value = String(t); bar.style.setProperty('--at', String(t / end)) }
      }
      p.onEnd = () => {
        const { step: s, playing: how, knot: k } = live.current
        if (how === 'all' && s < k.steps.length - 1) setStep(s + 1)
        else setPlaying('no')
      }
      p.onReel = (reel) => setMarks(reel.done ? live.current.knot.steps.map((s) => stretchOf(s, reel.scenes)?.to ?? 0) : [])
      p.mount(host)
      setState('ready')
    }).catch(() => { if (!gone) setState('failed') })
    return () => {
      gone = true
      player.current?.unmount(host)
      player.current = null
    }
  }, [])

  // The step is shown from its beginning; without motion, as it looks when it is done
  const scrubbed = useRef(false)
  useEffect(() => {
    const p = player.current
    if (state !== 'ready' || !p) return
    if (scrubbed.current) { scrubbed.current = false; return }
    p.play(knot.id, now, { still: prefersStill() })
    setPlaying((was) => (prefersStill() ? 'no' : was === 'all' ? 'all' : 'step'))
  }, [state, knot, now])
  useEffect(() => { if (state === 'ready') player.current?.pace(slow) }, [slow, state])

  const go = useCallback((n: number) => {
    if (n === live.current.step) player.current?.play(live.current.knot.id, live.current.knot.steps[n], { still: prefersStill() })
    setPlaying(prefersStill() ? 'no' : 'step')
    setStep(n)
  }, [])
  const choose = (k: KnotId, n = 0) => { setMarks([]); setId(k); setStep(n); setPlaying('step') }

  const toggle = () => {
    const p = player.current
    if (!p) return
    if (playing !== 'no') { p.pause(); setPlaying('no'); return }
    setPlaying('all')
    if (!p.resume()) {
      // At the end of a step: on with the next one, or from the start again
      if (step < last) setStep(step + 1)
      else setStep(0)
    }
  }
  const scrub = (t: number) => {
    const p = player.current
    if (!p) return
    p.seek(t)
    setPlaying('no')
    const n = Math.max(0, marks.findIndex((m) => t <= m + 0.5))
    if (n !== step) { scrubbed.current = true; p.within(knot.steps[n]); setStep(n) }
  }

  const other = now.parts[0][1] === 'open' ? (id === 'granny' ? 'square' : 'granny') : null
  const end = marks.at(-1) ?? 0
  const stops = useMemo(() => marks.slice(0, -1).map((m) => `linear-gradient(var(--gap), var(--gap)) ${((m / end) * 100).toFixed(2)}% 0 / 3px 100% no-repeat`).join(', '), [marks, end])

  return (
    <div className="knots">
      <div className="knots__pick" role="radiogroup" aria-label="เลือกปม">
        {KNOTS.map((k) => (
          <button key={k.id} type="button" role="radio" aria-checked={k.id === id} className={k.id === 'granny' ? 'is-wrong' : ''} onClick={() => choose(k.id)}>
            <strong>{k.thai}</strong><small>{k.name}</small>
          </button>
        ))}
      </div>

      <div className="knots__top">
        <div className={`knot-stage is-${state}`}>
          <div
            ref={hostRef} className="knot-stage__view" role="img" tabIndex={state === 'ready' ? 0 : -1}
            aria-label={`ภาพ 3 มิติ ${knot.thai} ขั้นที่ ${step + 1}: ${now.title}`}
            onKeyDown={(e) => {
              const turn = KEYS[e.key]
              if (turn) player.current?.stage.turn(turn[0], turn[1])
              else if (e.key === '+' || e.key === '=') player.current?.stage.zoom(0.85)
              else if (e.key === '-') player.current?.stage.zoom(1.18)
              else return
              e.preventDefault()
            }}
          />
          {state === 'loading' && <p className="pose-stage__wait" role="status"><span aria-hidden="true" /> กำลังเตรียมไหม…</p>}
          {state === 'failed' && <p className="pose-stage__wait" role="status">เครื่องนี้เปิดภาพ 3 มิติไม่ได้ อ่านขั้นตอนด้านล่างได้ตามปกติ</p>}
          {state === 'ready' && (
            <>
              <p className="knot-stage__key" aria-hidden="true"><i className="is-short" /> ปลายสั้น <i className="is-long" /> ปลายยาว</p>
              {away && <button type="button" className="knot-stage__home" onClick={() => player.current?.stage.home()} aria-label="กลับไปมุมเดิม"><Icon name="rotate" size={18} /></button>}
            </>
          )}
        </div>

        <div className="knots__bar">
          <button type="button" className="knots__round" onClick={() => go(step - 1)} disabled={step === 0} aria-label="ขั้นก่อนหน้า"><Icon name="arrowLeft" size={20} /></button>
          <button type="button" className="knots__round is-main" onClick={toggle} disabled={state !== 'ready'} aria-label={playing !== 'no' ? 'หยุด' : 'เล่นต่อเนื่อง'}><Icon name={playing !== 'no' ? 'pause' : 'play'} size={22} filled /></button>
          <button type="button" className="knots__round" onClick={() => go(step + 1)} disabled={step === last} aria-label="ขั้นถัดไป"><Icon name="arrowRight" size={20} /></button>
          <input
            ref={barRef} type="range" className="knots__time" min={0} max={end || 1} step={0.5} defaultValue={0} disabled={!end}
            aria-label="เลื่อนดูทีละนิด" aria-valuetext={`ขั้นที่ ${step + 1} จาก ${last + 1}`} style={{ '--stops': stops || 'none' } as React.CSSProperties}
            onChange={(e) => scrub(Number(e.target.value))}
          />
          <button type="button" className="knots__slow" aria-pressed={slow} onClick={() => setSlow(!slow)}>ช้า</button>
        </div>
      </div>

      <div className="knots__text">
        <section className={`knots__now${now.warn ? ' is-warn' : ''}`} aria-live="polite">
          <p className="knots__count">ขั้นที่ {step + 1} จาก {last + 1}</p>
          <h2>{now.title}</h2>
          <p>{now.text}</p>
          {other && (
            <button type="button" className="knots__compare" onClick={() => choose(other, KNOT_BY_ID.get(other)!.steps.findIndex((s) => s.parts[0][1] === 'open'))}>
              <Icon name="swap" size={16} /> เทียบกับ{KNOT_BY_ID.get(other)!.thai}
            </button>
          )}
          <From ids={now.sources} />
        </section>

        <section className="knots__list">
          <h2>{knot.thai}</h2>
          <p>{knot.about}</p>
          <ol>
            {knot.steps.map((s, i) => (
              <li key={i}>
                <button type="button" aria-current={i === step ? 'step' : undefined} className={`${i === step ? 'is-now' : ''}${s.warn ? ' is-warn' : ''}`} onClick={() => go(i)}>
                  <span aria-hidden="true">{i + 1}</span> {s.title}
                </button>
              </li>
            ))}
          </ol>
        </section>

        <section className="knots__facts">
          <h2>ผูกกี่ครั้งดี</h2>
          <dl>
            {THROW_COUNTS.map((c) => (
              <div key={c.what}><dt>{c.what}</dt><dd>{c.count}<From ids={c.sources} /></dd></div>
            ))}
          </dl>
          <p>ถ้าปมแรกลอยเหนือแผล (air knot) แปลว่าแรงดึงหลุดระหว่างผูก ให้ผูกใหม่ ผูกซ้ำข้างบนไม่ช่วยให้ชิดขึ้น</p>
          <From ids={['wayne']} />
        </section>
      </div>

      <p className="sutures__note">ไหมในภาพหนากว่าจริงมากเพื่อให้เห็นทางพัน ใช้ดูลำดับมือก่อนฝึกกับแผ่นเย็บจริง และให้พี่ในทีมช่วยดูอีกที แหล่งที่มาส่วนหนึ่งเป็นคณะสัตวแพทย์ (USask, Bristol)</p>
    </div>
  )
}
