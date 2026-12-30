import { describe, expect, test } from 'vitest'
import { BLOOMS, bloomOn, comingLooks, gallery, lunarDay, LUNAR_YEARS, occasionsIn, wornOn } from './calendar'

const ymd = (d: Date | null) => d && `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const day = (s: string) => new Date(`${s}T12:00:00`)
const worn = (s: string) => { const w = wornOn(day(s)); return w.occasion?.id ?? w.look }

describe('the Thai lunar calendar', () => {
  test('gives the days that were announced', () => {
    const days = (y: number) => (['makha', 'visakha', 'asalha', 'okphansa', 'krathong'] as const).map((n) => ymd(lunarDay(n, y)))
    expect(days(2026)).toEqual(['2026-03-03', '2026-05-31', '2026-07-29', '2026-10-26', '2026-11-24'])
    expect(days(2027)).toEqual(['2027-02-21', '2027-05-20', '2027-07-18', '2027-10-15', '2027-11-13'])
  })

  test('stays with the full moon for as long as it is used', () => {
    for (let y = LUNAR_YEARS.first; y <= LUNAR_YEARS.last; y++) {
      for (const n of ['makha', 'visakha', 'asalha', 'okphansa', 'krathong'] as const) {
        // Days since a full moon (3 January 2026, 10.03 UTC), at noon in Thailand
        const age = (lunarDay(n, y)!.getTime() + 12 * 3_600_000 - Date.UTC(2026, 0, 3, 10, 3)) / 86_400_000 / 29.530588861
        expect(Math.abs(age - Math.round(age)) * 29.53, `${n} ${y}`).toBeLessThan(2.6)
      }
    }
    expect(lunarDay('krathong', LUNAR_YEARS.last + 1)).toBeNull()
  })
})

describe('what is worn', () => {
  test('the festival when one is on, otherwise what is in bloom', () => {
    expect(['2026-12-26', '2026-12-27', '2026-12-31', '2027-01-03', '2027-01-04'].map(worn)).toEqual(['christmas', 'newyear', 'newyear', 'newyear', 'sakura'])
    expect(['2027-01-09', '2027-02-06', '2027-02-14', '2027-02-21'].map(worn)).toEqual(['children', 'cny', 'valentine', 'makha'])
    expect(['2027-04-10', '2027-04-11', '2027-04-16', '2027-04-17'].map(worn)).toEqual(['ratcha', 'songkran', 'songkran', 'ratcha'])
    expect(['2027-05-12', '2027-07-19', '2027-08-12', '2027-10-21', '2027-12-05'].map(worn)).toEqual(['nurseIntl', 'phansa', 'mother', 'nurseThai', 'father'])
  })

  test('on a day two share, the one whose day it is', () => {
    // 2029: ตรุษจีน is the 13th, and is still worn the day after
    expect(['2029-02-13', '2029-02-14'].map(worn)).toEqual(['cny', 'valentine'])
    // 2028: ลอยกระทง is 1 November
    expect(['2028-10-31', '2028-11-01'].map(worn)).toEqual(['halloween', 'krathong'])
  })

  test('something for every day, and no look stays longer than two months', () => {
    let last = '', run = 0
    for (let i = 0; i < 366 * 5; i++) {
      const { look } = wornOn(new Date(2027, 0, 1 + i))
      run = look === last ? run + 1 : 1
      last = look
      expect(run).toBeLessThanOrEqual(62)
    }
  })

  test('the year ahead lists each one once, in the order they come', () => {
    const list = comingLooks(day('2026-12-30'))
    expect(list[0]).toMatchObject({ look: 'newyear' })
    expect(list.filter((l) => l.occasion)).toHaveLength(17)
    expect(new Set(list.filter((l) => !l.occasion).map((l) => l.look)).size).toBe(BLOOMS.length)
    expect(list.every((l, i) => !i || l.from >= list[i - 1].from)).toBe(true)
  })

  test('the list to choose from has each picture once, with its days', () => {
    const list = gallery(day('2026-12-30')), when = Object.fromEntries(list.map((l) => [l.look, l.when]))
    expect(list).toHaveLength(26)
    expect(when).toMatchObject({ newyear: '1 ม.ค.', songkran: '13–15 เม.ย.', nurse: '12 พ.ค. และ 21 ต.ค.', sakura: '1 ม.ค. – 15 ก.พ.', sunflower: '1–31 ธ.ค.' })
  })

  test('the festivals of a year are in order', () => {
    const days = occasionsIn(2027).map((o) => o.day.getTime())
    expect(days).toEqual([...days].sort((a, b) => a - b))
    expect(occasionsIn(2027).find((o) => o.id === 'children')!.day.getDay()).toBe(6)
  })

  test('between festivals, what is in bloom', () => {
    expect(['2027-01-10', '2027-03-01', '2027-04-20', '2027-08-31', '2027-12-10'].map((d) => bloomOn(day(d)))).toEqual(['sakura', 'trumpet', 'ratcha', 'krachiao', 'sunflower'])
  })
})
