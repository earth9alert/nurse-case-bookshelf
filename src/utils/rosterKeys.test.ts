import { expect, test } from 'vitest'
import { dayAfterKey } from './rosterKeys'
import { dayKey, withDays } from './shifts'

const from = (key: string, press: string) => {
  const [y, m, d] = key.split('-').map(Number)
  const to = dayAfterKey(new Date(y, m - 1, d), press)
  return to && dayKey(to)
}

test('keys move round the calendar, into the next month too', () => {
  expect(from('2026-12-31', 'ArrowRight')).toBe('2027-01-01')
  expect(from('2026-12-31', 'ArrowDown')).toBe('2027-01-07')
  expect(from('2027-01-03', 'ArrowUp')).toBe('2026-12-27')
  // Thursday 31 December: the week runs Sunday 27 to Saturday 2
  expect(from('2026-12-31', 'Home')).toBe('2026-12-27')
  expect(from('2026-12-31', 'End')).toBe('2027-01-02')
  expect(from('2026-12-31', 'Enter')).toBeNull()
})

test('a month at a time stops at the end of a shorter month', () => {
  expect(from('2027-01-31', 'PageDown')).toBe('2027-02-28')
  expect(from('2027-03-31', 'PageUp')).toBe('2027-02-28')
  expect(from('2027-01-15', 'PageUp')).toBe('2026-12-15')
})

test('undo puts whole days back and leaves the others alone', () => {
  const now = { shifts: { '2026-12-08': ['night' as const], '2026-12-09': ['off' as const] }, extras: { '2026-12-08': { ot: 1 } } }
  const swap = { with: 'พี่เอ', dir: 'took' as const }
  expect(withDays(now, {
    '2026-12-07': { codes: ['morning', 'afternoon'], extras: { ot: 2, swap } },
    '2026-12-08': { codes: [] },
  })).toEqual({
    shifts: { '2026-12-07': ['morning', 'afternoon'], '2026-12-09': ['off'] },
    extras: { '2026-12-07': { ot: 2, swap } },
  })
  expect(now.shifts['2026-12-08']).toEqual(['night'])
})
