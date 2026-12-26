import * as T from 'three'
import { clamp, fbm, merge, smooth, tube } from '../tank3d/kit'
import { AC, ANKLE, AS, B, BONES, ELBOW, HIP, KNEE, PARENT, SHOULDER, WRIST, along, bend, blend, isLeg, legY, packed, past, type Bone, type Fit, type PartData, type Stance } from './rig'
import { distance, egg, loft, mirrored, rod, sheet, type Shape, type Sheet, type V3 } from './sdf'

/**
 * Making the patient: flesh sculpted with distances, then cut into triangles. After bending, every
 * point is put back on the melted-together surface of the bent body, so a hip or a knee folds like
 * flesh and never caves in. This is the slow part, so it runs in a worker.
 */

const { max, min, abs, hypot, exp, sin, PI } = Math

// ── Flesh ────────────────────────────────────────────────────────────────────

/** Shapes of the left side, and the same on the right */
export const both = (list: Shape[], right: number) => [...list, ...list.map((s) => mirrored(s, right))]
/** Shapes of a leg hanging straight down, put where the legs are modelled */
export const spread = (list: Shape[]) => list.map((s): Shape => {
  const dx = s.mid[0] - HIP[0], dy = s.mid[1] - HIP[1]
  return {
    ...s, mid: [HIP[0] + dx * AC - dy * AS, HIP[1] + dx * AS + dy * AC, s.mid[2]],
    d: (x, y, z) => s.d(HIP[0] + (x - HIP[0]) * AC + (y - HIP[1]) * AS, HIP[1] - (x - HIP[0]) * AS + (y - HIP[1]) * AC, z),
  }
})

function sculpt() {
  const leg = (list: Shape[], right: number) => both(spread(list), right)

  const F: V3 = [0, 0, 1]

  const torso: Shape[] = [
    loft(B.pelvis, [0, 82, -0.6], [0, 104, 0], F, [
      [0, 14.2, 8.2, 8.6], [0.32, 16.7, 9.4, 9.6], [0.66, 15.7, 9.4, 8.8], [1, 12.9, 8.9, 8.2],
    ], { cap: [5, 8], square: 2.25 }),
    ...both([egg(B.pelvis, [7.4, 85, -6.3], [8, 8.4, 6.4], { soft: 4 })], B.pelvis),
    loft(B.chest, [0, 101, 0], [0, 143, -2.4], F, [
      [0, 12.7, 8.9, 8.2], [0.24, 13.5, 9.8, 9], [0.5, 15.5, 10.9, 10], [0.72, 16.4, 10, 10.4], [0.9, 12.6, 6.8, 8.2], [1, 7, 5, 6],
    ], { cap: [9, 3], square: 2.3, soft: 7 }),
    ...both([
      egg(B.chest, [7.3, 126.5, 6.6], [7.8, 6.2, 4], { soft: 5 }),
      egg(B.chest, [8.4, 126, -8.2], [5.6, 8.4, 2.6], { soft: 4 }),
      rod(B.chest, [3.4, 146.5, -3.8], [15.5, 138.6, -2.6], 3.6, 3.2, { soft: 5 }),
    ], B.chest),
  ]
  const neck: Shape[] = [
    loft(B.neck, [0, 140, -3.4], [0, 153.5, -1.6], F, [[0, 6.4, 5.4, 5.6], [0.5, 5.5, 5, 5.2], [1, 5.5, 5, 5.6]], { cap: [3, 3], soft: 4.5 }),
  ]

  const arm = both([
    egg(B.armL, along(SHOULDER, 1.6, 1.2), [5.9, 6.3, 6], { soft: 6 }),
    loft(B.armL, SHOULDER, ELBOW, F, [[0, 5, 5.2, 5.1], [0.25, 4.8, 5.1, 5], [0.55, 4.1, 4.9, 4.5], [0.85, 3.7, 3.7, 3.7], [1, 3.8, 3.4, 3.4]], { cap: [4, 3.4], soft: 5 }),
  ], B.armR)
  const fore = both([
    loft(B.foreL, ELBOW, WRIST, F, [[0, 3.9, 3.5, 3.4], [0.2, 4.4, 3.7, 3.6], [0.5, 3.7, 3.1, 3], [0.82, 2.8, 2.1, 2.1], [1, 2.8, 1.9, 1.9]], { cap: [3.4, 1.8], soft: 3 }),
    egg(B.foreL, along(ELBOW, 0, 0, -2.8), [1.9, 1.9, 1.9], { soft: 2.2 }),
    egg(B.foreL, along(ELBOW, -0.6, -3.2, -0.6), [1.6, 1.6, 1.5], { soft: 2 }),
  ], B.foreR)
  const finger = (at: number, side: number, len: number, r: number): Shape[] => {
    const a = along(WRIST, at, side, 0.4), b = along(a, len * 0.52, side * 0.09, 0.5), c = along(b, len * 0.48, side * 0.03, 1.5)
    return [rod(B.handL, a, b, r, r * 0.95, { soft: 0.9 }), rod(B.handL, b, c, r * 0.95, r * 0.8, { soft: 0.4 })]
  }
  const hand = both([
    loft(B.handL, WRIST, along(WRIST, 8.8), F, [[0, 2.7, 1.8, 1.8], [0.35, 3.6, 1.7, 1.4], [0.75, 4.1, 1.5, 1.3], [1, 4, 1.1, 1.1]], { cap: [1.6, 0.9], soft: 2.4 }),
    rod(B.handL, along(WRIST, 1.8, 2.1, 0.9), along(WRIST, 5.6, 4.8, 1.8), 1.55, 1.2, { soft: 1.8 }),
    rod(B.handL, along(WRIST, 5.6, 4.8, 1.8), along(WRIST, 9.3, 5.7, 2.8), 1.15, 0.9, { soft: 0.6 }),
    ...finger(8.6, 3, 7.2, 0.92), ...finger(9, 1, 8, 0.95), ...finger(8.7, -1.1, 7.4, 0.9), ...finger(7.8, -3, 5.8, 0.8),
  ], B.handR)

  const thigh = leg([
    loft(B.thighL, HIP, KNEE, F, [[0, 8.3, 8.4, 8.3], [0.15, 8.4, 8.8, 8.4], [0.4, 7.7, 8.4, 7.3], [0.7, 6.2, 6.7, 5.8], [0.9, 5.4, 5.7, 5.2], [1, 5.4, 5.4, 5]], { cap: [6, 5], soft: 5 }),
    egg(B.thighL, [9.6, 48, 4], [3, 3.6, 2.2], { soft: 2.6 }),
  ], B.thighR)
  const calf = leg([
    loft(B.calfL, KNEE, ANKLE, F, [[0, 5.2, 5.1, 5], [0.12, 5.1, 4.9, 5.4], [0.3, 5.4, 4.7, 6.8], [0.55, 4.5, 4.1, 5.3], [0.8, 3.3, 3.4, 3.6], [0.94, 3, 3.3, 3.4], [1, 3.1, 3.5, 3.6]], { cap: [4.6, 3], soft: 4 }),
    egg(B.calfL, [14.1, 43.6, -1.4], [1.5, 2, 1.6], { soft: 2.4 }),
    egg(B.calfL, [6.6, 9.4, -0.8], [1.3, 1.6, 1.5], { soft: 1.4 }),
    egg(B.calfL, [12.7, 8.4, -2], [1.3, 1.7, 1.5], { soft: 1.4 }),
  ], B.calfR)
  const toe = (x: number, z: number, r: number): Shape => rod(B.footL, [x, 1.9 + r * 0.2, z - 6], [x + 0.2, 1.1 + r * 0.45, z - r], r, r * 0.95, { soft: 0.7 })
  const foot = leg([
    loft(B.footL, [9.6, 3.6, -4.6], [10.2, 2.5, 11.6], [0, 1, 0], [[0, 3, 3.4, 3.2], [0.25, 3.1, 5.4, 3], [0.5, 3.6, 4.4, 2.5], [0.8, 4.5, 2.7, 2.3], [1, 4.5, 1.9, 2]], { cap: [3.4, 2.6], soft: 2 }),
    egg(B.footL, [9.6, 3.6, -5], [3.1, 3.6, 3.2], { soft: 1.6 }),
    rod(B.footL, ANKLE, [9.8, 5, 4.6], 3.4, 2.5, { soft: 3 }),
    toe(7.2, 18.6, 1.35), toe(9.5, 18.3, 0.95), toe(11.1, 17.4, 0.88), toe(12.5, 16.3, 0.84), toe(13.7, 15, 0.8),
  ], B.footR)

  const face: Shape[] = [
    egg(B.head, [0, 161.8, -1.2], [7.5, 8.5, 9.5], { soft: 3 }),
    loft(B.head, [0, 164, 2.4], [0, 152.2, 3.6], F, [[0, 6.5, 5.6, 5], [0.35, 6.6, 5.6, 5], [0.7, 5.5, 5.4, 4], [1, 3.2, 4.4, 3]], { cap: [2, 1.8], soft: 3 }),
    ...both([rod(B.head, [5.7, 156, 0.4], [1.7, 151.4, 7], 1.9, 1.5, { soft: 2.6 })], B.head),
    egg(B.head, [0, 151.3, 7.7], [2, 1.4, 1.4], { soft: 1.8 }),
    ...both([
      egg(B.head, [3, 164.1, 7.2], [2.8, 0.8, 1.1], { soft: 1.8 }),
      egg(B.head, [4.7, 158.6, 5.8], [1.8, 1.7, 1.6], { soft: 2.2 }),
      egg(B.head, [3.15, 161.9, 9.3], [2.1, 1.25, 1.5], { soft: 1.6, carve: true }),
      egg(B.head, [3.15, 161.7, 6.55], [1.75, 1.3, 1.55], { soft: 0.5 }),
    ], B.head),
    rod(B.head, [0, 163, 7.4], [0, 158.4, 9.5], 0.75, 1.05, { soft: 1.2 }),
    egg(B.head, [0, 158.1, 9.8], [1.2, 1.05, 1.15], { soft: 0.8 }),
    ...both([egg(B.head, [1.3, 157.8, 8.7], [0.85, 0.8, 1], { soft: 0.7 })], B.head),
    ...both([egg(B.head, [0.65, 157, 9.4], [0.36, 0.4, 0.55], { soft: 0.3, carve: true })], B.head),
    egg(B.head, [0, 155.3, 8], [2.3, 0.62, 1.15], { soft: 0.7 }),
    egg(B.head, [0, 154.2, 7.8], [2, 0.72, 1.2], { soft: 0.6 }),
    egg(B.head, [0, 154.8, 9.35], [2.2, 0.14, 0.7], { soft: 0.25, carve: true }),
    ...both([
      egg(B.head, [7.9, 159.6, -1.2], [1, 3.1, 1.9], { soft: 0.9, turn: -0.12 }),
      egg(B.head, [8.9, 159.8, -0.7], [0.8, 1.9, 1], { soft: 0.6, carve: true, turn: -0.12 }),
    ], B.head),
  ]
  return [...torso, ...neck, ...face, ...arm, ...fore, ...hand, ...thigh, ...calf, ...foot]
}

/** Bones a point on this one can be touched by when the joints bend */
const TOUCH = BONES.map((_, i) => new Set([i, ...BONES.flatMap((__, j) => (PARENT[j] === i || PARENT[i] === j ? [j] : []))]))

// ── The model ────────────────────────────────────────────────────────────────

/** One mesh of the figure, standing, with all it takes to work out how it bends */
interface Part extends PartData {
  restN: Float32Array
  /** Each point's distance to its shapes while standing: the same after bending */
  level: Float32Array
  /** Which list of shapes each point answers to */
  group: Uint16Array
  /** The points more than one bone carries */
  soft: Uint32Array
  /** Each point's neighbours: near[nearAt[i]] up to near[nearAt[i + 1]] */
  near: Uint32Array
  nearAt: Uint32Array
  /** On the rim of the sheet: it must keep its line */
  rim: Uint8Array
}

const pause = () => new Promise((done) => setTimeout(done, 0))
const SKIN = new T.Color('#c3987d'), PALM = new T.Color('#d8af9b'), LIP = new T.Color('#b2766a'), BLUSH = new T.Color('#c38472'), HAIR = new T.Color('#2b2019')
const FOLD = new T.Color(), CAP = new T.Color('#7fc4d8'), SHORTS = new T.Color('#4f9fae')

export class Maker {
  parts: Part[] = []
  private shapes = sculpt()
  private groups: Shape[][] = []
  private groupOf = new Map<string, number>()

  /** Model everything, letting the page breathe in between */
  async make() {
    const { shapes } = this
    const only = (...names: Bone[]) => shapes.filter((s) => names.includes(BONES[s.bone]))
    const sheets: Sheet[] = []
    // Trunk and limbs coarsely, without what the shorts cover; head, hands and feet finely, a little over the seam
    sheets.push(sheet(shapes, [-66, 6, -18], [66, 153, 18], 1.05, {
      keep: (x, y) => y < 150 && past(x, y) < 0 && (y > 99.4 || abs(x) > 30 && y > 78 || (y < 78 && legY(x, y) < 74 && legY(x, y) > 11)),
    }))
    await pause()
    sheets.push(sheet(only('head', 'neck', 'chest'), [-11, 148, -13], [11, 173, 13], 0.42, { keep: (_x, y) => y > 149.2 }))
    await pause()
    for (const side of [1, -1]) {
      const names: [Bone, Bone, Bone, Bone] = side > 0 ? ['handL', 'foreL', 'footL', 'calfL'] : ['handR', 'foreR', 'footR', 'calfR']
      const x0 = WRIST[0] - 6, x1 = WRIST[0] + 19
      sheets.push(sheet(only(names[0], names[1]), [side > 0 ? x0 : -x1, WRIST[1] - 19, -5], [side > 0 ? x1 : -x0, WRIST[1] + 6, 7], 0.44, { keep: (x, y) => past(x, y) > -1 }))
      sheets.push(sheet(only(names[2], names[3]), [side > 0 ? 20 : -40, -2, -10], [side > 0 ? 40 : -20, 19, 21], 0.55, { keep: (x, y) => legY(x, y) < 12 }))
      await pause()
    }
    this.parts.push(this.part('skin', join(sheets), (p, n) => this.skin(p, n)))
    await pause()
    const hairline = (y: number, z: number) => 163.2 + smooth(-3, 8, z) * 3.4 - y
    this.parts.push(this.part('cap', drop(sheet(only('head'), [-13, 158, -15], [13, 176, 13], 0.7, {
      level: 1, cut: (_x, y, z) => hairline(y, z),
    }), (p) => distance(shapes, ...p) > -0.2), (p) => CAP.clone().multiplyScalar(0.9 + 0.2 * fbm(p[0] * 0.5, p[1] * 0.35, p[2] * 0.5, 2))))
    await pause()
    this.parts.push(this.part('shorts', drop(sheet(only('pelvis', 'chest', 'thighL', 'thighR'), [-27, 66, -17], [27, 104, 15], 1, {
      level: 0.55, cut: (x, y) => max(y - 101, 72 - legY(x, y)),
    }), (p) => distance(shapes, ...p) > -0.2), (p) => SHORTS.clone().multiplyScalar(p[1] > 98.6 || legY(p[0], p[1]) < 73.6 ? 0.82 : 1)))
    this.parts.push(this.part('hair', this.hairs(), () => HAIR))
    await pause()
    // A belly at term, for the caesarean: only what stands out from the body as it is
    const flesh = only('pelvis', 'chest'), full = [...flesh, egg(B.pelvis, [0, 103.6, 5.4], [13.2, 15.4, 15.6], { soft: 7 })]
    const out = (p: V3) => distance(flesh, ...p)
    const bump = drop(sheet(full, [-24, 80, -8], [24, 128, 28], 1.05), (p) => out(p) > 0.03)
    // Its rim dips under the skin, so that no edge shows
    for (let i = 0; i < bump.pos.length; i += 3) {
      const p: V3 = [bump.pos[i], bump.pos[i + 1], bump.pos[i + 2]], in_ = 0.22 * (1 - smooth(0.1, 1.6, out(p)))
      for (let j = 0; j < 3; j++) bump.pos[i + j] -= bump.normal[i + j] * in_
    }
    this.parts.push(this.part('bump', bump, (p, n) => {
      // The navel, and the line that darkens above and below it
      const c = this.skin([p[0], p[1], p[2]], n), rim = smooth(0.4, 3, out([p[0], p[1], p[2]]))
      return c.lerp(BLUSH, rim * (0.6 * exp(-((p[0] / 0.8) ** 2) - ((p[1] - 103.4) / 0.9) ** 2) + 0.16 * exp(-((p[0] / 0.5) ** 2))))
    }))
  }

  /** Brows and closed lashes: fine threads laid on the face */
  private hairs(): Sheet {
    const face = this.shapes.filter((s) => s.bone === B.head)
    const onFace = (x: number, y: number, up: number): V3 => {
      let z = 14
      for (let i = 0; i < 40; i++) z -= distance(face, x, y, z) * 0.7
      return [x, y, z + up]
    }
    const thread = (side: number, line: (t: number) => [number, number], r: (t: number) => number, up: number) =>
      tube((t) => { const [x, y] = line(clamp(t)); return onFace(side * x, y, up) }, r, 18, 8)
    const all = merge([1, -1].flatMap((s) => [
      thread(s, (t) => [1.75 + 2.85 * t, 160.95 - 0.42 * sin(PI * t) + 0.12 * t], (t) => 0.05 + 0.09 * sin(PI * min(1, t * 1.05)), 0.02),
      thread(s, (t) => [1.35 + 3.9 * t, 164.15 + 0.75 * sin(PI * (0.12 + 0.72 * t)) - 0.25 * t], (t) => 0.33 * (1 - 0.72 * t), -0.16),
    ]))
    return { pos: all.getAttribute('position').array as Float32Array, normal: all.getAttribute('normal').array as Float32Array, index: Uint32Array.from(all.index!.array) }
  }

  private skin([x, y, z]: V3, n: V3): T.Color {
    const c = SKIN.clone().multiplyScalar(0.93 + 0.15 * fbm(x * 0.13 + 9, y * 0.13, z * 0.13, 3)), a = abs(x)
    if (y > 149) {
      const lip = min(hypot(x / 2.35, (y - 155.25) / 0.72), hypot(x / 2.05, (y - 154.2) / 0.82))
      if (z > 7) c.lerp(LIP, smooth(1.15, 0.8, lip))
      c.lerp(BLUSH, 0.45 * exp(-(((a - 4.6) / 2) ** 2) - ((y - 158.4) / 1.8) ** 2) * smooth(2, 5, z))
      c.lerp(BLUSH, 0.5 * smooth(7.4, 8.4, a))
      return c
    }
    const reach = past(x, y)
    if (reach > 0) return c.lerp(PALM, 0.75 * smooth(-0.1, 0.7, n[2]) * smooth(0, 3, reach))
    const down = isLeg(x, y) ? legY(x, y) : 99
    if (down < 11) return c.lerp(PALM, 0.75 * smooth(0.1, 0.7, -n[1]))
    return c.lerp(BLUSH, 0.3 * exp(-(((down - 47) / 5) ** 2)) * smooth(2, 5, z))
  }

  private part(name: Part['name'], s: Sheet, paint: (p: V3, n: V3) => T.Color): Part {
    const n = s.pos.length / 3
    const bones = new Uint8Array(n * 4), weights = new Float32Array(n * 4), level = new Float32Array(n), group = new Uint16Array(n), tint = new Float32Array(n * 3)
    const nearest = new Float32Array(BONES.length)
    for (let i = 0; i < n; i++) {
      const p: V3 = [s.pos[i * 3], s.pos[i * 3 + 1], s.pos[i * 3 + 2]]
      nearest.fill(1e9)
      let least = 1e9
      for (const sh of this.shapes) {
        // Too far off to carry this point, whatever its shape
        if (sh.carve || hypot(p[0] - sh.mid[0], p[1] - sh.mid[1], p[2] - sh.mid[2]) - sh.far > least + 7) continue
        const d = sh.d(p[0], p[1], p[2])
        if (d < nearest[sh.bone]) nearest[sh.bone] = d
        if (d < least) least = d
      }
      // Closest bones take the point with them; between two of them it follows both
      const list = [...nearest].map((d, b) => ({ b, w: max(0, 1 - (d - least) / 5.5) ** 3 })).sort((a, b) => b.w - a.w).slice(0, 4)
      const sum = list.reduce((k, x) => k + x.w, 0)
      list.forEach((x, k) => { bones[i * 4 + k] = x.b; weights[i * 4 + k] = x.w / sum })
      const main = list.filter((x) => x.w / sum > 0.12).map((x) => x.b)
      group[i] = this.shapesFor(main)
      level[i] = distance(this.groups[group[i]], ...p)
      const n: V3 = [s.normal[i * 3], s.normal[i * 3 + 1], s.normal[i * 3 + 2]], c = paint(p, n)
      // Folds and corners are darker: little light gets in
      if (name !== 'hair') for (const [far, k] of [[1.2, p[1] > 149 ? 0.16 : 0.3], [3.6, 0.34]]) {
        const open = distance(this.groups[group[i]], p[0] + n[0] * far, p[1] + n[1] * far, p[2] + n[2] * far) / far
        c.multiply(FOLD.setRGB(1 - k * 0.8 * (1 - clamp(open)), 1 - k * 1.15 * (1 - clamp(open)), 1 - k * 1.2 * (1 - clamp(open))))
      }
      tint.set([c.r, c.g, c.b], i * 3)
    }
    const ties = neighbours(n, s.index)
    // Hems stay straight
    if (name === 'shorts') for (let i = 0; i < n; i++) if (legY(s.pos[i * 3], s.pos[i * 3 + 1]) < 73 || s.pos[i * 3 + 1] > 100) ties.rim[i] = 1
    const soft = Uint32Array.from([...Array(n).keys()].filter((i) => weights[i * 4] <= 0.995))
    return { name, index: s.index, rest: s.pos, restN: s.normal, tint, bones, weights, level, group, soft, ...ties }
  }

  private shapesFor(main: number[]): number {
    const touch = new Set(main.flatMap((b) => [...TOUCH[b]]))
    const key = [...touch].sort((a, b) => a - b).join()
    let g = this.groupOf.get(key)
    if (g === undefined) {
      g = this.groups.push(this.shapes.filter((s) => touch.has(s.bone))) - 1
      this.groupOf.set(key, g)
    }
    return g
  }

  /** How far a place is from the standing body */
  far = (x: number, y: number, z: number) => distance(this.shapes, x, y, z)

  /** Work out one stance: bend, let the folds settle, and put every point back on the skin of the bent body */
  fit(stance: Stance): Fit[] {
    const work = this.fitting(stance)
    for (;;) { const step = work.next(); if (step.done) return step.value }
  }

  /** The same in small pieces, for when somebody is using the page */
  *fitting(stance: Stance): Generator<void, Fit[]> {
    const list = bend(stance), there = packed(list), back = packed(list.map((m) => m.clone().invert()))
    const m = new Float32Array(12), out: Fit[] = []
    for (const part of this.parts) {
      const { rest, soft, near, nearAt } = part
      const n = rest.length / 3, bent = new Float32Array(rest.length), P = new Float32Array(rest.length)
      for (let i = 0; i < n; i++) {
        blend(part, i, there, m)
        const x = rest[i * 3], y = rest[i * 3 + 1], z = rest[i * 3 + 2]
        bent[i * 3] = m[0] * x + m[1] * y + m[2] * z + m[3]
        bent[i * 3 + 1] = m[4] * x + m[5] * y + m[6] * z + m[7]
        bent[i * 3 + 2] = m[8] * x + m[9] * y + m[10] * z + m[11]
      }
      P.set(bent)
      const relax = (list: ArrayLike<number>, times: number) => {
        for (let r = 0; r < times; r++) for (let n = 0; n < list.length; n++) {
          const i = list[n]
          if (part.rim[i]) continue
          let x = 0, y = 0, z = 0
          const from = nearAt[i], to = nearAt[i + 1]
          for (let j = from; j < to; j++) { const q = near[j] * 3; x += P[q]; y += P[q + 1]; z += P[q + 2] }
          const k = 0.6 / (to - from || 1)
          P[i * 3] = P[i * 3] * 0.4 + x * k; P[i * 3 + 1] = P[i * 3 + 1] * 0.4 + y * k; P[i * 3 + 2] = P[i * 3 + 2] * 0.4 + z * k
        }
      }
      const off = new Float32Array(rest.length), normal = part.restN.slice()
      const e = 0.15, g: V3 = [0, 0, 0]
      const toSkin = (i: number, times: number) => {
        const shapes = this.groups[part.group[i]], want = part.level[i], q = i * 3
        for (let r = 0; ; r++) {
          const x = P[q], y = P[q + 1], z = P[q + 2], d = distance(shapes, x, y, z, back) - want
          g[0] = (distance(shapes, x + e, y, z, back) - want - d) / e
          g[1] = (distance(shapes, x, y + e, z, back) - want - d) / e
          g[2] = (distance(shapes, x, y, z + e, back) - want - d) / e
          if (r === times || abs(d) < 0.02) return
          const k = max(-2.5, min(2.5, d)) / (g[0] * g[0] + g[1] * g[1] + g[2] * g[2] || 1)
          P[q] -= g[0] * k; P[q + 1] -= g[1] * k; P[q + 2] -= g[2] * k
        }
      }
      // Cloth hangs smoother than skin
      const loose = part.name === 'shorts' ? 4 : 1
      relax(soft, 3 * loose)
      for (let i = 0; i < soft.length; i++) { toSkin(soft[i], 3); if (i % 1500 === 1499) yield }
      relax(soft, 2 * loose)
      for (let i = 0; i < soft.length; i++) { toSkin(soft[i], 1); if (i % 3000 === 2999) yield }
      // Where a fold crumples, the skin is drawn smooth between the good skin around it
      const { index } = part, bad = new Uint8Array(n)
      let tiles = slopes(P, index)
      for (const i of soft) {
        toSkin(i, 0)
        if (g[0] * tiles[i * 3] + g[1] * tiles[i * 3 + 1] + g[2] * tiles[i * 3 + 2] < 0.5 * hypot(...g)) for (let j = nearAt[i]; j < nearAt[i + 1]; j++) bad[near[j]] = 1
      }
      const wide = bad.slice()
      for (const i of soft) if (bad[i]) for (let j = nearAt[i]; j < nearAt[i + 1]; j++) wide[near[j]] = 1
      bad.set(wide)
      const crumpled = soft.filter((i) => bad[i])
      if (crumpled.length) {
        relax(crumpled, 22 * loose)
        tiles = slopes(P, index)
      }
      for (const i of soft) {
        const q = i * 3
        toSkin(i, 0)
        const l = bad[i] ? 1e9 : hypot(...g) || 1
        const nx = g[0] / l + tiles[q], ny = g[1] / l + tiles[q + 1], nz = g[2] / l + tiles[q + 2]
        const dx = P[q] - bent[q], dy = P[q + 1] - bent[q + 1], dz = P[q + 2] - bent[q + 2]
        // Kept as seen from the bone, so it turns with it
        const b = part.bones[i * 4] * 12, k = hypot(nx, ny, nz) || 1
        for (let c = 0; c < 3; c++) {
          off[q + c] = there[b + c] * dx + there[b + 4 + c] * dy + there[b + 8 + c] * dz
          normal[q + c] = (there[b + c] * nx + there[b + 4 + c] * ny + there[b + 8 + c] * nz) / k
        }
      }
      out.push({ off, normal })
      yield
    }
    return out
  }

}

/** The points each point shares a tile with */
function neighbours(n: number, index: Uint32Array) {
  const nearAt = new Uint32Array(n + 1)
  for (const v of index) nearAt[v + 1] += 2
  for (let i = 0; i < n; i++) nearAt[i + 1] += nearAt[i]
  const near = new Uint32Array(nearAt[n]), at = nearAt.slice()
  for (let t = 0; t < index.length; t += 3) for (let c = 0; c < 3; c++) {
    const v = index[t + c]
    near[at[v]++] = index[t + ((c + 1) % 3)]
    near[at[v]++] = index[t + ((c + 2) % 3)]
  }
  // Inside the sheet every neighbour is met twice, on its rim once
  const rim = new Uint8Array(n)
  for (let i = 0; i < n; i++) {
    let odd = 0
    for (let j = nearAt[i]; j < nearAt[i + 1]; j++) odd ^= near[j] + 1
    rim[i] = odd ? 1 : 0
  }
  return { near, nearAt, rim }
}

/** Normals from the tiles themselves */
function slopes(P: Float32Array, index: Uint32Array): Float32Array {
  const out = new Float32Array(P.length)
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t] * 3, b = index[t + 1] * 3, c = index[t + 2] * 3
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx
    for (const q of [a, b, c]) { out[q] += x; out[q + 1] += y; out[q + 2] += z }
  }
  for (let i = 0; i < out.length; i += 3) {
    const l = hypot(out[i], out[i + 1], out[i + 2]) || 1
    out[i] /= l; out[i + 1] /= l; out[i + 2] /= l
  }
  return out
}

function join(list: Sheet[]): Sheet {
  const n = list.reduce((k, s) => k + s.pos.length, 0), t = list.reduce((k, s) => k + s.index.length, 0)
  const out: Sheet = { pos: new Float32Array(n), normal: new Float32Array(n), index: new Uint32Array(t) }
  let p = 0, q = 0
  for (const s of list) {
    out.pos.set(s.pos, p)
    out.normal.set(s.normal, p)
    s.index.forEach((v, i) => { out.index[q + i] = v + p / 3 })
    p += s.pos.length
    q += s.index.length
  }
  return out
}

/** Without the tiles hidden inside the body */
function drop(s: Sheet, seen: (p: V3) => boolean): Sheet {
  const n = s.pos.length / 3, use = new Int32Array(n).fill(-1), keep = new Uint8Array(n)
  for (let i = 0; i < n; i++) keep[i] = seen([s.pos[i * 3], s.pos[i * 3 + 1], s.pos[i * 3 + 2]]) ? 1 : 0
  const pos: number[] = [], normal: number[] = [], index: number[] = []
  const take = (i: number) => {
    if (use[i] < 0) {
      use[i] = pos.length / 3
      pos.push(...s.pos.subarray(i * 3, i * 3 + 3))
      normal.push(...s.normal.subarray(i * 3, i * 3 + 3))
    }
    return use[i]
  }
  for (let i = 0; i < s.index.length; i += 3) {
    const [a, b, c] = s.index.subarray(i, i + 3)
    if (keep[a] || keep[b] || keep[c]) index.push(take(a), take(b), take(c))
  }
  return { pos: Float32Array.from(pos), normal: Float32Array.from(normal), index: Uint32Array.from(index) }
}
