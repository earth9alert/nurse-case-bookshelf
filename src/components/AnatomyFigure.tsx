import {
  useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState,
  type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode,
} from 'react'
import { Icon } from './Icon'
import { BODY_OUTLINE, LANDMARKS, partBox, type BodyPart, type BodyShape, type BodyView } from '../data/anatomy'

const MIRROR = 'matrix(-1 0 0 1 200 0)'
/** At most this many times closer than the whole picture */
const MAX_ZOOM = 5
const TAP_SLOP = 7
const DOUBLE_TAP_MS = 320
/** Button, double-tap and "show the picked part" zooms */
const TWEEN_MS = 300
/** Still this long → redrawn sharp at the new view */
const SETTLE_MS = 140
/** Ctrl + wheel: zoom per pixel of wheel, and how quickly the view catches up */
const WHEEL_ZOOM = 0.0022
const WHEEL_EASE_MS = 55
/** A flick (px per ms) glides on, slowing by FLING_DECAY each ms */
const FLING_MIN = 0.12
const FLING_STOP = 0.015
const FLING_DECAY = 0.995
const FLING_WINDOW_MS = 90

type ViewBox = [number, number, number, number]

const parseViewBox = (s: string): ViewBox => s.split(/\s+/).map(Number) as ViewBox

const sameBox = (a: ViewBox, b: ViewBox) =>
  Math.abs(a[0] - b[0]) < 1e-3 && Math.abs(a[1] - b[1]) < 1e-3 && Math.abs(a[2] - b[2]) < 1e-3

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Part way (0–1) from one view to another. The width changes geometrically around the one point
 * both views share, so a zoom moves at an even pace and the point being zoomed on stays put.
 */
function between(a: ViewBox, b: ViewBox, e: number): ViewBox {
  if (Math.abs(a[2] - b[2]) < a[2] * 1e-4) return a.map((v, k) => v + (b[k] - v) * e) as ViewBox
  const w = a[2] * (b[2] / a[2]) ** e
  const h = a[3] * (b[3] / a[3]) ** e
  const px = (b[0] * a[2] - a[0] * b[2]) / (a[2] - b[2])
  const py = (b[1] * a[3] - a[1] * b[3]) / (a[3] - b[3])
  return [px - ((px - a[0]) / a[2]) * w, py - ((py - a[1]) / a[3]) * h, w, h]
}

function Shapes({ shapes }: { shapes: BodyShape[] }) {
  return (
    <>
      {shapes.flatMap((s, i) => {
        const copies = s.mirror === 'both' ? [undefined, MIRROR] : s.mirror === 'flip' ? [MIRROR] : [undefined]
        const tone = s.tone ? ` is-${s.tone}` : ''
        return copies.map((transform, j) => (
          <g key={`${i}-${j}`} transform={transform}>
            {(s.line || s.tube) && <path d={s.d} className="anat-hit" />}
            {s.tube ? (
              <g style={{ '--w': s.tube } as CSSProperties}>
                <path d={s.d} className={`anat-tube-edge${tone}`} />
                <path d={s.d} className={`anat-tube${tone}`} />
                {s.bands && <path d={s.d} className="anat-tube-bands" />}
                <path d={s.d} className="anat-shine" />
              </g>
            ) : s.line ? (
              <path d={s.d} className="anat-line" />
            ) : (
              <>
                <path d={s.d} className={`anat-fill${tone}`} />
                <path d={s.d} className="anat-sheen" />
              </>
            )}
            {s.detail && <path d={s.detail} className="anat-detail" />}
          </g>
        ))
      })}
    </>
  )
}

/** Light, skin and shadow shared by every shape */
function Defs() {
  return (
    <defs>
      <clipPath id="anat-body-clip">
        <path d={BODY_OUTLINE} />
      </clipPath>
      {/* Light from the upper left: a soft highlight and a darker far edge on every filled shape */}
      <radialGradient id="anat-sheen" cx="0.34" cy="0.26" r="0.85">
        <stop offset="0" stopColor="#fff" stopOpacity="0.5" />
        <stop offset="0.42" stopColor="#fff" stopOpacity="0" />
        <stop offset="0.72" stopColor="#000" stopOpacity="0" />
        <stop offset="1" stopColor="#000" stopOpacity="0.24" />
      </radialGradient>
      <linearGradient id="anat-skin" x1="0" x2="1" y1="0" y2="0">
        <stop offset="0" className="anat-skin-edge" />
        <stop offset="0.5" className="anat-skin-mid" />
        <stop offset="1" className="anat-skin-edge" />
      </linearGradient>
      <radialGradient id="anat-ground">
        <stop offset="0" stopColor="#000" stopOpacity="0.16" />
        <stop offset="1" stopColor="#000" stopOpacity="0" />
      </radialGradient>
      {/* Shade just inside the outline so the body looks round */}
      <filter id="anat-round" x="-5%" y="-5%" width="110%" height="110%" colorInterpolationFilters="sRGB">
        <feGaussianBlur in="SourceAlpha" stdDeviation="2.4" result="blur" />
        <feComposite in="SourceAlpha" in2="blur" operator="arithmetic" k2="1" k3="-1" result="edge" />
        <feFlood className="anat-skin-shade" result="tint" />
        <feComposite in="tint" in2="edge" operator="in" result="shade" />
        <feMerge>
          <feMergeNode in="SourceGraphic" />
          <feMergeNode in="shade" />
        </feMerge>
      </filter>
    </defs>
  )
}

interface AnatomyFigureProps {
  /** The whole picture for this system, e.g. "0 0 200 450" */
  base: string
  view: BodyView
  parts: BodyPart[]
  /** Highlighted structures */
  lit: Set<string>
  selected: BodyPart | null
  color: string
  systemClass: string
  landmarks: boolean
  clipParts: boolean
  regionLines: boolean
  /** Patient's side at the viewer's left and right */
  sides: [string, string]
  label: string
  onSelect: (p: BodyPart) => void
  onClear: () => void
  /** Drawn under / over the structures (the colonoscopy guide) */
  backdrop?: ReactNode
  overlay?: ReactNode
  /** Controls shown on the picture's top left, e.g. front / back */
  topLeft?: ReactNode
  hint?: string
}

/**
 * The body picture: tap a structure to pick it; zoom with the buttons, a double tap,
 * two fingers or Ctrl + wheel; drag to move around once zoomed in (a flick glides on).
 * The name of the picked (or hovered) structure is written on the picture.
 *
 * Smoothness: while the picture moves it is only slid and scaled on the GPU (a CSS transform
 * over the last drawing); once it has been still for a moment it is redrawn sharp at the new
 * view. Redrawing the shaded SVG on every finger move was what made zooming stutter.
 */
export function AnatomyFigure({
  base, view, parts, lit, selected, color, systemClass, landmarks, clipParts, regionLines, sides, label,
  onSelect, onClear, backdrop, overlay, topLeft, hint,
}: AnatomyFigureProps) {
  const home = useMemo(() => parseViewBox(base), [base])
  /** The view the SVG is drawn at */
  const [vb, setVb] = useState<ViewBox>(home)
  const [hoverId, setHoverId] = useState<string | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const portRef = useRef<HTMLDivElement>(null)
  /** The view on screen right now (ahead of `vb` while moving) */
  const vbRef = useRef(vb)
  /** `vb`, readable outside render */
  const drawn = useRef(vb)
  const anim = useRef(0)
  const motion = useRef<'tween' | 'wheel' | 'fling' | null>(null)
  /** Where the running animation is heading */
  const goal = useRef<ViewBox | null>(null)
  const settle = useRef(0)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const gesture = useRef<{ startVb: ViewBox; x: number; y: number; dist: number; mid: [number, number] } | null>(null)
  const trail = useRef<{ t: number; x: number; y: number }[]>([])
  const pinched = useRef(false)
  const dragged = useRef(false)
  const lastTap = useRef<{ t: number; x: number; y: number } | null>(null)

  const zoom = home[2] / vb[2]
  const zoomed = zoom > 1.02

  /** Keep the view inside the picture and between 1× and MAX_ZOOM */
  const clampWidth = useCallback((w: number) => Math.min(home[2], Math.max(home[2] / MAX_ZOOM, w)), [home])
  const clamp = useCallback((x: number, y: number, w: number): ViewBox => {
    const width = clampWidth(w)
    const height = (width * home[3]) / home[2]
    return [
      Math.min(home[0] + home[2] - width, Math.max(home[0], x)),
      Math.min(home[1] + home[3] - height, Math.max(home[1], y)),
      width,
      height,
    ]
  }, [clampWidth, home])

  /** The picture's box on screen (the transform does not move it) and its scale for a view */
  const frame = useCallback((box: ViewBox) => {
    const rect = portRef.current!.getBoundingClientRect()
    const scale = Math.min(rect.width / box[2], rect.height / box[3])
    return { rect, scale, ox: (rect.width - box[2] * scale) / 2, oy: (rect.height - box[3] * scale) / 2 }
  }, [])

  /** Screen point → picture coordinates for a view, allowing for letterboxing */
  const toSvg = useCallback((clientX: number, clientY: number, box: ViewBox = vbRef.current): [number, number] => {
    const { rect, scale, ox, oy } = frame(box)
    return [box[0] + (clientX - rect.left - ox) / scale, box[1] + (clientY - rect.top - oy) / scale]
  }, [frame])

  /** Show `vbRef` by sliding and scaling the last drawing (no redraw) */
  const paint = useCallback(() => {
    const svg = svgRef.current
    if (!svg || !portRef.current) return
    const d = drawn.current
    const v = vbRef.current
    if (sameBox(d, v)) {
      svg.style.transform = ''
      return
    }
    const { scale, ox, oy } = frame(d)
    const k = d[2] / v[2]
    const tx = ox * (1 - k) + k * scale * (d[0] - v[0])
    const ty = oy * (1 - k) + k * scale * (d[1] - v[1])
    svg.style.transform = `translate(${tx}px, ${ty}px) scale(${k})`
  }, [frame])

  /** Nothing is moving any more: let the name label come back */
  const settled = useCallback(() => {
    if (!pointers.current.size && !anim.current) portRef.current?.removeAttribute('data-moving')
  }, [])

  /** Redraw sharp at what is on screen */
  const commit = useCallback(() => {
    window.clearTimeout(settle.current)
    if (sameBox(vbRef.current, drawn.current)) settled()
    else setVb(vbRef.current)
  }, [settled])

  /** Move the view; it is redrawn sharp once it has been still for a moment */
  const show = useCallback((next: ViewBox) => {
    vbRef.current = next
    paint()
    portRef.current?.setAttribute('data-moving', '')
    window.clearTimeout(settle.current)
    settle.current = window.setTimeout(commit, SETTLE_MS)
  }, [commit, paint])

  // The new drawing and the cleared transform reach the screen in the same frame
  useLayoutEffect(() => {
    drawn.current = vb
    paint()
    settled()
  }, [vb, paint, settled])

  useEffect(() => () => {
    cancelAnimationFrame(anim.current)
    window.clearTimeout(settle.current)
  }, [])

  const stop = useCallback(() => {
    cancelAnimationFrame(anim.current)
    anim.current = 0
    motion.current = null
    goal.current = null
  }, [])

  /** One animation at a time; `step` returns false when it is done */
  const run = useCallback((kind: 'tween' | 'wheel' | 'fling', step: (now: number, dt: number) => boolean) => {
    cancelAnimationFrame(anim.current)
    motion.current = kind
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(64, Math.max(0, now - last))
      last = now
      if (step(now, dt)) {
        anim.current = requestAnimationFrame(tick)
        return
      }
      anim.current = 0
      motion.current = null
      goal.current = null
      commit()
    }
    anim.current = requestAnimationFrame(tick)
  }, [commit])

  const animateTo = useCallback((target: ViewBox) => {
    stop()
    if (reducedMotion()) {
      show(target)
      commit()
      return
    }
    const from = vbRef.current
    const start = performance.now()
    goal.current = target
    run('tween', (now) => {
      const t = Math.min(1, (now - start) / TWEEN_MS)
      show(between(from, target, 1 - (1 - t) ** 3))
      return t < 1
    })
  }, [commit, run, show, stop])

  /** `from` zoomed by `factor`, keeping the point `at` (default: the middle) where it is */
  const zoomBox = useCallback((from: ViewBox, factor: number, at?: [number, number]): ViewBox => {
    const [cx, cy] = at ?? [from[0] + from[2] / 2, from[1] + from[3] / 2]
    const w = clampWidth(from[2] / factor)
    const h = (w * home[3]) / home[2]
    return clamp(cx - ((cx - from[0]) / from[2]) * w, cy - ((cy - from[1]) / from[3]) * h, w)
  }, [clamp, clampWidth, home])

  // Buttons and double taps carry on from where a running zoom was heading
  const zoomAt = useCallback((factor: number, at?: [number, number]) => {
    animateTo(zoomBox(goal.current ?? vbRef.current, factor, at))
  }, [animateTo, zoomBox])

  const reset = useCallback(() => animateTo(home), [animateTo, home])

  const selectedBox = useMemo(() => (selected ? partBox(selected[view]) : null), [selected, view])

  const focusSelected = () => {
    if (!selectedBox) return
    const pad = 14
    const w = Math.max(selectedBox.w + pad * 2, ((selectedBox.h + pad * 2) * home[2]) / home[3])
    const h = (w * home[3]) / home[2]
    animateTo(clamp(selectedBox.x + selectedBox.w / 2 - w / 2, selectedBox.y + selectedBox.h / 2 - h / 2, w))
  }

  // Ctrl + wheel (and trackpad pinch) zooms smoothly toward a target; a plain wheel still scrolls the page
  useEffect(() => {
    const el = portRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      const px = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1)
      const factor = Math.exp(-Math.max(-240, Math.min(240, px)) * WHEEL_ZOOM)
      const from = goal.current ?? vbRef.current
      const target = zoomBox(from, factor, toSvg(e.clientX, e.clientY, from))
      if (reducedMotion()) {
        stop()
        show(target)
        return
      }
      goal.current = target
      if (motion.current === 'wheel') return
      run('wheel', (_now, dt) => {
        const g = goal.current
        if (!g) return false
        const next = between(vbRef.current, g, 1 - Math.exp(-dt / WHEEL_EASE_MS))
        const done = Math.abs(next[2] - g[2]) < g[2] * 0.002
          && Math.abs(next[0] - g[0]) < g[2] * 0.002
          && Math.abs(next[1] - g[1]) < g[2] * 0.002
        show(done ? g : next)
        return !done
      })
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [run, show, stop, toSvg, zoomBox])

  /** After a flick: glide on and slow down, stopping at the edges */
  const fling = (vx: number, vy: number) => {
    if (reducedMotion() || Math.hypot(vx, vy) < FLING_MIN) return false
    let sx = vx
    let sy = vy
    run('fling', (_now, dt) => {
      const cur = vbRef.current
      const { scale } = frame(cur)
      const next = clamp(cur[0] - (sx * dt) / scale, cur[1] - (sy * dt) / scale, cur[2])
      if (next[0] === cur[0]) sx = 0
      if (next[1] === cur[1]) sy = 0
      const decay = FLING_DECAY ** dt
      sx *= decay
      sy *= decay
      show(next)
      return Math.hypot(sx, sy) > FLING_STOP
    })
    return true
  }

  const onPointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    stop()
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.current.size === 1) {
      dragged.current = false
      pinched.current = false
    }
    trail.current = []
    const pts = [...pointers.current.values()]
    gesture.current = {
      startVb: vbRef.current,
      x: pts[0].x,
      y: pts[0].y,
      dist: pts.length > 1 ? Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) : 0,
      mid: pts.length > 1 ? [(pts[0].x + pts[1].x) / 2, (pts[0].y + pts[1].y) / 2] : [pts[0].x, pts[0].y],
    }
  }

  const onPointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!pointers.current.has(e.pointerId)) return
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const g = gesture.current
    if (!g) return
    const pts = [...pointers.current.values()]
    if (pts.length >= 2 && g.dist > 0) {
      dragged.current = true
      pinched.current = true
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)
      const mid: [number, number] = [(pts[0].x + pts[1].x) / 2, (pts[0].y + pts[1].y) / 2]
      // The point between the fingers stays between the fingers
      const anchor = toSvg(g.mid[0], g.mid[1], g.startVb)
      const w = clampWidth((g.startVb[2] * g.dist) / Math.max(dist, 1))
      const h = (w * home[3]) / home[2]
      const { scale } = frame([0, 0, w, h])
      const fx = (anchor[0] - g.startVb[0]) / g.startVb[2]
      const fy = (anchor[1] - g.startVb[1]) / g.startVb[3]
      show(clamp(anchor[0] - fx * w - (mid[0] - g.mid[0]) / scale, anchor[1] - fy * h - (mid[1] - g.mid[1]) / scale, w))
      return
    }
    const dx = e.clientX - g.x
    const dy = e.clientY - g.y
    if (!dragged.current && Math.hypot(dx, dy) < TAP_SLOP) return
    if (vbRef.current[2] >= home[2] - 0.01) return // not zoomed: let the page scroll
    if (!dragged.current) {
      dragged.current = true
      svgRef.current?.setPointerCapture(e.pointerId)
    }
    const now = performance.now()
    trail.current.push({ t: now, x: e.clientX, y: e.clientY })
    while (trail.current.length > 2 && now - trail.current[0].t > FLING_WINDOW_MS) trail.current.shift()
    const { scale } = frame(g.startVb)
    show(clamp(g.startVb[0] - dx / scale, g.startVb[1] - dy / scale, g.startVb[2]))
  }

  const onPointerEnd = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!pointers.current.has(e.pointerId)) return
    pointers.current.delete(e.pointerId)
    const left = [...pointers.current.values()]
    // Lifting one of two fingers: carry on panning with the other one
    gesture.current = left.length
      ? { startVb: vbRef.current, x: left[0].x, y: left[0].y, dist: 0, mid: [left[0].x, left[0].y] }
      : null
    trail.current = left.length ? [] : trail.current
    if (left.length) return
    if (dragged.current || e.type === 'pointercancel') {
      // A flick glides on; otherwise redraw sharp straight away
      const tr = trail.current
      const first = tr[0]
      const lastPt = tr[tr.length - 1]
      const fresh = lastPt && performance.now() - lastPt.t < 60 && lastPt.t - first.t > 0
      const flung = !pinched.current && e.type !== 'pointercancel' && fresh
        && fling((lastPt.x - first.x) / (lastPt.t - first.t), (lastPt.y - first.y) / (lastPt.t - first.t))
      trail.current = []
      if (!flung) commit()
      return
    }
    // Double tap zooms in where you tapped, or back out when already close
    const now = performance.now()
    const prev = lastTap.current
    if (prev && now - prev.t < DOUBLE_TAP_MS && Math.hypot(e.clientX - prev.x, e.clientY - prev.y) < 24) {
      lastTap.current = null
      if (vbRef.current[2] <= home[2] / MAX_ZOOM + 0.5) reset()
      else zoomAt(2, toSvg(e.clientX, e.clientY))
      return
    }
    lastTap.current = { t: now, x: e.clientX, y: e.clientY }
  }

  // The drawing does not change while zooming, so it is built once per pick, not once per frame
  const drawing = useMemo(() => (
    <>
      <Defs />
      <ellipse cx="100" cy="442" rx="38" ry="3.6" fill="url(#anat-ground)" aria-hidden="true" />
      <path d={BODY_OUTLINE} className="anat-outline" onClick={onClear} />
      {landmarks && (
        <g className="anat-landmarks" aria-hidden="true">
          <Shapes shapes={LANDMARKS[view]} />
        </g>
      )}
    </>
  ), [landmarks, onClear, view])

  const layer = useMemo(() => (
    <g className={`anat-layer ${systemClass}`} clipPath={clipParts ? 'url(#anat-body-clip)' : undefined}>
      {parts.map((p) => (
        <g
          key={p.id}
          className={`anat-part${lit.has(p.id) ? ' is-selected' : ''}`}
          style={p.color ? ({ '--part': p.color } as CSSProperties) : undefined}
          role="button"
          tabIndex={0}
          aria-label={`${p.th} (${p.en})`}
          aria-pressed={p.id === selected?.id}
          onClick={() => onSelect(p)}
          onKeyDown={(e: KeyboardEvent) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              onSelect(p)
            }
          }}
          onPointerEnter={(e) => { if (e.pointerType === 'mouse') setHoverId(p.id) }}
          onPointerLeave={() => setHoverId((cur) => (cur === p.id ? null : cur))}
        >
          <Shapes shapes={p[view]!} />
        </g>
      ))}
    </g>
  ), [clipParts, lit, onSelect, parts, selected?.id, systemClass, view])

  // The name written on the picture: what the mouse is over, else what is picked
  const named = (hoverId && parts.find((p) => p.id === hoverId)) || selected
  const namedBox = named ? (named === selected ? selectedBox : partBox(named[view])) : null
  const font = vb[2] * 0.06
  let tag: { x: number; y: number; text: string } | null = null
  if (named && namedBox) {
    const text = named.th
    const half = Math.min(text.length * font * 0.27, vb[2] / 2 - font * 0.4)
    const above = namedBox.y - vb[1] > font * 1.7
    const y = above ? namedBox.y - font * 0.55 : Math.min(namedBox.y + namedBox.h + font * 1.25, vb[1] + vb[3] - font * 0.3)
    const x = Math.min(vb[0] + vb[2] - half - font * 0.3, Math.max(vb[0] + half + font * 0.3, namedBox.x + namedBox.w / 2))
    tag = { x, y, text }
  }

  return (
    <div className="anat-figure-wrap">
      <div className="anat-figure-port" ref={portRef}>
        <svg
          ref={svgRef}
          className={`anat-figure${lit.size ? ' has-selection' : ''}${zoomed ? ' is-zoomed' : ''}`}
          viewBox={vb.join(' ')}
          role="img"
          aria-label={label}
          style={{ '--sys': color } as CSSProperties}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          onClickCapture={(e) => {
            // The end of a drag or pinch is not a tap
            if (dragged.current) {
              e.stopPropagation()
              e.preventDefault()
            }
          }}
          onClick={(e) => { if (e.target === e.currentTarget) onClear() }}
        >
          {drawing}
          {backdrop}
          {layer}
          {regionLines && (
            <g className="anat-region-lines" aria-hidden="true">
              <path d="M82 154 V264 M118 154 V264 M56 186 H144 M56 222 H144" />
            </g>
          )}
          {overlay}
          {tag && (
            <text
              x={tag.x}
              y={tag.y}
              className={`anat-tag${named === selected ? ' is-picked' : ''}`}
              style={{ fontSize: font, strokeWidth: font * 0.32 }}
              textAnchor="middle"
              aria-hidden="true"
            >
              {tag.text}
            </text>
          )}
        </svg>
      </div>


      {topLeft && <div className="anat-figure__tl">{topLeft}</div>}

      <div className="anat-zoom" role="group" aria-label="ซูมภาพ">
        <button type="button" onClick={() => zoomAt(1.6)} disabled={zoom >= MAX_ZOOM - 0.01} aria-label="ซูมเข้า">
          <Icon name="plus" size={18} />
        </button>
        <button type="button" onClick={() => zoomAt(1 / 1.6)} disabled={!zoomed} aria-label="ซูมออก">
          <span aria-hidden="true" className="anat-zoom__minus" />
        </button>
        {selectedBox && (
          <button type="button" onClick={focusSelected} aria-label="ซูมไปที่ส่วนที่เลือก" title="ซูมไปที่ส่วนที่เลือก">
            <Icon name="locate" size={18} />
          </button>
        )}
        {zoomed && (
          <button type="button" onClick={reset} aria-label="ดูทั้งภาพ" title="ดูทั้งภาพ">
            <Icon name="rotate" size={17} />
          </button>
        )}
      </div>

      <span className="anat-side anat-side--left" aria-hidden="true">{sides[0]}</span>
      <span className="anat-side anat-side--right" aria-hidden="true">{sides[1]}</span>
      {hint && !selected && !zoomed && <p className="anat-figure__hint">{hint}</p>}
    </div>
  )
}
