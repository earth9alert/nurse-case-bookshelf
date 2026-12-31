import { afterEach, describe, expect, test } from 'vitest'
import {
  applyShiftTimes, BLANK_PAY, computeMonthPay, currentTimes, DEFAULT_PAY, endChoices, isBlankPay, parseExtrasMap, parseSettings, ratesFor,
  setRateForAll, setRateFrom, shiftOn, timeFromClock, USUAL_TIMES, usualEnd, type ShiftTimes,
} from './shifts'
import { buildIcs } from './ics'
import { eveningMessage, leadMessage } from '../../api/_messages'

const EIGHT: ShiftTimes = { morning: { start: 8, end: 16 }, afternoon: { start: 16, end: 24 }, night: { start: 24, end: 32 } }
const DAY = '2027-01-05'

afterEach(() => applyShiftTimes())

describe('a ward with other hours', () => {
  test('the usual hours are untouched until others are chosen', () => {
    applyShiftTimes(undefined)
    expect(currentTimes()).toEqual(USUAL_TIMES)
    expect([shiftOn('morning').time, shiftOn('afternoon').time, shiftOn('night').time]).toEqual(['07.00–18.00', '18.00–24.00', '24.00–07.00'])
    expect([endChoices('morning'), endChoices('afternoon'), endChoices('night')]).toEqual([
      ['18:00', '17:00', '16:00'], ['00:00', '23:00', '01:00'], ['07:00', '08:00', '09:00'],
    ])
  })

  test('hours, end times and the calendar follow them', () => {
    applyShiftTimes(EIGHT)
    expect(shiftOn('night').time).toBe('24.00–08.00')
    expect(usualEnd('morning')).toBe('16:00')
    expect(endChoices('night')).toEqual(['08:00', '09:00', '10:00'])
    expect(computeMonthPay([DAY], { [DAY]: ['morning', 'afternoon'] }, {}, BLANK_PAY).hours).toBe(16)
    // An early leave noted on a day is kept only while it differs from the usual end
    expect(parseExtrasMap({ [DAY]: { ends: { morning: '16:00', night: '07:00' } } })).toEqual({ [DAY]: { ends: { night: '07:00' } } })
    const { text } = buildIcs({ [DAY]: ['morning'] }, {}, { keys: [DAY], remindMinutes: 0, includeOff: false, caseTitle: () => undefined })
    expect(text).toMatch(/DTSTART[^\r\n]*20270105T(080000|010000Z)/)
  })

  test('half hours count to the minute', () => {
    applyShiftTimes({ ...EIGHT, morning: { start: 7.5, end: 15.75 } })
    expect(shiftOn('morning').time).toBe('07.30–15.45')
    const at = (h: number, m: number) => computeMonthPay([DAY], { [DAY]: ['morning'] }, {}, BLANK_PAY, new Date(2027, 0, 5, h, m)).hours
    expect([at(15, 44), at(15, 45)]).toEqual([0, 8.25])
  })

  test('clock times read as the hours of that shift', () => {
    expect(timeFromClock('afternoon', '16:00', '00:00')).toEqual({ start: 16, end: 24 })
    expect(timeFromClock('night', '00:00', '08:00')).toEqual({ start: 24, end: 32 })
    expect(timeFromClock('night', '19:00', '07:00')).toEqual({ start: 19, end: 31 })
    expect(timeFromClock('morning', '16:00', '20:00')).toBeNull()
    expect(timeFromClock('morning', '08:00', '08:00')).toBeNull()
    expect(timeFromClock('morning', '', '16:00')).toBeNull()
  })

  test('what is saved comes back, and what makes no sense falls back to the usual', () => {
    expect(parseSettings({ times: EIGHT }).times).toEqual(EIGHT)
    expect(parseSettings({}).times).toBeUndefined()
    expect(parseSettings({ times: { morning: { start: 'x', end: 9 }, night: { start: 24, end: 99 } } }).times).toEqual(USUAL_TIMES)
  })

  test('reminders say the hours of that roster', () => {
    const row = { endpoint: '', p256dh: '', auth: '', day: DAY, codes: ['morning' as const], lead_minutes: 60, cases: null }
    const now = Date.parse(`${DAY}T07:00:00+07:00`)
    expect(leadMessage({ ...row, kind: 'lead', times: EIGHT }, now)?.body).toContain('08.00')
    expect(leadMessage({ ...row, kind: 'lead', times: { morning: 'nonsense' } }, Date.parse(`${DAY}T06:00:00+07:00`))?.body).toContain('07.00')
    expect(eveningMessage({ ...row, kind: 'evening', times: EIGHT })?.body).toContain('08.00')
  })
})

describe('pay on a friend’s roster', () => {
  test('starts empty, never with another ward’s rates', () => {
    expect(parseSettings({}, BLANK_PAY).pay).toEqual(BLANK_PAY)
    expect(isBlankPay(parseSettings({}, BLANK_PAY).pay)).toBe(true)
    expect(isBlankPay(DEFAULT_PAY)).toBe(false)
    expect(isBlankPay(setRateFrom(BLANK_PAY, '2027-01', 'nightBonus', 300))).toBe(false)
  })

  test('the first figures go for every month, later ones from their month on', () => {
    const first = setRateForAll(BLANK_PAY, 'baseSalary', 20000)
    expect(ratesFor(first, '2020-01').baseSalary).toBe(20000)
    const raised = setRateFrom(first, '2027-03', 'baseSalary', 21000)
    expect([ratesFor(raised, '2027-02').baseSalary, ratesFor(raised, '2027-03').baseSalary]).toEqual([20000, 21000])
    expect(setRateForAll(raised, 'baseSalary', 22000)).toEqual({ ...BLANK_PAY, baseSalary: 22000 })
  })
})
