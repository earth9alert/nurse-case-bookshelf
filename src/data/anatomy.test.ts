import { expect, test } from 'vitest'
import { BODY_PARTS, PART_BY_ID } from './anatomy'
import { LOOP_SCENARIOS, SCOPE_SEGMENTS } from './colon'

test('every structure has its own id (a shared one shows the wrong page)', () => {
  const ids = [...BODY_PARTS, ...LOOP_SCENARIOS].map((p) => p.id)
  expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([])
  expect(PART_BY_ID.get('appendix')).toMatchObject({ system: 'organ' })
})

test('what a loop scenario lights up is on the colon picture', () => {
  for (const s of LOOP_SCENARIOS) for (const id of s.highlight) expect(PART_BY_ID.get(id)?.system, `${s.id}: ${id}`).toBe('colon')
  expect(SCOPE_SEGMENTS.length).toBeGreaterThan(0)
})
