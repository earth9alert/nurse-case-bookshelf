import * as T from 'three'
import type { PositionId } from '../data/positions'
import { surface, tube } from '../tank3d/kit'
import { B, WRIST, along, S, type Bone } from './rig'
import type { Piece } from './skeleton'
import type { V3 } from './sdf'

/**
 * What an anaesthetised patient has on: eyes taped shut, a breathing tube taped at the mouth, a
 * drip in the left forearm and a clip on a finger. Stiff pieces, each carried by one bone.
 */

const { sin, cos, abs, max, min, PI, hypot } = Math
const col = (hex: string) => new T.Color(hex)

/** `front`: the tube goes straight out; `side`: it is led to the side, for a face lying in a cushion */
export type Airway = 'front' | 'side'
export interface Gear extends Piece { kind: Airway | 'eyes' | 'lines'; clear: boolean }

/** Awake under a spinal: no tube, and the eyes are left alone */
export const airwayOf = (id: PositionId): Airway | null =>
  (id === 'cesarean' || id === 'fracture' ? null : id === 'prone' || id === 'jackknife' ? 'side' : 'front')

const TUBE: Record<Airway, V3[]> = {
  front: [[-1.5, 154.8, 7], [-1.6, 154.7, 10.4], [-1.8, 154, 13], [-2, 153, 15]],
  side: [[1.5, 154.8, 7], [1.7, 154.7, 10.2], [3.4, 154.4, 12], [6.4, 154, 12.6]],
}
const LONG = { connector: 2.4, filter: 3.4 }
const step = (p: V3, d: V3, k: number): V3 => [p[0] + d[0] * k, p[1] + d[1] * k, p[2] + d[2] * k]
const unit = (a: V3): V3 => { const l = hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
/** Where the hose is to be joined on, and the way it leaves (in the space of the head) */
export function airwayEnd(way: Airway): { at: V3; dir: V3 } {
  const [p, q] = TUBE[way].slice(-2), dir = unit([q[0] - p[0], q[1] - p[1], q[2] - p[2]])
  return { at: step(q, dir, LONG.connector + LONG.filter), dir }
}

export function gear(far: (x: number, y: number, z: number) => number): Gear[] {
  /** From a place outside the body straight in, to the skin; past its edge, to where it came nearest */
  const onto = (from: V3, dir: V3): V3 => {
    let best = from, least = Infinity
    for (let gone = 0; gone < 14;) {
      const p = step(from, dir, -gone), d = far(...p)
      if (d < least) { least = d; best = p }
      if (d < 0.01) break
      gone += max(0.02, min(1.5, d * 0.7))
    }
    return best
  }
  /** A strip of tape that follows the skin; `out` is the way it is looked at */
  const tape = (c: V3, out: V3, right: V3, w: number, h: number, tone: string, lift = 0.07) => {
    const n = unit(out), u = unit(right), v = cross(n, u)
    const at = (a: number, b: number): V3 => {
      const x = a * 2 - 1, y = (b * 2 - 1) * (1 - abs(x) ** 10) ** 0.5
      return step(onto(step(step(step(c, u, (x * w) / 2), v, (y * h) / 2), n, 7), n), n, lift)
    }
    return surface(at, 26, 8, { color: col(tone) })
  }
  const pipe = (list: V3[], r: number, tone: string, along = 26, sides = 12) => {
    const line = new T.CatmullRomCurve3(list.map((p) => new T.Vector3(...p)))
    return tube((t) => line.getPoint(min(max(t, 0), 1)).toArray() as V3, () => r, along, sides, { color: col(tone) })
  }
  /** Turned round the line from p: [how far along, radius] */
  const turnedOn = (p: V3, dir: V3, rows: [number, number][], tone: (i: number) => string) => {
    const a = unit(cross(dir, abs(dir[1]) > 0.8 ? [1, 0, 0] : [0, 1, 0])), b = cross(dir, a)
    return surface((u, v) => {
      const k = min(max(u, 0), 1) * (rows.length - 1), i = min(Math.floor(k), rows.length - 2), f = k - i
      const d = rows[i][0] * (1 - f) + rows[i + 1][0] * f, r = rows[i][1] * (1 - f) + rows[i + 1][1] * f, w = v * PI * 2
      return step(step(step(p, dir, d), a, cos(w) * r), b, sin(w) * r)
    }, (rows.length - 1) * 2, 20, { color: (u) => col(tone(min(Math.floor(u * (rows.length - 1)), rows.length - 2))) })
  }

  const out: Gear[] = []
  const put = (kind: Gear['kind'], bone: Bone, geo: T.BufferGeometry, clear = false) => {
    const of = (name: string) => geo.getAttribute(name).array as Float32Array
    out.push({ kind, clear, a: B[bone], b: B[bone], k: 0, pos: of('position'), normal: of('normal'), color: of('color'), index: Uint32Array.from(geo.index!.array) })
  }

  for (const s of [1, -1]) put('eyes', 'head', tape([s * 3.3, 161.5, 7], [s * 0.3, 0, 1], [1, -0.1 * s, 0], 4.4, 2.1, '#f2f5f4'), true)

  for (const way of ['front', 'side'] as const) {
    const list = TUBE[way], end = list[list.length - 1], { dir } = airwayEnd(way), x = list[1][0]
    put(way, 'head', pipe(list, 0.44, '#c9dfe8'))
    // One strip over the upper lip, one under the lower, and a turn of tape round the tube
    put(way, 'head', tape([x * 0.4, 156.5, 8], [0, 0, 1], [1, 0.03, 0], 9.4, 1.15, '#fbfaf5'))
    put(way, 'head', tape([x * 0.4, 152.7, 8], [0, 0, 1], [1, -0.05, 0], 7.4, 1.1, '#fbfaf5'))
    put(way, 'head', turnedOn(step(list[1], [0, 0, 1], -0.6), unit([list[2][0] - list[1][0], list[2][1] - list[1][1], list[2][2] - list[1][2]]), [[0, 0.5], [0.05, 0.66], [1.3, 0.62], [1.35, 0.48]], () => '#fbfaf5'))
    const { connector: c, filter: f } = LONG
    put(way, 'head', turnedOn(end, dir, [[-0.3, 0.5], [-0.25, 0.78], [c * 0.5, 0.74], [c * 0.52, 0.95], [c * 0.66, 0.95], [c * 0.68, 0.78], [c, 0.78]], () => '#2f86cf'))
    // The filter that keeps the breath warm and moist
    put(way, 'head', turnedOn(step(end, dir, c), dir, [[0, 0.8], [0.4, 0.95], [0.9, 2.1], [1.2, 2.25], [1.7, 2.25], [2, 2.1], [2.5, 0.95], [f, 0.85]], (i) => (i === 3 ? '#4fb3a4' : '#eef5f4')))
  }

  // The drip: under clear film on the thumb side of the wrist, clear of the strap on the forearm
  const vein = (d: number, z: number) => onto(along(WRIST, d, 9, z), S)
  put('lines', 'foreL', tape(along(WRIST, -4.4, 3), S, [0, 0, 1], 3.4, 5, '#f4fafb'), true)
  const hub = step(vein(-3, 0), S, 0.35), back = step(vein(-6, 0), S, 0.42), dir = unit([back[0] - hub[0], back[1] - hub[1], back[2] - hub[2]])
  put('lines', 'foreL', turnedOn(hub, dir, [[0, 0.12], [0.7, 0.34], [1.6, 0.36], [1.65, 0.46], [2, 0.46], [2.05, 0.3], [2.8, 0.24]], (i) => (i < 3 ? '#3f9d58' : '#f1f4f5')))
  // Back in a loop towards the hand, so a pull on it does not reach the vein
  const run: [number, number][] = [[-5.8, 0], [-7, 0.1], [-7.7, 0.7], [-7.1, 1.4], [-5.4, 1.6], [-3, 1.5], [-1.2, 1.4]]
  put('lines', 'foreL', pipe(run.map(([d, z]) => step(vein(d, z), S, 0.24)), 0.16, '#e4eef2', 48, 8))
  put('lines', 'foreL', tape(along(WRIST, -7.2, 3), S, [0, 0, 1], 4.4, 1.2, '#fbfaf5', 0.4))
  const tap = step(vein(-0.4, 1.3), S, 0.5)
  put('lines', 'foreL', turnedOn(step(tap, dir, -1), dir, [[0, 0.3], [0.1, 0.5], [2.4, 0.5], [2.5, 0.3]], () => '#f1f4f5'))
  put('lines', 'foreL', turnedOn(step(tap, S, 0.2), S, [[0, 0.62], [0.7, 0.6], [0.75, 0.1]], () => '#2f86cf'))

  // The clip on the first finger, and its cable over the back of the hand
  const a = along(WRIST, 8.6, 3, 0.4), b = along(a, 3.74, 0.27, 0.5), c = along(b, 3.46, 0.09, 1.5), way = unit([c[0] - b[0], c[1] - b[1], c[2] - b[2]])
  put('lines', 'handL', turnedOn(step(b, way, 0.7), way, [[0, 0.92], [0.15, 1.16], [2.4, 1.12], [3, 0.94], [3.3, 0.3]], () => '#51657c'))
  const over: [number, number, number][] = [[12.4, 3.2, 3.2], [9.4, 2.6, 3.6], [6, 1.4, 4], [2.6, 0.5, 4], [-0.4, 0.2, 4]]
  const dorsum = (p: V3) => step(onto(step(p, [0, 0, -1], 7), [0, 0, -1]), [0, 0, -1], 0.2)
  put('lines', 'handL', pipe(over.map(([d, s]) => dorsum(along(WRIST, d, s, 0))), 0.17, '#51657c', 40, 8))
  put('lines', 'handL', tape(along(WRIST, 3.4, 0.7), [0, 0, -1], S, 3.4, 1.4, '#fbfaf5', 0.32))
  return out
}

/** A ribbed hose that fades away at its end, on its way to the machine */
export function hose(points: V3[], r = 1.15): T.BufferGeometry {
  const line = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)), false, 'centripetal'), len = line.getLength()
  const ROWS = Math.round(len * 3.2), geo = tube((t) => line.getPointAt(min(max(t, 0), 1)).toArray() as V3, (u) => r * (1 + 0.1 * sin(u * len * 5.2)), ROWS, 12, { color: col('#d9e8ee') })
  const rgb = geo.getAttribute('color').array, n = rgb.length / 3, around = n / (ROWS + 1), rgba = new Float32Array(n * 4)
  for (let i = 0; i < n; i++) {
    const left = (1 - Math.floor(i / around) / ROWS) * len
    rgba.set([rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2], min(1, left / 34) ** 1.4], i * 4)
  }
  geo.setAttribute('color', new T.BufferAttribute(rgba, 4))
  return geo
}
