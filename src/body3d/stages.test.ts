import { describe, expect, it } from 'vitest'
import { POSITION_LIMITS } from '../data/positionLimits'
import { POSITIONS, POSITION_BY_ID, POSITION_SOURCES } from '../data/positions'
import { parseRecheck, untilRecheck } from '../utils/recheck'
import { parsePositionNotes, withPositionNote } from '../utils/positionNotes'
import { STAGES, positionOf, setupOf } from './stages'
import { SPOTS } from './stances'

describe('the steps on the model', () => {
  it.each(POSITIONS.map((p) => [p.id, p] as const))('%s: a picture before the start and one for each step', (id, p) => {
    expect(STAGES[id]).toHaveLength(p.steps.length + 1)
    expect(STAGES[id][0].on).toBeUndefined()
    for (const s of STAGES[id]) {
      expect(() => setupOf(s.way ? `${id}:${s.way}` : id)).not.toThrow()
      if (s.look) expect(SPOTS[s.look]).toBeDefined()
    }
    // Ready to begin: the last pictures show the position itself (lithotomy ends with the legs down again)
    expect(STAGES[id].some((s) => !s.way)).toBe(true)
  })

  it('brings each thing in once', () => {
    for (const [id, list] of Object.entries(STAGES)) {
      const tags = list.flatMap((s) => s.on ?? [])
      expect(new Set(tags).size, id).toBe(tags.length)
    }
  })

  it('knows whose way of lying a key names', () => {
    expect(positionOf('supine@105')).toBe('supine')
    expect(positionOf('prone:start')).toBe('prone')
    expect(() => setupOf('prone:nowhere')).toThrow()
  })
})

describe('the limits', () => {
  it.each(Object.entries(POSITION_LIMITS))('%s can be tried at every stop', (id, limit) => {
    expect(POSITION_BY_ID.has(id as never)).toBe(true)
    expect(limit.stops).toContain(limit.start)
    expect(limit.stops).toEqual([...limit.stops].sort((a, b) => a - b))
    limit.from.forEach((s) => expect(POSITION_SOURCES[s]).toBeDefined())
    for (const v of limit.stops) {
      expect(() => setupOf(`${id}@${v}`)).not.toThrow()
      const { level, text } = limit.read(v, { calf: 20, ear: 20 })
      expect(['ok', 'near', 'over']).toContain(level)
      expect(text).not.toMatch(/NaN|undefined/)
    }
  })

  it('names 90° for the arm and 15° for the left tilt', () => {
    const arm = POSITION_LIMITS.supine!, tilt = POSITION_LIMITS.cesarean!, h = { calf: 0, ear: 0 }
    expect([75, 90, 105].map((v) => arm.read(v, h).level)).toEqual(['ok', 'near', 'over'])
    expect([0, 15, 20].map((v) => tilt.read(v, h).level)).toEqual(['near', 'ok', 'over'])
  })
})

describe('the re-check timer', () => {
  const now = 1_800_000_000_000
  const saved = (o: object) => JSON.stringify({ id: 'prone', at: now, minutes: 120, ...o })

  it('counts down, then tells how long it is overdue', () => {
    const t = parseRecheck(saved({}), now)!
    expect(untilRecheck(t, now)).toEqual({ due: false, text: '2:00:00' })
    expect(untilRecheck(t, now + 119.5 * 60_000)).toEqual({ due: false, text: '0:30' })
    expect(untilRecheck(t, now + 121 * 60_000)).toEqual({ due: true, text: '1:00' })
  })

  it('drops what cannot be right', () => {
    for (const raw of [null, 'x', '3', '{}', saved({ id: 'toString' }), saved({ id: 'nope' }), saved({ at: 'soon' }), saved({ minutes: 0 }), saved({ at: now + 3_600_000 }), saved({ at: now - 15 * 3_600_000 })]) {
      expect(parseRecheck(raw, now), String(raw)).toBeNull()
    }
  })
})

describe('notes on a position', () => {
  it('keeps what was written and drops an emptied note', () => {
    const one = withPositionNote({ notes: {} }, 'prone', 'หมอนยาวอยู่ตู้ 3')
    expect(parsePositionNotes(JSON.parse(JSON.stringify(one)))).toEqual({ notes: { prone: 'หมอนยาวอยู่ตู้ 3' } })
    expect(withPositionNote(one, 'prone', '  ')).toEqual({ notes: {} })
  })

  it('reads anything without falling over', () => {
    for (const raw of [null, 1, [], { notes: 3 }, { notes: { a: 1, b: '' } }]) expect(parsePositionNotes(raw)).toEqual({ notes: {} })
  })
})
