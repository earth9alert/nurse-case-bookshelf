import { useLayoutEffect, useRef, useState } from 'react'
import type { Season } from '../hooks/useSeason'
import type { Burst } from '../season/motion'
import type { Picture } from '../season/scenes'
import type { View } from '../season/paint'

type Scenes = typeof import('../season/scenes') & typeof import('../season/motion')
/** Kept once loaded, so coming back to the home page paints in the same frame */
let scenes: Scenes | null = null
const load = async () => scenes ??= { ...(await import('../season/scenes')), ...(await import('../season/motion')) }

/** The moment shown when nothing may move */
const STILL = 2.55
const FRAME = 1000 / 30

/**
 * The picture behind the greeting: one canvas painted once, and one over it for what moves.
 * Only drawn while it is on screen. Until it is ready the sky in the same colours is there, from CSS.
 */
export function SeasonScene({ season: { look, phase, moon, wet, date, own }, dark }: { season: Season; dark: boolean }) {
  const years = own?.years ?? null
  const box = useRef<HTMLDivElement>(null)
  const [ready, setReady] = useState(scenes !== null)

  useLayoutEffect(() => {
    const el = box.current!, [base, live] = el.querySelectorAll('canvas')
    let over = false, stop = () => {}

    const start = (lib: Scenes) => {
      const calm = window.matchMedia('(prefers-reduced-motion: reduce)')
      const density = Math.min(window.devicePixelRatio || 1, 2)
      let picture: Picture | null = null, c: CanvasRenderingContext2D, view: View
      let frame = 0, last = 0, t = 1.7, seen = true
      const bursts: (Burst & { at: number })[] = []

      const draw = () => {
        const s = picture!.stage
        c.clearRect(-s.w / 2, s.top, s.w, -s.top)
        for (const act of picture!.actors) act(c, calm.matches ? STILL : t)
        for (const b of bursts) b.draw(c, t - b.at)
      }
      const tick = (now: number) => {
        frame = requestAnimationFrame(tick)
        if (now - last < FRAME - 2) return
        // A pause is not caught up with
        t += Math.min(now - last, 100) / 1000
        last = now
        for (let i = bursts.length - 1; i >= 0; i--) if (t - bursts[i].at > bursts[i].life) bursts.splice(i, 1)
        draw()
      }
      const run = () => {
        cancelAnimationFrame(frame)
        frame = 0
        if (!picture) return
        if (calm.matches) draw()
        else if (seen && !document.hidden) { last = performance.now(); frame = requestAnimationFrame(tick) }
      }
      const compose = () => {
        const width = el.clientWidth, height = el.clientHeight
        if (!width || !height || (view && view.width === width && view.height === height)) return
        view = lib.viewOf(look, { width, height, land: parseFloat(getComputedStyle(el).getPropertyValue('--season-land')) || 124, phase, dark, moon, wet, date, years })
        picture = lib.paint(lib.setUp(base, view, density), look, view)
        c = lib.setUp(live, view, density)
        if (!calm.matches) draw()
        run()
      }
      const onTap = (e: MouseEvent) => {
        if (!picture || calm.matches) return
        const r = live.getBoundingClientRect(), k = view.land / 130
        if (bursts.length > 5) bursts.shift()
        bursts.push({ ...lib.burst(picture.stage, picture.tap, picture.colors, (e.clientX - r.left - r.width / 2) / k, (e.clientY - r.bottom) / k, Math.round(t * 1000)), at: t })
      }

      compose()
      const size = new ResizeObserver(compose)
      size.observe(el)
      const sight = new IntersectionObserver(([q]) => { seen = q.isIntersecting; run() })
      sight.observe(el)
      document.addEventListener('visibilitychange', run)
      calm.addEventListener('change', run)
      live.addEventListener('click', onTap)
      stop = () => {
        cancelAnimationFrame(frame)
        size.disconnect()
        sight.disconnect()
        document.removeEventListener('visibilitychange', run)
        calm.removeEventListener('change', run)
        live.removeEventListener('click', onTap)
      }
    }

    if (scenes) start(scenes)
    // Not saved on the device yet and no connection: the sky stays as it is
    else load().then((lib) => { if (!over) { start(lib); setReady(true) } }, () => {})
    return () => { over = true; stop() }
  }, [look, phase, dark, moon, wet, date, years])

  return (
    <div ref={box} className={`season__scene${ready ? ' is-ready' : ''}`} aria-hidden="true">
      <canvas />
      <canvas />
    </div>
  )
}

// ── Small ones for the list ────────────────────────────────────────────────

/** One at a time, with a breath between, so opening the list never holds up a finger */
const waiting: (() => void)[] = []
let busy = false
const next = () => {
  const job = waiting.shift()
  busy = !!job
  if (job) { job(); setTimeout(next, 16) }
}

export function SeasonThumb({ look, phase, dark, date, years = null }: Pick<Season, 'look' | 'phase' | 'date'> & { dark: boolean; years?: number | null }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const el = ref.current!
    let over = false
    const job = () => {
      if (over || !scenes) return
      const width = el.clientWidth, height = el.clientHeight
      const view = scenes.viewOf(look, { width, height, land: height * 0.86, phase, dark, moon: 0.5, wet: false, date, years })
      const c = scenes.setUp(el, view, Math.min(window.devicePixelRatio || 1, 2))
      for (const act of scenes.paint(c, look, view).actors) act(c, STILL)
      el.classList.add('is-ready')
    }
    const sight = new IntersectionObserver(([q]) => {
      if (!q.isIntersecting) return
      sight.disconnect()
      load().then(() => { waiting.push(job); if (!busy) next() }, () => {})
    }, { rootMargin: '200px' })
    sight.observe(el)
    return () => { over = true; sight.disconnect() }
  }, [look, phase, dark, date, years])
  return <canvas ref={ref} aria-hidden="true" />
}
