import type { PositionId, SpotId } from '../data/positions'
import type { Tag } from './furniture'
import { SETUPS, type Setup } from './stances'

/**
 * How each position is reached, one picture for each line of its steps, and how the body lies when
 * a limit is tried out. A key names a way of lying: `prone`, on the way to it `prone:start`, or
 * with something moved `supine@105`.
 */

const TUCKED = SETUPS.trendelenburg.both!, OUT = SETUPS.supine.both!
const STRAIGHT: Setup['both'] = { thigh: [['x', -1]], calf: [['x', 2]] }
/** With room for a post between the thighs */
const ASTRIDE: Setup['both'] = { thigh: [['x', -1], ['z', 7]], calf: [['x', 2]] }
const legOf = (limbs: Setup['left']): Setup['left'] => ({ thigh: limbs?.thigh, calf: limbs?.calf, foot: limbs?.foot })
const LEVEL = SETUPS.supine.trunk
const START: Setup = { ...SETUPS.supine, both: { ...TUCKED, ...STRAIGHT } }

const WAYS: Partial<Record<PositionId, Record<string, Setup>>> = {
  supine: { start: START, arms: { ...SETUPS.supine, both: { ...OUT, ...STRAIGHT } } },
  trendelenburg: { flat: { ...SETUPS.trendelenburg, tilt: 0 } },
  reverse: { flat: { ...SETUPS.reverse, tilt: 0 } },
  lithotomy: {
    flat: { ...SETUPS.lithotomy, legs: 0, both: { ...SETUPS.lithotomy.both, ...STRAIGHT, foot: [] } },
    tilted: { ...SETUPS.lithotomy, tilt: 12 },
  },
  lateral: { start: START },
  prone: { start: START },
  sitting: {
    start: START,
    up: { ...SETUPS.sitting, legs: 0, both: { ...SETUPS.sitting.both, calf: [['x', 2]] } },
  },
  neck: {
    flat: { ...SETUPS.neck, tilt: 0, back: 0, trunk: LEVEL, both: { ...TUCKED, ...STRAIGHT } },
    level: { ...SETUPS.neck, tilt: 0, back: 0, both: TUCKED },
  },
  lloyd: {
    flat: { ...SETUPS.lloyd, tilt: 0, legs: 0, both: { ...SETUPS.lloyd.both, ...STRAIGHT, foot: [] } },
    level: { ...SETUPS.lloyd, tilt: 0 },
  },
  cesarean: { flat: { ...SETUPS.cesarean, roll: 0 } },
  kidney: { start: START, flat: { ...SETUPS.kidney, hips: [10, 17, 0], tilt: 0, back: 0, trunk: {} } },
  jackknife: {
    start: START,
    flat: { ...SETUPS.jackknife, hips: [-2.2, 14.6, 0], tilt: 0, back: 0, both: { ...SETUPS.jackknife.both, thigh: [['x', -10]], calf: [['x', 26]] } },
  },
  fracture: {
    flat: { ...START, hips: [10, 12.2, 0] },
    // Down against the post; then one foot in the traction boot; then the other leg up and the table open
    slid: { ...START, hips: SETUPS.fracture.hips, both: { ...TUCKED, ...ASTRIDE } },
    tied: { ...START, hips: SETUPS.fracture.hips, both: { ...TUCKED, ...ASTRIDE }, right: legOf(SETUPS.fracture.right) },
    legs: { ...SETUPS.fracture, left: { ...TUCKED, ...legOf(SETUPS.fracture.left) }, right: { ...TUCKED, ...legOf(SETUPS.fracture.right) } },
  },
}

/** What moves when a limit is tried */
const TRY: Partial<Record<PositionId, (v: number) => Setup>> = {
  supine: (v) => ({ ...SETUPS.supine, both: { ...OUT, arm: [['z', v - 45], ['y', 9]] } }),
  trendelenburg: (v) => ({ ...SETUPS.trendelenburg, tilt: v }),
  lithotomy: (v) => ({ ...SETUPS.lithotomy, both: { ...SETUPS.lithotomy.both, thigh: [['x', -v], ['y', 24]], calf: [['x', v + 2]] } }),
  lloyd: (v) => ({ ...SETUPS.lloyd, tilt: v }),
  sitting: (v) => ({ ...SETUPS.sitting, back: v, both: { ...SETUPS.sitting.both, thigh: [['x', -v]] } }),
  cesarean: (v) => ({ ...SETUPS.cesarean, roll: v }),
}

export function setupOf(key: string): Setup {
  const [, id, sign, rest] = /^(\w+)([:@]?)(.*)$/.exec(key)! as unknown as [string, PositionId, string, string]
  const s = sign === ':' ? WAYS[id]?.[rest] : sign === '@' ? TRY[id]?.(Number(rest)) : SETUPS[id]
  if (!s) throw new Error(`No such way of lying: ${key}`)
  return s
}
export const positionOf = (key: string) => /^\w+/.exec(key)![0] as PositionId

/** One picture: how the body lies by then, what is brought in, and where to look */
export interface Stage { way?: string; on?: Tag[]; look?: SpotId; side?: 'L' | 'R' }

/** The first of each is before anything is done; then one for each step */
export const STAGES: Record<PositionId, Stage[]> = {
  supine: [
    { way: 'start' }, { way: 'start', on: ['head'], look: 'occiput' }, { way: 'arms', on: ['boards', 'straps'] },
    { on: ['legs'], look: 'knee', side: 'R' }, { look: 'heel', side: 'R' }, { on: ['belt'] },
  ],
  trendelenburg: [{ way: 'flat' }, { way: 'flat', on: ['guards'] }, { way: 'flat', on: ['grip', 'head', 'legs', 'belt'] }, { way: 'flat', look: 'shoulder', side: 'R' }, {}],
  reverse: [{ way: 'flat' }, { way: 'flat', on: ['footboard'], look: 'sole', side: 'R' }, { way: 'flat', on: ['lumbar', 'legs'] }, { way: 'flat', on: ['belt', 'guards', 'head'] }, { look: 'sole', side: 'R' }],
  lithotomy: [
    { way: 'flat' }, { way: 'flat', on: ['head', 'boards', 'straps', 'sacrum'], look: 'sacrum' }, { way: 'flat', on: ['boots'] },
    {}, { look: 'belly' }, { way: 'tilted' }, { way: 'flat' },
  ],
  lateral: [{ way: 'start' }, { on: ['boards'] }, { on: ['head'], look: 'ear', side: 'R' }, { on: ['axilla'], look: 'armpit', side: 'R' }, { on: ['between', 'knee', 'ankle', 'hip'], look: 'knee', side: 'L' }, { on: ['belt', 'straps'] }],
  prone: [
    { way: 'start' }, { way: 'start' }, { on: ['chest', 'boards'] }, { on: ['head'], look: 'ear', side: 'R' }, { look: 'chest', side: 'R' },
    { on: ['knee', 'shins'], look: 'shin', side: 'R' }, { on: ['belt'], look: 'eye', side: 'R' },
  ],
  sitting: [{ way: 'start' }, { way: 'up', on: ['head'] }, { on: ['thighs'] }, { on: ['seat'], look: 'buttock', side: 'R' }, { look: 'elbow', side: 'R' }, { on: ['belt'] }],
  neck: [
    { way: 'flat' }, { way: 'flat', on: ['guards', 'legs', 'belt'], look: 'elbow', side: 'R' }, { way: 'level', on: ['shoulders'], look: 'scapula', side: 'R' },
    { way: 'level', on: ['head'], look: 'ear', side: 'R' }, {}, { look: 'face' },
  ],
  lloyd: [{ way: 'flat' }, { way: 'flat' }, { way: 'flat', on: ['grip', 'sacrum', 'guards', 'head'] }, { way: 'level', on: ['boots'] }, { way: 'level', look: 'fibula', side: 'R' }, {}, { look: 'calf', side: 'R' }],
  cesarean: [{ way: 'flat' }, { way: 'flat' }, { way: 'flat', on: ['head'] }, { way: 'flat', on: ['hip', 'boards', 'straps'] }, { look: 'hip', side: 'L' }, { on: ['sleeves', 'legs', 'belt'], look: 'calf', side: 'R' }],
  kidney: [
    { way: 'start' }, { way: 'flat', on: ['boards', 'head', 'hip'] }, { way: 'flat', on: ['rest'], look: 'flank', side: 'L' },
    { way: 'flat', on: ['axilla', 'between', 'knee', 'ankle', 'straps'] }, { on: ['belt'] }, { look: 'ear', side: 'R' },
  ],
  jackknife: [
    { way: 'start' }, { way: 'start' }, { way: 'flat', on: ['head', 'chest', 'boards'] }, { way: 'flat', on: ['hip'], look: 'hipbone', side: 'R' },
    { way: 'flat', on: ['knee', 'shins'] }, {}, { on: ['belt'], look: 'eye', side: 'R' },
  ],
  fracture: [
    { way: 'flat' }, { way: 'flat', on: ['head'] }, { way: 'slid', on: ['post'] }, { way: 'tied', on: ['traction'] }, { way: 'legs', on: ['boots'] },
    { on: ['sling', 'boards', 'straps'] }, { look: 'hip', side: 'R' }, { look: 'perineum', side: 'R' },
  ],
}
