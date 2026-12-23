import { useEffect, useImperativeHandle, useRef, useState, type PointerEvent, type Ref } from 'react'
import type { Item, Stage } from '../tank3d/stage'
import { SCENES, isNight, type AquariumDoc, type Decor } from '../utils/aquarium'
import { daylight, homeSpot } from '../utils/daylight'
import { loadWeatherSettings } from '../utils/weather'
import {
  BALL_R, SURFACE, bubbleAt, call, createSim, dropFood, fishAt, floorOf, pet, pop, resize, sandHeight, setBall, setFish, step,
  type TankSim,
} from '../utils/tankSim'
import { chestOpen, decorAt, decorSpot, drawOverlay } from '../utils/tankOverlay'

/** The 3D side is large, so it comes in its own file once a tank is on screen */
const loadStage = () => import('../tank3d/stage').then((m) => m.theStage())

/** What a finger on the glass does. 'watch' is the home card: taps only, so the page still scrolls. */
export type TankMode = 'watch' | 'feed' | 'play' | 'arrange' | 'fish'

export interface TankHandle {
  /** A pinch of food across the surface */
  feed: () => void
  /** A breath of bubbles to pop */
  blow: () => void
}

interface FishTankProps {
  doc: AquariumDoc
  mode: TankMode
  label: string
  ball?: boolean
  /** The decoration being moved, or the fish being looked at */
  selected?: string | null
  onFed: (id: string) => void
  onPop?: () => void
  onPickFish?: (id: string) => void
  onPickDecor?: (id: string | null) => void
  onMoveDecor?: (id: string, x: number, depth: number) => void
  ref?: Ref<TankHandle>
}

/** A still picture for those who asked for less motion moves only this long after a touch */
const STILL_PLAY_MS = 7000
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi)

interface Engine {
  sim: TankSim
  /** Screen pixels per tank unit */
  unit: number
  wake: () => void
}

/** The tank itself: the 3D picture, and over it a clear canvas for names, hearts and the finger */
export function FishTank(props: FishTankProps) {
  const { doc, mode, label, ball = false, ref } = props
  const hostRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const engine = useRef<Engine | null>(null)
  const live = useRef(props)
  /** A decoration under the finger, not saved until it is let go */
  const held = useRef<{ id: string; dx: number; dy: number; x: number; depth: number; moved: boolean } | null>(null)
  const touch = useRef<{ id: number; x: number; y: number; at: number; moved: boolean; petted: boolean } | null>(null)

  useEffect(() => { live.current = props })

  useEffect(() => {
    const canvas = canvasRef.current, host = hostRef.current
    const c = canvas?.getContext('2d')
    if (!canvas || !host || !c) return
    let stage: Stage | null = null, gone = false
    const sim = createSim(320, 200)
    const still = window.matchMedia('(prefers-reduced-motion: reduce)')
    let raf = 0, last = 0, tick = 0, seen = false, playUntil = 0, pixels = 1
    let box: Parameters<Stage['resize']> = [320, 200, 1, 1]
    const outside = () => daylight(live.current.doc.light, Date.now(), loadWeatherSettings().place ?? homeSpot())
    let light = outside()

    const picture = () => {
      const { doc } = live.current
      const h = held.current
      const decor = h ? doc.decor.map((d) => (d.id === h.id ? { ...d, x: h.x, depth: h.depth } : d)) : doc.decor
      return { sim, decor, scene: doc.scene, sand: doc.sand, light, still: !running() }
    }
    const draw = () => {
      if (!stage) return
      const { mode, selected } = live.current
      const frame = picture(), { decor } = frame
      sim.vents = decor.flatMap((d: Decor) => {
        const up = d.kind === 'chest' ? chestOpen(sim.t + d.x * 9) > 0.4 : d.kind === 'tube' && Math.sin(sim.t * 0.4 + d.x * 20) > 0.7
        const p = decorSpot(sim, d)
        return up ? [{ x: p.x, y: p.y - (d.kind === 'chest' ? 18 : 42) }] : []
      })
      const picked = mode === 'fish' && sim.fish.find((s) => s.id === selected)
      if (picked) picked.nameUntil = sim.t + 0.5
      stage.draw(frame)
      c.setTransform(pixels, 0, 0, pixels, 0, 0)
      c.clearRect(0, 0, sim.w, sim.h)
      drawOverlay(c, sim, decor, mode === 'arrange' ? selected ?? null : null, light.dark)
    }

    const running = () => stage !== null && seen && !document.hidden && (!still.matches || performance.now() < playUntil)
    const frame = (now: number) => {
      raf = 0
      if (tick) stage?.paced(now - tick)
      tick = now
      // On the home screen half the frames will do, and spare the battery; while played with, all of them
      const gap = live.current.mode === 'watch' && now > playUntil ? 29 : 12
      if (now - last >= gap) {
        const dt = Math.min((now - last) / 1000, 0.05)
        last = now
        for (const id of new Set(step(sim, dt))) live.current.onFed(id)
        draw()
      }
      schedule()
      if (!raf) tick = 0
    }
    const schedule = () => { if (!raf && running()) raf = requestAnimationFrame(frame) }
    const wake = () => {
      playUntil = performance.now() + STILL_PLAY_MS
      schedule()
    }

    const refresh = () => {
      const { doc } = live.current
      sim.night = isNight(doc.light, new Date().getHours())
      light = outside()
      setFish(sim, doc.fish, Date.now())
      if (!running()) draw()
      schedule()
    }

    const size = () => {
      const w = canvas.clientWidth, h = canvas.clientHeight
      if (!w || !h) return
      const unit = clamp(Math.sqrt(w * h) / 265, 1, 2)
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      pixels = dpr * unit
      if (sim.fish.length) resize(sim, w / unit, h / unit)
      else Object.assign(sim, { w: w / unit, h: h / unit })
      engine.current = { sim, unit, wake }
      box = [w, h, unit, dpr]
      stage?.resize(...box)
      refresh()
    }
    size()
    void (async () => {
      try {
        // On the home screen, everything else comes first
        if (live.current.mode === 'watch') await new Promise((done) => setTimeout(done, 300))
        const s = await loadStage()
        if (gone) return
        s.mount(host)
        s.resize(...box)
        await s.warm(picture())
        if (gone) return
        stage = s
        size()
        setState('ready')
      } catch {
        if (!gone) setState('failed')
      }
    })()
    const sizes = new ResizeObserver(size)
    sizes.observe(canvas)
    const views = new IntersectionObserver(([e]) => {
      seen = e.isIntersecting
      schedule()
    })
    views.observe(canvas)
    // Hunger, bedtime and the sun move on while it is open
    const minute = window.setInterval(refresh, 60_000)
    document.addEventListener('visibilitychange', refresh)
    still.addEventListener('change', schedule)
    canvas.addEventListener('tank-refresh', refresh)
    return () => {
      gone = true
      cancelAnimationFrame(raf)
      sizes.disconnect()
      views.disconnect()
      window.clearInterval(minute)
      document.removeEventListener('visibilitychange', refresh)
      still.removeEventListener('change', schedule)
      canvas.removeEventListener('tank-refresh', refresh)
      engine.current = null
    }
  }, [])

  useEffect(() => { canvasRef.current?.dispatchEvent(new Event('tank-refresh')) }, [doc, props.selected, mode])
  useEffect(() => {
    if (!engine.current) return
    const thrown = ball && mode === 'play'
    setBall(engine.current.sim, thrown)
    // Only a ball sets a resting tank going; opening one does not
    if (thrown) engine.current.wake()
    else canvasRef.current?.dispatchEvent(new Event('tank-refresh'))
  }, [ball, mode])

  useImperativeHandle(ref, () => ({
    feed: () => {
      const e = engine.current
      if (!e) return
      dropFood(e.sim, e.sim.w * (0.25 + Math.random() * 0.5), SURFACE, Math.max(4, e.sim.fish.length + 1))
      e.wake()
    },
    blow: () => {
      const e = engine.current
      if (!e) return
      const { sim } = e
      const x = sim.w * (0.2 + Math.random() * 0.6)
      for (let i = 0; i < 9; i++) {
        sim.bubbles.push({ x: x + (Math.random() - 0.5) * 70, y: floorOf(sim) + 4 - Math.random() * 26, r: 4 + Math.random() * 6, sway: Math.random() * 6 })
      }
      sim.awakeUntil = sim.t + 25
      e.wake()
    },
  }), [])

  const at = (e: { clientX: number; clientY: number }) => {
    const { unit } = engine.current!
    const r = canvasRef.current!.getBoundingClientRect()
    return { x: (e.clientX - r.left) / unit, y: (e.clientY - r.top) / unit }
  }

  /** A stroke, a popped bubble or a tap on the water. False when it was only water. */
  const poke = (sim: TankSim, x: number, y: number): boolean => {
    const bubble = bubbleAt(sim, x, y)
    if (bubble) {
      pop(sim, bubble)
      props.onPop?.()
      return true
    }
    const fish = fishAt(sim, x, y)
    if (fish) pet(sim, fish)
    return Boolean(fish)
  }

  const onDown = (e: PointerEvent<HTMLCanvasElement>) => {
    const en = engine.current
    if (!en || mode === 'watch' || mode === 'fish' || touch.current || e.button > 0) return
    const { sim } = en
    const p = at(e)
    e.currentTarget.setPointerCapture(e.pointerId)
    touch.current = { id: e.pointerId, ...p, at: sim.t, moved: false, petted: false }
    en.wake()
    if (mode === 'feed') dropFood(sim, p.x, p.y)
    if (mode === 'play') {
      const b = sim.ball
      if (b && Math.hypot(b.x - p.x, b.y - p.y) < BALL_R + 12) b.held = true
      else touch.current.petted = poke(sim, p.x, p.y)
    }
    if (mode === 'arrange') {
      const d = decorAt(sim, doc.decor, p.x, p.y)
      props.onPickDecor?.(d?.id ?? null)
      if (d) {
        const spot = decorSpot(sim, d)
        held.current = { id: d.id, dx: spot.x - p.x, dy: spot.y - p.y, x: d.x, depth: d.depth, moved: false }
      }
    }
  }

  const onMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const en = engine.current, t = touch.current
    if (!en || !t || t.id !== e.pointerId) return
    const { sim } = en
    const p = at(e)
    const far = Math.hypot(p.x - t.x, p.y - t.y)
    en.wake()
    if (mode === 'feed' && far > 20) {
      dropFood(sim, p.x, p.y)
      Object.assign(t, p)
    }
    if (mode === 'play') {
      const b = sim.ball
      if (b?.held) {
        const dt = Math.max(sim.t - t.at, 0.016)
        b.vx = clamp((p.x - b.x) / dt, -260, 260)
        b.vy = clamp((p.y - b.y) / dt, -260, 260)
        b.x = clamp(p.x, BALL_R, sim.w - BALL_R)
        b.y = clamp(p.y, SURFACE, floorOf(sim))
        b.movedAt = sim.t
        t.at = sim.t
      } else if (far > 6 || t.moved) {
        t.moved = true
        sim.lure = { x: clamp(p.x, 0, sim.w), y: clamp(p.y, 0, sim.h) }
        sim.awakeUntil = sim.t + 25
      }
    }
    const h = held.current
    if (h && (h.moved || far > 4)) {
      h.moved = true
      h.x = clamp((p.x + h.dx) / sim.w, 0.03, 0.97)
      h.depth = clamp((p.y + h.dy - floorOf(sim) - 3) / (sandHeight(sim.h) - 9), 0, 1)
    }
  }

  const onUp = (e: PointerEvent<HTMLCanvasElement>) => {
    const en = engine.current, t = touch.current
    if (!t || t.id !== e.pointerId) return
    touch.current = null
    const h = held.current
    held.current = null
    if (h?.moved) props.onMoveDecor?.(h.id, h.x, h.depth)
    if (!en) return
    const { sim } = en
    if (sim.ball?.held) sim.ball.held = false
    else if (mode === 'play' && !t.moved && !t.petted) call(sim, t.x, t.y)
    sim.lure = null
  }

  const water = SCENES.find((s) => s.id === doc.scene)!
  return (
    <div ref={hostRef} className={`tank is-${mode} is-${state}`} style={{ background: `linear-gradient(${water.top}, ${water.mid} 45%, ${water.low})` }}>
      {state === 'failed' && <p>เครื่องนี้เปิดภาพ 3 มิติไม่ได้ ปลายังอยู่ครบ ลองปิดแอปแล้วเปิดใหม่</p>}
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={label}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onClick={(e) => {
          const en = engine.current
          if (!en || (mode !== 'watch' && mode !== 'fish')) return
          const { x, y } = at(e)
          if (mode === 'fish') {
            const fish = fishAt(en.sim, x, y)
            if (fish) props.onPickFish?.(fish.id)
          }
          if (!poke(en.sim, x, y)) call(en.sim, x, y)
          en.wake()
        }}
      />
    </div>
  )
}

/** Pictures are taken once at this size, whatever the size they are shown at */
const THUMB_PX = 128

/** A creature or a decoration as a small still picture */
export function TankThumb({ size = 56, ...item }: { size?: number } & Item) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const kind = 'fish' in item ? item.fish : item.decor
  const color = 'fish' in item ? item.color : -1
  useEffect(() => {
    let gone = false
    void loadStage()
      .then((stage) => stage.portrait((color < 0 ? { decor: kind } : { fish: kind, color }) as Item, THUMB_PX))
      .then((picture) => {
        const canvas = canvasRef.current, c = canvas?.getContext('2d')
        if (gone || !canvas || !c) return
        c.clearRect(0, 0, THUMB_PX, THUMB_PX)
        c.drawImage(picture, 0, 0)
        canvas.classList.add('is-ready')
      })
      .catch(() => {}) // without 3D the name under it still says what it is
    return () => { gone = true }
  }, [kind, color])
  return <canvas ref={canvasRef} className="tank-thumb" width={THUMB_PX} height={THUMB_PX} style={{ width: size, height: size }} aria-hidden="true" />
}
