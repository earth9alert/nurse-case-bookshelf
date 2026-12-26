import * as T from 'three'
import type { PositionId, SpotId } from '../data/positions'
import { BONES, LEG_TURN, turned, type Bone, type Stance, type Turn } from './rig'
import type { V3 } from './sdf'

/**
 * How the patient lies in each position, and how the table stands under them.
 * On the table: x runs from the head end to the foot end, y is up from the top of the mattress,
 * z is towards the first view. The patient's left is away from it when they lie on their back.
 */

export type Limb = 'arm' | 'fore' | 'hand' | 'thigh' | 'calf' | 'foot'
type Trunk = 'pelvis' | 'chest' | 'neck' | 'head'

export interface Setup {
  hips: V3
  lie: 'back' | 'front' | 'side'
  /** The whole table: plus is head down */
  tilt: number
  /** Back section up (minus: down), leg section down (degrees) */
  back: number
  legs: number
  /** The table rolled to the patient's left */
  roll?: number
  /** The pelvis lies on the seat, not on the back section that is up or down */
  seated?: boolean
  /** A traction table: nothing under the legs */
  open?: boolean
  trunk?: Partial<Record<Trunk, Turn[]>>
  both?: Partial<Record<Limb, Turn[]>>
  left?: Partial<Record<Limb, Turn[]>>
  right?: Partial<Record<Limb, Turn[]>>
}

const TUCKED: Setup['both'] = {
  arm: [['twist', 30], ['z', -36]], fore: [['twist', 40], ['bend', 6]], hand: [['twist', 20]],
  thigh: [['x', -8]], calf: [['x', 12]],
}

const ARMS_OUT: Pick<NonNullable<Setup['both']>, 'arm' | 'fore'> = { arm: [['z', 33], ['y', 9]], fore: [['bend', 9]] }
const LEVEL: Setup['trunk'] = { neck: [['x', 6]], head: [['x', -2]] }

export const SETUPS: Record<PositionId, Setup> = {
  supine: {
    hips: [0, 12.2, 0], lie: 'back', tilt: 0, back: 0, legs: 0,
    trunk: { neck: [['x', 6]], head: [['x', -2]] },
    both: { arm: [['z', 33], ['y', 9]], fore: [['bend', 9]], thigh: [['x', -8]], calf: [['x', 11]] },
  },
  trendelenburg: { hips: [0, 12.9, 0], lie: 'back', tilt: 20, back: 0, legs: 0, trunk: { neck: [['x', 6]], head: [['x', -2]] }, both: TUCKED },
  reverse: { hips: [0, 12.2, 0], lie: 'back', tilt: -20, back: 0, legs: 0, trunk: { neck: [['x', 6]], head: [['x', -2]] }, both: TUCKED },
  lithotomy: {
    hips: [20, 12.2, 0], lie: 'back', tilt: 0, back: 0, legs: 88,
    trunk: { neck: [['x', 6]], head: [['x', -2]] },
    both: { arm: [['z', 24], ['y', 9]], fore: [['bend', 9]], thigh: [['x', -80], ['y', 24]], calf: [['x', 82]], foot: [['x', 4]] },
  },
  lateral: {
    hips: [0, 17, 0], lie: 'side', tilt: 0, back: 0, legs: 0,
    both: { arm: [['twist', 50], ['z', -40], ['x', -78]], fore: [['twist', 36], ['bend', 14]] },
    left: { thigh: [['x', -8]], calf: [['x', 10]], foot: [['x', 10]] },
    right: { thigh: [['x', -48]], calf: [['x', 78]], foot: [['x', 10]] },
  },
  prone: {
    hips: [0, 23.5, 0], lie: 'front', tilt: 0, back: 0, legs: 0,
    trunk: { neck: [['x', 4]] },
    both: { arm: [['z', 38], ['y', -22]], fore: [['z', 84], ['y', 6]], thigh: [['x', -20]], calf: [['x', 38]], foot: [['x', 48]] },
  },
  sitting: {
    hips: [8, 17, 0], lie: 'back', tilt: 8, back: 58, legs: 30,
    trunk: { neck: [['x', -4]] },
    both: { arm: [['twist', 76], ['z', -32], ['x', -8]], fore: [['twist', 70], ['bend', 86]], thigh: [['x', -58]], calf: [['x', 31]] },
  },
  neck: {
    hips: [-2, 12.4, 0], lie: 'back', tilt: -4, back: 14, legs: 0,
    trunk: { chest: [['x', 5]], neck: [['x', -30]], head: [['x', -16]] }, both: { ...TUCKED, thigh: [['x', -22]] },
  },
  lloyd: {
    hips: [20, 12.4, 0], lie: 'back', tilt: 14, back: 0, legs: 88, trunk: LEVEL,
    both: { arm: TUCKED!.arm, fore: TUCKED!.fore, hand: TUCKED!.hand, thigh: [['x', -32], ['y', 24]], calf: [['x', 44]], foot: [['x', 6]] },
  },
  cesarean: { hips: [0, 12.2, 0], lie: 'back', tilt: 0, back: 0, legs: 0, roll: 15, trunk: LEVEL, both: { ...ARMS_OUT, thigh: [['x', -6]], calf: [['x', 8]] } },
  kidney: {
    hips: [10, 17.6, 0], lie: 'side', tilt: -13, back: -26, legs: 0, seated: true,
    trunk: { chest: [['z', 24]], head: [['z', -3]] },
    both: { arm: [['twist', 50], ['z', -40], ['x', -78]], fore: [['twist', 36], ['bend', 14]] },
    left: { thigh: [['x', -8]], calf: [['x', 10]], foot: [['x', 10]] },
    right: { thigh: [['x', -48]], calf: [['x', 78]], foot: [['x', 10]] },
  },
  jackknife: {
    hips: [-2.2, 12.8, 0], lie: 'front', tilt: -18, back: -40, legs: 0,
    trunk: { neck: [['x', 4]] },
    both: { arm: [['z', 38], ['y', -22]], fore: [['z', 84], ['y', 6]], thigh: [['x', -52]], calf: [['x', 32]], foot: [['x', 48]] },
  },
  fracture: {
    hips: [21, 12.4, 0], lie: 'back', tilt: 0, back: 0, legs: 0, open: true, trunk: LEVEL,
    left: { ...ARMS_OUT, thigh: [['x', -72], ['y', 30]], calf: [['x', 80]], foot: [['x', 4]] },
    right: { arm: [['twist', 76], ['z', -30], ['x', -20]], fore: [['twist', 60], ['bend', 78]], thigh: [['x', -2], ['z', 3]], calf: [['x', 4]], foot: [['x', -4]] },
  },
}

const basis = (x: V3, y: V3, z: V3) => new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(new T.Vector3(...x), new T.Vector3(...y), new T.Vector3(...z)))
const LIE: Record<Setup['lie'], T.Quaternion> = {
  back: basis([0, 0, -1], [-1, 0, 0], [0, 1, 0]),
  front: basis([0, 0, 1], [-1, 0, 0], [0, -1, 0]),
  side: basis([0, 1, 0], [-1, 0, 0], [0, 0, 1]),
}

export const stanceOf = (id: PositionId): Stance => stanceFrom(SETUPS[id])

export function stanceFrom(s: Setup): Stance {
  const turns = BONES.map((b: Bone) => {
    const side = b.endsWith('L') ? 'left' : b.endsWith('R') ? 'right' : null
    if (!side) return turned(s.trunk?.[b as Trunk] ?? [])
    const limb = b.slice(0, -1) as Limb
    const q = turned(s[side]?.[limb] ?? s.both?.[limb] ?? [], side === 'left')
    // The legs are modelled apart: close them first
    const close = turned([['z', -LEG_TURN]], side === 'left')
    if (limb === 'thigh') q.multiply(close)
    if (limb === 'calf' || limb === 'foot') q.multiply(close).premultiply(close.clone().invert())
    return q
  })
  const lie = LIE[s.lie].clone()
  // The trunk lies on the back section
  if (s.back && !s.seated) lie.premultiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), (-s.back * Math.PI) / 180))
  return { turns, hips: new T.Vector3(...s.hips), lie }
}

/** On the way from one stance to another; the body is lifted while it turns over */
export function between(a: Stance, b: Stance, k: number): Stance {
  const over = a.lie.angleTo(b.lie)
  const hips = a.hips.clone().lerp(b.hips, k)
  if (over > 1) hips.y += 26 * Math.sin(Math.PI * k)
  return { turns: a.turns.map((q, i) => q.clone().slerp(b.turns[i], k)), hips, lie: a.lie.clone().slerp(b.lie, k) }
}

/** Where each place is on the left of the standing body (or in the middle), and how far its red reaches */
export const SPOTS: Record<SpotId, { at: V3; r: number }> = {
  occiput: { at: [0, 161, -11], r: 4 },
  face: { at: [0, 167, 8], r: 3 },
  eye: { at: [3.15, 161.6, 8.4], r: 2.2 },
  ear: { at: [8.8, 160, -1.2], r: 2.6 },
  neck: { at: [5.2, 148, 0], r: 3 },
  scapula: { at: [8.6, 126, -11], r: 5.5 },
  shoulder: { at: [18, 142, -1.5], r: 4.5 },
  armpit: { at: [15.8, 130, 4], r: 4.5 },
  chest: { at: [8, 126, 11], r: 6 },
  belly: { at: [0, 106, 9.5], r: 6 },
  elbow: { at: [35.4, 114.6, -3], r: 3.2 },
  wrist: { at: [54.7, 99.8, 2], r: 3 },
  fingers: { at: [67, 90, 1], r: 3 },
  perineum: { at: [2.4, 80.4, -2.4], r: 3.6 },
  flank: { at: [15.4, 103, -1], r: 5.5 },
  sacrum: { at: [0, 90, -10], r: 5.5 },
  buttock: { at: [7.6, 78.5, -9.5], r: 5.5 },
  hip: { at: [17.2, 87, -1], r: 5 },
  hipbone: { at: [12, 96.5, 7.5], r: 4.5 },
  groin: { at: [9.5, 84, 9], r: 4.5 },
  knee: { at: [9.6, 48, 6.4], r: 3.8 },
  kneeback: { at: [9.6, 46.5, -5.5], r: 3.8 },
  fibula: { at: [15.4, 43.5, -1.4], r: 3.2 },
  calf: { at: [9.6, 34, -7], r: 5 },
  shin: { at: [9.6, 27, 4.4], r: 5 },
  heel: { at: [9.6, 3.8, -8.2], r: 2.8 },
  ankle: { at: [14, 8.4, -2], r: 2.6 },
  sole: { at: [10, 0.2, 9], r: 4 },
  toes: { at: [9.4, 1.6, 18.4], r: 3 },
}
