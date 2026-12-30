import { describe, expect, test } from 'vitest'
import { addDays, dayKey, type ShiftMap } from './shifts'
import { holidayFor, holidayOn, holidaysAmong, longestRest, workedHolidays } from './holidays'

const keysOf = (from: string, days: number) => {
  const [y, m, d] = from.split('-').map(Number)
  return Array.from({ length: days }, (_, i) => dayKey(addDays(new Date(y, m - 1, d), i)))
}
/** The weekdays off in a year, as "2-22" */
const weekdaysOff = (year: number, who: 'gov' | 'private') => keysOf(`${year}-01-01`, 365)
  .filter((k) => { const h = holidayOn(k), day = new Date(`${k}T12:00:00`).getDay(); return h && (!h.only || h.only === who) && day !== 0 && day !== 6 })
  .map((k) => k.slice(5).split('-').map(Number).join('-'))

describe('public holidays', () => {
  test('2026, as the government had them', () => {
    expect(weekdaysOff(2026, 'gov')).toEqual([
      '1-1', '1-2', '3-3', '4-6', '4-13', '4-14', '4-15', '5-4', '6-1', '6-3', '7-28', '7-29', '7-30', '8-12', '10-13', '10-23', '12-7', '12-10', '12-16', '12-31',
    ])
  })

  test('2027, as the Bank of Thailand announced for the banks', () => {
    const banks = ['1-1', '2-22', '4-6', '4-13', '4-14', '4-15', '5-3', '5-4', '5-20', '6-3', '7-19', '7-28', '8-12', '10-13', '10-25', '12-6', '12-10', '12-31']
    expect(weekdaysOff(2027, 'private')).toEqual(banks)
    // 19 July is their day in lieu of อาสาฬหบูชา, and เข้าพรรษา for the government
    expect(holidayOn('2027-07-19')).toMatchObject({ name: 'วันเข้าพรรษา', only: undefined })
    expect(holidayOn('2027-07-20')).toBeUndefined()
    expect(holidayOn('2026-07-30')).toMatchObject({ name: 'วันเข้าพรรษา', only: 'gov' })
  })

  test('one day in lieu for a run that meets a weekend, after the run', () => {
    // Songkran of 2030 is a Saturday to a Monday
    expect(holidayOn('2030-04-16')).toMatchObject({ lieu: true, name: 'ชดเชยวันสงกรานต์' })
    expect(holidayOn('2030-04-17')).toBeUndefined()
    expect(holidayOn('2027-05-03')).toMatchObject({ name: 'ชดเชยวันแรงงาน', only: 'private', lieu: true })
  })

  test('a list for the month, with Songkran as one', () => {
    expect(holidaysAmong(keysOf('2027-04-01', 30)).map((h) => [h.holiday.name, h.keys.length])).toEqual([['วันจักรี', 1], ['วันสงกรานต์', 3]])
    expect(holidaysAmong(keysOf('2027-05-01', 31)).map((h) => holidayFor(h.holiday))).toEqual(['ราชการไม่หยุด', 'ราชการไม่หยุด', '', ''])
    expect(holidaysAmong(keysOf('2027-09-01', 30))).toEqual([])
  })

  test('counts the ones worked, without Labour Day', () => {
    const shifts: ShiftMap = { '2027-05-01': ['morning'], '2027-05-04': ['afternoon', 'night'], '2027-05-05': ['morning'], '2027-05-20': ['off'] }
    expect(workedHolidays(shifts, keysOf('2027-05-01', 31))).toBe(1)
  })
})

describe('the longest rest', () => {
  const month = keysOf('2027-01-01', 31)
  const off = (...keys: string[]): ShiftMap => Object.fromEntries(keys.map((k) => [k, ['off' as const]]))

  test('counts days marked OFF, also over the end of the month', () => {
    const rest = longestRest({ ...off('2027-01-05', '2027-01-06', '2027-01-30', '2027-01-31', '2027-02-01'), '2027-01-07': ['morning'] }, {}, month)
    expect(rest && [dayKey(rest.from), dayKey(rest.to), rest.days]).toEqual(['2027-01-30', '2027-02-01', 3])
  })

  test('stops at a day on standby', () => {
    const days = off('2027-01-05', '2027-01-06', '2027-01-07')
    expect(longestRest(days, { '2027-01-07': { standby: { order: 1, calls: 0 } } }, month)?.days).toBe(2)
  })

  test('is nothing for single days, or days not filled in', () => {
    expect(longestRest(off('2027-01-05', '2027-01-09'), {}, month)).toBeNull()
    expect(longestRest({ '2027-01-05': ['morning'] }, {}, month)).toBeNull()
  })
})
