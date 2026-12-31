import { describe, expect, it } from 'vitest'
import { makeSound, SOUND_RATE, SOUND_SECONDS, wavOf, type SoundId } from './soundscape'

const make = (id: SoundId) => {
  const steps = makeSound(id)
  for (;;) { const r = steps.next(); if (r.done) return r.value }
}
/** Loudness of a stretch, 0–1 */
const level = (s: Int16Array, from: number, to: number) => {
  let sum = 0
  const a = Math.floor(from * SOUND_RATE) * 2, b = Math.floor(to * SOUND_RATE) * 2
  for (let i = a; i < b; i++) sum += (s[i] / 32768) ** 2
  return Math.sqrt(sum / (b - a))
}

describe.each<SoundId>(['rain', 'waves', 'wind'])('the sound of %s', (id) => {
  const s = make(id)
  it('fills the loop without cutting off its tops, at a loudness like the others', () => {
    expect(s).toHaveLength(SOUND_RATE * SOUND_SECONDS * 2)
    expect(s.reduce((m, v) => Math.max(m, Math.abs(v)), 0)).toBeLessThan(31_000)
    const mid = level(s, 20, 100)
    expect(mid).toBeGreaterThan(0.06)
    expect(mid).toBeLessThan(0.16)
  })
  it('is almost silent where the loop starts over', () => {
    const mid = level(s, 20, 100)
    expect(level(s, 0, 0.25)).toBeLessThan(mid * 0.2)
    expect(level(s, SOUND_SECONDS - 0.25, SOUND_SECONDS)).toBeLessThan(mid * 0.2)
  })
})

it('a WAV file has its header and all the samples', () => {
  const file = wavOf(new Int16Array([1, -2, 3, -4])), v = new DataView(file)
  expect(file.byteLength).toBe(52)
  expect(new TextDecoder().decode(new Uint8Array(file, 0, 4))).toBe('RIFF')
  expect(v.getUint32(40, true)).toBe(8)
  expect(v.getInt16(46, true)).toBe(-2)
})
