import * as T from 'three'

/**
 * Shapes for steel things, all from formulas: bars along a line with a rounded-rectangle section,
 * rings, turned pieces and flat outlines. They are collected into one mesh, coloured per vertex.
 */

export type V3 = [number, number, number]
export type Line = (t: number) => V3
type Num = number | ((t: number) => number)

const { PI, sin, cos, min, max, hypot, abs } = Math
const TAU = PI * 2
export const clamp = (v: number, lo = 0, hi = 1) => min(max(v, lo), hi)
export const mix = (a: number, b: number, k: number) => a + (b - a) * k
export const smooth = (a: number, b: number, x: number) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k) }
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const unit = (a: V3): V3 => { const l = hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
const at = (n: Num, t: number) => (typeof n === 'function' ? n(t) : n)

/** A smooth line through points, at an even pace along its length */
export function through(points: V3[], closed = false): Line {
  const c = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)), closed, 'centripetal')
  c.arcLengthDivisions = 160
  const v = new T.Vector3()
  return (t) => { c.getPointAt(clamp(t), v); return [v.x, v.y, v.z] }
}
/** Straight from one point to the next, with rounded corners */
export function bent(points: V3[], round: number): Line {
  const path = new T.CurvePath<T.Vector3>()
  const p = points.map((q) => new T.Vector3(...q))
  let from = p[0]
  for (let i = 1; i < p.length - 1; i++) {
    const a = p[i].clone().add(p[i - 1].clone().sub(p[i]).setLength(min(round, p[i].distanceTo(p[i - 1]) / 2)))
    const b = p[i].clone().add(p[i + 1].clone().sub(p[i]).setLength(min(round, p[i].distanceTo(p[i + 1]) / 2)))
    path.add(new T.LineCurve3(from, a))
    path.add(new T.QuadraticBezierCurve3(a, p[i], b))
    from = b
  }
  path.add(new T.LineCurve3(from, p[p.length - 1]))
  return (t) => { const v = path.getPointAt(clamp(t)); return [v.x, v.y, v.z] }
}

export interface Bar {
  line: Line
  /** Across the line, and along `up` */
  wide: Num
  thick: Num
  /** Which way the thickness goes; the section stays upright to the line */
  up?: V3 | ((t: number) => V3)
  /** Corner: 1 is round, 0 is sharp */
  round?: number
  along?: number
  closed?: boolean
  /** Brightness of the steel along and around it: grooves are darker */
  shade?: (t: number, side: V3) => number
  color?: T.Color
}

export class Mould {
  private pos: number[] = []
  private nor: number[] = []
  private col: number[] = []
  private idx: number[] = []
  private m = new T.Matrix4()
  private nm = new T.Matrix3()
  private flip = false
  color = new T.Color('#ffffff')

  /** Everything made inside is moved, turned or mirrored */
  within(m: T.Matrix4, make: () => void) {
    const before = this.m
    this.set(before.clone().multiply(m))
    make()
    this.set(before)
    return this
  }
  private set(m: T.Matrix4) {
    this.m = m
    this.nm.getNormalMatrix(m)
    this.flip = m.determinant() < 0
  }

  private v = new T.Vector3()
  vertex(p: V3, n: V3, shade = 1, color = this.color): number {
    this.v.set(...p).applyMatrix4(this.m)
    this.pos.push(this.v.x, this.v.y, this.v.z)
    this.v.set(...n).applyMatrix3(this.nm).normalize()
    this.nor.push(this.v.x, this.v.y, this.v.z)
    this.col.push(color.r * shade, color.g * shade, color.b * shade)
    return this.pos.length / 3 - 1
  }
  tri(a: number, b: number, c: number) {
    if (this.flip) this.idx.push(a, c, b)
    else this.idx.push(a, b, c)
  }

  bar(o: Bar) {
    const { line, along = 40, closed = false, round = 0.6 } = o
    const K = round >= 0.99 ? 5 : 3
    // Round the section: corners of an arc each, with the flats between them
    const spots: [number, number, number][] = []
    for (let q = 0; q < 4; q++) for (let k = 0; k <= K; k++) spots.push([q, k / K, 0])
    const N = spots.length
    const first = this.pos.length / 3
    const e = 1e-3
    const section = (t: number) => {
      const p = line(t)
      const next = closed ? line((t + e) % 1) : line(min(1, t + e)), prev = closed ? line((t - e + 1) % 1) : line(max(0, t - e))
      const dir = unit(sub(next, prev))
      const hint = typeof o.up === 'function' ? o.up(t) : o.up ?? [0, 1, 0]
      const side = unit(cross(hint, dir)), up = cross(dir, side)
      return { p, dir, side, up }
    }
    const ring = (t: number) => {
      const { p, dir, side, up } = section(t)
      const w = at(o.wide, t) / 2, h = at(o.thick, t) / 2, r = min(w, h) * round
      const step = hypot(...sub(line(min(1, t + 0.01)), line(max(0, t - 0.01)))) || 1
      const dw = (at(o.wide, min(1, t + 0.01)) - at(o.wide, max(0, t - 0.01))) / 2 / step
      const dh = (at(o.thick, min(1, t + 0.01)) - at(o.thick, max(0, t - 0.01))) / 2 / step
      return spots.map(([q, k]) => {
        const a = (q + k) * (PI / 2), c = cos(a), s = sin(a)
        const cx = (q === 0 || q === 3 ? 1 : -1) * (w - r), cy = (q < 2 ? 1 : -1) * (h - r)
        const x = cx + c * r, y = cy + s * r
        const point: V3 = [p[0] + side[0] * x + up[0] * y, p[1] + side[1] * x + up[1] * y, p[2] + side[2] * x + up[2] * y]
        const lean = abs(c) * dw + abs(s) * dh
        const n: V3 = [0, 1, 2].map((i) => side[i] * c + up[i] * s - dir[i] * lean) as V3
        return { point, n, shade: o.shade?.(t, [c, s, 0]) ?? 1 }
      })
    }
    const rows = closed ? along : along + 1
    for (let i = 0; i < rows; i++) for (const v of ring(i / along)) this.vertex(v.point, v.n, v.shade, o.color)
    for (let i = 0; i < along; i++) {
      const a = first + i * N, b = first + ((i + 1) % rows) * N
      for (let j = 0; j < N; j++) {
        const k = (j + 1) % N
        this.tri(a + j, a + k, b + j)
        this.tri(a + k, b + k, b + j)
      }
    }
    if (closed) return this
    for (const t of [0, 1]) {
      const { p, dir } = section(t), n: V3 = t ? dir : [-dir[0], -dir[1], -dir[2]]
      const mid = this.vertex(p, n, 1, o.color)
      const base = this.pos.length / 3
      for (const v of ring(t)) this.vertex(v.point, n, v.shade, o.color)
      for (let j = 0; j < N; j++) {
        if (t) this.tri(mid, base + j, base + (j + 1) % N)
        else this.tri(mid, base + (j + 1) % N, base + j)
      }
    }
    return this
  }

  /** An oval ring lying flat; `r` is half its thickness */
  ring(c: V3, rx: number, rz: number, r: number, o: Partial<Bar> = {}) {
    return this.bar({ line: (t) => [c[0] + cos(t * TAU) * rx, c[1], c[2] + sin(t * TAU) * rz], wide: r * 2, thick: r * 2, round: 1, along: 36, closed: true, ...o })
  }

  /** Turned about its own axis (y): `profile` gives points from below to above */
  turned(profile: [number, number][], sides = 24, shade?: (r: number, y: number) => number) {
    const first = this.pos.length / 3
    const n = profile.length
    for (let i = 0; i < n; i++) {
      const [r, y] = profile[i], a = profile[max(0, i - 1)], b = profile[min(n - 1, i + 1)]
      const dr = b[0] - a[0], dy = b[1] - a[1], l = hypot(dr, dy) || 1
      for (let j = 0; j <= sides; j++) {
        const q = (j / sides) * TAU
        this.vertex([cos(q) * r, y, sin(q) * r], [(cos(q) * dy) / l, -dr / l, (sin(q) * dy) / l], shade?.(r, y) ?? 1)
      }
    }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < sides; j++) {
      const a = first + i * (sides + 1) + j, b = a + sides + 1
      this.tri(a, b, a + 1)
      this.tri(b, b + 1, a + 1)
    }
    return this
  }

  /** A flat outline (x, z) of a given thickness, its edge ground off by `edge` */
  plate(outline: [number, number][], thick: number, o: { edge?: number; holes?: [number, number][][]; shade?: (x: number, z: number) => number; bend?: (x: number, z: number) => number } = {}) {
    const { edge = 0.03 } = o
    const shape = new T.Shape(outline.map(([x, z]) => new T.Vector2(x, -z)))
    for (const h of o.holes ?? []) shape.holes.push(new T.Path(h.map(([x, z]) => new T.Vector2(x, -z))))
    const g = new T.ExtrudeGeometry(shape, { depth: max(0.001, thick - edge * 2), bevelEnabled: edge > 0, bevelThickness: edge, bevelSize: edge, bevelOffset: -edge, bevelSegments: 2, curveSegments: 1 })
    g.rotateX(-PI / 2)
    g.translate(0, -thick / 2 + edge, 0)
    const p = g.getAttribute('position'), n = g.getAttribute('normal')
    const first = this.pos.length / 3
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i)
      this.vertex([x, p.getY(i) + (o.bend?.(x, z) ?? 0), z], [n.getX(i), n.getY(i), n.getZ(i)], o.shade?.(x, z) ?? 1)
    }
    if (g.index) for (let i = 0; i < g.index.count; i += 3) this.tri(first + g.index.getX(i), first + g.index.getX(i + 1), first + g.index.getX(i + 2))
    else for (let i = 0; i < p.count; i += 3) this.tri(first + i, first + i + 1, first + i + 2)
    g.dispose()
    return this
  }

  /** A box with rounded edges */
  box(c: V3, size: V3, round = 0.25, shade = 1) {
    return this.bar({ line: (t) => [c[0] + (t - 0.5) * size[0], c[1], c[2]], wide: size[2], thick: size[1], round, along: 1, shade: () => shade })
  }

  ball(c: V3, r: V3, shade = 1, detail = 10) {
    return this.within(new T.Matrix4().makeTranslation(...c).scale(new T.Vector3(...r)), () => {
      this.turned(Array.from({ length: detail + 1 }, (_, i) => { const a = (i / detail - 0.5) * PI; return [max(1e-4, cos(a)), sin(a)] as [number, number] }), detail * 2, () => shade)
    })
  }

  geometry(): T.BufferGeometry {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.col, 3))
    g.setIndex(this.idx)
    return g
  }
}

export { dot }
export const turn = (x = 0, y = 0, z = 0) => new T.Matrix4().makeRotationFromEuler(new T.Euler(x, y, z))
export const move = (x: number, y: number, z: number) => new T.Matrix4().makeTranslation(x, y, z)
export const mirror = (x = 1, y = 1, z = 1) => new T.Matrix4().makeScale(x, y, z)
