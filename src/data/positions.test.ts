import { describe, expect, it } from 'vitest'
import { SPOTS } from '../body3d/stances'
import { positionCards } from '../utils/positionCards'
import { POSITION_SHORT, positionsIn } from './positionNames'
import { POSITIONS, POSITION_RULES, POSITION_SOURCES } from './positions'
import { sampleCases } from './sampleCases'

describe('positionsIn', () => {
  it.each([
    ['Supine, arms tucked\n- Reverse Trendelenburg 15–20°', ['supine', 'reverse']],
    ['reverse-trendelenburg', ['reverse']],
    ['Lithotomy + steep Trendelenberg', ['lithotomy', 'trendelenburg']],
    ['<p>Rt. lateral decubitus&nbsp;position</p>', ['lateral']],
    ['<p>GA</p><p>Left lateral, axillary roll</p>', ['lateral']],
    ['Position: lateral', ['lateral']],
    ['Prone on Wilson frame', ['prone']],
    ['Beach chair 45°', ['sitting']],
    ['Semi-Fowler', ['sitting']],
    ['นอนหงาย แล้วขึ้นขาหยั่ง หัวต่ำ', ['supine', 'lithotomy', 'trendelenburg']],
    ['นอนตะแคงซ้าย', ['lateral']],
    ['นอนคว่ำ หนุนหน้าอก', ['prone']],
    ['ท่าหัวสูง', ['reverse']],
    ['Supine with left lateral tilt 15°\n- Wedge under right hip', ['cesarean']],
    ['Supine, shoulder roll, neck extended', ['supine', 'neck']],
    ['Lloyd-Davies, steep Trendelenburg', ['lloyd', 'trendelenburg']],
    ['Low lithotomy', ['lloyd']],
    ['Prone jackknife', ['jackknife']],
    ['Left flank position with kidney rest', ['kidney']],
    ['Supine on fracture table', ['supine', 'fracture']],
    ['นอนตะแคงหักเตียง', ['kidney']],
  ])('finds the positions in %j', (text, ids) => {
    expect(positionsIn(text)).toEqual(ids)
  })

  it.each([
    '', 'Bilateral arms tucked', 'Anterolateral approach', 'Supinate the forearm', 'Tourniquet at lateral thigh',
    'Lateral tilt 15°', 'หมอนรองหัว',
  ])('finds none in %j', (text) => {
    expect(positionsIn(text)).toEqual([])
  })

  it('does not take a sideways tilt for lying on the side', () => {
    expect(positionsIn('Supine with left lateral tilt 15°')).not.toContain('lateral')
  })

  it('reads every sample case that names a position', () => {
    for (const c of sampleCases) if (/supine|prone|lithotomy|decubitus/i.test(c.positioning)) expect(positionsIn(c.positioning)).not.toEqual([])
  })
})

describe('the positions guide', () => {
  it('has each named position once', () => {
    expect(POSITIONS.map((p) => p.id).sort()).toEqual(Object.keys(POSITION_SHORT).sort())
  })

  it('names a source for every point, list of steps and rule', () => {
    const cited = [
      ...POSITIONS.flatMap((p) => [...p.points.map((x) => x.from), p.stepsFrom]),
      ...POSITION_RULES.map((r) => r.from),
    ]
    for (const from of cited) expect(from.length).toBeGreaterThan(0)
    // …and lists no source that nothing on the page rests on
    expect(new Set(cited.flat())).toEqual(new Set(Object.keys(POSITION_SOURCES)))
  })

  it('has a place on the body for every point', () => {
    for (const p of POSITIONS) for (const x of p.points) expect(SPOTS[x.spot], `${p.id} ${x.name}`).toBeDefined()
  })

  it('makes two cards a position, each with its own id', () => {
    const cards = positionCards(POSITIONS)
    expect(cards).toHaveLength(POSITIONS.length * 2)
    expect(new Set(cards.map((c) => c.id)).size).toBe(cards.length)
    for (const c of cards) expect(c.answer.length).toBeGreaterThan(1)
  })
})
