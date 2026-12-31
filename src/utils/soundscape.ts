/**
 * Sounds to fall asleep to, made from noise on the device: nothing to download, and they work
 * offline. Each one is a loop that sinks to near silence at its ends, because an iPhone leaves a
 * tiny gap where a loop starts over; there it is not heard.
 */
export type SoundId = 'rain' | 'waves' | 'wind'

export const SOUND_RATE = 24_000
export const SOUND_SECONDS = 120

const { exp, sin, cos, tan, PI, min, max, tanh, floor, sqrt } = Math
const smooth = (a: number, b: number, v: number) => { const t = min(max((v - a) / (b - a), 0), 1); return t * t * (3 - 2 * t) }

/** Numbers from 0 to 1 that come out the same every time */
function dice(seed: number) {
  let s = seed >>> 0 || 1
  return () => {
    s ^= s << 13
    s >>>= 0
    s ^= s >>> 17
    s ^= s << 5
    s >>>= 0
    return s / 4294967296
  }
}

/**
 * Low-pass, band-pass and high-pass in one (Andrew Simper's state-variable filter, which stays calm
 * near the top of the range); the pitch can move while it runs
 */
class Filter {
  low = 0
  band = 0
  private k: number
  private a1 = 0
  private a2 = 0
  private a3 = 0
  private s1 = 0
  private s2 = 0
  constructor(hz: number, q = 0.7) {
    this.k = 1 / q
    this.tune(hz)
  }
  tune(hz: number) {
    const g = tan((PI * hz) / SOUND_RATE)
    this.a1 = 1 / (1 + g * (g + this.k))
    this.a2 = g * this.a1
    this.a3 = g * this.a2
  }
  run(x: number): number {
    const v = x - this.s2
    this.band = this.a1 * this.s1 + this.a2 * v
    this.low = this.s2 + this.a2 * this.s1 + this.a3 * v
    this.s1 = 2 * this.band - this.s1
    this.s2 = 2 * this.low - this.s2
    return x - this.k * this.band - this.low
  }
}

/** Fills the two sides from one sample to another */
type Voice = (left: Float32Array, right: Float32Array, from: number, to: number) => void

/** Falls away at both ends of the loop */
const breath = (t: number) => 0.1 + 0.9 * smooth(0, 6, t) * smooth(SOUND_SECONDS, SOUND_SECONDS - 6, t)

/** Steady rain on leaves: a soft hiss, and drops that can be told apart */
function rain(): Voice {
  const roll = dice(4021)
  const bed = [0, 1].map(() => ({ hiss: new Filter(2600, 0.6), cut: new Filter(520, 0.7), deep: new Filter(240, 0.7) }))
  const drops: { left: number; right: number; at: number; pitch: number; fade: number; gain: number }[] = []
  return (left, right, from, to) => {
    for (let i = from; i < to; i++) {
      const t = i / SOUND_RATE
      let l = 0, r = 0
      const heavy = 0.82 + 0.18 * sin(t * 0.21) * sin(t * 0.083 + 1)
      for (let c = 0; c < 2; c++) {
        const b = bed[c], white = roll() * 2 - 1
        b.hiss.run(white)
        const high = b.cut.run(b.hiss.low)
        b.deep.run(white)
        const v = high * 0.62 + b.deep.low * 0.9
        if (c) r = v
        else l = v
      }
      // About 42 drops a second, near ones louder
      if (roll() < 42 / SOUND_RATE) {
        const pan = roll(), near = roll() ** 5
        drops.push({ left: sqrt(1 - pan), right: sqrt(pan), at: 0, pitch: (900 + 2600 * roll()) * (1 - 0.35 * near), fade: 130 + 260 * roll(), gain: 0.05 + 0.3 * near })
      }
      for (let d = drops.length - 1; d >= 0; d--) {
        const p = drops[d], s = p.at / SOUND_RATE
        const a = exp(-s * p.fade) * p.gain * smooth(0, 0.0012, s) * sin(2 * PI * p.pitch * s * (1 + 3 * s))
        l += a * p.left
        r += a * p.right
        if (++p.at > SOUND_RATE * 0.045) drops.splice(d, 1)
      }
      const level = heavy * breath(t)
      left[i] = l * level
      right[i] = r * level
    }
  }
}

/** Waves on a sand beach: each one swells, breaks and runs back through the sand */
function waves(): Voice {
  const roll = dice(977)
  const list: { at: number; size: number; pan: number }[] = []
  for (let t = 1.2; t < SOUND_SECONDS - 13;) {
    list.push({ at: t, size: 0.62 + 0.38 * roll(), pan: 0.3 + 0.4 * roll() })
    t += 7.6 + 3.6 * roll()
  }
  const side = [0, 1].map(() => ({ foam: new Filter(900, 0.6), body: new Filter(420, 0.7), deep: new Filter(110, 0.7), thin: new Filter(1500, 0.6) }))
  return (left, right, from, to) => {
    const near = list.filter((w) => w.at < to / SOUND_RATE && w.at + 13 > from / SOUND_RATE)
    let swell = 0, crash = [0, 0], back = [0, 0]
    for (let i = from; i < to; i++) {
      const t = i / SOUND_RATE
      if (i === from || i % 32 === 0) {
        swell = 0
        crash = [0, 0]
        back = [0, 0]
        for (const w of near) {
          const s = t - w.at
          if (s <= 0 || s >= 13) continue
          swell += w.size * smooth(0, 3.6, s) * smooth(7.5, 3.8, s)
          const c = w.size * smooth(2.7, 4, s) * exp(-max(0, s - 4) * 0.62), b = w.size * smooth(4.2, 6.4, s) * smooth(12.8, 6.6, s)
          for (const k of [0, 1]) {
            const p = k ? w.pan : 1 - w.pan
            crash[k] += c * (0.55 + 0.9 * p)
            back[k] += b * (0.55 + 0.9 * (1 - p))
          }
        }
        side.forEach((f, k) => { f.foam.tune(420 + 2700 * min(crash[k], 1)); f.body.tune(180 + 420 * min(swell, 1)) })
      }
      for (let c = 0; c < 2; c++) {
        const f = side[c], white = roll() * 2 - 1
        f.foam.run(white)
        f.body.run(white)
        f.deep.run(white)
        const thin = f.thin.run(white)
        const v = f.foam.low * crash[c] * 0.95 + f.body.low * swell * 0.62 + f.deep.low * (0.14 + 0.9 * swell) + thin * back[c] * 0.05
        const level = 0.25 + 0.75 * smooth(0, 1.2, t) * smooth(SOUND_SECONDS, SOUND_SECONDS - 1.2, t)
        if (c) right[i] = v * level
        else left[i] = v * level
      }
    }
  }
}

/** Wind through trees far away */
function wind(): Voice {
  const roll = dice(65537)
  const side = [0, 1].map((c) => ({ a: new Filter(320, 2.2), b: new Filter(620, 2.6), leaf: new Filter(2400, 0.8), turn: c * 1.3 }))
  return (left, right, from, to) => {
    for (let i = from; i < to; i++) {
      const t = i / SOUND_RATE, w = (2 * PI * t) / SOUND_SECONDS
      const gust = 0.5 + 0.28 * sin(w * 5) + 0.22 * sin(w * 11 + 2)
      for (let c = 0; c < 2; c++) {
        const s = side[c], white = roll() * 2 - 1
        if (i % 64 === 0) {
          s.a.tune(230 + 190 * gust + 40 * sin(w * 23 + s.turn))
          s.b.tune(470 + 420 * gust + 60 * cos(w * 17 + s.turn))
        }
        s.a.run(white)
        s.b.run(white)
        s.leaf.run(white)
        const v = (s.a.band * 0.5 + s.b.band * 0.26 * gust + s.leaf.band * 0.05 * gust * gust) * (0.42 + 0.7 * gust) * breath(t)
        if (c) right[i] = v
        else left[i] = v
      }
    }
  }
}

const VOICES: Record<SoundId, () => Voice> = { rain, waves, wind }
/** Brings each sound to about the same loudness */
const GAIN: Record<SoundId, number> = { rain: 1, waves: 1, wind: 1 }

/** Makes a sound piece by piece, so that the page can breathe in between; returns the samples, left and right by turns */
export function* makeSound(id: SoundId): Generator<number, Int16Array> {
  const total = SOUND_RATE * SOUND_SECONDS, piece = SOUND_RATE / 2
  const voice = VOICES[id](), left = new Float32Array(total), right = new Float32Array(total)
  for (let from = 0; from < total; from += piece) {
    voice(left, right, from, min(from + piece, total))
    yield (from + piece) / total
  }
  const out = new Int16Array(total * 2), gain = GAIN[id]
  for (let i = 0; i < total; i++) {
    out[i * 2] = floor(tanh(left[i] * gain) * 32_000)
    out[i * 2 + 1] = floor(tanh(right[i] * gain) * 32_000)
  }
  return out
}

/** A WAV file of the samples (all bytes, header first) */
export function wavOf(samples: Int16Array): ArrayBuffer {
  const bytes = samples.length * 2, buffer = new ArrayBuffer(44 + bytes), v = new DataView(buffer)
  const text = (at: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(at + i, s.charCodeAt(i)) }
  text(0, 'RIFF')
  v.setUint32(4, 36 + bytes, true)
  text(8, 'WAVEfmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true)
  v.setUint16(22, 2, true)
  v.setUint32(24, SOUND_RATE, true)
  v.setUint32(28, SOUND_RATE * 4, true)
  v.setUint16(32, 4, true)
  v.setUint16(34, 16, true)
  text(36, 'data')
  v.setUint32(40, bytes, true)
  new Int16Array(buffer, 44).set(samples)
  return buffer
}
