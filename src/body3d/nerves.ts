import * as T from 'three'
import { ELBOW, SHOULDER, WRIST, along, legApart, otherSide, BONES, type Bone } from './rig'
import type { NerveId } from '../data/positions'
import type { V3 } from './sdf'

/**
 * Where the nerves that positioning can hurt run, roughly: enough to see what lies between a
 * nerve and the table's edge. Each is a line through places carried by the bones, so it bends
 * with the body.
 */

type Stop = [Bone, V3]
const arm = (d: number, s: number, z: number): Stop => ['armL', along(SHOULDER, d, s, z)]
const fore = (d: number, s: number, z: number): Stop => ['foreL', along(ELBOW, d, s, z)]
const palm = (d: number, s: number, z: number): Stop => ['handL', along(WRIST, d, s, z)]
const leg = (bone: Bone, x: number, y: number, z: number): Stop => [bone, legApart([x, y, z])]
const root = (y: number, z: number): Stop[] => [['neck', [1.3, y, z]], ['neck', [3.4, y - 1.6, z + 1.5]]]
const TRUNK: Stop[] = [['chest', [8.2, 138.2, -0.6]], ['chest', [13, 135.6, -0.4]], arm(3.6, -2.2, 0.4)]

/** Lines of the left side; the right is their mirror */
const LINES: { id: NerveId; r: [number, number]; at: Stop[] }[] = [
  ...[146.8, 145, 143.2].map((y, i): { id: NerveId; r: [number, number]; at: Stop[] } => ({ id: 'plexus', r: [0.26, 0.42], at: [...root(y, -3 - i * 0.4), ...TRUNK] })),
  { id: 'plexus', r: [0.26, 0.42], at: [['chest', [1.4, 140.8, -4.6]], ['chest', [4.6, 139.6, -2.2]], ...TRUNK] },
  { id: 'ulnar', r: [0.36, 0.2], at: [arm(3.6, -2.2, 0.4), arm(11, -2.9, 0.5), arm(20, -3, -0.7), arm(27.4, -2.3, -2.2), fore(1.6, -2.5, -1.7), fore(6, -2.3, 0.6), fore(17, -2, 0.9), palm(0, -1.9, 1.1), palm(5.5, -2.5, 0.7), palm(10.5, -3.1, 0.7)] },
  { id: 'median', r: [0.36, 0.2], at: [arm(3.6, -2.2, 0.4), arm(12, -2, 1.7), arm(22, -1.3, 2.3), arm(28, -0.7, 2.6), fore(8, 0, 1.5), fore(18, 0, 1.1), palm(0, 0.1, 1.2), palm(6, 1.1, 0.8), palm(11, 1.4, 0.7)] },
  { id: 'radial', r: [0.38, 0.2], at: [arm(3.6, -2.2, 0.4), arm(8, -1.3, -1.9), arm(13.5, 0.7, -2.1), arm(19, 2.3, -0.9), arm(26, 2.3, 1.3), fore(3, 2.3, 1.6), fore(14, 2.6, 0.7), palm(0, 2.3, 0), palm(4, 2.9, -0.6)] },
  { id: 'sciatic', r: [0.4, 0.62], at: [['pelvis', [3.2, 91, -6.4]], ['pelvis', [5.6, 87.6, -7]], ['pelvis', [8.6, 83.6, -6]], leg('thighL', 9.4, 76, -4.4), leg('thighL', 9.8, 65, -4), leg('thighL', 9.8, 56, -4)] },
  { id: 'tibial', r: [0.5, 0.24], at: [leg('thighL', 9.8, 56, -4), leg('thighL', 9.6, 48.6, -4.2), leg('calfL', 9.5, 42, -4), leg('calfL', 9.2, 27, -3.2), leg('calfL', 7.4, 12, -3), leg('footL', 6.9, 7, -3), leg('footL', 8.4, 2.6, 1), leg('footL', 9.4, 2.4, 7)] },
  { id: 'peroneal', r: [0.44, 0.22], at: [leg('thighL', 9.8, 56, -4), leg('thighL', 12.2, 49.6, -3.9), leg('calfL', 14.1, 44.4, -3.2), leg('calfL', 15, 41.4, -1.7), leg('calfL', 13.9, 38.4, 0.7), leg('calfL', 11.9, 28, 2), leg('calfL', 10.6, 13, 1.9), leg('footL', 9.8, 8, 3), leg('footL', 9.2, 4.8, 9)] },
  { id: 'femoral', r: [0.42, 0.3], at: [['pelvis', [4.6, 100, -1]], ['pelvis', [6.6, 94, 3.6]], ['pelvis', [7.8, 89.6, 5.8]], leg('thighL', 8.6, 84, 6), leg('thighL', 8.4, 75, 5.2)] },
  // Its branch to the skin runs down past the inside of the knee
  { id: 'femoral', r: [0.26, 0.16], at: [leg('thighL', 8.4, 75, 5.2), leg('thighL', 6.6, 60, 3.2), leg('thighL', 5.4, 48.5, 0.4), leg('calfL', 5.6, 41, 1), leg('calfL', 6.7, 24, 2.2), leg('calfL', 6.4, 10, 1.4)] },
  { id: 'lfc', r: [0.28, 0.16], at: [['pelvis', [7.4, 101, -2.4]], ['pelvis', [10.4, 97.4, 3.6]], ['pelvis', [11, 95, 6]], leg('thighL', 13, 86, 6), leg('thighL', 14.4, 74, 4.4), leg('thighL', 14.6, 60, 3)] },
  { id: 'pudendal', r: [0.3, 0.18], at: [['pelvis', [2.4, 87.6, -7]], ['pelvis', [5.2, 84.6, -6]], ['pelvis', [4.4, 82, -2.6]], ['pelvis', [2.6, 82.2, 2.6]], ['pelvis', [1, 84.6, 6.2]]] },
]

const SIDES = 6, STEPS = 7
const CALM = new T.Color('#f0cf52'), ALERT = new T.Color('#ff7a1a')

/** One line for each side */
const ALL = LINES.flatMap((l) => (['L', 'R'] as const).map((side) => ({
  id: l.id, side, r: l.r,
  at: l.at.map(([bone, p]) => ({ bone: BONES.indexOf(side === 'L' ? bone : otherSide(bone)), p: new T.Vector3(side === 'L' ? p[0] : -p[0], p[1], p[2]) })),
})))

export class Nerves {
  geo = new T.BufferGeometry()
  private first: number[] = []

  constructor() {
    let n = 0
    const index: number[] = []
    for (const line of ALL) {
      this.first.push(n)
      const rings = (line.at.length - 1) * STEPS + 1
      for (let i = 0; i < rings - 1; i++) for (let j = 0; j < SIDES; j++) {
        const a = n + i * SIDES + j, b = n + i * SIDES + ((j + 1) % SIDES)
        index.push(a, a + SIDES, b, b, a + SIDES, b + SIDES)
      }
      n += rings * SIDES
    }
    for (const name of ['position', 'normal', 'color']) this.geo.setAttribute(name, new T.BufferAttribute(new Float32Array(n * 3), 3).setUsage(T.DynamicDrawUsage))
    this.geo.setIndex(index)
    this.mark([])
  }

  /** Colour the nerves in danger */
  mark(list: { id: NerveId; side?: 'L' | 'R' }[]) {
    const col = this.geo.getAttribute('color') as T.BufferAttribute
    ALL.forEach((line, i) => {
      const c = list.some((x) => x.id === line.id && (!x.side || x.side === line.side)) ? ALERT : CALM
      const to = this.first[i + 1] ?? col.count
      for (let v = this.first[i]; v < to; v++) col.setXYZ(v, c.r, c.g, c.b)
    })
    col.needsUpdate = true
  }

  /** Lay every line along the bent body */
  pose(frames: T.Matrix4[]) {
    const pos = this.geo.getAttribute('position').array as Float32Array, nor = this.geo.getAttribute('normal').array as Float32Array
    const p = new T.Vector3(), dir = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3()
    ALL.forEach((line, l) => {
      const curve = new T.CatmullRomCurve3(line.at.map((s) => s.p.clone().applyMatrix4(frames[s.bone])), false, 'centripetal')
      const n = (line.at.length - 1) * STEPS
      let v = this.first[l] * 3
      for (let i = 0; i <= n; i++) {
        const t = i / n, r = line.r[0] + (line.r[1] - line.r[0]) * t
        curve.getPoint(t, p)
        curve.getTangent(t, dir)
        if (i === 0) a.set(Math.abs(dir.y) > 0.9 ? 1 : 0, Math.abs(dir.y) > 0.9 ? 0 : 1, 0)
        a.addScaledVector(dir, -a.dot(dir)).normalize()
        b.crossVectors(dir, a)
        for (let j = 0; j < SIDES; j++, v += 3) {
          const w = (j / SIDES) * Math.PI * 2, x = Math.cos(w), y = Math.sin(w)
          for (let k = 0; k < 3; k++) {
            const q = a.getComponent(k) * x + b.getComponent(k) * y
            nor[v + k] = q
            pos[v + k] = p.getComponent(k) + q * r
          }
        }
      }
    })
    this.geo.getAttribute('position').needsUpdate = this.geo.getAttribute('normal').needsUpdate = true
  }
}

