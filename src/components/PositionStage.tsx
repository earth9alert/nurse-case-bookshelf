import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Scene, Theatre } from '../body3d/theatre'
import { POSITION_LIMITS, type Heights } from '../data/positionLimits'
import type { Position } from '../data/positions'
import { Icon } from './Icon'

/** The model is large, so it comes in its own file once this page is open */
const loadTheatre = () => import('../body3d/theatre').then((m) => m.theTheatre())

const prefersStill = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Two numbers closer than this (px) are nudged apart, so both can be read */
const APART = 27

function spread(list: { x: number; y: number }[]) {
  const at = list.map((m) => ({ x: m.x, y: m.y }))
  for (let round = 0; round < 4; round++) {
    for (let i = 0; i < at.length; i++) {
      for (let j = i + 1; j < at.length; j++) {
        const dx = at[j].x - at[i].x, dy = at[j].y - at[i].y, d = Math.hypot(dx, dy)
        if (d >= APART) continue
        const push = (APART - d) / 2, ux = d > 0.5 ? dx / d : 1, uy = d > 0.5 ? dy / d : 0
        at[i].x -= ux * push
        at[i].y -= uy * push
        at[j].x += ux * push
        at[j].y += uy * push
      }
    }
  }
  return at
}

const KEYS: Record<string, [number, number]> = { ArrowLeft: [0.25, 0], ArrowRight: [-0.25, 0], ArrowUp: [0, 0.2], ArrowDown: [0, -0.2] }

interface PositionStageProps {
  position: Position
  /** The position itself, a step on the way to it, or with something moved */
  stage?: number
  value?: number
  /** The point being looked at, by its place in the list */
  chosen: number | null
  onChoose: (i: number | null) => void
  /** Points coloured and numbered; all of them unless told otherwise */
  only?: number[]
  /** Told what a finger found on the patient, instead of going to that point. The pads would give the points away, so they start out hidden */
  onTap?: (point: number | null) => void
  /** Told how high the calf and the ear lie above the heart */
  onHeights?: (h: Heights) => void
  /** Laid over the top of the picture */
  children?: ReactNode
}

/** The patient on the table: turn with a finger, tap a number or the place itself to go to that point */
export function PositionStage({ position, stage, value, chosen, onChoose, only, onTap, onHeights, children }: PositionStageProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  const marks = useRef<(HTMLButtonElement | null)[]>([])
  const theatre = useRef<Theatre | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')
  /** The position the model lies in now: a moment behind the one asked for */
  const [lying, setLying] = useState<{ position: Position; stage?: number; value?: number } | null>(null)
  const [slow, setSlow] = useState(false)
  const [pads, setPads] = useState(true)
  const [bones, setBones] = useState<'off' | 'coming' | 'on'>('off')
  const [turned, setTurned] = useState(false)
  /** Turned or zoomed by hand since the whole patient was last shown */
  const [moved, setMoved] = useState(false)
  const [touch, setTouch] = useState<{ x: number; y: number; hit: boolean; no: number } | null>(null)

  const live = useRef({ onTap, onChoose, onHeights })
  useEffect(() => { live.current = { onTap, onChoose, onHeights } })

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    let gone = false
    void (async () => {
      try {
        const th = await loadTheatre()
        if (gone) return
        th.onDraw = (list) => {
          const at = spread(list)
          list.forEach((m, i) => {
            const el = marks.current[i]
            if (!el) return
            el.style.transform = `translate(${at[i].x.toFixed(1)}px, ${at[i].y.toFixed(1)}px)`
            el.classList.toggle('is-behind', !m.front)
          })
        }
        th.onTurn = () => setMoved(true)
        th.onTap = (point, x, y) => {
          const { onTap: tell, onChoose: go } = live.current
          if (tell) {
            setTouch((t) => ({ x, y, hit: point !== null, no: (t?.no ?? 0) + 1 }))
            tell(point)
          } else if (point !== null) go(point)
        }
        // What an earlier visit left switched on
        th.setPads(true)
        th.mirror(false)
        void th.see(false)
        theatre.current = th
        th.mount(host)
        setState('ready')
      } catch {
        if (!gone) setState('failed')
      }
    })()
    return () => {
      gone = true
      theatre.current?.unmount(host)
      theatre.current = null
    }
  }, [])

  // Lay the patient as asked; the newest request wins
  const shown = useRef(false)
  useEffect(() => {
    const th = theatre.current
    if (state !== 'ready' || !th) return
    let gone = false
    const wait = setTimeout(() => setSlow(true), 250)
    const scene: Scene = { id: position.id, stage, value }
    void th.show(scene, { still: !shown.current || prefersStill(), quick: value !== undefined })
      .then((there) => {
        if (gone || !there) return
        shown.current = true
        setLying({ position, stage, value })
        setMoved(false)
        if (value !== undefined) {
          live.current.onHeights?.(th.heights())
          // The rest of the way, so that the slider is followed at once
          const near = [...(POSITION_LIMITS[position.id]?.stops ?? [])].sort((a, b) => Math.abs(a - value) - Math.abs(b - value))
          void th.fetch(...near.map((v) => ({ id: position.id, value: v })))
        }
        if (stage !== undefined && stage < position.steps.length) void th.fetch({ id: position.id, stage: stage + 1 })
        void th.readyAll()
      })
      .catch(() => { if (!gone && !shown.current) setState('failed') })
      .finally(() => { clearTimeout(wait); if (!gone) setSlow(false) })
    return () => { gone = true; clearTimeout(wait) }
  }, [position, stage, value, state])

  const there = lying?.position === position
  const onlyKey = only?.join() ?? null
  useEffect(() => {
    if (there) theatre.current?.only(onlyKey === null ? null : onlyKey.split(',').filter(Boolean).map(Number))
  }, [there, onlyKey])
  useEffect(() => {
    if (there && stage === undefined) theatre.current?.choose(chosen)
  }, [there, chosen, stage])

  const testing = !!onTap
  const showPads = (on: boolean) => { setPads(on); theatre.current?.setPads(on) }
  useEffect(() => {
    if (state === 'ready') showPads(!testing)
  }, [testing, position, state])

  const whole = () => {
    setMoved(false)
    if (chosen !== null) onChoose(null)
    else theatre.current?.home()
  }
  const seeBones = () => {
    const on = bones === 'off'
    setBones(on ? 'coming' : 'off')
    void theatre.current?.see(on).then((ok) => setBones((b) => (b === 'coming' ? (ok ? 'on' : 'off') : b)))
  }
  const mirror = (on: boolean) => { setTurned(on); theatre.current?.mirror(on) }
  /** A position that is different on its two sides can be seen for the other side too */
  const sided = position.id !== 'cesarean' && position.points.some((p) => p.one)
  useEffect(() => {
    if (!sided && turned) mirror(false)
  }, [sided, turned])

  return (
    <div className={`pose-stage is-${state}`}>
      <div
        ref={hostRef}
        className="pose-stage__view"
        role="img"
        aria-label={`หุ่น 3 มิติ ท่า${position.name}`}
        tabIndex={state === 'ready' ? 0 : -1}
        onKeyDown={(e) => {
          const turn = KEYS[e.key]
          if (turn) theatre.current?.turn(turn[0], turn[1])
          else if (e.key === '+' || e.key === '=') theatre.current?.zoom(0.85)
          else if (e.key === '-') theatre.current?.zoom(1.18)
          else return
          e.preventDefault()
        }}
      />
      {/* The list below says the same in words, so these are for eyes and fingers only */}
      {stage === undefined && value === undefined && there && (
        <div className="pose-stage__marks" aria-hidden="true">
          {position.points.map((p, i) => (only && !only.includes(i) ? null : (
            <button
              key={`${position.id}-${i}`}
              ref={(el) => { marks.current[i] = el }}
              type="button"
              tabIndex={-1}
              className={`pose-mark is-${p.kind}${chosen === i ? ' is-chosen' : ''}`}
              onClick={() => { setMoved(false); onChoose(chosen === i ? null : i) }}
            >
              <span>{i + 1}</span>
            </button>
          )))}
        </div>
      )}
      {touch && onTap && <span key={touch.no} className={`pose-stage__touch${touch.hit ? ' is-hit' : ''}`} style={{ left: touch.x, top: touch.y }} aria-hidden="true" />}
      {(state === 'loading' || (state === 'ready' && !lying)) && <p className="pose-stage__wait" role="status"><span aria-hidden="true" /> กำลังจัดหุ่นขึ้นเตียง…</p>}
      {state === 'failed' && <p className="pose-stage__wait" role="status">เครื่องนี้เปิดภาพ 3 มิติไม่ได้ อ่านจุดและขั้นตอนด้านล่างได้ตามปกติ</p>}
      {state === 'ready' && lying && slow && <p className="pose-stage__busy" role="status"><span aria-hidden="true" /> กำลังจัดท่า…</p>}
      {state === 'ready' && children}
      {state === 'ready' && lying && (
        <div className="pose-stage__tools">
          <button type="button" aria-pressed={bones !== 'off'} aria-busy={bones === 'coming'} onClick={seeBones}>
            <Icon name="body" size={16} /> {bones === 'coming' ? 'กำลังสร้าง…' : 'ใต้ผิวหนัง'}
          </button>
          {stage === undefined && (
            <button type="button" aria-pressed={pads} onClick={() => showPads(!pads)}>
              <Icon name="bed" size={16} /> ที่รอง
            </button>
          )}
          {sided && <button type="button" aria-pressed={turned} onClick={() => mirror(!turned)}><Icon name="swap" size={16} /> สลับข้าง</button>}
          {(moved || chosen !== null) && <button type="button" className="pose-stage__whole" onClick={whole} aria-label="ดูทั้งตัว"><Icon name="rotate" size={17} /></button>}
        </div>
      )}
    </div>
  )
}
