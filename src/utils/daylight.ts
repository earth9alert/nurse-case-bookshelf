import type { LightId } from './aquarium'

/** What the sun is doing over the tank */
export interface Daylight {
  /** 0 in full day, 1 in full night */
  dark: number
  /** The gold of the hour after sunrise and before sunset, 0–1 */
  gold: number
  /** Which side the light comes from: −1 the morning's, 1 the evening's */
  side: number
}
export interface Spot { lat: number; lon: number }

const RAD = Math.PI / 180
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi)
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }

/** Bangkok, unless the clock of the device belongs to another part of the world */
export function homeSpot(offsetMinutes = new Date().getTimezoneOffset()): Spot {
  return { lat: 13.75, lon: offsetMinutes === -420 ? 100.5 : -offsetMinutes / 4 }
}

/** Where the sun stands: degrees above the horizon, and how far east (−1) or west (1). Good to a minute or two. */
export function sunAt(at: number, { lat, lon }: Spot): { height: number; side: number } {
  const d = at / 86_400_000 - 10_957.5
  const g = (357.529 + 0.98560028 * d) * RAD
  const l = (280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD
  const e = 23.439 * RAD
  const dec = Math.asin(Math.sin(e) * Math.sin(l))
  const ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l))
  const hour = ((18.697374558 + 24.06570982441908 * d) * 15 + lon) * RAD - ra
  const up = Math.sin(lat * RAD) * Math.sin(dec) + Math.cos(lat * RAD) * Math.cos(dec) * Math.cos(hour)
  return { height: Math.asin(up) / RAD, side: Math.sin(hour) }
}

/** The light in the tank: the real sun of this minute, or the lamp set by hand */
export function daylight(light: LightId, at: number, spot: Spot): Daylight {
  if (light !== 'auto') return { dark: light === 'night' ? 1 : 0, gold: 0, side: -0.93 }
  const { height, side } = sunAt(at, spot)
  return {
    dark: 1 - smooth(-9, 3, height),
    gold: smooth(-7, 0.5, height) * (1 - smooth(4, 20, height)),
    side: clamp(side, -0.93, 0.93),
  }
}

/** Sunrise and sunset of the day `at` is in, by the clock of the device. Null where the sun does not do both. */
export function sunTimes(at: number, spot: Spot): { rise: number; set: number } | null {
  const from = new Date(at).setHours(0, 0, 0, 0)
  let rise = 0, set = 0, was = sunAt(from, spot).height > -0.833
  for (let m = 1; m <= 1440; m++) {
    const t = from + m * 60_000, up = sunAt(t, spot).height > -0.833
    // It happened within the minute before
    if (up && !was) rise = t - 30_000
    if (!up && was) set = t - 30_000
    was = up
  }
  return rise && set ? { rise, set } : null
}
