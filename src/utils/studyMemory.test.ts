import { describe, expect, test } from 'vitest'
import type { SurgicalCase } from '../types/case'
import { buildDeck, cardsForCase, type Flashcard } from './flashcardDeck'
import { EMPTY_MEMORY, answered, dayNumber, dueIds, mergeMemory, nextIn, parseMemory, pickCards, type StudyMemory } from './studyMemory'

const day = (n: number, hour = 9) => new Date(2026, 11, 1 + n, hour)
const today = (n: number) => dayNumber(day(n))
const card = (id: string): Flashcard => ({ id, caseId: '', caseTitle: '', color: '', label: '', question: id, answer: [id], kind: 'section' })

describe('when a card comes back', () => {
  test('known each time it is due: after 2, 5, 12, 30, then 75 days', () => {
    let m: StudyMemory = EMPTY_MEMORY
    let at = 0
    for (const gap of [2, 5, 12, 30, 75, 75]) {
      m = answered(m, 'a', true, day(at))
      expect(m.cards.a.due - today(at)).toBe(gap)
      at += gap
    }
  })

  test('missed: tomorrow, and it starts over', () => {
    let m = answered(EMPTY_MEMORY, 'a', true, day(0))
    m = answered(m, 'a', true, day(2))
    m = answered(m, 'a', false, day(7))
    expect(m.cards.a).toMatchObject({ box: 0, due: today(8) })
    m = answered(m, 'a', true, day(8))
    expect(m.cards.a.due).toBe(today(10))
  })

  test('known before it is due changes nothing: going over a deck twice does not push it away', () => {
    const m = answered(EMPTY_MEMORY, 'a', true, day(0))
    expect(answered(m, 'a', true, day(0, 20))).toBe(m)
    expect(answered(m, 'a', true, day(1))).toBe(m)
    // Missed, then right in the same round: still tomorrow
    const missed = answered(EMPTY_MEMORY, 'b', false, day(0))
    expect(answered(missed, 'b', true, day(0))).toBe(missed)
  })

  test('the day turns at midnight here, not in London', () => {
    expect(dayNumber(new Date(2026, 11, 2, 0, 5)) - dayNumber(new Date(2026, 11, 1, 23, 55))).toBe(1)
    expect(dayNumber(new Date(2026, 11, 1, 0, 5))).toBe(dayNumber(new Date(2026, 11, 1, 23, 55)))
  })

  test('says beforehand how long until the card returns', () => {
    const m = answered(EMPTY_MEMORY, 'a', true, day(0))
    expect(nextIn(m, 'a', false, day(0))).toBe(1)
    expect(nextIn(m, 'new', true, day(0))).toBe(2)
    expect(nextIn(m, 'a', true, day(2))).toBe(5)
    expect(nextIn(m, 'a', true, day(1))).toBe(1)
  })
})

describe('choosing cards', () => {
  let m = answered(EMPTY_MEMORY, 'due', false, day(0))
  m = answered(m, 'later', true, day(4))
  m = answered(m, 'soon', false, day(4))

  test('due first, then new ones, then those coming up soonest', () => {
    const cards = ['later', 'new1', 'soon', 'due', 'new2'].map(card)
    expect(pickCards(cards, m, today(4)).map((c) => c.id)).toEqual(['due', 'new1', 'new2', 'soon', 'later'])
    expect(pickCards(cards, m, today(4), 2).map((c) => c.id)).toEqual(['due', 'new1'])
  })

  test('due today', () => {
    expect(dueIds(m, today(4))).toEqual(['due'])
    expect(dueIds(m, today(5)).sort()).toEqual(['due', 'soon'])
    expect(dueIds(EMPTY_MEMORY, today(0))).toEqual([])
  })
})

describe('on two devices', () => {
  const phone = answered(answered(EMPTY_MEMORY, 'a', true, day(0)), 'p', true, day(1))
  const ipad = answered(answered(EMPTY_MEMORY, 'a', false, day(1)), 'i', true, day(1))

  test('both are kept, and the newest answer to a card counts', () => {
    const merged = mergeMemory(phone, ipad)
    expect(Object.keys(merged.cards)).toEqual(['a', 'i', 'p'])
    expect(merged.cards.a.box).toBe(0)
    expect(mergeMemory(ipad, phone)).toEqual(merged)
    expect(JSON.stringify(mergeMemory(merged, merged))).toBe(JSON.stringify(merged))
  })
})

describe('reading it back', () => {
  test('the same text whatever order the database returns it in; damaged cards left out', () => {
    const doc = mergeMemory(answered(EMPTY_MEMORY, 'b', true, day(0)), answered(EMPTY_MEMORY, 'a', true, day(0)))
    const shuffled = { cards: Object.fromEntries(Object.entries(doc.cards).reverse().map(([k, v]) => [k, { at: v.at, due: v.due, box: v.box }])) }
    expect(JSON.stringify(parseMemory(shuffled))).toBe(JSON.stringify(doc))
    expect(parseMemory({ cards: { ok: { box: 1, due: 3, at: 4 }, a: null, b: { box: 9, due: 1, at: 1 }, c: { box: 1 } } }).cards).toEqual({ ok: { box: 1, due: 3, at: 4 } })
    for (const bad of [null, 5, [], { cards: [] }, { cards: 'x' }]) expect(parseMemory(bad)).toEqual(EMPTY_MEMORY)
  })
})

describe('cards made from a case', () => {
  const steps = ['ลงมีด', 'เปิด fascia', 'หา appendix', 'ผูก base', 'ตัด', 'เย็บปิด']
  const make = (list: string[]): SurgicalCase => ({
    id: 'c1', categoryId: '', title: 'Appendectomy', subtitle: '', color: '#000000', updatedAt: '', dx: 'x', operation: '', anatomy: '',
    roomSetup: '', equipment: { store: [], room: [], basket: [] }, positioning: '', draping: '', steps: list.join('\n'), images: {},
  })
  const idOf = (c: SurgicalCase, text: string) => cardsForCase(c).find((x) => x.kind === 'step' && x.question.includes(text))?.id

  test('a step keeps its card when another is added before it, and gets a new one when what follows changes', () => {
    const id = idOf(make(steps), 'ผูก base')
    expect(id).toBeTruthy()
    expect(idOf(make(['ตรวจสอบชื่อ', ...steps]), 'ผูก base')).toBe(id)
    expect(idOf(make(steps.map((s) => (s === 'ตัด' ? 'ตัดด้วย stapler' : s))), 'ผูก base')).not.toBe(id)
  })

  test('ids are never repeated, even when steps are', () => {
    const ids = cardsForCase(make(['นับของ', 'ปิดแผล', 'นับของ', 'ปิดแผล', 'นับของ'])).map((c) => c.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  test('a deck asks about a couple of steps, plus every one that is due', () => {
    const c = make(steps)
    const stepsIn = (m: StudyMemory, n: number) => buildDeck([c], m, today(n)).filter((x) => x.kind === 'step')
    expect(stepsIn(EMPTY_MEMORY, 0)).toHaveLength(2)
    let m = EMPTY_MEMORY
    for (const x of cardsForCase(c).filter((y) => y.kind === 'step').slice(0, 4)) m = answered(m, x.id, false, day(0))
    const due = dueIds(m, today(1))
    const deck = buildDeck([c], m, today(1))
    expect(deck.slice(0, 4).map((x) => x.id).sort()).toEqual(due.sort())
  })
})
