/**
 * A thread that behaves like one: it keeps its length, cannot pass through itself, the needle
 * holder or the skin, and grips where it presses. The hands are scripted (tying.ts); every loop
 * and every knot is what the thread does by itself, so a square knot really is one.
 *
 * Only + − × ÷ and √ are used, which every browser rounds the same way: the thread moves alike
 * on every device, and alike in the tests.
 */

/** Half the thickness of the thread, and the length of one link (mm, much enlarged) */
export const THICK = 0.8
export const LINK = 1.1

export type P3 = [number, number, number]

const { sqrt, min, max, floor, abs } = Math
const clamp = (v: number, a = 0, b = 1) => min(max(v, a), b)

/** A straight tool: from its tip back along `dir`, a little thicker towards the hand */
export interface Rod { tip: P3; back: P3; length: number; r0: number; r1: number }

/** The part of the thread that is held, and where */
export interface Held { node: number; at: P3 }

export class Rope {
  readonly n: number
  readonly x: Float64Array
  private readonly was: Float64Array
  private readonly start: Float64Array
  /** 0: held in place */
  private readonly free: Uint8Array
  /** How far apart two parts of the thread stay; more than its thickness opens a finished knot up */
  apart = THICK * 2
  /** The last node in use: it is in the fingers, and the thread after it has not been let out yet */
  end: number
  /** Length of the last link, which grows and shrinks as the fingers let thread out or take it in */
  private last = LINK
  /** Links that have been cut: the thread parts after these nodes */
  readonly cuts = new Set<number>()
  /** Nodes in the tissue, from and to */
  readonly under: [number, number]

  constructor(points: P3[], under: [number, number], end = points.length - 1) {
    this.n = points.length
    this.end = end
    this.x = new Float64Array(points.flat())
    this.was = this.x.slice()
    this.start = this.x.slice()
    this.free = new Uint8Array(this.n).fill(1)
    this.under = under
  }

  at(i: number): P3 {
    return [this.x[i * 3], this.x[i * 3 + 1], this.x[i * 3 + 2]]
  }

  /** How much longer than it should be the thread is between two nodes; 0 is slack or just straight */
  stretch(a: number, b: number): number {
    let sum = 0
    for (let i = a; i < b; i++) sum += this.gap(i, i + 1) / LINK - 1
    return sum / (b - a)
  }

  /** Let thread out through the fingers (or, below 0, take it in) */
  feed(by: number) {
    this.last += this.end < this.n - 1 || by < 0 ? by : 0
    const { x, was } = this
    while (this.last > LINK && this.end < this.n - 1) {
      this.last -= LINK
      this.end++
      for (let c = 0; c < 3; c++) was[this.end * 3 + c] = x[this.end * 3 + c] = x[this.end * 3 - 3 + c]
    }
    while (this.last < 0.04) { this.last += LINK; this.end-- }
  }

  /** Links let out so far, counted from the short end */
  get out(): number {
    return this.end - 1 + this.last / LINK
  }

  private gap(i: number, j: number) {
    const { x } = this, a = i * 3, b = j * 3
    const dx = x[b] - x[a], dy = x[b + 1] - x[a + 1], dz = x[b + 2] - x[a + 2]
    return sqrt(dx * dx + dy * dy + dz * dz)
  }

  private pairs: number[] = []
  private moments = 0

  /** One small moment. `held` nodes go where they are told; the rest follows. */
  step(held: Held[], rod: Rod | null, o: { rounds?: number; drag?: number; weight?: number; /** On itself */ grip?: number; /** On the skin */ rub?: number; stiff?: number } = {}) {
    const { x, was, start, free } = this, n = this.end + 1
    const { rounds = 14, drag = 0.55, weight = 0.012, grip = 0.35, stiff = 0.03, rub = grip } = o
    free.fill(1)
    for (let i = this.under[0]; i <= this.under[1]; i++) free[i] = 0
    start.set(x)
    for (let i = 0; i < n; i++) {
      if (!free[i]) continue
      const k = i * 3
      for (let c = 0; c < 3; c++) {
        const v = clamp((x[k + c] - was[k + c]) * drag, -0.4, 0.4)
        was[k + c] = x[k + c]
        x[k + c] += v
      }
      x[k + 1] -= weight
    }
    for (const h of held) {
      free[h.node] = 0
      const k = h.node * 3
      for (let c = 0; c < 3; c++) { was[k + c] = x[k + c]; x[k + c] = h.at[c] }
    }
    // Nothing moves far in two moments, so the neighbours are looked up every other time
    if (this.moments++ % 2 === 0) this.pairs = this.near()
    const { pairs } = this
    for (let round = 0; round < rounds; round++) {
      // From one end and then from the other, so a pull travels the whole thread
      if (round % 2) for (let i = n - 2; i >= 0; i--) this.link(i, i + 1, i === n - 2 ? this.last : LINK, 1)
      else for (let i = 0; i < n - 1; i++) this.link(i, i + 1, i === n - 2 ? this.last : LINK, 1)
      for (let i = 0; i < n - 3; i++) this.unbend(i, i + 2, stiff)
      for (let k = 0; k < pairs.length; k += 2) this.keepApart(pairs[k], pairs[k + 1], grip)
      if (rod && round % 2) for (let i = 0; i < n; i++) if (free[i]) this.offRod(i, rod)
      if (round % 2) for (let i = 0; i < n; i++) if (free[i]) this.offSkin(i, rub)
    }
  }

  private link(i: number, j: number, rest: number, stiff: number) {
    const { x, free } = this, a = i * 3, b = j * 3
    const w = free[i] + free[j]
    if (!w || (this.cuts.size && (this.cuts.has(i) || this.cuts.has(j - 1)))) return
    const dx = x[b] - x[a], dy = x[b + 1] - x[a + 1], dz = x[b + 2] - x[a + 2]
    const d = sqrt(dx * dx + dy * dy + dz * dz) || 1e-9
    const k = ((d - rest) / d / w) * stiff
    if (free[i]) { x[a] += dx * k; x[a + 1] += dy * k; x[a + 2] += dz * k }
    if (free[j]) { x[b] -= dx * k; x[b + 1] -= dy * k; x[b + 2] -= dz * k }
  }

  /** The thread bends easily, but not into a corner */
  private unbend(i: number, j: number, stiff: number) {
    const d = this.gap(i, j)
    if (d < LINK * 1.55) this.link(i, j, LINK * 1.55, 0.5)
    else this.link(i, j, LINK * 1.97, stiff)
  }

  /** Links near enough to touch during this moment */
  private near(): number[] {
    const { x } = this, n = this.end + 1, out: number[] = []
    const reach = this.apart + LINK + 0.9, far = reach * reach
    const skip = max(3, floor(this.apart / LINK) + 2)
    for (let i = 0; i < n - 1; i++) {
      const a = i * 3
      for (let j = i + skip; j < n - 1; j++) {
        const b = j * 3
        const dx = x[b] - x[a], dy = x[b + 1] - x[a + 1], dz = x[b + 2] - x[a + 2]
        const d = dx * dx + dy * dy + dz * dz
        if (d < far) out.push(i, j)
        // The thread cannot come back sooner than its own length allows
        else j += max(0, floor((sqrt(d) - reach) / (LINK * 1.1)) - 1)
      }
    }
    return out
  }

  private keepApart(i: number, j: number, grip: number) {
    const { x, start, free } = this
    const a = i * 3, b = a + 3, c = j * 3, d = c + 3
    const ux = x[b] - x[a], uy = x[b + 1] - x[a + 1], uz = x[b + 2] - x[a + 2]
    const vx = x[d] - x[c], vy = x[d + 1] - x[c + 1], vz = x[d + 2] - x[c + 2]
    const wx = x[a] - x[c], wy = x[a + 1] - x[c + 1], wz = x[a + 2] - x[c + 2]
    const uu = ux * ux + uy * uy + uz * uz, uv = ux * vx + uy * vy + uz * vz, vv = vx * vx + vy * vy + vz * vz
    const uw = ux * wx + uy * wy + uz * wz, vw = vx * wx + vy * wy + vz * wz
    const den = uu * vv - uv * uv
    let s = den > 1e-9 ? clamp((uv * vw - vv * uw) / den) : 0
    const t = clamp((uv * s + vw) / (vv || 1e-9))
    s = clamp((uv * t - uw) / (uu || 1e-9))
    const dx = wx + ux * s - vx * t, dy = wy + uy * s - vy * t, dz = wz + uz * s - vz * t
    const dist = sqrt(dx * dx + dy * dy + dz * dz)
    if (dist >= this.apart || dist < 1e-9) return
    const wa = (1 - s) * free[i], wb = s * free[i + 1], wc = (1 - t) * free[j], wd = t * free[j + 1]
    const w = (1 - s) * wa + s * wb + (1 - t) * wc + t * wd
    if (w < 1e-9) return
    const depth = this.apart - dist, k = depth / dist / w
    let px = dx * k, py = dy * k, pz = dz * k
    // Pressed together, they drag each other along
    const nx = dx / dist, ny = dy / dist, nz = dz / dist
    const slip = (q: number) => ((x[a + q] - start[a + q]) * (1 - s) + (x[b + q] - start[b + q]) * s) - ((x[c + q] - start[c + q]) * (1 - t) + (x[d + q] - start[d + q]) * t)
    let tx = slip(0), ty = slip(1), tz = slip(2)
    const along = tx * nx + ty * ny + tz * nz
    tx -= nx * along; ty -= ny * along; tz -= nz * along
    const moved = sqrt(tx * tx + ty * ty + tz * tz)
    if (moved > 1e-9) {
      const hold = min(1, (grip * depth) / moved) / w
      px -= tx * hold; py -= ty * hold; pz -= tz * hold
    }
    x[a] += px * wa; x[a + 1] += py * wa; x[a + 2] += pz * wa
    x[b] += px * wb; x[b + 1] += py * wb; x[b + 2] += pz * wb
    x[c] -= px * wc; x[c + 1] -= py * wc; x[c + 2] -= pz * wc
    x[d] -= px * wd; x[d + 1] -= py * wd; x[d + 2] -= pz * wd
  }

  private offRod(i: number, rod: Rod) {
    const { x } = this, k = i * 3
    const dx = x[k] - rod.tip[0], dy = x[k + 1] - rod.tip[1], dz = x[k + 2] - rod.tip[2]
    const along = dx * rod.back[0] + dy * rod.back[1] + dz * rod.back[2]
    const t = clamp(along, 0, rod.length)
    const ox = dx - rod.back[0] * t, oy = dy - rod.back[1] * t, oz = dz - rod.back[2] * t
    const d = sqrt(ox * ox + oy * oy + oz * oz)
    const keep = rod.r0 + (rod.r1 - rod.r0) * clamp(t / 22) + THICK
    if (d >= keep || d < 1e-9) return
    const m = (keep - d) / d
    x[k] += ox * m; x[k + 1] += oy * m; x[k + 2] += oz * m
  }

  /** On the skin the thread lies still sooner than it slides */
  private offSkin(i: number, grip: number) {
    if (i > this.under[0] - 2 && i < this.under[1] + 2) return
    const { x, start } = this, k = i * 3
    const depth = THICK - x[k + 1]
    if (depth <= 0) return
    x[k + 1] = THICK
    const dx = x[k] - start[k], dz = x[k + 2] - start[k + 2], moved = sqrt(dx * dx + dz * dz)
    if (moved < 1e-9) return
    const hold = min(1, (grip * depth) / moved)
    x[k] -= dx * hold
    x[k + 2] -= dz * hold
  }
}

/** How two parts of a thread cross, seen from above: +1 and −1 for the two ways, all added up */
export function crossings(x: ArrayLike<number>, a: [number, number], b: [number, number]): { sum: number; count: number } {
  let sum = 0, count = 0
  for (let i = a[0]; i < a[1]; i++) {
    const ax = x[i * 3], az = x[i * 3 + 2], ay = x[i * 3 + 1]
    const ux = x[i * 3 + 3] - ax, uz = x[i * 3 + 5] - az, uy = x[i * 3 + 4] - ay
    for (let j = b[0]; j < b[1]; j++) {
      const cx = x[j * 3], cz = x[j * 3 + 2], cy = x[j * 3 + 1]
      const vx = x[j * 3 + 3] - cx, vz = x[j * 3 + 5] - cz, vy = x[j * 3 + 4] - cy
      const den = ux * vz - uz * vx
      if (abs(den) < 1e-12) continue
      const s = ((cx - ax) * vz - (cz - az) * vx) / den, t = ((cx - ax) * uz - (cz - az) * ux) / den
      if (s < 0 || s >= 1 || t < 0 || t >= 1) continue
      const over = ay + uy * s > cy + vy * t
      sum += (den > 0) === over ? 1 : -1
      count++
    }
  }
  return { sum, count }
}
