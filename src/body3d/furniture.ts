import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { merge, mix, part, surface, tube, type V3 } from '../tank3d/kit'
import type { PositionId } from '../data/positions'
import { airwayEnd, airwayOf, hose } from './gear'
import type { Bone } from './rig'

/**
 * The operating table and everything that pads or holds the patient. Pads and straps are made for
 * one position, fitted to the body lying there: a strap is stretched over whatever is under it.
 */

const { PI, abs, sign, max, min, cos, sin, hypot, atan2 } = Math
const col = (hex: string) => new T.Color(hex)

const TONE = {
  mattress: '#3c4a60', steel: '#c9d2dc', dark: '#8a96a5', gel: '#3fa9c9', foam: '#f2c6d3', pillow: '#fbfcfe', strap: '#24407a', boot: '#2f7fb0', board: '#46566f',
}

/** Always marked transparent, so that fading one needs no new shader */
export const MATERIAL = {
  hard: () => new T.MeshPhysicalMaterial({ transparent: true, vertexColors: true, roughness: 0.38, metalness: 0.35, clearcoat: 0.3 }),
  soft: () => new T.MeshPhysicalMaterial({ transparent: true, vertexColors: true, side: T.DoubleSide, roughness: 0.72, sheen: 0.4, sheenRoughness: 0.6 }),
}

/** What a thing is for: the steps of setting up bring them in one after another */
export type Tag =
  | 'head' | 'boards' | 'straps' | 'belt' | 'legs' | 'guards' | 'grip' | 'footboard' | 'lumbar' | 'sacrum' | 'boots' | 'axilla' | 'hip'
  | 'between' | 'knee' | 'ankle' | 'chest' | 'shins' | 'seat' | 'thighs' | 'shoulders' | 'sleeves' | 'rest' | 'post' | 'traction' | 'sling' | 'airway'

/**
 * One thing that holds or pads the patient. `fixed`: part of the table (an arm would hang in the
 * air without it). `ride`: the bone it goes along with while the body is moved; each kind of pad
 * has its own unless it says otherwise.
 */
export type Soft = { geo: T.BufferGeometry; tag: Tag; metal?: boolean; fixed?: boolean; ride?: Bone }
type Bit = Omit<Soft, 'tag'>

const RIDE: Partial<Record<Tag, Bone>> = {
  head: 'head', belt: 'thighL', legs: 'calfL', sacrum: 'pelvis', lumbar: 'pelvis', axilla: 'chest', hip: 'pelvis', between: 'calfL', knee: 'calfR', ankle: 'calfR',
  chest: 'chest', shins: 'calfL', seat: 'pelvis', thighs: 'thighL', shoulders: 'chest', sling: 'foreR', guards: 'chest',
}

const at = (x: number, y: number, z: number, o: { rx?: number; ry?: number; rz?: number } = {}) =>
  new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0, 'YXZ')), new T.Vector3(1, 1, 1))

/** A block with round edges, its middle at the place given */
const block = (w: number, h: number, d: number, r: number, tone: string, m: T.Matrix4) =>
  part(new RoundedBoxGeometry(w, h, d, 4, min(r, w / 2.01, h / 2.01, d / 2.01)), col(tone), m)

/** A stuffed pillow: thick in the middle, pinched to its corners */
function pillow(w: number, h: number, d: number, tone: string, m: T.Matrix4): T.BufferGeometry {
  const half = (s: number) => surface((u, v) => {
    const x = u * 2 - 1, z = v * 2 - 1
    const e = (k: number) => max(0, 1 - abs(k) ** 3.2)
    return [(w / 2) * x * (1 - 0.05 * z * z), s * (h / 2) * (e(x) * e(z)) ** 0.42, (d / 2) * z * (1 - 0.05 * x * x)]
  }, 22, 22, { color: col(tone), flip: s > 0 })
  return merge([half(1), half(-1)]).applyMatrix4(m)
}

/** A bolster lying along x */
const roll = (len: number, r: number, tone: string, m: T.Matrix4, flat = 1) =>
  surface((u, v) => {
    const x = (u - 0.5) * len, k = r * (1 - abs(u * 2 - 1) ** 9) ** 0.5, a = v * PI * 2
    return [x, cos(a) * k * flat, sin(a) * k]
  }, 26, 26, { color: col(tone), flip: true }).applyMatrix4(m)

const pole = (points: V3[], r: number, tone = TONE.steel) => {
  const line = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)), false, 'catmullrom', 0.15)
  return tube((t) => line.getPoint(min(max(t, 0), 1)).toArray() as V3, () => r, 28, 12, { color: col(tone) })
}

// ── The table ────────────────────────────────────────────────────────────────

/** Where the sections fold, along the table */
export const HINGE = { back: 4, legs: 40 }
const THICK = 8, WIDE = 52, FLOOR = -84

/** Degrees: head down, back section up, leg section down, rolled to the patient's left */
export interface Joints { tilt: number; back: number; legs: number; roll: number }

export class Table {
  root = new T.Group()
  /** Everything that tilts: the patient lies in here */
  top = new T.Group()
  back = new T.Group()
  legs = new T.Group()
  private seat: T.Group
  private stub: T.Group
  private soft = MATERIAL.soft()
  private hard = MATERIAL.hard()

  constructor() {
    const slab = (x0: number, x1: number, wide = WIDE, off = 0) => {
      const w = x1 - x0 - 0.8, mid = (x0 + x1) / 2 - off
      const g = new T.Group()
      const pad = new T.Mesh(block(w, THICK, wide, 2.6, TONE.mattress, at(mid, -THICK / 2, 0)), this.soft)
      const rails = [-1, 1].map((s) => block(w - 4, 2.6, 1, 0.4, TONE.steel, at(mid, -THICK - 1.6, s * (wide / 2 + 1.2))))
      const frame = new T.Mesh(merge([block(w - 1, 2.6, wide - 3, 0.8, TONE.dark, at(mid, -THICK - 1.4, 0)), ...rails]), this.hard)
      g.add(pad, frame)
      return g
    }
    this.back.position.x = HINGE.back
    this.back.add(slab(-48, HINGE.back, WIDE, HINGE.back), slab(-82, -48, 30, HINGE.back))
    this.legs.position.x = HINGE.legs
    this.legs.add(slab(HINGE.legs, 104, WIDE, HINGE.legs))
    this.seat = slab(HINGE.back, HINGE.legs)
    // A traction table ends in a narrow seat, so that the post stands between the legs
    this.stub = slab(HINGE.back, 34, 40)
    this.stub.visible = false
    this.top.add(this.back, this.seat, this.stub, this.legs)
    this.root.add(this.top)
    const stand = new T.Mesh(merge([
      block(26, 58, 30, 4, '#dfe5ec', at(8, -45, 0)),
      block(30, 8, 34, 2, TONE.dark, at(8, -15.5, 0)),
      block(92, 9, 50, 4, '#b9c3ce', at(8, FLOOR + 6.5, 0)),
      ...[[-32, -20], [-32, 20], [48, -20], [48, 20]].map(([x, z]) => block(9, 5, 7, 2, '#4b5666', at(x, FLOOR + 2.5, z))),
    ]), this.hard)
    this.root.add(stand)
    this.root.traverse((m) => { if (m instanceof T.Mesh) m.castShadow = m.receiveShadow = true })
  }

  set({ tilt, back, legs, roll }: Joints) {
    this.top.rotation.set((-roll * PI) / 180, 0, (tilt * PI) / 180)
    this.back.rotation.z = (-back * PI) / 180
    this.legs.rotation.z = (-legs * PI) / 180
  }

  open(on: boolean) {
    this.legs.visible = this.seat.visible = !on
    this.stub.visible = on
  }

  /** Clear as glass when looked at from below, so the back of the patient shows */
  clear(k: number) {
    for (const m of [this.soft, this.hard]) {
      m.depthWrite = k <= 0.02
      m.opacity = 1 - 0.9 * k
    }
  }
}
export const FLOOR_Y = FLOOR

// ── Pads, boards and straps ──────────────────────────────────────────────────

export interface Lying {
  /** All points of the body as it lies, x y z in the table's space */
  points: Float32Array
  /** A place on the body, by standing coordinates */
  spot: (at: V3) => T.Vector3
  /** A place inside the body, carried by one bone */
  inside: (bone: Bone, at: V3) => T.Vector3
}

/**
 * A strap round a limb or the trunk: at each step along `axis` it takes the outline of the body
 * there and pulls tight over it, down to the edges it is fixed to.
 */
function strap(body: Lying, o: { mid: T.Vector3; axis: T.Vector3; reach: number; ends: number; down: number; high?: number; wide?: number; tone?: string }): T.BufferGeometry {
  const { mid, axis, reach, ends, down, high = 99, wide = 5.5 } = o
  const side = new T.Vector3(0, 1, 0).cross(axis).normalize(), up = axis.clone().cross(side)
  const ROWS = 4, COLS = 40
  const rows: [number, number][][] = []
  const p = new T.Vector3()
  for (let r = 0; r <= ROWS; r++) {
    const want = (r / ROWS - 0.5) * wide
    const cloud: [number, number][] = [[-ends, down], [ends, down]]
    for (let i = 0; i < body.points.length; i += 3) {
      p.set(body.points[i] - mid.x, body.points[i + 1] - mid.y, body.points[i + 2] - mid.z)
      if (abs(p.dot(axis) - want) > 1.4) continue
      const s = p.dot(side), h = p.dot(up)
      if (abs(s) < reach && h > down && h < high) cloud.push([s, h])
    }
    rows.push(even(tight(cloud), COLS))
  }
  const line = (u: number, v: number): V3 => {
    const a = min(max(u, 0), 1) * ROWS, b = min(max(v, 0), 1) * COLS
    const i = min(Math.floor(a), ROWS - 1), j = min(Math.floor(b), COLS - 1), f = a - i, g = b - j
    const q = (k: 0 | 1) => (rows[i][j][k] * (1 - g) + rows[i][j + 1][k] * g) * (1 - f) + (rows[i + 1][j][k] * (1 - g) + rows[i + 1][j + 1][k] * g) * f
    const s = q(0), h = q(1), l = hypot(s, h - down) || 1, lift = 0.45
    const w = mid.clone().addScaledVector(axis, (u - 0.5) * wide).addScaledVector(side, s + (s / l) * lift).addScaledVector(up, h + ((h - down) / l) * lift)
    return [w.x, w.y, w.z]
  }
  return surface(line, 6, 60, { color: (u) => col(o.tone ?? TONE.strap).multiplyScalar(u < 0.12 || u > 0.88 ? 0.75 : 1) })
}

/** The upper outline of a cloud of points, left to right */
function tight(cloud: [number, number][]): [number, number][] {
  const list = cloud.sort((a, b) => a[0] - b[0] || a[1] - b[1]), out: [number, number][] = []
  for (const p of list) {
    while (out.length > 1) {
      const [a, b] = [out[out.length - 2], out[out.length - 1]]
      if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) >= 0) out.pop()
      else break
    }
    out.push(p)
  }
  return out
}

/** The same line in even steps */
function even(line: [number, number][], n: number): [number, number][] {
  const len = [0]
  for (let i = 1; i < line.length; i++) len.push(len[i - 1] + hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]))
  let j = 0
  return Array.from({ length: n + 1 }, (_, k) => {
    const want = (len[len.length - 1] * k) / n
    while (j < line.length - 2 && len[j + 1] < want) j++
    const f = (want - len[j]) / (len[j + 1] - len[j] || 1)
    return [line[j][0] + (line[j + 1][0] - line[j][0]) * f, line[j][1] + (line[j + 1][1] - line[j][1]) * f]
  })
}

/** A padded board under an arm, from a to b, its top touching the line `under` them */
function armBoard(a: T.Vector3, b: T.Vector3, o: { wide?: number; under: number; before?: number; after?: number }): Bit[] {
  const dir = b.clone().sub(a).setY(0), len = dir.length() + (o.before ?? 6) + (o.after ?? 14)
  dir.normalize()
  const mid = a.clone().addScaledVector(dir, len / 2 - (o.before ?? 6)), ry = atan2(-dir.z, dir.x), wide = o.wide ?? 15
  return [
    { geo: block(len, 4, wide, 1.8, TONE.gel, at(mid.x, o.under - 2, mid.z, { ry })), fixed: true },
    { geo: block(len - 1, 1.6, wide - 2, 0.6, TONE.dark, at(mid.x, o.under - 4.8, mid.z, { ry })), metal: true, fixed: true },
  ]
}

/** Guards that hold a tucked arm to the side */
function armGuard(body: Lying, s: 1 | -1): Bit[] {
  const e = body.spot([s * ELBOW[0], ELBOW[1], ELBOW[2]]), w = body.spot([s * WRIST[0], WRIST[1], WRIST[2]])
  const out = sign(e.z) || 1, x0 = e.x - 12, x1 = w.x + 9
  const z = max(abs(e.z), abs(w.z)) + 5
  return [
    { geo: surface((u, v) => {
      const a = (-0.62 + v * 0.86) * PI, r = 6.4
      return [x0 + (x1 - x0) * u, 6.6 + sin(a) * r, out * (z - 5.4 + cos(a) * r)]
    }, 10, 24, { color: col('#dbe7f0'), flip: out < 0 }) },
    { geo: block(3, 9, 1.4, 0.5, TONE.steel, at((x0 + x1) / 2, -3.5, out * (WIDE / 2 + 1.6))), metal: true },
  ]
}

const ELBOW: V3 = [37.35, 117.35, -1.5], WRIST: V3 = [54.7, 100, -1.1]

/** The same body, seen from a section of the table that is bent: what is made there is laid along it */
function on(body: Lying, m: T.Matrix4): Lying {
  const back = m.clone().invert(), points = new Float32Array(body.points.length), p = new T.Vector3()
  for (let i = 0; i < points.length; i += 3) p.fromArray(body.points, i).applyMatrix4(back).toArray(points, i)
  return { points, spot: (at) => body.spot(at).applyMatrix4(back), inside: (bone, at) => body.inside(bone, at).applyMatrix4(back) }
}
const backSection = (deg: number) => new T.Matrix4().makeTranslation(HINGE.back, 0, 0).multiply(new T.Matrix4().makeRotationZ((-deg * PI) / 180)).multiply(new T.Matrix4().makeTranslation(-HINGE.back, 0, 0))

/** A sleeve round a limb, from one height to another (standing) */
function sleeve(body: Lying, bone: Bone, a: V3, b: V3, reach: number, tone: string, lift = 0.5): T.BufferGeometry {
  const from = body.inside(bone, a), to = body.inside(bone, b), axis = to.clone().sub(from), len = axis.length()
  axis.normalize()
  const side = new T.Vector3(abs(axis.y) > 0.9 ? 1 : 0, abs(axis.y) > 0.9 ? 0 : 1, 0).cross(axis).normalize(), up = axis.clone().cross(side)
  const ROWS = 12, COLS = 28, r = new Float32Array((ROWS + 1) * COLS).fill(1), p = new T.Vector3()
  for (let i = 0; i < body.points.length; i += 3) {
    p.fromArray(body.points, i).sub(from)
    const t = (p.dot(axis) / len) * ROWS
    if (t < -1 || t > ROWS + 1) continue
    const x = p.dot(side), y = p.dot(up), d = hypot(x, y)
    if (d > reach) continue
    const c = Math.round((atan2(y, x) / (PI * 2) + 1) * COLS) % COLS, w = min(max(Math.round(t), 0), ROWS)
    r[w * COLS + c] = max(r[w * COLS + c], d)
  }
  // Even it out: cloth does not follow every hollow
  for (let n = 0; n < 3; n++) for (let w = 0; w <= ROWS; w++) for (let c = 0; c < COLS; c++) {
    const at = (k: number, q: number) => r[min(max(k, 0), ROWS) * COLS + ((q + COLS) % COLS)]
    r[w * COLS + c] = max(r[w * COLS + c], (at(w, c - 1) + at(w, c + 1)) / 2, (at(w - 1, c) + at(w + 1, c)) / 2)
  }
  return surface((u, v) => {
    const w = min(max(u, 0), 1) * ROWS, c = (((v % 1) + 1) % 1) * COLS, i = min(Math.floor(w), ROWS - 1), j = Math.floor(c) % COLS, f = w - i, g = c - Math.floor(c)
    const q = (k: number) => r[k * COLS + j] * (1 - g) + r[k * COLS + ((j + 1) % COLS)] * g
    const d = q(i) * (1 - f) + q(i + 1) * f + lift * (u < 0.03 || u > 0.97 ? 0.3 : 1), a = v * PI * 2
    const e = from.clone().addScaledVector(axis, len * u).addScaledVector(side, cos(a) * d).addScaledVector(up, sin(a) * d)
    return [e.x, e.y, e.z]
  }, 24, 40, { color: (u) => col(tone).multiplyScalar(u < 0.06 || u > 0.94 ? 0.78 : 1), flip: true })
}

/** The pads for one position, fitted to the body lying there */
export function padsFor(id: PositionId, lying: Lying, bent = 0): Soft[] {
  const pads: Soft[] = []
  let body = lying, tag: Tag = 'head', frame: T.Matrix4 | null = null
  const put = (...list: Bit[]) => list.forEach((b) => pads.push({ ...b, geo: frame ? b.geo.applyMatrix4(frame) : b.geo, tag, ride: b.ride ?? (b.metal && b.fixed ? undefined : RIDE[tag]) }))
  const add = (...geo: T.BufferGeometry[]) => put(...geo.map((g) => ({ geo: g })))
  const steel = (...geo: T.BufferGeometry[]) => put(...geo.map((g) => ({ geo: g, metal: true, fixed: true })))
  const spot = (at: V3) => body.spot(at)
  /** What follows is for this purpose… */
  const as = (t: Tag) => { tag = t }
  /** …and lies on the back section, or on the seat again */
  const onBack = (yes: boolean) => { frame = yes ? backSection(bent) : null; body = frame ? on(lying, frame) : lying }

  const X = new T.Vector3(1, 0, 0)
  const over = (x: number, o: Partial<Parameters<typeof strap>[1]> = {}) =>
    add(strap(body, { mid: new T.Vector3(x, 0, 0), axis: X, reach: 24, ends: WIDE / 2 + 0.6, down: -6, ...o }))
  /** A gel ring under the back of the head, on a cushion where the head is higher */
  const headRing = () => {
    as('head')
    const h = spot([0, 161, -11]), y = max(0, h.y - 2.4)
    add(part(new T.TorusGeometry(6.4, 2.5, 18, 40).rotateX(PI / 2).applyMatrix4(at(h.x, y + 2.2, 0)), col(TONE.gel)))
    if (y > 0.8) add(block(22, y + 0.6, 24, 1.4, TONE.pillow, at(h.x, y / 2 - 0.2, 0)))
  }
  const limb = (s: 1 | -1, k = 0.55) => {
    const e = spot([s * ELBOW[0], ELBOW[1], ELBOW[2]]), w = spot([s * WRIST[0], WRIST[1], WRIST[2]])
    const axis = w.clone().sub(e).setY(0).normalize(), mid = e.clone().lerp(w, k)
    return { e, w, axis, mid, ride: (s > 0 ? 'armL' : 'armR') as Bone }
  }
  const boards = (...sides: (1 | -1)[]) => {
    for (const s of sides) {
      const { e, w, axis, mid, ride } = limb(s)
      as('boards')
      put(...armBoard(e, w, { under: 1.2, before: 14, after: 21 }).map((b) => ({ ...b, ride })))
      as('straps')
      put({ geo: strap(body, { mid: mid.clone().setY(0), axis, reach: 7.4, ends: 7.6, down: -1.4, high: 14, wide: 4.4 }), ride })
    }
  }
  const underLegs = () => {
    as('legs')
    const c = spot([9.6, 30, -6]), k = spot([9.6, 46, -5.5])
    add(pillow(26, max(5, c.y * 2 + 3), 44, TONE.pillow, at(c.x, c.y / 2 + 0.4, 0)))
    add(roll(40, max(2.6, k.y * 0.62), TONE.gel, at(k.x, k.y * 0.5, 0, { ry: PI / 2 })))
  }
  const belt = (y = 54) => { as('belt'); over(spot([0, y, 0]).x) }
  const guards = () => { as('guards'); put(...armGuard(body, 1), ...armGuard(body, -1)) }
  /** Egg-crate foam that grips, from the shoulders to the thighs */
  const eggCrate = () => {
    as('grip')
    const x0 = spot([0, 141, 0]).x, x1 = min(spot([0, 70, 0]).x, HINGE.legs - 0.5)
    add(surface((u, v) => [x0 + (x1 - x0) * u, 0.35 + 0.35 * sin(u * 62) * sin(v * 46), (v - 0.5) * 47], 90, 70, { color: col(TONE.foam), flip: true }))
  }
  const boots = (...sides: (1 | -1)[]) => { as('boots'); for (const s of sides) put(...boot(body, s)) }
  const underSeat = () => { as('sacrum'); add(block(20, 2, 34, 0.9, TONE.gel, at(spot([0, 88, -10]).x + 1, 0.1, 0))) }

  switch (id) {
    case 'supine':
      headRing(); underLegs(); belt(); boards(1, -1)
      break
    case 'trendelenburg':
      headRing(); eggCrate(); guards(); underLegs(); belt()
      break
    case 'reverse': {
      headRing(); guards(); underLegs(); belt()
      const f = spot([10, 0.2, 5]), l = spot([0, 104, -9])
      as('footboard')
      put({ geo: block(4, 26, 46, 1.6, TONE.gel, at(f.x + 1.9, 12, 0)), fixed: true })
      steel(block(1.8, 32, 48, 0.8, TONE.dark, at(f.x + 4.7, 10, 0)))
      as('lumbar')
      add(roll(30, 2.4, TONE.pillow, at(l.x, 1.4, 0, { ry: PI / 2 }), 0.7))
      break
    }
    case 'lithotomy':
      headRing(); underSeat(); boards(1, -1); boots(1, -1)
      break
    case 'lloyd':
      headRing(); eggCrate(); underSeat(); guards(); boots(1, -1)
      break
    case 'neck': {
      onBack(true)
      headRing()
      as('shoulders')
      const c = spot([0, 136, -10])
      add(roll(38, max(2.6, c.y / 2 + 1.1), TONE.gel, at(c.x, c.y / 2 - 0.1, 0, { ry: PI / 2 })))
      onBack(false)
      guards(); underLegs(); belt()
      break
    }
    case 'cesarean': {
      headRing(); underLegs(); belt(); boards(1, -1)
      as('sleeves')
      for (const s of ['L', 'R'] as const) {
        const x = s === 'L' ? 1 : -1
        put({ geo: sleeve(body, `calf${s}`, [x * 9.4, 39, -1], [x * 9.4, 15, -1], 8.5, '#8fb9d6'), ride: `calf${s}` })
      }
      as('hip')
      // Supports at the side the table is rolled to
      const hip = spot([17, 90, 0]), calf = spot([12, 26, 0])
      for (const p of [hip, calf]) {
        const z = -(WIDE / 2 - 1.2)
        put({ geo: block(17, 13, 4.4, 1.8, TONE.gel, at(p.x, 6, min(z, p.z - 2.6))) })
        steel(block(2.4, 17, 1.4, 0.5, TONE.steel, at(p.x, -1.6, min(z, p.z - 2.6) - 2.8)))
      }
      break
    }
    case 'lateral': case 'kidney': {
      const breaks = id === 'kidney'
      onBack(breaks)
      as('head')
      const h = spot([-8.8, 160, -1.2])
      add(block(30, max(4, h.y + 1.4), 26, 2.6, TONE.gel, at(h.x - 1, (h.y + 1.4) / 2, h.z + 0.5)))
      as('axilla')
      const c = spot([-15.6, 119, 0])
      add(roll(38, max(2.4, (c.y + 2.4) / 2), TONE.foam, at(c.x, (c.y + 1.2) / 2, 0, { ry: PI / 2 }), 0.9))
      // Both arms, one board above the other
      for (const s of [-1, 1] as const) {
        const { e, w, axis, mid, ride } = limb(s)
        const under = min(e.y, w.y) - 3.4
        as('boards')
        put(...armBoard(e, w, { under, before: 13, after: 20, wide: 14 }).map((b) => ({ ...b, ride })))
        if (s > 0) put({ geo: pole([[e.x - 9, under - 5, 24], [e.x - 15, under - 9, 27.6], [e.x - 15, 6, 27.6], [e.x - 15, -11, 27.6]], 0.9), metal: true, fixed: true, ride })
        as('straps')
        put({ geo: strap(body, { mid: mid.clone().setY(under), axis, reach: 7, ends: 7.2, down: -1.6, high: 12, wide: 4.4 }), ride })
      }
      onBack(false)
      as('hip')
      const hip = spot([-17, 88, -1])
      add(block(30, max(1.8, hip.y + 1.6), 32, 1, TONE.gel, at(hip.x + (breaks ? 5 : 2), hip.y / 2, 0)))
      if (breaks) {
        // The bridge that lifts the flank
        as('rest')
        const f = spot([-13, 103, 0])
        put({ geo: block(9, max(3, f.y + 2), 34, 2.4, TONE.gel, at(HINGE.back - 1, f.y / 2 - 0.6, 0)), fixed: true })
      }
      // Between the legs, and under the lower knee and ankle
      const up = spot([6, 40, -2]), low = spot([-15.4, 43.5, -1.4]), foot = spot([-14, 8.4, -2]), top = spot([6.4, 12, -1])
      as('between')
      add(pillow(46, max(8, up.y - 7), 34, TONE.pillow, at(up.x - 2, up.y / 2 + 2, 6)))
      add(pillow(34, max(8, top.y + 1), 26, TONE.pillow, at(top.x - 2, top.y / 2 - 0.4, 0)))
      as('knee')
      add(block(20, max(1.8, low.y + 1.8), 15, 0.9, TONE.gel, at(low.x, low.y / 2 + 0.2, low.z)))
      as('ankle')
      add(block(15, max(1.8, foot.y + 1.8), 16, 0.9, TONE.gel, at(foot.x + 1, foot.y / 2 + 0.2, foot.z)))
      as('belt')
      over(spot([0, 92, 0]).x, { reach: 26, down: -7 })
      break
    }
    case 'prone': case 'jackknife': {
      const breaks = id === 'jackknife'
      onBack(breaks)
      as('head')
      const f = spot([0, 160, 9])
      // The face rests on a cushion with a hole for the eyes, nose and mouth
      const g = new T.Shape().absellipse(0, 0, 13, 11.5, 0, PI * 2, false, 0), hole = new T.Path().absellipse(0.6, 0, 6.6, 4.8, 0, PI * 2, true, 0)
      g.holes.push(hole)
      const cushion = new T.ExtrudeGeometry(g, { depth: max(4, f.y + 0.6), bevelEnabled: true, bevelSize: 1.2, bevelThickness: 1.2, bevelSegments: 5, curveSegments: 40 })
      add(part(cushion.toNonIndexed().rotateX(-PI / 2), col(TONE.foam), at(f.x, 0.6, 0)))
      as('chest')
      const a = spot([8, 141, 5]), b = spot([10, breaks ? 104 : 93, 8])
      for (const s of [1, -1]) add(roll(b.x - a.x + (breaks ? 2 : 9), 5.4, TONE.gel, at((a.x + b.x) / 2, min(a.y, b.y) / 2 + 1, s * 11.4), max(0.6, (min(a.y, b.y) + 1.6) / 10.8)))
      for (const s of [1, -1] as const) {
        const { e, w, ride } = limb(s)
        as('boards')
        put(...armBoard(e, w, { under: min(e.y, w.y) - 3, before: 8, after: 21, wide: 16 }).map((b) => ({ ...b, ride })))
      }
      onBack(false)
      if (breaks) {
        // Under both hips, over the fold
        as('hip')
        const h = lying.inside('pelvis', [0, 91, 8]), t = spot([9.6, 74, 7])
        add(roll(40, max(3, h.y / 2 + 0.9), TONE.gel, at(h.x + 1, h.y / 2 - 0.4, 0, { ry: PI / 2 })))
        add(block(20, max(3, t.y + 1.2), 40, 2, TONE.gel, at(t.x + 3, t.y / 2 - 0.4, 0)))
      }
      const k = spot([9.6, 47, 6]), sh = spot([9.6, 20, 4])
      as('knee')
      add(block(17, max(2, k.y + 1.6), 38, 1.2, TONE.gel, at(k.x, k.y / 2 + 0.2, 0)))
      as('shins')
      add(pillow(30, max(8, sh.y * 1.5 + 5), 42, TONE.pillow, at(sh.x - 1, sh.y * 0.5, 0)))
      as('belt')
      over(spot([0, 66, 0]).x, { reach: 22 })
      break
    }
    case 'sitting': {
      as('head')
      const hold = spot([0, 161, -11]), down = spot([0, 140, -10]), dir = hold.clone().sub(down).normalize(), a = atan2(dir.y, dir.x)
      add(block(17, 6, 17, 2.6, TONE.gel, at(hold.x + 1.6 * sin(a) * -1 - 2.6 * abs(sin(a)), hold.y + 2.6 * cos(a) - 0.6, 0, { rz: a })))
      as('seat')
      const b = spot([7.6, 78.5, -9.5])
      add(block(30, 2.4, 40, 1, TONE.gel, at(b.x - 5, 0.8, 0)))
      as('thighs')
      const th = spot([9.4, 60, -7]), cf = spot([9.6, 30, -6]), heel = spot([9.6, 3.8, -8.2])
      add(pillow(26, max(6, th.y * 2 + 3), 42, TONE.pillow, at(th.x + 2, th.y / 2, 0)))
      add(pillow(30, 7, 42, TONE.pillow, at(cf.x, cf.y - 2, 0, { rz: -0.42 })))
      add(block(11, 5, 40, 2, TONE.gel, at(heel.x - 1, heel.y - 2.6, 0, { rz: -0.5 })))
      as('belt')
      over(spot([0, 58, 0]).x, { reach: 25, down: -7 })
      break
    }
    case 'fracture': {
      headRing(); boards(1); boots(1)
      as('post')
      const crotch = body.inside('pelvis', [0, 79, 0]), px = crotch.x + 5.4
      put({ geo: part(new T.CapsuleGeometry(4.6, 18, 8, 28).applyMatrix4(at(px, 11, 0)), col(TONE.gel)), fixed: true })
      steel(pole([[px, -14, 0], [px, 0, 0], [px, 8, 0]], 1.5), pole([[34, -11, 0], [px - 1.4, -12.6, 0], [px, -13.4, 0]], 1.5))
      as('traction')
      const ankle = body.inside('footR', [-9.6, 8.5, -1.5]), sole = body.inside('footR', [-10, 0.2, 4]), toes = body.inside('footR', [-9.8, 4, 12])
      put({ geo: sleeve(body, 'calfR', [-9.6, 27, -1], [-9.6, 7.4, -1.5], 8.5, TONE.pillow, 0.9), ride: 'calfR' })
      // Two bands over the instep and the ankle
      for (const [p, q, r] of [[[-9.8, 7.2, 1.6], [-9.8, 5, 3.6], 6.6], [[-9.8, 5, 8.2], [-9.8, 3.4, 10.4], 6]] as [V3, V3, number][]) put({ geo: sleeve(body, 'footR', p, q, r, TONE.strap, 0.45), ride: 'footR' })
      const x = sole.x + 1.4, z = (ankle.z + toes.z) / 2, y = (ankle.y + toes.y) / 2
      put({ geo: block(2.4, 29, 11.5, 1, TONE.boot, at(x, y - 1, z)), fixed: true },
        { geo: surface((u, v) => { const a = (-0.62 + v * 1.24) * PI; return [mix(ankle.x - 9, x + 0.6, u), ankle.y - 1 - cos(a) * 6.4, ankle.z + sin(a) * 6.2] }, 10, 24, { color: col(TONE.boot) }), fixed: true })
      steel(
        pole([[x + 1.2, y, z], [x + 7, y - 0.4, z], [x + 12, y - 1, z]], 1.1), block(9, 6, 6, 1.2, TONE.dark, at(x + 9, y - 1, z)),
        pole([[x + 9, y - 3, z], [x + 9, -10, z], [x + 9, -22, z]], 1.5), pole([[20, -24, z * 0.8], [70, -24, z], [x + 13, -24, z]], 2), block(8, 7, 7, 1.4, TONE.dark, at(x + 9, -24, z)),
        pole([[x + 13, y - 1, z], [x + 16, y - 1, z], [x + 16.4, y - 5, z], [x + 19, y - 5.4, z]], 0.7),
      )
      // The arm of the operated side is held up out of the way
      as('sling')
      const { e, w } = limb(-1), hi = max(e.y, w.y) + 24, x0 = -30, bar: V3[] = [[x0, -10, -29], [x0, hi - 8, -29], [x0 + 5, hi, -24], [(e.x + w.x) / 2, hi + 0.6, (e.z + w.z) / 2 - 6], [(e.x + w.x) / 2, hi, max(e.z, w.z) + 3]]
      steel(pole(bar, 1.1), block(5, 7, 4, 1, TONE.dark, at(x0, -9.6, -28.4)))
      for (const k of [0.34, 0.86]) {
        const q = e.clone().lerp(w, k), axis = w.clone().sub(e).normalize(), out = new T.Vector3(0, 1, 0).cross(axis).normalize(), top = new T.Vector3((e.x + w.x) / 2, hi, (e.z + w.z) / 2)
        const r = k < 0.5 ? 6 : 4.6
        const low = body.inside(k < 0.5 ? 'foreR' : 'foreR', [-(ELBOW[0] + (WRIST[0] - ELBOW[0]) * k), ELBOW[1] + (WRIST[1] - ELBOW[1]) * k, -1.4])
        q.copy(low)
        add(surface((u, v) => {
          // A loop: under the arm, and both ends up to the bar
          const a = (v * 2 - 1) * PI * 0.62, c = q.clone().addScaledVector(axis, (u - 0.5) * 6)
          const bow = c.clone().addScaledVector(out, sin(a) * r).add(new T.Vector3(0, -cos(a) * r, 0))
          const f = max(0, abs(v * 2 - 1) - 0.55) / 0.45
          bow.lerp(top, f * f * (3 - 2 * f))
          return [bow.x, bow.y, bow.z]
        }, 5, 44, { color: col('#dfe7ee') }))
      }
      break
    }
  }

  // From the tube at the mouth over the head end to the machine
  const way = airwayOf(id)
  if (way) {
    onBack(false)
    as('airway')
    const { at: end, dir } = airwayEnd(way), e = lying.inside('head', end), out = lying.inside('head', [end[0] + dir[0] * 4, end[1] + dir[1] * 4, end[2] + dir[2] * 4])
    const via: V3[] = id === 'sitting'
      ? [[1, 5, -7], [-9, 0, -20], [-20, -24, -25], [-23, -58, -25]]
      : id === 'lateral' || id === 'kidney'
        ? [[-5, -3, 8], [-15, -10, 9], [-24, -26, 7], [-27, -60, 6]]
        : way === 'side' ? [[-1, 0, 9], [-11, -3, 14], [-22, -14, 14], [-26, -56, 13]] : [[-9, 6, -5], [-25, 0, -9], [-37, -16, -11], [-41, -60, -12]]
    put({ geo: hose([[e.x, e.y, e.z], [out.x, out.y, out.z], ...via.map(([x, y, z]): V3 => [e.x + x, e.y + y, e.z + z])]), fixed: true, ride: 'head' })
  }
  return pads
}

/** A boot-shaped leg holder: a trough under the calf, a sole, and the post that carries it */
function boot(body: Lying, s: 1 | -1): Bit[] {
  const calf: Bone = s > 0 ? 'calfL' : 'calfR', foot: Bone = s > 0 ? 'footL' : 'footR'
  const knee = body.inside(calf, [s * 9.6, 40, -1.4]), ankle = body.inside(calf, [s * 9.6, 9, -1.5]), sole = body.inside(foot, [s * 10, 1, 6]), out = body.spot([s * 15.4, 30, -1.4])
  const line = ankle.clone().sub(knee), len = line.length()
  const f = line.clone().normalize(), up = sole.clone().sub(ankle)
  up.addScaledVector(f, -up.dot(f)).normalize()
  const side = new T.Vector3().crossVectors(f, up)
  const from = (a: number, b: number, c: number): V3 => { const p = knee.clone().addScaledVector(f, a).addScaledVector(up, b).addScaledVector(side, c); return [p.x, p.y, p.z] }
  const shell = surface((u, v) => {
    const a = (v - 0.5) * PI * 1.24, l = mix(-2, len + 10.4, u), r = 7.6 - 1.8 * u + (u > 0.94 ? 0.4 : 0)
    return from(l, -cos(a) * r + 0.4, sin(a) * r)
  }, 24, 26, { color: (u, v) => col(TONE.boot).lerp(col('#7fd0ea'), abs(v - 0.5) > 0.44 || u < 0.04 ? 0.7 : 0) })
  const plate = surface((u, v) => {
    const a = v * PI * 2, k = u
    return from(len + 10.6, 6.4 + cos(a) * 12.4 * k, sin(a) * 5.4 * k)
  }, 6, 30, { color: col(TONE.boot) })
  const away = sign(out.z) || 1
  const grip = from(len * 0.5, -7.6, 0)
  const post = pole([grip, [grip[0] - 3, grip[1] - 6, grip[2] + away * 3], [34, 12, away * (WIDE / 2 + 6)], [30, 0, away * (WIDE / 2 + 3)], [30, -11, away * (WIDE / 2 + 2)]], 1.1)
  const clamp = block(6, 6, 4, 1, TONE.dark, at(30, -9.6, away * (WIDE / 2 + 2)))
  return [{ geo: shell, ride: calf }, { geo: plate, ride: calf }, { geo: post, metal: true }, { geo: clamp, metal: true }].map((x) => ({ ...x, fixed: true }))
}
