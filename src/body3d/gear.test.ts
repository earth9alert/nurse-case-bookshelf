import { describe, expect, it } from 'vitest'
import { POSITIONS } from '../data/positions'
import { airwayEnd, airwayOf, gear } from './gear'
import { Maker } from './maker'
import { BONES } from './rig'

describe('what the patient has on', () => {
  const far = new Maker().far, all = gear(far)

  it('stays on the body: tape and lines on the skin, the tube within reach of the mouth', () => {
    for (const g of all) {
      let most = 0
      for (let i = 0; i < g.pos.length; i += 3) most = Math.max(most, far(g.pos[i], g.pos[i + 1], g.pos[i + 2]))
      expect(g.pos.every(Number.isFinite)).toBe(true)
      expect(most, `${g.kind} on ${BONES[g.a]}`).toBeLessThan(g.kind === 'front' || g.kind === 'side' ? 16 : 3.2)
    }
  })

  it('gives a tube to everyone who is asleep', () => {
    const awake = POSITIONS.filter((p) => !airwayOf(p.id)).map((p) => p.id)
    expect(awake).toEqual(['cesarean', 'fracture'])
    for (const way of ['front', 'side'] as const) {
      expect(all.some((g) => g.kind === way)).toBe(true)
      expect(Math.hypot(...airwayEnd(way).dir)).toBeCloseTo(1)
    }
  })
})
