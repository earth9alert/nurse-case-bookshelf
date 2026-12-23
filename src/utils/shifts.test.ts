import { describe, expect, test } from 'vitest'
import { DEFAULT_PAY, cleanExtras, computeMonthPay, dayStandbyPay, parseSettings, ratesFor, standbyNotes } from './shifts'

const DAY = '2026-12-10'
const both = { standbyPm: { order: 2 as const, calls: 0 }, standby: { order: 1 as const, calls: 2 } }

describe('standby', () => {
  test('a day can have both, each with its own order and calls', () => {
    expect(cleanExtras({ ...both, standbyPm: { order: 2 } })).toEqual(both)
    expect(cleanExtras({ standbyPm: { order: 9, calls: 1 } })).toBeNull()
    expect(standbyNotes(both)).toEqual(['สแตนบายบ่าย ลำดับ 2', 'สแตนบายดึก ลำดับ 1 · โดนเรียก 2 เคส'])
  })

  test('is paid per case called in, or the standby rate', () => {
    const pay = { ...DEFAULT_PAY, standbyPmRate: 250 }
    expect(dayStandbyPay(both, pay)).toBe(250 + 2 * 1500)
    const month = computeMonthPay([DAY], {}, { [DAY]: both }, pay)
    expect(month.standby).toEqual({ standbyPm: { count: 1, calls: 0, pay: 250 }, standby: { count: 1, calls: 2, pay: 3000 } })
    expect(month.total).toBe(pay.baseSalary + 3250)
  })

  test('the afternoon counts from midnight, the night from 07.00', () => {
    const at = (d: number, h: number) => {
      const { standby } = computeMonthPay([DAY], {}, { [DAY]: both }, DEFAULT_PAY, new Date(2026, 11, d, h))
      return [standby.standbyPm.count, standby.standby.count]
    }
    expect(at(10, 23)).toEqual([0, 0])
    expect(at(11, 0)).toEqual([1, 0])
    expect(at(11, 7)).toEqual([1, 1])
  })

  test('rates saved before it existed: the afternoon is paid as the night is, until set', () => {
    const { standbyPmRate: _a, standbyPmCallRate: _b, ...old } = DEFAULT_PAY
    const { pay } = parseSettings({ pay: { ...old, standbyRate: 400, changes: { '2027-01': { standbyCallRate: 1800 } } } })
    expect(ratesFor(pay, '2026-12')).toMatchObject({ standbyPmRate: 400, standbyPmCallRate: 1500 })
    expect(ratesFor(pay, '2027-01')).toMatchObject({ standbyPmRate: 400, standbyPmCallRate: 1800 })
    const set = { ...pay, standbyPmRate: 350 }
    expect(parseSettings({ pay: set }).pay).toEqual(set)
    expect(parseSettings({}).pay).toEqual(DEFAULT_PAY)
  })
})
