import { describe, expect, test } from 'vitest'
import { occasionsIn } from './calendar'
import { accentOf, LOOKS, phaseAt, skyOf, whenLabel, type Mood, type Phase } from './looks'

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const light = (hex: string) => {
  const [r, g, b] = channels(hex).map((v) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4 })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
const blend = (a: string, b: string, t: number) => `#${channels(a).map((v, i) => Math.round(v + (channels(b)[i] - v) * t).toString(16).padStart(2, '0')).join('')}`

describe('words can be read', () => {
  test('on every sky, from the top down to where they end', () => {
    for (const mood of ['clear', 'mist', 'warm', 'monsoon'] as Mood[]) for (const phase of ['dawn', 'day', 'dusk', 'night'] as Phase[]) for (const dark of [false, true]) {
      const s = skyOf(mood, phase, dark)
      for (let t = 0; t <= 1; t += 0.1) expect(contrast(s.ink, blend(s.top, s.mid, t)), `${mood} ${phase} ${dark} ${t}`).toBeGreaterThan(4.5)
    }
  })

  test('in the accent of every look, by day and in dark mode', () => {
    for (const [id, { hue, chroma }] of Object.entries(LOOKS)) {
      const day = accentOf(hue, chroma, false), night = accentOf(hue, chroma, true)
      expect(contrast(day['--accent-dark'], '#ffffff'), id).toBeGreaterThan(4.5)
      expect(contrast(day['--accent-dark'], day['--accent-soft']), id).toBeGreaterThan(4.5)
      expect(contrast(day['--accent'], '#ffffff'), id).toBeGreaterThan(3)
      expect(contrast(night['--accent'], '#1b2531'), id).toBeGreaterThan(4.5)
      expect(contrast(night['--accent-dark'], '#1b2531'), id).toBeGreaterThan(4.5)
      expect(contrast(night['--accent'], night['--accent-soft']), id).toBeGreaterThan(4.5)
      for (const set of [day, night]) for (const k of ['--brand', '--brand-light']) expect(contrast(set[k], '#ffffff'), `${id} ${k}`).toBeGreaterThan(k === '--brand' ? 4.5 : 3)
    }
  })
})

test('the light follows the sun over Bangkok', () => {
  const spot = { lat: 13.75, lon: 100.5 }
  // 30 December: sunrise 06.41, sunset 18.00 (Thai time is UTC+7, whatever clock this runs on)
  const at = (h: number, m: number) => phaseAt(new Date(Date.UTC(2026, 11, 30, h - 7, m)), spot)
  expect([at(5, 30), at(6, 15), at(7, 0), at(12, 0), at(16, 30), at(17, 30), at(18, 20), at(19, 0), at(23, 59)])
    .toEqual(['night', 'dawn', 'dawn', 'day', 'day', 'dusk', 'dusk', 'night', 'night'])
})

test('says how long until the day, and names it on the day', () => {
  const newYear = occasionsIn(2027).find((o) => o.id === 'newyear')!
  const phansa = occasionsIn(2027).find((o) => o.id === 'phansa')!
  expect([new Date(2026, 11, 30, 20), new Date(2026, 11, 31, 23), new Date(2027, 0, 1)].map((d) => whenLabel(newYear, d))).toEqual(['ปีใหม่ อีก 2 วัน', 'พรุ่งนี้ปีใหม่', 'สวัสดีปีใหม่ 2570'])
  expect([new Date(2027, 6, 18), new Date(2027, 6, 19)].map((d) => whenLabel(phansa, d))).toEqual(['วันอาสาฬหบูชา', 'วันเข้าพรรษา'])
})
