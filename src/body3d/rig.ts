import { Matrix4, Quaternion, Vector3 } from 'three'
import type { Bones, V3 } from './sdf'

/**
 * The bones of the figure and how they turn. The patient is modelled standing with the arms half
 * raised, 170 cm tall; a stance says how every joint is bent and how the hips lie.
 */

const { abs, sin, cos, PI, SQRT1_2 } = Math

export const BONES = [
  'pelvis', 'chest', 'neck', 'head', 'armL', 'armR', 'foreL', 'foreR', 'handL', 'handR',
  'thighL', 'thighR', 'calfL', 'calfR', 'footL', 'footR',
] as const
export type Bone = (typeof BONES)[number]
export const B = Object.fromEntries(BONES.map((b, i) => [b, i])) as Record<Bone, number>
export const PARENT = [-1, B.pelvis, B.chest, B.neck, B.chest, B.chest, B.armL, B.armR, B.foreL, B.foreR, B.pelvis, B.pelvis, B.thighL, B.thighR, B.calfL, B.calfR]
/** The same bone on the other side */
export const otherSide = (b: Bone): Bone => (b.endsWith('L') ? `${b.slice(0, -1)}R` : b.endsWith('R') ? `${b.slice(0, -1)}L` : b) as Bone

/** Along the raised left arm, and across it to the thumb side */
export const D: V3 = [SQRT1_2, -SQRT1_2, 0], S: V3 = [SQRT1_2, SQRT1_2, 0]
export const along = (p: V3, d: number, s = 0, z = 0): V3 => [p[0] + D[0] * d + S[0] * s, p[1] + D[1] * d + S[1] * s, p[2] + z]
export const flip = (p: V3): V3 => [-p[0], p[1], p[2]]
export const sided = (p: V3, side?: 'L' | 'R'): V3 => (side === 'R' ? flip(p) : p)

export const SHOULDER: V3 = [17.2, 137.5, -1.5], ELBOW = along(SHOULDER, 28.5), WRIST = along(ELBOW, 24.5, 0, 0.4)
export const HIP: V3 = [9, 89, 0], KNEE: V3 = [9.6, 47, 0], ANKLE: V3 = [9.6, 8.5, -1.5]
/**
 * The legs are described hanging straight down, but modelled a little apart, so that the inside of
 * the thighs has skin of its own to open or close with. `apart` leads from the first to the second.
 */
export const LEG_TURN = 13
const APART = (LEG_TURN * PI) / 180
export const AC = cos(APART), AS = sin(APART)
export const isLeg = (x: number, y: number) => y < 78 && abs(x) < 48
export function apart([x, y, z]: V3): V3 {
  if (!isLeg(x, y)) return [x, y, z]
  return legApart([x, y, z])
}
/** The same for a point known to belong to a leg, however high it is */
export function legApart([x, y, z]: V3): V3 {
  const s = x < 0 ? -1 : 1, dx = abs(x) - HIP[0], dy = y - HIP[1]
  return [s * (HIP[0] + dx * AC - dy * AS), HIP[1] + dx * AS + dy * AC, z]
}
/** Height along the straight leg of a point on the legs as modelled */
export const legY = (x: number, y: number) => HIP[1] - (abs(x) - HIP[0]) * AS + (y - HIP[1]) * AC
/** How far past the wrist a point is, along the raised arm; the legs are never there */
export const past = (x: number, y: number) => (abs(x) < 40 || y < 76 ? -99 : (abs(x) - WRIST[0]) * D[0] + (y - WRIST[1]) * D[1])

/** Where each bone turns, as modelled */
export const JOINT: V3[] = [
  [0, 96, 0], [0, 105, -1], [0, 143, -3], [0, 152, -1.5], SHOULDER, flip(SHOULDER), ELBOW, flip(ELBOW), WRIST, flip(WRIST),
  HIP, flip(HIP), apart(KNEE), flip(apart(KNEE)), apart(ANKLE), flip(apart(ANKLE)),
]

/** Turns of a bone in its parent's space, one after another: [axis, degrees] */
export type Turn = ['x' | 'y' | 'z' | 'twist' | 'bend', number]
const AXES: Record<Turn[0], V3> = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1], twist: D, bend: [-S[0], -S[1], 0] }

export function turned(turns: Turn[], left = true): Quaternion {
  const q = new Quaternion(), one = new Quaternion()
  for (const [axis, deg] of turns) q.premultiply(one.setFromAxisAngle(new Vector3(...AXES[axis]), (deg * PI) / 180))
  // The right side is the left one in a mirror
  if (!left) q.set(q.x, -q.y, -q.z, q.w)
  return q
}

/** Every bone's turn, and where the hips are and how they lie */
export interface Stance { turns: Quaternion[]; hips: Vector3; lie: Quaternion }

/** A stance as plain numbers, to hand to the worker */
export const flat = (s: Stance): number[] => [...s.hips.toArray(), ...s.lie.toArray(), ...s.turns.flatMap((q) => q.toArray())]
export const unflat = (n: number[]): Stance => ({
  hips: new Vector3(n[0], n[1], n[2]),
  lie: new Quaternion(n[3], n[4], n[5], n[6]),
  turns: BONES.map((_, i) => new Quaternion(n[7 + i * 4], n[8 + i * 4], n[9 + i * 4], n[10 + i * 4])),
})

/** From standing space to the stance, one matrix a bone */
export function bend(s: Stance): Matrix4[] {
  const out: Matrix4[] = [], at = new Matrix4(), turn = new Matrix4()
  BONES.forEach((_, i) => {
    const m = new Matrix4(), [x, y, z] = JOINT[i]
    if (i === 0) m.compose(s.hips, s.lie, new Vector3(1, 1, 1))
    else m.copy(out[PARENT[i]]).multiply(at.makeTranslation(x, y, z))
    m.multiply(turn.makeRotationFromQuaternion(s.turns[i])).multiply(at.makeTranslation(-x, -y, -z))
    out.push(m)
  })
  return out
}

export const packed = (list: Matrix4[]): Bones => {
  const out = new Float32Array(list.length * 12)
  list.forEach(({ elements: e }, i) => out.set([e[0], e[4], e[8], e[12], e[1], e[5], e[9], e[13], e[2], e[6], e[10], e[14]], i * 12))
  return out
}

/** What the figure is made of, as bare numbers: it is made in a worker and drawn on the page */
export interface PartData {
  name: 'skin' | 'cap' | 'shorts' | 'hair' | 'bump'
  index: Uint32Array
  rest: Float32Array
  tint: Float32Array
  /** The four bones that carry each point, the main one first, and how much */
  bones: Uint8Array
  weights: Float32Array
}

/** A stance worked out for one part: how far each point moves from where its bones alone would take it, and its normal, both as seen from its main bone */
export interface Fit { off: Float32Array; normal: Float32Array }

/** One point's matrix (12 numbers), from the bones that carry it */
export function blend(part: Pick<PartData, 'bones' | 'weights'>, i: number, there: Bones, m: Float32Array) {
  m.fill(0)
  for (let k = 0; k < 4; k++) {
    const w = part.weights[i * 4 + k]
    if (w === 0) break
    const b = part.bones[i * 4 + k] * 12
    for (let j = 0; j < 12; j++) m[j] += there[b + j] * w
  }
}

/** The parts drawn on a patient: the belly at term only where she is expecting */
export const worn = (parts: PartData[], expecting: boolean) => parts.map((p) => (p.name === 'bump' && !expecting ? null : p))

/** The point of the skin nearest to a place on the standing body: [part, point] */
export function nearest(parts: (PartData | null)[], place: V3): [number, number] {
  const at = apart(place)
  let best: [number, number] = [0, 0], least = 1e9
  parts.forEach((part, p) => {
    if (!part) return
    const { rest } = part
    for (let i = 0; i < rest.length; i += 3) {
      const d = (rest[i] - at[0]) ** 2 + (rest[i + 1] - at[1]) ** 2 + (rest[i + 2] - at[2]) ** 2
      if (d < least) { least = d; best = [p, i / 3] }
    }
  })
  return best
}

/** Every point of the skin where a stance puts it */
export function laid(parts: (PartData | null)[], stance: Stance, fit: Fit[]): Float32Array[] {
  const there = packed(bend(stance)), m = new Float32Array(12)
  return parts.map((part, p) => {
    if (!part) return new Float32Array(0)
    const { rest, bones } = part, { off } = fit[p], out = new Float32Array(rest.length)
    for (let i = 0; i < rest.length; i += 3) {
      blend(part, i / 3, there, m)
      const h = bones[(i / 3) * 4] * 12
      for (let r = 0; r < 3; r++) {
        const o = h + r * 4
        out[i + r] = m[r * 4] * rest[i] + m[r * 4 + 1] * rest[i + 1] + m[r * 4 + 2] * rest[i + 2] + m[r * 4 + 3] + there[o] * off[i] + there[o + 1] * off[i + 1] + there[o + 2] * off[i + 2]
      }
    }
    return out
  })
}
