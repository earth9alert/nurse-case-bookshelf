import { describe, expect, test } from 'vitest'
import { daylight, homeSpot, sunAt, sunTimes } from './daylight'

const BANGKOK = { lat: 13.75, lon: 100.5 }
/** A moment by the clock in Thailand, wherever the tests run */
const thai = (text: string) => Date.parse(`${text}:00+07:00`)
const minutesOff = (a: number, b: number) => Math.abs(a - b) / 60_000

describe('the sun over the tank', () => {
  test('rises and sets when the almanac says', () => {
    // Published by Open-Meteo for Bangkok, 23 December 2026: 06:37 and 17:56
    const rise = thai('2026-12-23T06:37'), set = thai('2026-12-23T17:56')
    expect(sunAt(rise - 180_000, BANGKOK).height).toBeLessThan(-0.833)
    expect(sunAt(rise + 180_000, BANGKOK).height).toBeGreaterThan(-0.833)
    expect(sunAt(set - 180_000, BANGKOK).height).toBeGreaterThan(-0.833)
    expect(sunAt(set + 180_000, BANGKOK).height).toBeLessThan(-0.833)
  })

  test('finds both times within the day of the device', () => {
    const noon = new Date(2026, 5, 21, 12).getTime()
    const here = homeSpot(new Date(noon).getTimezoneOffset())
    const times = sunTimes(noon, here)!
    expect(new Date(times.rise).getDate()).toBe(21)
    expect(times.set - times.rise).toBeGreaterThan(12.5 * 3_600_000)
    expect(minutesOff((times.set + times.rise) / 2, noon)).toBeLessThan(45)
    if (new Date(noon).getTimezoneOffset() === -420) {
      const today = sunTimes(thai('2026-12-23T12:00'), BANGKOK)!
      expect(minutesOff(today.rise, thai('2026-12-23T06:37'))).toBeLessThan(1)
      expect(minutesOff(today.set, thai('2026-12-23T17:56'))).toBeLessThan(1)
    }
    // The far north has no sunset in June
    expect(sunTimes(noon, { lat: 80, lon: here.lon })).toBeNull()
  })

  test('the tank goes through a whole day', () => {
    const at = (clock: string) => daylight('auto', thai(`2026-12-23T${clock}`), BANGKOK)
    expect(at('12:00')).toMatchObject({ dark: 0, gold: 0 })
    expect(at('00:00')).toMatchObject({ dark: 1, gold: 0 })
    expect(at('19:00').dark).toBe(1)
    expect(at('17:40').gold).toBeGreaterThan(0.9)
    expect(at('07:00').gold).toBeGreaterThan(0.9)
    expect(at('07:00').side).toBe(-0.93)
    expect(at('17:40').side).toBe(0.93)
    // No jumps: a minute never changes much
    for (let m = 0; m < 1440; m++) {
      const a = daylight('auto', thai('2026-12-23T00:00') + m * 60_000, BANGKOK), b = daylight('auto', thai('2026-12-23T00:00') + (m + 1) * 60_000, BANGKOK)
      expect(Math.max(Math.abs(a.dark - b.dark), Math.abs(a.gold - b.gold), Math.abs(a.side - b.side))).toBeLessThan(0.06)
    }
  })

  test('the lamp set by hand wins over the sun', () => {
    expect(daylight('day', thai('2026-12-23T00:00'), BANGKOK)).toMatchObject({ dark: 0, gold: 0 })
    expect(daylight('night', thai('2026-12-23T12:00'), BANGKOK)).toMatchObject({ dark: 1, gold: 0 })
  })

  test('without a place it is Bangkok, or the middle of the time zone', () => {
    expect(homeSpot(-420)).toEqual(BANGKOK)
    expect(homeSpot(-540).lon).toBe(135)
  })
})
