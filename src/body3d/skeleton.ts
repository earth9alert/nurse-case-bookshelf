import * as T from 'three'
import { clamp, mix, path, unit } from '../tank3d/kit'
import { spread } from './maker'
import { B, ELBOW, HIP, WRIST, along, otherSide, type Bone } from './rig'
import { distance, egg, loft, plate, rod, sheet, type Shape, type Sheet, type V3 } from './sdf'

/**
 * The bones under the skin, so that it is plain why a place is sore: there is hardly any flesh
 * between it and the bone. Each piece is stiff and moves with one bone of the rig; each vertebra
 * goes part of the way between two. Simplified, and to the figure's own scale.
 */

/** Stiff pieces: carried by bone `a`, or on the way (0–1) from `a` to `b` */
export interface Piece { a: number; b: number; k: number; pos: Float32Array; normal: Float32Array; color: Float32Array; index: Uint32Array }

const { PI, sin, cos, abs, max, min } = Math
const F: V3 = [0, 0, 1]
const IVORY = new T.Color('#eadfc4'), SHADE = new T.Color('#a58d68'), TOOTH = new T.Color('#fbf8ee'), GRISTLE = new T.Color('#bfd0d2')

/** A long bone: a shaft that widens to its ends */
const shaft = (b: number, p: V3, q: V3, r: number, ends = 1.4, soft = 0.6): Shape[] => [
  rod(b, p, q, r, r, { soft }), egg(b, p, [r * ends, r * ends, r * ends], { soft }), egg(b, q, [r * ends, r * ends, r * ends], { soft }),
]

// ── Trunk ────────────────────────────────────────────────────────────────────

/** Vertebrae from the neck down: height, how far back, half width, half height, reach of the spine at the back and of the side wings */
const SPINE: [number, number, number, number, number, number][] = [
  ...[-1, 0, 1, 2, 3, 4, 5].map((i): [number, number, number, number, number, number] => [150.5 - i * 1.64, -2.5 - i * 0.34, 1.2 + i * 0.05, 0.52, 2.5 + i * 0.22, 2.3]),
  ...Array.from({ length: 12 }, (_, i): [number, number, number, number, number, number] => {
    const t = i / 11
    return [140.5 - i * 2.72, -4.9 - 2.4 * sin(PI * clamp(t * 0.92 + 0.02)) + 0.1 * t, mix(1.45, 2.15, t), mix(0.82, 1.02, t), mix(3.5, 3.2, t) - 0.3 * sin(PI * t), mix(3.4, 2.6, t)]
  }),
  ...[[107.6, -4.9], [104.2, -4.5], [100.8, -4.3], [97.4, -4.5], [94.2, -5.1]].map(([y, z]): [number, number, number, number, number, number] => [y, z, 2.4, 1.18, 3.1, 3.7]),
]

function vertebra([y, z, w, h, back, wing]: (typeof SPINE)[number]): Shape[] {
  const d = w * 0.76
  return [
    loft(0, [0, y - h, z], [0, y + h, z], F, [[0, w * 1.06, d * 1.06, d], [0.5, w * 0.88, d * 0.88, d * 0.8], [1, w * 1.06, d * 1.06, d]], { cap: [0.16, 0.16], soft: 0.4 }),
    ...[1, -1].flatMap((s) => [
      rod(0, [s * w * 0.62, y + 0.1, z - d * 0.6], [s * w * 0.72, y - 0.1, z - d - 0.9], 0.42, 0.42, { soft: 0.4 }),
      rod(0, [s * w * 0.72, y - 0.1, z - d - 0.9], [0, y - 0.5, z - d - 1.6], 0.42, 0.42, { soft: 0.4 }),
      rod(0, [s * w * 0.72, y, z - d - 0.8], [s * wing, y + 0.1, z - d - 1.1], 0.4, 0.34, { soft: 0.4 }),
    ]),
    rod(0, [0, y - 0.5, z - d - 1.5], [0, y - h - 0.7, z - d - back + 0.8], 0.42, 0.36, { soft: 0.4 }),
  ]
}

/** The ribs as flat bands, from the spine round to the front; their front ends are gristle */
function ribs(): Sheet & { color: Float32Array } {
  const W = [5, 7.6, 9.6, 11, 12, 12.7, 13.1, 13.2, 12.8, 12, 10.6, 8.8]
  const K = [5.6, 7.4, 8.4, 9, 9.2, 9.2, 9, 8.8, 8.4, 8, 7.4, 6.6]
  const FRONT = [4.6, 6.4, 7.7, 8.5, 9, 9.2, 9.3, 9, 8.4, 7.6, 6, 4]
  const DROP = [2.6, 4.4, 5.8, 6.9, 7.9, 8.6, 9, 9.2, 8.8, 8, 5, 3.6]
  // Where each ends: at the breastbone, at the rib above, or free
  const END = [150, 158, 163, 165, 165, 163, 158, 146, 134, 122, 88, 66]
  const ONTO: V3[] = [[2.2, 137, 3.5], [1.7, 133.8, 5.4], [1.5, 131.2, 6.4], [1.5, 128.6, 7.1], [1.5, 126.4, 7.6], [1.5, 124.6, 7.9], [1.6, 123.2, 8], [4.4, 120.6, 8.2], [7, 117.6, 7.6]]
  const pos: number[] = [], normal: number[] = [], color: number[] = [], index: number[] = []
  const SIDES = 8, c = new T.Color()
  for (let i = 0; i < 12; i++) {
    const [y, z] = SPINE[7 + i]
    const round = Array.from({ length: 13 }, (_, k): V3 => {
      const a = ((9 + ((END[i] - 9) * k) / 12) * PI) / 180, u = clamp((a * 180) / PI / 165)
      const mid = z + 4.4 + (i > 9 ? 0.4 : 0)
      return [W[i] * sin(a) + 0.4, y + 0.5 - DROP[i] * u ** 1.25, mid - cos(a) * (a < PI / 2 ? K[i] - 1.4 : FRONT[i] - (mid + 0.9))]
    })
    const bone = round.length
    const to = ONTO[i]
    if (to) {
      const from = round[round.length - 1]
      for (const k of [0.34, 0.67, 1]) round.push([mix(from[0], to[0], k), mix(from[1], to[1], k ** 1.4) - 0.5 * sin(PI * k), mix(from[2], to[2], k)])
    }
    const line = path(round), N = to ? 54 : 34, turn = (bone - 0.6) / (round.length - 1)
    for (const s of [1, -1]) {
      const first = pos.length / 3
      for (let n = 0; n <= N; n++) {
        const t = n / N, p = line(t), a = line(max(0, t - 0.01)), b = line(min(1, t + 0.01))
        const dir = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]])
        const up = unit([-dir[1] * dir[0], 1 - dir[1] * dir[1], -dir[1] * dir[2]])
        const out: V3 = [up[1] * dir[2] - up[2] * dir[1], up[2] * dir[0] - up[0] * dir[2], up[0] * dir[1] - up[1] * dir[0]]
        const soft = t > turn, close = min(1, min(t, 1 - t) * 30 + 0.2)
        const hi = (soft ? 0.44 : 0.56) * close * (i === 0 ? 1.15 : 1), th = (soft ? 0.36 : 0.32) * close
        for (let j = 0; j < SIDES; j++) {
          const q = (j / SIDES) * PI * 2, x = cos(q), w = sin(q)
          pos.push(s * (p[0] + up[0] * x * hi + out[0] * w * th), p[1] + up[1] * x * hi + out[1] * w * th, p[2] + up[2] * x * hi + out[2] * w * th)
          const m = unit([up[0] * x * th + out[0] * w * hi, up[1] * x * th + out[1] * w * hi, up[2] * x * th + out[2] * w * hi])
          normal.push(s * m[0], m[1], m[2])
          // Darker towards the inside of the chest
          const inside = (m[0] * p[0] + m[2] * (p[2] + 1)) / (Math.hypot(p[0], p[2] + 1) || 1)
          c.copy(soft ? GRISTLE : IVORY).lerp(SHADE, clamp(-inside * 0.55))
          color.push(c.r, c.g, c.b)
          if (n < N) {
            const a0 = first + n * SIDES + j, a1 = first + n * SIDES + ((j + 1) % SIDES), b0 = a0 + SIDES, b1 = a1 + SIDES
            if (s < 0) index.push(a0, a1, b0, a1, b1, b0)
            else index.push(a0, b0, a1, a1, b0, b1)
          }
        }
      }
    }
  }
  return { pos: Float32Array.from(pos), normal: Float32Array.from(normal), color: Float32Array.from(color), index: Uint32Array.from(index) }
}

const breastbone = (): Shape[] => [
  loft(0, [0, 138.4, 3.4], [0, 133.6, 5.6], F, [[0, 2.5, 0.5, 0.5], [0.4, 2.4, 0.55, 0.5], [1, 1.35, 0.5, 0.5]], { cap: [0.5, 0.4], soft: 0.5 }),
  loft(0, [0, 133.4, 5.7], [0, 122.8, 8], F, [[0, 1.3, 0.5, 0.5], [0.6, 1.75, 0.5, 0.5], [1, 1.1, 0.45, 0.45]], { cap: [0.4, 0.6], soft: 0.3 }),
  rod(0, [0, 122.4, 8.1], [0, 119.6, 8], 0.5, 0.32, { soft: 0.6 }),
]
const shoulderGirdle = (): Shape[] => [
  // Collarbone: an S lying across the top
  rod(0, [1.9, 138.7, 3.3], [6.6, 139.5, 3.2], 0.85, 0.6, { soft: 0.6 }), rod(0, [6.6, 139.5, 3.2], [11.4, 140.7, 0.4], 0.6, 0.6, { soft: 0.8 }), rod(0, [11.4, 140.7, 0.4], [15.8, 141.3, -1.8], 0.6, 0.78, { soft: 0.8 }),
  // Shoulder blade
  plate(0, [5.6, 137.4, -8.8], [7.4, 121.8, -10], [13.6, 135.6, -5], 0.34, { soft: 0.8 }),
  plate(0, [5.4, 133, -9.6], [7.4, 121.8, -10], [5.6, 137.4, -8.8], 0.34, { soft: 0.8 }),
  rod(0, [5.5, 133.6, -9.8], [12, 138.4, -8], 0.42, 0.55, { soft: 0.8 }), rod(0, [12, 138.4, -8], [16.8, 141.4, -3.6], 0.55, 0.9, { soft: 0.8 }), rod(0, [16.8, 141.4, -3.6], [16.6, 141.3, -1.6], 0.9, 0.7, { soft: 0.6 }),
  rod(0, [13, 137, -4.6], [13.6, 137.8, 0.2], 0.7, 0.55, { soft: 0.6 }),
  egg(0, [14, 136.8, -3.6], [1, 2, 1.5], { soft: 0.9 }),
  egg(0, [7.4, 122.2, -10], [0.6, 0.8, 0.5], { soft: 0.6 }),
]

const pelvis = (): Shape[] => [
  // The wing, and the crest along its top
  plate(0, [4.4, 91.4, -6.2], [12.6, 99.6, -1], [9.2, 91.8, 0.2], 0.5, { soft: 1.2 }),
  plate(0, [12.6, 99.6, -1], [11.9, 96.4, 5.2], [9.2, 91.8, 0.2], 0.45, { soft: 1.2 }),
  plate(0, [4.4, 91.4, -6.2], [4.8, 95, -7.4], [12.6, 99.6, -1], 0.5, { soft: 1.2 }),
  rod(0, [4.8, 94.8, -7.5], [8.8, 99.2, -5.2], 0.85, 0.8, { soft: 0.8 }), rod(0, [8.8, 99.2, -5.2], [12.6, 100, -1], 0.8, 0.85, { soft: 0.9 }), rod(0, [12.6, 100, -1], [12.4, 96.7, 5.1], 0.85, 0.85, { soft: 0.9 }),
  // Socket, seat and the arches to the front
  egg(0, [9, 89, 0], [3.4, 3.4, 3.4], { soft: 1.4 }),
  rod(0, [8.8, 87, -2.4], [6.2, 81.4, -5], 1.5, 1.5, { soft: 1 }), egg(0, [6, 80.7, -5.2], [1.7, 1.7, 1.8], { soft: 0.8 }),
  rod(0, [8.2, 89.6, 2.8], [1.3, 87.2, 6.4], 1.05, 0.95, { soft: 0.9 }), rod(0, [1.4, 86.6, 6.4], [1.6, 84, 5.4], 0.9, 0.8, { soft: 0.8 }), rod(0, [1.6, 84.4, 5.4], [5.6, 80.4, -3.6], 0.72, 0.85, { soft: 0.9 }),
  egg(0, [9.6, 89, 0.1], [2.75, 2.75, 2.75], { soft: 0.4, carve: true }),
]
const sacrum = (): Shape[] => [
  plate(0, [4.6, 91.8, -5.6], [-4.6, 91.8, -5.6], [0, 83.4, -8.2], 1.05, { soft: 1 }),
  loft(0, [0, 92.2, -5.4], [0, 89.6, -6.4], F, [[0, 2.4, 1.6, 1.4], [1, 2, 1, 1.4]], { cap: [0.4, 1], soft: 1 }),
  rod(0, [0, 91, -7.4], [0, 85, -8.9], 0.6, 0.45, { soft: 0.7 }),
  rod(0, [0, 83.6, -8.2], [0, 80.4, -6.9], 0.8, 0.36, { soft: 0.7 }),
  ...[1, -1].flatMap((s) => [90.2, 88.4, 86.8].map((y, i) => egg(0, [s * (1.9 - i * 0.35), y, -7.6 - i * 0.35], [0.36, 0.36, 0.8], { soft: 0.3, carve: true }))),
]

// ── Head ─────────────────────────────────────────────────────────────────────

const pair = (x: number, f: (s: 1 | -1) => Shape[]): Shape[] => (x ? [...f(1), ...f(-1)] : [])
const skull = (): Shape[] => [
  egg(0, [0, 162.5, -1.5], [6.75, 7.6, 8.6], { soft: 2 }),
  egg(0, [0, 163.6, 1.6], [5.9, 5.4, 6.2], { soft: 2.4 }),
  loft(0, [0, 161, 3.8], [0, 155.9, 3.7], F, [[0, 3.9, 3.6, 4], [0.5, 3.1, 3.3, 3], [1, 2.75, 3.3, 2.6]], { cap: [1, 0.3], soft: 1.4 }),
  loft(0, [0, 158, -1], [0, 154.6, -3], F, [[0, 3.6, 3, 4], [1, 2, 2, 2.2]], { cap: [1, 0.6], soft: 2 }),
  ...pair(1, (s) => [
    egg(0, [s * 3.2, 163.5, 6.5], [2.6, 0.75, 1.2], { soft: 1.2 }),
    egg(0, [s * 4.7, 158.9, 5.3], [1.6, 1.05, 1.4], { soft: 1.1 }),
    rod(0, [s * 5.1, 159.4, 5], [s * 5.3, 162.6, 4.8], 0.6, 0.6, { soft: 0.6 }),
    egg(0, [s * 5.6, 156.6, -2.6], [1, 1.9, 1.2], { soft: 1.4 }),
    egg(0, [s * 7.6, 161.6, 3], [1.5, 2.6, 2.4], { soft: 1.6, carve: true }),
    egg(0, [s * 3.05, 161.3, 7.1], [1.85, 1.65, 3.7], { soft: 0.6, carve: true }),
    egg(0, [s * 0.75, 158.2, 7.9], [0.85, 1.35, 2], { soft: 0.4, carve: true }),
  ]),
  rod(0, [0, 162.4, 7], [0, 160.2, 8], 0.62, 0.42, { soft: 0.5 }),
]
const jaw = (): Shape[] => pair(1, (s) => {
  const angle: V3 = [s * 5.3, 153, 0], top: V3 = [s * 4.9, 155, 2.6], low: V3 = [s * 3.1, 151.7, 5.2], gum: V3 = [s * 2.7, 153.3, 5.7]
  return [
    // The upright part, up to the joint in front of the ear, and the point the chewing muscle pulls
    plate(0, [s * 5.8, 158.2, -0.9], angle, top, 0.42, { soft: 0.6 }), plate(0, [s * 5.8, 158.2, -0.9], [s * 5.4, 157.8, 2.1], top, 0.4, { soft: 0.6 }),
    egg(0, [s * 5.8, 158.9, -0.9], [0.95, 0.6, 0.6], { soft: 0.6 }), rod(0, [s * 5.4, 157.2, 2.2], [s * 5.3, 158.6, 2.3], 0.5, 0.36, { soft: 0.4 }),
    // The bow to the chin
    plate(0, angle, top, gum, 0.62, { soft: 0.8 }), plate(0, angle, low, gum, 0.66, { soft: 0.8 }),
    plate(0, low, gum, [0, 153, 7], 0.66, { soft: 0.8 }), plate(0, low, [0, 151.4, 7.2], [0, 153, 7], 0.72, { soft: 0.8 }),
    egg(0, [s * 0.9, 151.7, 7.3], [1.2, 1, 0.8], { soft: 0.9 }),
  ]
})
const cheekArch = (): Shape[] => pair(1, (s) => [
  rod(0, [s * 5.4, 159, 4.6], [s * 6.9, 159.2, 1.6], 0.62, 0.46, { soft: 0.6 }), rod(0, [s * 6.9, 159.2, 1.6], [s * 6.5, 159.4, -2.2], 0.46, 0.62, { soft: 0.6 }),
])
const teeth = (): Shape[] => [0, 1].flatMap((row) => Array.from({ length: 14 }, (_, i): Shape => {
  const a = ((i - 6.5) / 6.5) * 1.42, wide = abs(i - 6.5) > 3.4 ? 0.46 : 0.36
  return egg(0, [sin(a) * (row ? 2.5 : 2.65), row ? 153.95 : 155.15, 3.55 + cos(a) * (row ? 3.3 : 3.5)], [wide, 0.86, wide * 0.86], { soft: 0.08 })
}))

// ── Limbs (left; the right is the same in a mirror) ──────────────────────────

const upperArm = (): Shape[] => {
  const head: V3 = [16.4, 137.9, -1.7], low = along(ELBOW, -3.4, 0, -0.1)
  return [
    egg(0, head, [2.4, 2.4, 2.4], { soft: 0.8 }), egg(0, along(head, 0.6, 2.1, 0.2), [1.3, 1.5, 1.4], { soft: 0.8 }),
    loft(0, along(head, 0.8, 0.4), low, F, [[0, 1.7, 1.7, 1.7], [0.2, 1.22, 1.22, 1.22], [0.6, 1.05, 1.05, 1.05], [0.88, 1.4, 0.95, 0.95], [1, 1.9, 0.8, 0.8]], { soft: 0.8 }),
    rod(0, along(ELBOW, -0.3, -2, -0.1), along(ELBOW, -0.3, 2, 0), 1.12, 1.05, { soft: 0.7 }),
    egg(0, along(ELBOW, -1.2, -2.9, -0.4), [1, 0.95, 0.9], { soft: 0.7 }), egg(0, along(ELBOW, -1.2, 2.5, -0.1), [0.85, 0.85, 0.8], { soft: 0.7 }),
  ]
}
const ulna = (): Shape[] => [
  rod(0, along(ELBOW, -1.4, -0.7, -1.9), along(ELBOW, 2.6, -0.9, -1), 1, 0.95, { soft: 0.7 }), egg(0, along(ELBOW, 2, -0.8, 0.5), [0.8, 0.8, 0.8], { soft: 0.7 }),
  rod(0, along(ELBOW, 2.4, -0.9, -1), along(WRIST, -0.6, -1.45, -0.3), 0.82, 0.5, { soft: 0.6 }), egg(0, along(WRIST, -0.5, -1.45, -0.3), [0.75, 0.75, 0.75], { soft: 0.5 }),
]
const radius = (): Shape[] => [
  egg(0, along(ELBOW, 1.9, 1.6, 0.1), [1.05, 1.05, 1.05], { soft: 0.4 }),
  loft(0, along(ELBOW, 1.9, 1.6, 0.1), along(WRIST, -0.4, 0.75, 0.1), F, [[0, 0.7, 0.7, 0.7], [0.14, 0.6, 0.6, 0.6], [0.5, 0.78, 0.6, 0.6], [0.86, 0.95, 0.7, 0.7], [1, 1.45, 0.85, 0.85]], { cap: [0.6, 0.4], soft: 0.5 }),
]
const hand = (): Shape[] => {
  const out: Shape[] = [0.8, 2].flatMap((d, row) => [-1.35, -0.45, 0.5, 1.4].map((s) => egg(0, along(WRIST, d, s * (row ? 1.12 : 1), 0.3), [0.62, 0.62, 0.55], { soft: 0.12 })))
  const finger = (at: number, side: number, len: number, r: number) => {
    const a = along(WRIST, at, side, 0.4), b = along(a, len * 0.52, side * 0.09, 0.5), c = along(b, len * 0.44, side * 0.03, 1.4), m = along(b, len * 0.25, side * 0.015, 0.75)
    out.push(...shaft(0, along(WRIST, 2.9, side * 0.52, 0.3), along(a, -0.6, 0, -0.1), r * 0.42, 1.55, 0.3), ...shaft(0, a, along(b, -0.45), r * 0.38, 1.5, 0.3), ...shaft(0, along(b, 0.2), along(m, -0.25, 0, -0.05), r * 0.33, 1.5, 0.3), ...shaft(0, along(m, 0.15), c, r * 0.3, 1.35, 0.3))
  }
  finger(8.6, 3, 7.2, 0.92); finger(9, 1, 8, 0.95); finger(8.7, -1.1, 7.4, 0.9); finger(7.8, -3, 5.8, 0.8)
  out.push(...shaft(0, along(WRIST, 2, 2.3, 0.9), along(WRIST, 5.2, 4.55, 1.7), 0.5, 1.45, 0.3), ...shaft(0, along(WRIST, 5.9, 4.95, 1.9), along(WRIST, 7.5, 5.3, 2.35), 0.42, 1.45, 0.3), ...shaft(0, along(WRIST, 8, 5.4, 2.5), along(WRIST, 9.2, 5.7, 2.8), 0.36, 1.35, 0.3))
  return out
}
const femur = (): Shape[] => spread([
  egg(0, HIP, [2.4, 2.4, 2.4], { soft: 0.6 }), rod(0, HIP, [12.9, 86.4, -0.9], 1.5, 1.7, { soft: 0.8 }),
  egg(0, [14.6, 87.4, -1.3], [1.6, 2.3, 1.9], { soft: 1 }), egg(0, [11.6, 82.6, -1.8], [1, 1.1, 1], { soft: 0.9 }),
  loft(0, [13.2, 85.4, -1], [9.7, 50.4, 0], F, [[0, 1.9, 1.7, 1.7, 0], [0.16, 1.5, 1.5, 1.5, 0.5], [0.5, 1.38, 1.38, 1.38, 1.1], [0.82, 1.75, 1.5, 1.5, 0.7], [1, 2.9, 1.9, 1.7, 0.2]], { cap: [1.4, 1.2], soft: 1.2 }),
  egg(0, [7.6, 48.4, -0.8], [1.9, 2.1, 3], { soft: 0.8 }), egg(0, [11.8, 48.5, -0.7], [1.8, 2, 3], { soft: 0.8 }),
  egg(0, [9.6, 48.2, 4.3], [2.15, 2.35, 0.95], { soft: 0.2 }),
])
const shank = (): Shape[] => spread([
  loft(0, [9.6, 45.6, -0.2], [9.2, 9.6, -0.9], F, [[0, 3.7, 2.5, 2.4, 0], [0.05, 3.5, 2.5, 2.2, 0.1], [0.16, 1.9, 1.9, 1.7, 0.7], [0.5, 1.25, 1.55, 1.25, 1], [0.84, 1.2, 1.25, 1.2, 0.4], [1, 2.1, 1.6, 1.6, 0]], { cap: [0.4, 0.5], soft: 0.8 }),
  egg(0, [9.4, 42.6, 2.5], [0.9, 1.4, 0.7], { soft: 0.7 }), egg(0, [6.9, 9, -0.8], [0.9, 1.7, 1.2], { soft: 0.8 }),
  egg(0, [14, 43.3, -1.7], [1.05, 1.3, 1.1], { soft: 0.6 }), rod(0, [13.9, 43, -1.7], [13.3, 26, -1.7], 0.56, 0.6, { soft: 0.6 }), rod(0, [13.3, 26, -1.7], [12.5, 9, -2], 0.6, 0.62, { soft: 0.6 }), egg(0, [12.5, 8, -2], [0.85, 1.7, 1], { soft: 0.6 }),
])
const foot = (): Shape[] => {
  const out: Shape[] = [
    egg(0, [9.7, 6.6, -0.5], [2, 1.65, 2.5], { soft: 0.3 }), egg(0, [9.8, 3.8, -4.2], [1.65, 2, 2.9], { soft: 0.9 }), rod(0, [9.8, 4.2, -3], [10.6, 4.2, 1.4], 1.6, 1.3, { soft: 0.7 }),
    egg(0, [8.7, 5.6, 2.8], [1.7, 1.2, 0.95], { soft: 0.2 }), egg(0, [11.5, 3.9, 3.4], [1.3, 1.1, 1.6], { soft: 0.2 }),
    egg(0, [7.7, 4.7, 4.9], [1, 1.1, 1.2], { soft: 0.15 }), egg(0, [9.1, 5, 4.8], [0.75, 0.95, 1], { soft: 0.15 }), egg(0, [10.3, 4.7, 4.8], [0.75, 0.95, 1.1], { soft: 0.15 }),
  ]
  const from = [7.7, 9.1, 10.3, 11.4, 12.4]
  for (const [i, [x, z]] of [[7.2, 18.6], [9.5, 18.3], [11.1, 17.4], [12.5, 16.3], [13.7, 15]].entries()) {
    const big = i === 0
    out.push(...shaft(0, [from[i], 4.2 - i * 0.18, 6.4 - max(0, i - 2) * 0.4], [x, 2, z - 6.6], big ? 0.68 : 0.42, big ? 1.4 : 1.6, 0.3))
    if (big) out.push(...shaft(0, [x, 1.8, z - 5.6], [x + 0.1, 1.75, z - 3.6], 0.58, 1.35, 0.3), ...shaft(0, [x + 0.1, 1.7, z - 2.7], [x + 0.2, 1.55, z - 1.4], 0.48, 1.3, 0.3))
    else out.push(...shaft(0, [x, 1.9, z - 5.7], [x + 0.08, 1.9, z - 3.7], 0.33, 1.5, 0.25), ...shaft(0, [x + 0.1, 1.7, z - 3], [x + 0.2, 1.4, z - 1.1], 0.3, 1.4, 0.25))
  }
  return spread(out)
}

// ── Putting it together ──────────────────────────────────────────────────────

type Solid = Omit<Piece, 'a' | 'b' | 'k'>

/** Mesh some shapes, a little darker in every corner */
function carve(shapes: Shape[], step: number, base = IVORY): Solid {
  const lo: V3 = [1e9, 1e9, 1e9], hi: V3 = [-1e9, -1e9, -1e9]
  for (const s of shapes) if (!s.carve) for (const i of [0, 1, 2]) { lo[i] = min(lo[i], s.mid[i] - s.far - 1); hi[i] = max(hi[i], s.mid[i] + s.far + 1) }
  const m = sheet(shapes, lo, hi, step), color = new Float32Array(m.pos.length), c = new T.Color()
  for (let i = 0; i < m.pos.length; i += 3) {
    let shut = 0
    for (const far of [0.7, 1.8]) shut += 1 - clamp(distance(shapes, m.pos[i] + m.normal[i] * far, m.pos[i + 1] + m.normal[i + 1] * far, m.pos[i + 2] + m.normal[i + 2] * far) / far)
    c.copy(base).lerp(SHADE, clamp(shut * 0.62)).toArray(color, i)
  }
  return { ...m, color }
}
const mirror = (s: Solid): Solid => {
  const pos = s.pos.slice(), normal = s.normal.slice(), index = s.index.slice()
  for (let i = 0; i < pos.length; i += 3) { pos[i] *= -1; normal[i] *= -1 }
  for (let i = 0; i < index.length; i += 3) { const a = index[i]; index[i] = index[i + 1]; index[i + 1] = a }
  return { pos, normal, color: s.color, index }
}

/** All the bones, a few at a time */
export function* skeleton(): Generator<void, Piece[]> {
  const out: Piece[] = []
  const on = (a: number, ...list: Solid[]) => list.forEach((s) => out.push({ a, b: a, k: 0, ...s }))
  on(B.head, carve(skull(), 0.42)); yield
  on(B.head, carve(jaw(), 0.32), carve(cheekArch(), 0.32), carve(teeth(), 0.22, TOOTH)); yield
  on(B.chest, ribs(), carve(breastbone(), 0.36, IVORY)); yield
  const blade = carve(shoulderGirdle(), 0.42)
  on(B.chest, blade, mirror(blade)); yield
  const wing = carve(pelvis(), 0.5)
  on(B.pelvis, wing, mirror(wing), carve(sacrum(), 0.42)); yield
  for (const [i, v] of SPINE.entries()) {
    const s = carve(vertebra(v), 0.42)
    // The neck and the small of the back bend between their ends
    if (i < 7) out.push({ a: B.neck, b: i < 4 ? B.head : B.chest, k: i < 4 ? 0.8 - i * 0.24 : (i - 3) * 0.28, ...s })
    else if (i < 19) on(B.chest, s)
    else out.push({ a: B.chest, b: B.pelvis, k: (i - 18) / 6, ...s })
    if (i % 4 === 3) yield
  }
  for (const [bone, step, ...lists] of [
    ['armL', 0.5, upperArm()], ['foreL', 0.42, ulna(), radius()], ['handL', 0.27, hand()], ['thighL', 0.56, femur()], ['calfL', 0.5, shank()], ['footL', 0.36, foot()],
  ] as [Bone, number, ...Shape[][]][]) {
    for (const list of lists) {
      const s = carve(list, step)
      on(B[bone], s)
      on(B[otherSide(bone)], mirror(s))
      yield
    }
  }
  return out
}
