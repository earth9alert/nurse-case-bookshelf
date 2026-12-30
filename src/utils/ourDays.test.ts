import { describe, expect, test } from 'vitest'
import {
  celebrationOn, dateIn, dropDay, EMPTY_DAYS, fullTitle, isSealed, lettersOn, mergeOurDays, nextOf, openLetter, parseOurDays, putDay,
  type DayDraft, type OurDaysDoc,
} from './ourDays'
import { dayKey } from './shifts'

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h)
const love: DayDraft = { kind: 'anniversary', title: 'ของเรา', month: 2, day: 14, year: 2024 }
const mum: DayDraft = { kind: 'birthday', title: 'แม่', month: 5, day: 3, year: 1965 }
const written = at(2027, 1, 10).getTime()
const doc = putDay(EMPTY_DAYS, 'a', love, 'รักนะ', written)

describe('on the day', () => {
  test('the picture, the words and the years', () => {
    expect(celebrationOn(doc.days, at(2027, 2, 14))).toEqual({
      look: 'anniversary', title: 'สุขสันต์วันครบรอบของเรา', line: 'ครบ 3 ปีแล้ว ขอบคุณที่อยู่ข้างกันเสมอ', years: 3,
    })
    expect(celebrationOn(doc.days, at(2027, 2, 13, 23))).toBeNull()
    expect(celebrationOn(doc.days, at(2024, 2, 14))?.years).toBeNull()
  })

  test('a birthday never tells the age', () => {
    expect(celebrationOn(putDay(EMPTY_DAYS, 'm', mum).days, at(2027, 5, 3))).toMatchObject({ title: 'สุขสันต์วันเกิดแม่', line: 'ขอให้ปีนี้ใจดี และมีแต่เรื่องน่ายิ้ม', years: null })
  })

  test('two on one day: the birthday first, the other in the line', () => {
    const both = putDay(doc, 'm', { ...mum, month: 2, day: 14 })
    expect(celebrationOn(putDay(EMPTY_DAYS, 'c', { kind: 'ourday', title: 'วันแรกที่เจอกัน', month: 2, day: 14, year: null }).days, at(2027, 2, 14))?.title).toBe('วันแรกที่เจอกัน')
    expect(celebrationOn(both.days, at(2027, 2, 14))).toMatchObject({ look: 'birthday', line: 'วันนี้เป็นวันครบรอบของเราด้วย' })
  })

  test('29 February is on the 28th in other years', () => {
    const leap = { month: 2, day: 29 }
    expect([2027, 2028].map((y) => dayKey(dateIn(leap, y)))).toEqual(['2027-02-28', '2028-02-29'])
    expect(dayKey(nextOf(leap, at(2027, 3, 1)))).toBe('2028-02-29')
    expect(dayKey(nextOf(love, at(2027, 2, 14, 23)))).toBe('2027-02-14')
  })

  test('names are filled out only where a word is missing', () => {
    const name = (kind: DayDraft['kind'], title: string) => fullTitle({ kind, title })
    expect([name('birthday', 'แม่'), name('birthday', 'วันเกิดแม่'), name('anniversary', 'ครบรอบแต่งงาน'), name('anniversary', 'แต่งงาน'), name('ourday', 'สอบใบประกอบ')])
      .toEqual(['วันเกิดแม่', 'วันเกิดแม่', 'วันครบรอบแต่งงาน', 'วันครบรอบแต่งงาน', 'สอบใบประกอบ'])
  })
})

describe('the letter', () => {
  const on = (d: OurDaysDoc, date: Date) => lettersOn(d.days, date).map((l) => [l.key, l.opened])

  test('comes on its day and waits a week if not opened', () => {
    expect(on(doc, at(2027, 2, 13))).toEqual([])
    expect(on(doc, at(2027, 2, 14, 0))).toEqual([['2027-02-14', false]])
    expect(on(doc, at(2027, 2, 21))).toEqual([['2027-02-14', false]])
    expect(on(doc, at(2027, 2, 22))).toEqual([])
  })

  test('can be read again that day, then is gone until the next year', () => {
    const read = openLetter(doc, 'a', '2027-02-14')
    expect(on(read, at(2027, 2, 14))).toEqual([['2027-02-14', true]])
    expect(on(read, at(2027, 2, 15))).toEqual([])
    expect(on(read, at(2028, 2, 14))).toEqual([['2028-02-14', false]])
    expect([isSealed(doc.days[0]), isSealed(read.days[0])]).toEqual([true, false])
  })

  test('written just after the day is for next year, not for now', () => {
    const late = putDay(EMPTY_DAYS, 'a', love, 'ปีหน้า', at(2027, 2, 16).getTime())
    expect(on(late, at(2027, 2, 16))).toEqual([])
    expect(on(late, at(2028, 2, 14))).toEqual([['2028-02-14', false]])
  })

  test('of the end of December still waits in January', () => {
    const eve = putDay(EMPTY_DAYS, 'a', { ...love, month: 12, day: 30 }, 'รักนะ', written)
    expect(on(eve, at(2028, 1, 2))).toEqual([['2027-12-30', false]])
  })

  test('stays when the day is changed, and is sealed again when written anew', () => {
    const read = openLetter(doc, 'a', '2027-02-14')
    expect(putDay(read, 'a', { ...love, title: 'เรา' }).days[0]).toMatchObject({ note: 'รักนะ', opened: '2027-02-14', noteAt: written })
    expect(putDay(read, 'a', love, 'ใหม่').days[0]).toMatchObject({ note: 'ใหม่', opened: '' })
  })
})

describe('on two devices', () => {
  test('both lists are kept, and the later change of a day', () => {
    const phone = putDay(doc, 'b', mum, undefined, written + 5), pad = putDay(doc, 'a', { ...love, title: 'เรา' }, undefined, written + 9)
    const merged = mergeOurDays(phone, pad)
    expect(merged.days.map((d) => [d.id, d.title])).toEqual([['a', 'เรา'], ['b', 'แม่']])
    expect(new Set(mergeOurDays(pad, phone).days.map((d) => d.title))).toEqual(new Set(['เรา', 'แม่']))
  })

  test('a day deleted on one does not come back', () => {
    const gone = dropDay(doc, 'a', written + 1)
    expect(mergeOurDays(doc, gone).days).toEqual([])
    expect(mergeOurDays(gone, doc).days).toEqual([])
  })

  test('a letter opened on one is open on both, but not a newer letter', () => {
    const read = openLetter(doc, 'a', '2027-02-14'), renamed = putDay(doc, 'a', { ...love, title: 'เรา' }, undefined, written + 9)
    expect(mergeOurDays(read, renamed).days[0]).toMatchObject({ title: 'เรา', opened: '2027-02-14' })
    const anew = putDay(doc, 'a', love, 'ใหม่', written + 9)
    expect(mergeOurDays(read, anew).days[0]).toMatchObject({ note: 'ใหม่', opened: '' })
  })
})

test('a damaged document loses only what is broken', () => {
  const good = doc.days[0]
  const raw = { days: [good, { ...good, id: 'x', month: 13 }, { ...good, id: 'y', month: 4, day: 31 }, { ...good, id: 'z', title: ' ' }, null, { ...good, id: 'w', kind: 'party' }], gone: { q: 5, r: 'no' } }
  expect(parseOurDays(raw)).toEqual({ days: [good], gone: { q: 5 } })
  expect(parseOurDays('x')).toEqual(EMPTY_DAYS)
  expect(parseOurDays(JSON.parse(JSON.stringify(doc)))).toEqual(doc)
})
