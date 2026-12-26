/**
 * Sculpting with distances. A shape answers "how far is this point from my surface" (minus inside);
 * shapes melt into each other softly, and the skin is the sheet where the answer is 0.
 * All lengths are centimetres of a standing person: x to their left, y up, z to the front.
 */

export type V3 = [number, number, number]

const { sqrt, abs, min, max, floor, ceil, hypot } = Math

export interface Shape {
  bone: number
  /** How softly it melts into what is already there */
  soft: number
  /** Taken away instead of added */
  carve: boolean
  /** A ball round the whole shape: far from it there is nothing to work out */
  mid: V3
  far: number
  d: (x: number, y: number, z: number) => number
}

interface Look { soft?: number; carve?: boolean }

const unit = (a: V3): V3 => { const l = hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

/** Smooth curve through [t, value] points, without overshooting them, as a table of 33 steps */
const STEPS = 32
function table(ts: number[], vs: number[]): Float32Array {
  const n = ts.length - 1
  const h = ts.slice(1).map((t, i) => t - ts[i]), s = vs.slice(1).map((v, i) => (v - vs[i]) / h[i])
  const m = vs.map((_, i) => {
    if (i === 0) return s[0]
    if (i === n) return s[n - 1]
    if (s[i - 1] * s[i] <= 0) return 0
    const a = 2 * h[i] + h[i - 1], b = h[i] + 2 * h[i - 1]
    return (a + b) / (a / s[i - 1] + b / s[i])
  })
  return Float32Array.from({ length: STEPS + 1 }, (_, k) => {
    const t = ts[0] + ((ts[n] - ts[0]) * k) / STEPS
    let i = 0
    while (i < n - 1 && t > ts[i + 1]) i++
    const f = (t - ts[i]) / h[i], f2 = f * f, f3 = f2 * f
    return (2 * f3 - 3 * f2 + 1) * vs[i] + (f3 - 2 * f2 + f) * h[i] * m[i] + (3 * f2 - 2 * f3) * vs[i + 1] + (f3 - f2) * h[i] * m[i + 1]
  })
}

/**
 * A limb: cross-sections from a to b. Rows are [t, half width, depth to the front, depth to the back]
 * and optionally how far the section is moved to the front.
 */
export function loft(bone: number, a: V3, b: V3, front: V3, rows: number[][], o: Look & { cap?: [number, number]; square?: number } = {}): Shape {
  const len = hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
  const ax = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]])
  const sx = unit(cross(ax, front)), fx = cross(sx, ax)
  const ts = rows.map((r) => r[0])
  const [w, f, k] = [1, 2, 3].map((i) => table(ts, rows.map((r) => r[i])))
  const c = rows[0].length > 4 ? table(ts, rows.map((r) => r[4])) : null
  const [cap0, cap1] = o.cap ?? [rows[0][1], rows[rows.length - 1][1]]
  const n = o.square ?? 2
  const wide = max(cap0, cap1, ...rows.flatMap((r) => [r[1], r[2] + abs(r[4] ?? 0), r[3] + abs(r[4] ?? 0)]))
  return {
    bone, soft: o.soft ?? 2, carve: o.carve ?? false,
    mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], far: len / 2 + wide * (n === 2 ? 1 : 1.12),
    d: (px, py, pz) => {
      const rx = px - a[0], ry = py - a[1], rz = pz - a[2]
      const y = rx * ax[0] + ry * ax[1] + rz * ax[2]
      const x = rx * sx[0] + ry * sx[1] + rz * sx[2]
      let z = rx * fx[0] + ry * fx[1] + rz * fx[2]
      const t = y <= 0 ? 0 : y >= len ? STEPS : (y / len) * STEPS
      const i = min(floor(t), STEPS - 1), g = t - i
      if (c) z -= c[i] + (c[i + 1] - c[i]) * g
      const sw = w[i] + (w[i + 1] - w[i]) * g
      const sd = z > 0 ? f[i] + (f[i + 1] - f[i]) * g : k[i] + (k[i + 1] - k[i]) * g
      const over = y < 0 ? y : y > len ? y - len : 0, cap = y < 0 ? cap0 : cap1
      const u = x / sw, v = z / sd, q = over / cap
      if (n !== 2) {
        const e = (abs(u) ** n + abs(v) ** n + abs(q) ** n) ** (1 / n)
        return e < 1e-3 ? -min(sw, sd) : sqrt(x * x + z * z + over * over) * (1 - 1 / e)
      }
      const k0 = sqrt(u * u + v * v + q * q)
      if (k0 < 1e-3) return -min(sw, sd)
      const u1 = u / sw, v1 = v / sd, q1 = q / cap
      return (k0 * (k0 - 1)) / sqrt(u1 * u1 + v1 * v1 + q1 * q1)
    },
  }
}

/** A round rod that may grow thinner on the way */
export const rod = (bone: number, a: V3, b: V3, ra: number, rb: number, o: Look = {}): Shape =>
  loft(bone, a, b, abs(b[2] - a[2]) > 0.8 * hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) ? [0, 1, 0] : [0, 0, 1], [[0, ra, ra, ra], [1, rb, rb, rb]], o)

/** An egg; `turn` leans it about the z axis (radians) */
export function egg(bone: number, c: V3, r: V3, o: Look & { turn?: number } = {}): Shape {
  const co = Math.cos(o.turn ?? 0), si = Math.sin(o.turn ?? 0)
  const least = min(...r)
  return {
    bone, soft: o.soft ?? 2, carve: o.carve ?? false, mid: c, far: max(...r),
    d: (px, py, pz) => {
      const x0 = px - c[0], y0 = py - c[1], z = pz - c[2]
      const x = x0 * co + y0 * si, y = y0 * co - x0 * si
      const u = x / r[0], v = y / r[1], w = z / r[2]
      const k0 = sqrt(u * u + v * v + w * w)
      if (k0 < 1e-3) return -least
      const u1 = u / r[0], v1 = v / r[1], w1 = w / r[2]
      return (k0 * (k0 - 1)) / sqrt(u1 * u1 + v1 * v1 + w1 * w1)
    },
  }
}

/** A flat piece of bone: a triangle with a round edge all about it */
export function plate(bone: number, a: V3, b: V3, c: V3, r: number, o: Look = {}): Shape {
  const less = (p: V3, q: V3): V3 => [p[0] - q[0], p[1] - q[1], p[2] - q[2]]
  const dot = (p: V3, q: V3) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2]
  const n = unit(cross(less(b, a), less(c, a)))
  const sides = [[a, b], [b, c], [c, a]].map(([p, q]) => { const e = less(q, p); return { p, e, l2: dot(e, e), out: cross(e, n) } })
  const mid: V3 = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3]
  return {
    bone, soft: o.soft ?? 1, carve: o.carve ?? false, mid, far: max(...[a, b, c].map((p) => hypot(...less(p, mid)))) + r,
    d: (x, y, z) => {
      const p: V3 = [x, y, z]
      if (sides.every((s) => dot(s.out, less(p, s.p)) <= 0)) return abs(dot(n, less(p, a))) - r
      let least = 1e9
      for (const s of sides) {
        const w = less(p, s.p), t = max(0, min(1, dot(w, s.e) / s.l2))
        least = min(least, hypot(w[0] - s.e[0] * t, w[1] - s.e[1] * t, w[2] - s.e[2] * t))
      }
      return least - r
    },
  }
}

/** The same shape on the other side of the body */
export const mirrored = (s: Shape, bone: number): Shape => ({ ...s, bone, mid: [-s.mid[0], s.mid[1], s.mid[2]], d: (x, y, z) => s.d(-x, y, z) })

/** Where each bone's own standing space is now: 12 numbers a bone (three rows of a matrix), or null while standing */
export type Bones = Float32Array

/** Distance to the body made of these shapes. `back` leads from the posed body to the standing one. */
export function distance(shapes: Shape[], x: number, y: number, z: number, back: Bones | null = null): number {
  let d = 1e9, bone = -1, lx = x, ly = y, lz = z
  for (let i = 0; i < shapes.length; i++) {
    const s = shapes[i]
    if (back && s.bone !== bone) {
      bone = s.bone
      const m = bone * 12
      lx = back[m] * x + back[m + 1] * y + back[m + 2] * z + back[m + 3]
      ly = back[m + 4] * x + back[m + 5] * y + back[m + 6] * z + back[m + 7]
      lz = back[m + 8] * x + back[m + 9] * y + back[m + 10] * z + back[m + 11]
    }
    const k = s.soft, lim = (s.carve ? k - d : d + k) + s.far + 0.5
    const qx = lx - s.mid[0], qy = ly - s.mid[1], qz = lz - s.mid[2]
    if (lim < 0 || qx * qx + qy * qy + qz * qz > lim * lim) continue
    const e = s.d(lx, ly, lz)
    if (s.carve) {
      const h = max(k - abs(d + e), 0) / k
      d = max(d, -e) + h * h * k * 0.25
    } else {
      const h = max(k - abs(d - e), 0) / k
      d = min(d, e) - h * h * k * 0.25
    }
  }
  return d
}

export interface Sheet {
  pos: Float32Array
  normal: Float32Array
  index: Uint32Array
}

/**
 * The skin inside a box as triangles. `level` lifts it off the body (clothes), `cut` ends it
 * (minus where it may be), and `keep` drops the parts another sheet covers more finely.
 */
export function sheet(shapes: Shape[], lo: V3, hi: V3, step: number, o: { level?: number; cut?: (x: number, y: number, z: number) => number; keep?: (x: number, y: number, z: number) => boolean } = {}): Sheet {
  const level = o.level ?? 0
  const [nx, ny, nz] = [0, 1, 2].map((i) => ceil((hi[i] - lo[i]) / step) + 1)
  const cells = nx * ny * nz
  const value = new Float32Array(cells), known = new Uint8Array(cells), at = new Int32Array(cells).fill(-1)
  const id = (i: number, j: number, k: number) => i + nx * (j + ny * k)
  const full = (x: number, y: number, z: number, list = shapes) => {
    const d = distance(list, x, y, z) - level
    return o.cut ? max(d, o.cut(x, y, z)) : d
  }
  // Only the blocks the skin runs through are worked out, each with the shapes near it
  const B = 4, reach = (sqrt(3) / 2) * B * step * 1.7 + 0.5
  const active: [number, number, number, Shape[]][] = []
  for (let bk = 0; bk < nz - 1; bk += B) for (let bj = 0; bj < ny - 1; bj += B) for (let bi = 0; bi < nx - 1; bi += B) {
    const cx = lo[0] + (bi + B / 2) * step, cy = lo[1] + (bj + B / 2) * step, cz = lo[2] + (bk + B / 2) * step
    const d = full(cx, cy, cz)
    if (abs(d) > reach) continue
    const near = shapes.filter((s) => s.d(cx, cy, cz) < reach + max(0, d + level) + s.soft + reach)
    active.push([bi, bj, bk, near])
    for (let k = bk; k <= min(bk + B, nz - 1); k++) for (let j = bj; j <= min(bj + B, ny - 1); j++) for (let i = bi; i <= min(bi + B, nx - 1); i++) {
      const n = id(i, j, k)
      if (known[n]) continue
      known[n] = 1
      value[n] = full(lo[0] + i * step, lo[1] + j * step, lo[2] + k * step, near)
    }
  }
  const pos: number[] = [], quads: number[] = [], lists: Shape[][] = []
  const CORNER = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]]
  const EDGE = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]
  const each = (go: (i: number, j: number, k: number, near: Shape[]) => void) => {
    for (const [bi, bj, bk, near] of active)
      for (let k = bk; k < min(bk + B, nz - 1); k++) for (let j = bj; j < min(bj + B, ny - 1); j++) for (let i = bi; i < min(bi + B, nx - 1); i++) go(i, j, k, near)
  }
  // One point in each cell the skin crosses…
  each((i, j, k, near) => {
    const v = CORNER.map(([a, b, c]) => value[id(i + a, j + b, k + c)])
    let x = 0, y = 0, z = 0, n = 0
    for (const [a, b] of EDGE) {
      if (v[a] < 0 === v[b] < 0) continue
      const t = v[a] / (v[a] - v[b]), p = CORNER[a], q = CORNER[b]
      x += p[0] + (q[0] - p[0]) * t; y += p[1] + (q[1] - p[1]) * t; z += p[2] + (q[2] - p[2]) * t
      n++
    }
    if (!n) return
    at[id(i, j, k)] = pos.length / 3
    lists.push(near)
    pos.push(lo[0] + (i + x / n) * step, lo[1] + (j + y / n) * step, lo[2] + (k + z / n) * step)
  })
  // …and a tile around each edge it crosses
  const tile = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return
    if (flip) quads.push(a, c, b, b, c, d)
    else quads.push(a, b, c, b, d, c)
  }
  each((i, j, k) => {
    const v = value[id(i, j, k)] < 0
    if (j && k && v !== value[id(i + 1, j, k)] < 0) tile(at[id(i, j - 1, k - 1)], at[id(i, j, k - 1)], at[id(i, j - 1, k)], at[id(i, j, k)], !v)
    if (i && k && v !== value[id(i, j + 1, k)] < 0) tile(at[id(i - 1, j, k - 1)], at[id(i - 1, j, k)], at[id(i, j, k - 1)], at[id(i, j, k)], !v)
    if (i && j && v !== value[id(i, j, k + 1)] < 0) tile(at[id(i - 1, j - 1, k)], at[id(i, j - 1, k)], at[id(i - 1, j, k)], at[id(i, j, k)], !v)
  })
  // Settle the points on the skin itself, keep the wanted tiles, and number what is left
  const count = pos.length / 3, use = new Int32Array(count).fill(-1)
  const wanted = new Uint8Array(count).fill(1)
  const outP: number[] = [], outN: number[] = [], index: number[] = []
  const e = step * 0.25
  const slope = (x: number, y: number, z: number, s: Shape[]): V3 => [full(x + e, y, z, s) - full(x - e, y, z, s), full(x, y + e, z, s) - full(x, y - e, z, s), full(x, y, z + e, s) - full(x, y, z - e, s)]
  for (let n = 0; n < count; n++) wanted[n] = !o.keep || o.keep(pos[n * 3], pos[n * 3 + 1], pos[n * 3 + 2]) ? 1 : 0
  const settled = (n: number) => {
    if (use[n] >= 0) return use[n]
    const s = lists[n]
    let x = pos[n * 3], y = pos[n * 3 + 1], z = pos[n * 3 + 2]
    const body = (a: number, b: number, c: number) => distance(s, a, b, c) - level
    for (let r = 0; r < 3; r++) {
      let off = 0
      // Near a cut edge a point belongs to both the skin and the cut, which gives a clean hem
      for (const f of o.cut ? [body, o.cut] : [body]) {
        const v = f(x, y, z)
        if (o.cut && v < -0.95 * step) continue
        off = max(off, abs(v))
        if (abs(v) < 0.0015) continue
        const g = [f(x + e, y, z) - v, f(x, y + e, z) - v, f(x, y, z + e) - v].map((w) => w / e), l = g[0] * g[0] + g[1] * g[1] + g[2] * g[2] || 1
        const d = max(-step, min(step, v / l))
        x -= g[0] * d; y -= g[1] * d; z -= g[2] * d
      }
      if (off < 0.0015) break
    }
    outP.push(x, y, z)
    outN.push(...unit(slope(x, y, z, s)))
    return (use[n] = outP.length / 3 - 1)
  }
  for (let q = 0; q < quads.length; q += 3) {
    const [a, b, c] = [quads[q], quads[q + 1], quads[q + 2]]
    if (wanted[a] || wanted[b] || wanted[c]) index.push(settled(a), settled(b), settled(c))
  }
  return { pos: Float32Array.from(outP), normal: Float32Array.from(outN), index: Uint32Array.from(index) }
}
