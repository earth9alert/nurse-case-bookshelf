import * as T from 'three'
import { fbm } from '../tank3d/kit'
import { clamp, mix, Mould, smooth, through, type V3 } from '../stage3d/mould'
import type { Show, Stage, View } from '../stage3d/stage'
import { instrument } from '../table3d/models'
import type { Reel } from './reel'
import { THICK } from './rope'
import type { Frame, Tool } from './tying'

/**
 * The knot on the stage: a practice pad with a cut in it, the thread, the needle holder, two
 * gloved fingertips and scissors. The pictures come from the reel; this only draws them.
 */

const { PI, sin, cos, abs, min, max, floor, hypot, exp } = Math
const col = (hex: string) => new T.Color(hex)
export const RED = '#e2383f', BLUE = '#2f6fe0'

/** Rings and sides of the drawn thread */
const FINE = 3, SIDES = 9

/** A thread, or a piece of one, as a tube that is bent anew for every picture */
class Cord {
  readonly mesh: T.Mesh
  private geo = new T.BufferGeometry()
  private pos: Float32Array
  private nor: Float32Array
  private readonly rows: number

  constructor(nodes: number, middle: number, stuff: T.Material) {
    this.rows = (nodes - 1) * FINE + 1
    const count = this.rows * SIDES
    this.pos = new Float32Array(count * 3)
    this.nor = new Float32Array(count * 3)
    const color = new Float32Array(count * 3), uv = new Float32Array(count * 2), index: number[] = []
    const red = col(RED), blue = col(BLUE)
    for (let i = 0; i < this.rows; i++) {
      const c = i / FINE < middle ? red : blue
      for (let j = 0; j < SIDES; j++) {
        const k = i * SIDES + j
        color.set([c.r, c.g, c.b], k * 3)
        uv.set([i / FINE, j / SIDES], k * 2)
        if (i < this.rows - 1) {
          const n = i * SIDES + (j + 1) % SIDES
          index.push(k, n, k + SIDES, n, n + SIDES, k + SIDES)
        }
      }
    }
    this.geo.setAttribute('position', new T.BufferAttribute(this.pos, 3).setUsage(T.DynamicDrawUsage))
    this.geo.setAttribute('normal', new T.BufferAttribute(this.nor, 3).setUsage(T.DynamicDrawUsage))
    this.geo.setAttribute('color', new T.BufferAttribute(color, 3))
    this.geo.setAttribute('uv', new T.BufferAttribute(uv, 2))
    this.geo.setIndex(index)
    this.mesh = new T.Mesh(this.geo, stuff)
    this.mesh.castShadow = this.mesh.receiveShadow = true
    this.mesh.frustumCulled = false
  }

  /** `from` and `to` are nodes; the rest is folded away */
  bend(x: ArrayLike<number>, from: number, to: number) {
    const { pos, nor, rows } = this, a = from * FINE, b = min(rows - 1, to * FINE)
    const at = (i: number, c: number) => {
      // Smooth through the nodes, but never past a cut
      const k = clamp(i / FINE, from, to), n = min(floor(k), to - 1), t = k - n
      const p0 = x[max(from, n - 1) * 3 + c], p1 = x[n * 3 + c], p2 = x[(n + 1) * 3 + c], p3 = x[min(to, n + 2) * 3 + c]
      return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t)
    }
    let ax = 0, ay = 1, az = 0
    for (let i = 0; i < rows; i++) {
      const k = clamp(i, a, b)
      const px = at(k, 0), py = at(k, 1), pz = at(k, 2)
      const u = max(a, k - 1), v = min(b, k + 1)
      let dx = at(v, 0) - at(u, 0), dy = at(v, 1) - at(u, 1), dz = at(v, 2) - at(u, 2)
      const l = hypot(dx, dy, dz) || 1
      dx /= l; dy /= l; dz /= l
      const dot = ax * dx + ay * dy + az * dz
      ax -= dx * dot; ay -= dy * dot; az -= dz * dot
      let m = hypot(ax, ay, az)
      if (m < 1e-4) { ax = abs(dy) > 0.9 ? 1 : 0; ay = ax ? 0 : 1; az = 0; m = 1 }
      ax /= m; ay /= m; az /= m
      const bx = dy * az - dz * ay, by = dz * ax - dx * az, bz = dx * ay - dy * ax
      // The ends are closed, and what lies outside is a point
      const r = i < a || i > b ? 0 : i === a || i === b ? 0 : THICK
      for (let j = 0; j < SIDES; j++) {
        const q = (j / SIDES) * PI * 2, c = cos(q), s = sin(q), o = (i * SIDES + j) * 3
        const nx = ax * c + bx * s, ny = ay * c + by * s, nz = az * c + bz * s
        const end = i === a ? -1 : i === b ? 1 : 0
        nor[o] = end ? dx * end : nx; nor[o + 1] = end ? dy * end : ny; nor[o + 2] = end ? dz * end : nz
        pos[o] = px + nx * r; pos[o + 1] = py + ny * r; pos[o + 2] = pz + nz * r
      }
    }
    this.geo.attributes.position.needsUpdate = this.geo.attributes.normal.needsUpdate = true
  }
}

/** Fine strands laid round each other, as on braided silk */
function braid(): T.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  const img = g.createImageData(64, 64)
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const a = ((x + y * 0.5) / 16) % 1, b = ((x - y * 0.5 + 64) / 16) % 1
    const up = (floor((x + y * 0.5) / 16) + floor((x - y * 0.5 + 64) / 16)) % 2
    const h = up ? sin(a * PI) : sin(b * PI)
    img.data.set([90 + 165 * h, 90 + 165 * h, 90 + 165 * h, 255], (y * 64 + x) * 4)
  }
  g.putImageData(img, 0, 0)
  const t = new T.CanvasTexture(c)
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.repeat.set(0.9, 2)
  t.anisotropy = 4
  return t
}

/** The pad that students sew on: skin, fat and muscle, with a cut across it that the thread closes */
class Pad {
  readonly root = new T.Group()
  private readonly skin: T.Mesh
  private readonly rest: Float32Array
  private half = -1
  static readonly X = 47
  static readonly Z = 38
  private static readonly NX = 86
  private static readonly NZ = 96

  constructor() {
    const { NX, NZ, X, Z } = Pad
    const pos: number[] = [], color: number[] = [], index: number[] = []
    const skin = col('#e9b595'), warm = col('#d98f78'), raw = col('#b83a3c')
    // Two halves of the skin, each from the cut outwards and over the edge
    for (const s of [1, -1]) {
      const base = pos.length / 3
      for (let i = 0; i <= NX; i++) for (let j = 0; j <= NZ / 2; j++) {
        const x = mix(-X, X, i / NX), t = j / (NZ / 2)
        // Closely spaced near the cut
        const z = s * Z * t ** 1.7
        pos.push(x, 0, z)
        const n = fbm(x * 0.16 + 9, z * 0.16 + 4) - 0.5
        const c = skin.clone().lerp(warm, clamp(0.25 + n * 0.9 + 0.5 * exp(-abs(z) / 5) * Pad.cut(x)))
        if (j === 0) c.lerp(raw, Pad.cut(x) * 0.8)
        color.push(c.r, c.g, c.b)
        if (i < NX && j < NZ / 2) {
          const a = base + i * (NZ / 2 + 1) + j, b = a + NZ / 2 + 1
          if (s > 0) index.push(a, a + 1, b, b, a + 1, b + 1)
          else index.push(a, b, a + 1, b, b + 1, a + 1)
        }
      }
    }
    this.rest = new Float32Array(pos)
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3))
    g.setAttribute('color', new T.Float32BufferAttribute(color, 3))
    g.setIndex(index)
    this.skin = new T.Mesh(g, new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.58, clearcoat: 0.12, clearcoatRoughness: 0.5, side: T.DoubleSide }))
    this.skin.receiveShadow = true
    this.root.add(this.skin)
    // Under the skin: fat, then muscle, seen at the edge and down in the cut
    const layer = (y0: number, y1: number, hex: string, grow: number) => {
      const m = new Mould()
      m.color = col(hex)
      for (const s of [1, -1]) m.box([0, (y0 + y1) / 2, s * (Z / 2 + 2.6)], [X * 2 - 0.5 + grow, y0 - y1, Z - 5.2 + grow], 0.12)
      const mesh = new T.Mesh(m.geometry(), new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.6, clearcoat: 0.25 }))
      mesh.receiveShadow = true
      this.root.add(mesh)
    }
    layer(-1.5, -7, '#f0cb74', 0.2)
    layer(-7, -13, '#b5484a', 0.4)
    const deep = new T.Mesh(new T.BoxGeometry(X * 2 - 1, 1, 12), new T.MeshStandardMaterial({ color: '#7d2329', roughness: 0.5 }))
    deep.position.y = -8.5
    this.root.add(deep)
  }

  /** How open the cut is along its length */
  private static cut = (x: number) => max(0, 1 - (x / 27) ** 2)

  /** The stitch draws the edges together */
  pull(half: number) {
    if (abs(half - this.half) < 1e-3) return
    this.half = half
    const { rest } = this, p = this.skin.geometry.getAttribute('position') as T.BufferAttribute
    const shut = clamp((7.5 - half) / 2.3), { X, Z } = Pad
    for (let i = 0; i < p.count; i++) {
      const x = rest[i * 3], z = rest[i * 3 + 2], s = z === 0 ? (i < p.count / 2 ? 1 : -1) : Math.sign(z), d = abs(z)
      const near = exp(-((x / 15) ** 2))
      const gap = 3 * Pad.cut(x) * (1 - 0.96 * shut * near)
      const zz = s * (d + gap * exp(-d / 9))
      // Rounded lips, a small dent where the thread goes in, and rolled outer edges
      let y = -1.7 * exp(-d / 0.55) * Pad.cut(x) + 0.55 * shut * exp(-((d - 2.4) ** 2) / 7) * near
      const hx = x, hz = d + gap * exp(-d / 9) - half
      y -= 0.75 * exp(-(hx * hx + hz * hz) / 1.7)
      y += 0.22 * (fbm(x * 0.1, z * 0.1, 3) - 0.5)
      const edge = max(smooth(X - 3.2, X, abs(x)), smooth(Z - 3.2, Z, d))
      p.setXYZ(i, x, y - 2.4 * edge ** 2, zz)
    }
    p.needsUpdate = true
    this.skin.geometry.computeVertexNormals()
  }
}

/** Thumb and first finger of a glove, holding the thread between them. They point to −y. */
function fingers(): T.Mesh {
  const m = new Mould()
  m.color = col('#f3ead6')
  // The tips press flat against each other; behind them each finger bends away
  for (const [s, len, r] of [[1, 40, 3], [-1, 34, 3.5]] as const) {
    const line = through([[s * r * 0.8, -4.4, -0.6], [s * r * 0.86, 0, 0], [s * (r + 1.7), 9.5, 2.2], [s * (r + 3.6), 20, 7], [s * (r + 2.4), len, 17]])
    const tip = (t: number) => (t < 0.13 ? Math.sqrt(max(0.0009, 1 - (1 - t / 0.13) ** 2)) : 1)
    const joint = (t: number) => exp(-(((t - 0.44) / 0.075) ** 2))
    m.bar({
      line, up: [0, 0, 1], round: 1, along: 60,
      wide: (t) => r * 2 * tip(t) * (0.9 + 0.12 * joint(t) + 0.2 * t),
      thick: (t) => r * 2.1 * tip(t) * (0.92 + 0.08 * joint(t) + 0.16 * t),
      shade: (t) => 1 - 0.12 * exp(-(((t - 0.41) / 0.012) ** 2)) - 0.1 * exp(-(((t - 0.46) / 0.012) ** 2)) - 0.05 * exp(-(((t - 0.2) / 0.02) ** 2)),
    })
  }
  // Only the tips matter: towards the hand they fade away
  const g = m.geometry(), p = g.getAttribute('position'), c = g.getAttribute('color'), rgba = new Float32Array(p.count * 4)
  for (let i = 0; i < p.count; i++) rgba.set([c.getX(i), c.getY(i), c.getZ(i), 1 - smooth(9, 30, p.getY(i))], i * 4)
  g.setAttribute('color', new T.BufferAttribute(rgba, 4))
  const mesh = new T.Mesh(g, new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, clearcoat: 0.25, clearcoatRoughness: 0.5, transparent: true }))
  return mesh
}

/** A tool of the tray, held by the scene at its tip. The thread is drawn thick, and so are they. */
class Held {
  readonly root = new T.Group()
  private readonly made: ReturnType<typeof instrument>
  private readonly wide: number

  constructor(id: 'needle' | 'mayoStraight', tip: number, scale: number, stage: Stage, wide: number) {
    this.made = instrument(id, stage.steel, stage.cloth)
    this.wide = wide
    this.made.position.set(-tip, -0.26, 0)
    this.root.add(this.made)
    this.root.scale.setScalar(scale)
  }

  set(t: Tool) {
    this.root.visible = t.shown > 0.01
    if (!this.root.visible) return
    const x = new T.Vector3(...t.back).negate(), side = new T.Vector3(0, 1, 0).cross(x).normalize().negate(), up = new T.Vector3().crossVectors(side, x).normalize()
    this.root.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x, up, side))
    // Coming in from outside the picture
    const out = (1 - t.shown) * 26
    this.root.position.set(...t.tip).addScaledVector(x, -out)
    this.made.open?.(t.jaw * this.wide)
  }
}

const blend = (a: V3, b: V3, k: number): V3 => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)]
const blendTool = (a: Tool, b: Tool, k: number): Tool => ({ tip: blend(a.tip, b.tip, k), back: blend(a.back, b.back, k), jaw: mix(a.jaw, b.jaw, k), shown: mix(a.shown, b.shown, k) })

export type Look = 'wide' | 'near' | 'top'

export class KnotShow implements Show {
  readonly root = new T.Group()
  readonly near = 20
  readonly far = 900
  readonly light = { from: [-60, 150, 60] as [number, number, number], reach: 75, key: 2.2, around: 0.6 }
  readonly pitch: [number, number] = [-0.05, 1.5]
  moved: ((away: boolean) => void) | undefined
  tick: ((dt: number) => boolean) | undefined
  /** How the camera looks when nobody turns it */
  look: Look = 'wide'

  private cords: Cord[] = []
  private pad = new Pad()
  private hand = fingers()
  private holder: Held
  private snips: Held
  private stuff = new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.5, sheen: 0.5, sheenRoughness: 0.4, bumpMap: braid(), bumpScale: 1.6 })
  private x = new Float32Array(0)
  private shape = ''

  constructor(stage: Stage) {
    this.holder = new Held('needle', 2.3, 5.2, stage, 0.55)
    this.snips = new Held('mayoStraight', 5, 4.6, stage, 1)
    this.root.add(this.pad.root, this.hand, this.holder.root, this.snips.root)
    const floor = new T.Mesh(new T.CircleGeometry(220, 48).rotateX(-PI / 2), new T.ShadowMaterial({ opacity: 0.2 }))
    floor.position.y = -13.2
    floor.receiveShadow = true
    this.root.add(floor)
    // Nothing but the pad until the first picture is there
    this.holder.root.visible = this.snips.root.visible = this.hand.visible = false
  }

  home(aspect: number): View {
    const wide = max(1, 1.12 / aspect)
    if (this.look === 'near') return { yaw: 0.42, pitch: 0.86, dist: 72 * wide, at: new T.Vector3(0, 3, 0) }
    if (this.look === 'top') return { yaw: 0, pitch: 1.36, dist: 74 * wide, at: new T.Vector3(0, 3, 0) }
    return { yaw: 0.34, pitch: 0.62, dist: 178 * wide, at: new T.Vector3(1, 13, 2) }
  }

  /** Draw the film at a moment between two of its pictures */
  at(reel: Reel, t: number) {
    const i = clamp(floor(t), 0, reel.frames.length - 1), a = reel.frames[i], b = reel.frames[min(i + 1, reel.frames.length - 1)] ?? a
    if (!a) return
    const k = clamp(t - i), n = a.thread.length
    if (this.x.length !== n) this.x = new Float32Array(n)
    for (let c = 0; c < n; c++) this.x[c] = a.thread[c] + (b.thread[c] - a.thread[c]) * k
    const nodes = n / 3, shape = `${nodes}:${reel.middle}`
    if (this.shape !== shape) {
      this.shape = shape
      for (const c of this.cords) { this.root.remove(c.mesh); c.mesh.geometry.dispose() }
      this.cords = [0, 1, 2].map(() => new Cord(nodes, reel.middle, this.stuff))
      this.root.add(...this.cords.map((c) => c.mesh))
    }
    const whole = !a.cut, end = min(a.to, b.to)
    if (whole) this.cords[0].bend(this.x, 0, end)
    else {
      this.cords[0].bend(this.x, reel.cuts[0] + 1, reel.cuts[1])
      this.cords[1].bend(this.x, 0, reel.cuts[0])
      this.cords[2].bend(this.x, reel.cuts[1] + 1, end)
    }
    const gone = mix(a.fingers, b.fingers, k)
    this.cords[1].mesh.visible = this.cords[2].mesh.visible = !whole && gone > 0.02
    this.tools(a, b, k, gone)
    this.pad.pull(mix(a.half, b.half, k))
  }

  private tools(a: Frame, b: Frame, k: number, shown: number) {
    this.holder.set(blendTool(a.holder, b.holder, k))
    this.snips.set(blendTool(a.scissors, b.scissors, k))
    const { hand } = this
    hand.visible = shown > 0.02
    const at = blend(a.hand, b.hand, k)
    hand.position.set(...at)
    ;(hand.material as T.MeshPhysicalMaterial).opacity = shown
    // The hand reaches in from the left, and more from above when it is far away
    hand.rotation.set(-0.35 - clamp(-at[2] / 60) * 0.5, 0.2, 0.62 + clamp(at[0] / 40, -0.3, 0.4))
  }
}
