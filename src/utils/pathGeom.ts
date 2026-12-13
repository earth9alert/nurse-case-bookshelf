/**
 * Just enough SVG path geometry to draw part of a path: our own paths use only absolute
 * M, L and C commands, so they are sampled into polylines and cut by length.
 */
export type Point = [number, number]

const SAMPLES_PER_CURVE = 16

/** The points along a path made of absolute M / L / C commands */
export function samplePath(d: string): Point[] {
  const tokens = d.match(/[MLC]|-?\d*\.?\d+/g) ?? []
  const out: Point[] = []
  let cmd = ''
  let i = 0
  let cur: Point = [0, 0]
  const num = () => Number(tokens[i++])
  while (i < tokens.length) {
    if (/[MLC]/.test(tokens[i])) cmd = tokens[i++]
    if (cmd === 'M' || cmd === 'L') {
      cur = [num(), num()]
      const last = out[out.length - 1]
      if (!last || last[0] !== cur[0] || last[1] !== cur[1]) out.push(cur)
    } else if (cmd === 'C') {
      const p0 = cur
      const p1: Point = [num(), num()]
      const p2: Point = [num(), num()]
      const p3: Point = [num(), num()]
      for (let s = 1; s <= SAMPLES_PER_CURVE; s++) {
        const t = s / SAMPLES_PER_CURVE
        const u = 1 - t
        out.push([
          u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
          u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
        ])
      }
      cur = p3
    } else {
      i++ // unknown command: skip a number rather than loop forever
    }
  }
  return out
}

const dist = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1])

/** The first `fraction` (0–1) of a polyline, by length */
export function cutPolyline(points: Point[], fraction: number): Point[] {
  if (points.length < 2 || fraction >= 1) return points
  if (fraction <= 0) return points.slice(0, 1)
  let total = 0
  for (let k = 1; k < points.length; k++) total += dist(points[k - 1], points[k])
  let left = total * fraction
  const out: Point[] = [points[0]]
  for (let k = 1; k < points.length; k++) {
    const step = dist(points[k - 1], points[k])
    if (step >= left) {
      const t = step ? left / step : 0
      const [ax, ay] = points[k - 1]
      out.push([ax + (points[k][0] - ax) * t, ay + (points[k][1] - ay) * t])
      return out
    }
    left -= step
    out.push(points[k])
  }
  return out
}

export const polylineD = (points: Point[]) =>
  points.map(([x, y], k) => `${k ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`).join(' ')

export interface Box {
  x: number
  y: number
  w: number
  h: number
}

/**
 * A box around a path, from its points and control points (a little generous for curves,
 * which is fine for placing a label or zooming in). Knows M L H V C Q A Z, absolute and relative.
 */
export function pathBounds(d: string): Box | null {
  const tokens = d.match(/[MLHVCQAZmlhvcqaz]|-?\d*\.?\d+(?:e-?\d+)?/g) ?? []
  const xs: number[] = []
  const ys: number[] = []
  const add = (x: number, y: number) => { xs.push(x); ys.push(y) }
  let i = 0
  let cmd = ''
  let x = 0
  let y = 0
  let startX = 0
  let startY = 0
  const n = () => Number(tokens[i++])
  while (i < tokens.length) {
    if (/[A-Za-z]/.test(tokens[i])) {
      cmd = tokens[i++]
      if (cmd === 'Z' || cmd === 'z') {
        x = startX
        y = startY
        continue
      }
    }
    const rel = cmd === cmd.toLowerCase()
    const ox = rel ? x : 0
    const oy = rel ? y : 0
    switch (cmd.toUpperCase()) {
      case 'M':
        x = ox + n(); y = oy + n(); startX = x; startY = y; add(x, y)
        cmd = rel ? 'l' : 'L'
        break
      case 'L':
        x = ox + n(); y = oy + n(); add(x, y)
        break
      case 'H':
        x = (rel ? x : 0) + n(); add(x, y)
        break
      case 'V':
        y = (rel ? y : 0) + n(); add(x, y)
        break
      case 'C':
        add(ox + n(), oy + n()); add(ox + n(), oy + n())
        x = ox + n(); y = oy + n(); add(x, y)
        break
      case 'Q':
        add(ox + n(), oy + n())
        x = ox + n(); y = oy + n(); add(x, y)
        break
      case 'A': {
        const rx = n()
        const ry = n()
        i += 3 // rotation and flags
        const px = x
        const py = y
        x = ox + n(); y = oy + n()
        // Around the middle of the arc by its radii: exact for the half-ellipses we draw
        const mx = (px + x) / 2
        const my = (py + y) / 2
        add(mx - rx, my - ry); add(mx + rx, my + ry); add(x, y)
        break
      }
      default:
        i++
    }
  }
  if (!xs.length) return null
  const minX = Math.min(...xs)
  const minY = Math.min(...ys)
  return { x: minX, y: minY, w: Math.max(...xs) - minX, h: Math.max(...ys) - minY }
}

export function unionBoxes(boxes: (Box | null)[]): Box | null {
  const real = boxes.filter((b): b is Box => Boolean(b))
  if (!real.length) return null
  const x = Math.min(...real.map((b) => b.x))
  const y = Math.min(...real.map((b) => b.y))
  return {
    x,
    y,
    w: Math.max(...real.map((b) => b.x + b.w)) - x,
    h: Math.max(...real.map((b) => b.y + b.h)) - y,
  }
}
