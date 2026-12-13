import {
  useCallback, useEffect, useMemo, useRef, useState,
  type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode,
} from 'react'
import { Icon } from './Icon'
import { BODY_OUTLINE, LANDMARKS, partBox, type BodyPart, type BodyShape, type BodyView } from '../data/anatomy'

const MIRROR = 'matrix(-1 0 0 1 200 0)'
/** At most this many times closer than the whole picture */
const MAX_ZOOM = 5
const TAP_SLOP = 7
const DOUBLE_TAP_MS = 320

type ViewBox = [number, number, number, number]

const parseViewBox = (s: string): ViewBox => s.split(/\s+/).map(Number) as ViewBox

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
 * two fingers or Ctrl + wheel; drag to move around once zoomed in.
 * The name of the picked (or hovered) structure is written on the picture.
 */
export function AnatomyFigure({
  base, view, parts, lit, selected, color, systemClass, landmarks, clipParts, regionLines, sides, label,
  onSelect, onClear, backdrop, overlay, topLeft, hint,
}: AnatomyFigureProps) {
  const home = useMemo(() => parseViewBox(base), [base])
  const [vb, setVb] = useState<ViewBox>(home)
  const [hoverId, setHoverId] = useState<string | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const vbRef = useRef(vb)
  const anim = useRef(0)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const gesture = useRef<{ startVb: ViewBox; x: number; y: number; dist: number; mid: [number, number] } | null>(null)
  const dragged = useRef(false)
  const lastTap = useRef<{ t: number; x: number; y: number } | null>(null)

  const zoom = home[2] / vb[2]
  const zoomed = zoom > 1.02

  const apply = useCallback((next: ViewBox) => {
    vbRef.current = next
    setVb(next)
  }, [])

  /** Keep the view inside the picture and between 1× and MAX_ZOOM */
  const clamp = useCallback((x: number, y: number, w: number): ViewBox => {
    const width = Math.min(home[2], Math.max(home[2] / MAX_ZOOM, w))
    const height = (width * home[3]) / home[2]
    return [
      Math.min(home[0] + home[2] - width, Math.max(home[0], x)),
      Math.min(home[1] + home[3] - height, Math.max(home[1], y)),
      width,
      height,
    ]
  }, [home])

  const animateTo = useCallback((target: ViewBox) => {
    cancelAnimationFrame(anim.current)
    const from = vbRef.current
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      apply(target)
      return
    }
    const start = performance.now()
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 260)
      const e = 1 - (1 - t) ** 3
      apply(from.map((v, k) => v + (target[k] - v) * e) as ViewBox)
      if (t < 1) anim.current = requestAnimationFrame(tick)
    }
    anim.current = requestAnimationFrame(tick)
  }, [apply])

  useEffect(() => () => cancelAnimationFrame(anim.current), [])

  /** Screen point → picture coordinates, allowing for letterboxing */
  const toSvg = useCallback((clientX: number, clientY: number, box: ViewBox = vbRef.current): [number, number] => {
    const rect = svgRef.current!.getBoundingClientRect()
    const scale = Math.min(rect.width / box[2], rect.height / box[3])
    const ox = (rect.width - box[2] * scale) / 2
    const oy = (rect.height - box[3] * scale) / 2
    return [box[0] + (clientX - rect.left - ox) / scale, box[1] + (clientY - rect.top - oy) / scale]
  }, [])

  const zoomAt = useCallback((factor: number, at?: [number, number]) => {
    const cur = vbRef.current
    const [cx, cy] = at ?? [cur[0] + cur[2] / 2, cur[1] + cur[3] / 2]
    const w = cur[2] / factor
    const h = (w * home[3]) / home[2]
    // Keep the point under the finger (or the middle) where it is
    const fx = (cx - cur[0]) / cur[2]
    const fy = (cy - cur[1]) / cur[3]
    animateTo(clamp(cx - fx * w, cy - fy * h, w))
  }, [animateTo, clamp, home])

  const reset = useCallback(() => animateTo(home), [animateTo, home])

  const selectedBox = useMemo(() => (selected ? partBox(selected[view]) : null), [selected, view])

  const focusSelected = () => {
    if (!selectedBox) return
    const pad = 14
    const w = Math.max(selectedBox.w + pad * 2, ((selectedBox.h + pad * 2) * home[2]) / home[3])
    const h = (w * home[3]) / home[2]
    animateTo(clamp(selectedBox.x + selectedBox.w / 2 - w / 2, selectedBox.y + selectedBox.h / 2 - h / 2, w))
  }

  // Ctrl + wheel (and trackpad pinch) zooms; a plain wheel still scrolls the page
  useEffect(() => {
    const el = svgRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      zoomAt(e.deltaY < 0 ? 1.25 : 0.8, toSvg(e.clientX, e.clientY))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [toSvg, zoomAt])

  const onPointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    cancelAnimationFrame(anim.current)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.current.size === 1) dragged.current = false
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
    const rect = svgRef.current!.getBoundingClientRect()
    const unit = Math.max(g.startVb[2] / rect.width, g.startVb[3] / rect.height)
    if (pts.length >= 2 && g.dist > 0) {
      dragged.current = true
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)
      const mid: [number, number] = [(pts[0].x + pts[1].x) / 2, (pts[0].y + pts[1].y) / 2]
      const anchor = toSvg(g.mid[0], g.mid[1], g.startVb)
      const w = (g.startVb[2] * g.dist) / Math.max(dist, 1)
      const h = (w * home[3]) / home[2]
      const fx = (anchor[0] - g.startVb[0]) / g.startVb[2]
      const fy = (anchor[1] - g.startVb[1]) / g.startVb[3]
      const shiftX = (mid[0] - g.mid[0]) * (w / rect.width)
      const shiftY = (mid[1] - g.mid[1]) * (w / rect.width)
      apply(clamp(anchor[0] - fx * w - shiftX, anchor[1] - fy * h - shiftY, w))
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
    apply(clamp(g.startVb[0] - dx * unit, g.startVb[1] - dy * unit, g.startVb[2]))
  }

  const onPointerEnd = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!pointers.current.has(e.pointerId)) return
    pointers.current.delete(e.pointerId)
    const left = [...pointers.current.values()]
    // Lifting one of two fingers: carry on panning with the other one
    gesture.current = left.length
      ? { startVb: vbRef.current, x: left[0].x, y: left[0].y, dist: 0, mid: [left[0].x, left[0].y] }
      : null
    if (left.length || dragged.current || e.type === 'pointercancel') return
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

  const onPartKey = (e: KeyboardEvent, p: BodyPart) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      onSelect(p)
    }
  }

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
        <Defs />
        <ellipse cx="100" cy="442" rx="38" ry="3.6" fill="url(#anat-ground)" aria-hidden="true" />
        <path d={BODY_OUTLINE} className="anat-outline" onClick={onClear} />
        {landmarks && (
          <g className="anat-landmarks" aria-hidden="true">
            <Shapes shapes={LANDMARKS[view]} />
          </g>
        )}
        {backdrop}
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
              onKeyDown={(e) => onPartKey(e, p)}
              onPointerEnter={(e) => { if (e.pointerType === 'mouse') setHoverId(p.id) }}
              onPointerLeave={() => setHoverId((cur) => (cur === p.id ? null : cur))}
            >
              <Shapes shapes={p[view]!} />
            </g>
          ))}
        </g>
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
