import { describe, expect, it } from 'vitest'
import { DEFAULT_SLEEP_PREFS, nightPlans, parseSleepPrefs, sleepLine, spanOf, stepAt, workRuns, type NightPlan, type SlotKind } from './sleepPlan'
import type { ShiftMap } from './shifts'

const at = (s: string) => new Date(s)
const plans = (shifts: ShiftMap, now = '2027-01-10T10:00', prefs = DEFAULT_SLEEP_PREFS, extras = {}) => nightPlans(shifts, extras, at(now), 30, prefs)
const span = (p: NightPlan, kind: SlotKind) => { const s = p.slots.find((x) => x.kind === kind); return s ? spanOf(s) : null }

describe('nightPlans', () => {
  it('one night with a free day before and after', () => {
    const [p, ...rest] = plans({ '2027-01-10': ['night'] })
    expect(rest).toEqual([])
    expect(span(p, 'nap')).toBe('15.30–17.00')
    expect(span(p, 'go')).toBe('23.30–24.00')
    expect(span(p, 'coffee')).toBe('02.00')
    expect(span(p, 'break')).toBe('02.00–04.00')
    expect(span(p, 'home')).toBe('07.00–07.30')
    // The last night for now: a short sleep, then bed at the usual time
    expect(span(p, 'sleep')).toBe('08.00–10.00')
    expect(span(p, 'bed')).toBe('22.00')
  })

  it('nights in a row: a full day of sleep between them, topped up in the evening', () => {
    const [a, b] = plans({ '2027-01-10': ['night'], '2027-01-11': ['night'] })
    expect(a.again).toBe(true)
    expect(span(a, 'sleep')).toBe('08.00–15.00')
    expect(span(a, 'bed')).toBeNull()
    expect(span(b, 'nap')).toBe('20.30–22.00')
    expect(b.again).toBe(false)
    expect(span(b, 'sleep')).toBe('08.00–10.00')
  })

  it('a day shift before: the evening nap that fits', () => {
    const [p] = plans({ '2027-01-10': ['morning', 'night'] })
    expect(p.run.codes).toEqual(['night'])
    expect(span(p, 'nap')).toBe('19.30–22.00')
  })

  it('a day shift that ran late leaves room for a shorter nap only', () => {
    const [p] = plans({ '2027-01-10': ['morning', 'night'] }, '2027-01-10T10:00', DEFAULT_SLEEP_PREFS, { '2027-01-10': { ends: { morning: '20:00' } } })
    expect(span(p, 'nap')).toBe('21.15–22.45')
  })

  it('afternoon straight into night: a nap before the afternoon starts', () => {
    const [p] = plans({ '2027-01-10': ['afternoon', 'night'] })
    expect(p.hours).toBe(13)
    expect(span(p, 'nap')).toBe('15.00–16.30')
    expect(p.slots.find((s) => s.kind === 'break')!.how).toContain('2–3 ชั่วโมง')
  })

  it('a whole day through to the morning has no room for a nap before it', () => {
    const [p] = plans({ '2027-01-10': ['morning', 'afternoon', 'night'] }, '2027-01-10T05:00', DEFAULT_SLEEP_PREFS, { '2027-01-10': { ends: { morning: '18:00' } } })
    expect(p.hours).toBe(24)
    expect(span(p, 'nap')).toBeNull()
  })

  it('night straight into morning: bed that evening', () => {
    const [p] = plans({ '2027-01-10': ['night'], '2027-01-11': ['morning'] })
    expect(p.hours).toBe(18)
    expect(span(p, 'sleep')).toBe('19.00–03.00')
    expect(span(p, 'coffee')).toBe('13.00')
  })

  it('an afternoon shift the same day: sleeps until it is time to get ready', () => {
    const [p] = plans({ '2027-01-10': ['night'], '2027-01-11': ['afternoon'] })
    expect(p.again).toBe(false)
    expect(span(p, 'sleep')).toBe('08.00–15.00')
  })

  it('a morning shift the day after: to bed early enough for eight hours', () => {
    const [p] = plans({ '2027-01-10': ['night'], '2027-01-12': ['morning'] })
    expect(span(p, 'sleep')).toBe('08.00–10.00')
    expect(span(p, 'bed')).toBe('21.30')
  })

  it('keeps last night’s plan until that sleep is over', () => {
    const shifts: ShiftMap = { '2027-01-09': ['night'] }
    expect(plans(shifts, '2027-01-10T09:00')).toHaveLength(1)
    expect(plans(shifts, '2027-01-10T10:30')).toHaveLength(0)
  })

  it('every plan is in order, and no sleep meets work', () => {
    const codes = [['morning'], ['afternoon'], ['night'], ['morning', 'night'], ['afternoon', 'night'], ['off'], ['morning', 'afternoon']] as const
    let seed = 7
    const dice = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    for (let round = 0; round < 300; round++) {
      const shifts: ShiftMap = {}
      for (let d = 8; d < 24; d++) shifts[`2027-01-${String(d).padStart(2, '0')}`] = [...codes[Math.floor(dice() * codes.length)]]
      const now = at('2027-01-10T10:00'), runs = workRuns(shifts, {}, now)
      for (const p of nightPlans(shifts, {}, now, 45, { coffee: true, settle: 60 })) {
        for (const s of p.slots) {
          expect(s.to).toBeGreaterThanOrEqual(s.from)
          if (s.kind === 'nap' || s.kind === 'sleep') {
            expect(s.to - s.from).toBeGreaterThanOrEqual(20 * 60_000)
            for (const r of runs) expect(s.to <= r.start - 45 * 60_000 || s.from >= r.end + 45 * 60_000).toBe(true)
          }
        }
        expect([...p.slots].sort((a, b) => a.from - b.from).map((s) => s.kind)).toEqual(p.slots.map((s) => s.kind))
      }
    }
  })
})

describe('what to say', () => {
  const shifts: ShiftMap = { '2027-01-10': ['night'] }
  it('the step of the moment, and the one to come', () => {
    const [p] = plans(shifts)
    expect(stepAt(p, +at('2027-01-10T15:00'))).toMatchObject({ now: false, slot: { kind: 'nap' } })
    expect(stepAt(p, +at('2027-01-10T16:00'))).toMatchObject({ now: true, slot: { kind: 'nap' } })
    expect(stepAt(p, +at('2027-01-11T00:30'))).toMatchObject({ now: false, slot: { kind: 'coffee' } })
    expect(stepAt(p, +at('2027-01-11T08:30'))).toMatchObject({ now: true, slot: { kind: 'sleep' } })
  })
  it('one line for the home screen', () => {
    expect(sleepLine(plans(shifts), +at('2027-01-10T10:00'))?.text).toBe('งีบ 15.30–17.00 กาแฟได้ถึง 02.00')
    expect(sleepLine(plans(shifts, '2027-01-11T07:10'), +at('2027-01-11T07:10'))?.text).toBe('นอนสั้น 08.00–10.00')
    expect(sleepLine(plans({ '2027-01-14': ['night'] }), +at('2027-01-10T10:00'))).toBeNull()
  })
  it('settings that make no sense fall back', () => {
    expect(parseSleepPrefs({ coffee: 'x', settle: 7 })).toEqual(DEFAULT_SLEEP_PREFS)
    expect(parseSleepPrefs({ coffee: false, settle: 60 })).toEqual({ coffee: false, settle: 60 })
    expect(plans(shifts, '2027-01-10T10:00', { coffee: false, settle: 30 })[0].slots.some((s) => s.kind === 'coffee')).toBe(false)
  })
})
