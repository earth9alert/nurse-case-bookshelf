import { skyOf, type Mood, type Phase, type Sky } from './looks'

/**
 * The brushes the season pictures are painted with. Everything is drawn in code on a canvas, in units
 * where the land under the words is 130 high: x runs from the middle, y from the bottom edge up (negative).
 */

export type Ctx = CanvasRenderingContext2D

export interface View {
  /** Size of the picture, and of the land under the words, in CSS pixels */
  width: number
  height: number
  land: number
  mood: Mood
  phase: Phase
  dark: boolean
  /** Age of the moon, 0 to 1: new at 0, full at a half */
  moon: number
  /** Raining outside right now */
  wet: boolean
  /** The date, for the year in lights */
  date: Date
  /** Years since the first one, in lights on an anniversary */
  years?: number | null
  /** For the clouds and the stars */
  seed: number
}

export interface Stage extends View {
  c: Ctx
  /** Width, and the top edge, in units */
  w: number
  top: number
  sky: Sky
  night: boolean
  /** Lamps and candles are the light: dusk and night */
  lamps: boolean
  /** A colour of full daylight as it looks in this light, and through `haze` (0–1) of air */
  lit: (hex: string, haze?: number) => string
  /** The same for what lamps shine on after dark: temples, walls */
  lampLit: (hex: string, haze?: number) => string
}

/** Draws what moves, `t` seconds in. The same t always gives the same picture, so a still one is just one t. */
export type Actor = (c: Ctx, t: number) => void

// ── Colour and chance ──────────────────────────────────────────────────────

export const TAU = Math.PI * 2
const parse = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const hex = (v: number[]) => `#${v.map((x) => Math.round(Math.min(255, Math.max(0, x))).toString(16).padStart(2, '0')).join('')}`
export const mix = (a: string, b: string, t: number) => { const q = parse(b); return hex(parse(a).map((v, i) => v + (q[i] - v) * t)) }
export const fade = (color: string, a: number) => `rgba(${parse(color).join(',')},${Math.max(0, Math.min(1, a)).toFixed(3)})`
export const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const ease = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }

/** The same run of numbers for the same seed, so a picture is the same every time it is painted */
export function random(seed: number) {
  let a = seed * 2654435761 >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A smooth wandering line, −1 to 1 */
export function wander(seed: number) {
  const r = random(seed)
  const parts = [1, 2.2, 4.6, 9.4].map((f, i) => ({ f: f * (0.85 + r() * 0.3), p: r() * TAU, a: 1 / (1 + i * 1.5) }))
  const all = parts.reduce((n, p) => n + p.a, 0)
  return (x: number) => parts.reduce((n, p) => n + p.a * Math.sin(x * p.f + p.p), 0) / all
}

const LIGHT: Record<Phase | 'deepDawn' | 'deepDay', number[]> = {
  dawn: [1, 0.9, 0.87],
  day: [1, 1, 1],
  dusk: [0.8, 0.56, 0.62],
  night: [0.42, 0.45, 0.66],
  deepDawn: [0.76, 0.64, 0.72],
  deepDay: [0.68, 0.77, 0.83],
}

export function stage(c: Ctx, v: View): Stage {
  const k = v.land / 130
  const sky = skyOf(v.mood, v.phase, v.dark)
  const air = LIGHT[v.dark && v.phase === 'dawn' ? 'deepDawn' : v.dark && v.phase === 'day' ? 'deepDay' : v.phase]
  const cache = new Map<string, string>()
  const lamps = v.phase === 'night' || v.phase === 'dusk'
  const lit = (color: string, haze = 0) => {
    const key = color + haze.toFixed(2)
    let out = cache.get(key)
    if (!out) cache.set(key, out = mix(hex(parse(color).map((x, i) => x * air[i])), sky.low, haze))
    return out
  }
  return {
    ...v, c, sky, lamps, lit,
    lampLit: lamps ? (color, haze = 0) => mix(lit(color, haze), hex(parse(color).map((x, i) => x * [1.05, 0.88, 0.62][i])), 0.62 * (1 - haze)) : lit,
    w: v.width / k,
    top: -v.height / k,
    night: v.phase === 'night',
  }
}

// ── Shapes ─────────────────────────────────────────────────────────────────

export function dot(c: Ctx, x: number, y: number, rx: number, ry = rx, turn = 0) {
  c.beginPath()
  c.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), turn, 0, TAU)
  c.fill()
}

/** Soft round light */
export function glow(c: Ctx, x: number, y: number, r: number, color: string, a: number) {
  const g = c.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, fade(color, a))
  g.addColorStop(0.35, fade(color, a * 0.42))
  g.addColorStop(1, fade(color, 0))
  c.fillStyle = g
  c.fillRect(x - r, y - r, r * 2, r * 2)
}

export function line(c: Ctx, pts: number[][], width: number, color: string) {
  c.strokeStyle = color
  c.lineWidth = width
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.beginPath()
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
  c.stroke()
}

export function poly(c: Ctx, pts: number[][], color: string) {
  c.fillStyle = color
  c.beginPath()
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
  c.closePath()
  c.fill()
}

/** One petal or leaf from (x, y) outwards. `turn` 0 points up; `broad` is where it is widest, 0–1. */
export function petal(c: Ctx, x: number, y: number, len: number, wide: number, turn: number, color: string, tip = color, broad = 0.55) {
  c.save()
  c.translate(x, y)
  c.rotate(turn)
  if (tip === color) c.fillStyle = color
  else {
    const g = c.createLinearGradient(0, 0, 0, -len)
    g.addColorStop(0, color)
    g.addColorStop(1, tip)
    c.fillStyle = g
  }
  c.beginPath()
  c.moveTo(0, 0)
  c.bezierCurveTo(-wide * 0.35, -len * broad * 0.4, -wide, -len * broad, 0, -len)
  c.bezierCurveTo(wide, -len * broad, wide * 0.35, -len * broad * 0.4, 0, 0)
  c.fill()
  c.restore()
}

/** Something round seen from the side — a bell, a bowl, a candle — from its outline: [half width, height] up from the foot, as parts of h */
export function turned(s: Stage, x: number, y: number, h: number, outline: number[][], color: string, haze = 0, shade = 0.34, lit = s.lit) {
  const { c } = s, wide = Math.max(...outline.map((p) => p[0])) * h
  const g = c.createLinearGradient(x - wide, 0, x + wide, 0)
  g.addColorStop(0, lit(mix(color, '#3a2a30', shade * 0.45), haze))
  g.addColorStop(0.32, lit(mix(color, '#ffffff', 0.3), haze))
  g.addColorStop(0.6, lit(color, haze))
  g.addColorStop(1, lit(mix(color, '#2c2234', shade), haze))
  c.fillStyle = g
  c.beginPath()
  outline.forEach(([a, b], i) => (i ? c.lineTo(x - a * h, y - b * h) : c.moveTo(x - a * h, y - b * h)))
  for (let i = outline.length - 1; i >= 0; i--) c.lineTo(x + outline[i][0] * h, y - outline[i][1] * h)
  c.closePath()
  c.fill()
}

/** Something drawn once and then only moved about: `r` is how far it reaches from its middle */
export function sprite(s: Stage, r: number, draw: (on: Stage) => void): (c: Ctx, x: number, y: number, size?: number) => void {
  const k = s.c.getTransform().d, cv = document.createElement('canvas')
  cv.width = cv.height = Math.max(1, Math.ceil(r * 2 * k))
  const c = cv.getContext('2d')!
  c.setTransform(k, 0, 0, k, cv.width / 2, cv.height / 2)
  draw({ ...s, c })
  return (live, x, y, size = 1) => live.drawImage(cv, x - r * size, y - r * size, r * 2 * size, r * 2 * size)
}

// ── Sky ────────────────────────────────────────────────────────────────────

export const HORIZON = -54

/** Where the sun or the moon is in the picture */
export function lightAt(s: Stage): [number, number] {
  const x = s.w / 2
  return s.phase === 'dawn' ? [x * 0.42, -78] : s.phase === 'dusk' ? [x * 0.36, -70] : [x - Math.min(58, x * 0.32), -124]
}

export function moonDisc(c: Ctx, x: number, y: number, r: number, age: number, color = '#fff6dc', dark = 0.12) {
  c.save()
  c.translate(x, y)
  // Near the equator the moon lies on its back: the lit side is the lower one while it grows
  c.rotate(0.75)
  c.fillStyle = fade(color, dark)
  dot(c, 0, 0, r)
  const full = Math.cos(age * TAU), side = age < 0.5 ? 1 : -1
  c.fillStyle = color
  c.beginPath()
  c.arc(0, 0, r, -Math.PI / 2, Math.PI / 2, side < 0)
  c.ellipse(0, 0, Math.abs(full) * r, r, 0, Math.PI / 2, -Math.PI / 2, side > 0 ? full > 0 : full < 0)
  c.fill()
  c.clip()
  c.rotate(-0.75)
  c.fillStyle = 'rgba(150,140,150,0.2)'
  for (const [a, b, q] of [[-0.3, -0.35, 0.3], [0.1, -0.2, 0.24], [0.28, 0.1, 0.27], [-0.05, 0.32, 0.2], [-0.45, 0.1, 0.16], [0.45, -0.35, 0.13]]) dot(c, a * r, b * r, q * r, q * r * 0.85, a)
  c.restore()
}

export interface SkyOptions { moon?: number; clouds?: number; sun?: boolean }

/** The sky with its sun or moon, stars and clouds. Gives back the stars that twinkle. */
export function paintSky(s: Stage, { moon = 1, clouds = 1, sun = true }: SkyOptions = {}): Actor[] {
  const { c, w, top, sky } = s, r = random(s.seed)
  const g = c.createLinearGradient(0, top, 0, HORIZON)
  g.addColorStop(0, sky.top)
  g.addColorStop(clamp((-118 - top) / (HORIZON - top), 0.2, 0.8), sky.mid)
  g.addColorStop(1, sky.low)
  c.fillStyle = g
  c.fillRect(-w / 2, top, w, -top)

  const [x, y] = lightAt(s), actors: Actor[] = []
  const lit = !s.wet
  // Day or dawn in dark mode: white words, so a quieter sky behind them
  const deep = s.dark && (s.phase === 'day' || s.phase === 'dawn')
  if (s.night) {
    if (lit) {
      const stars = Array.from({ length: Math.round(w * 0.24) }, () => ({ x: (r() - 0.5) * w, y: lerp(top, -78, r() ** 0.8), q: 0.25 + r() ** 3 * 0.8, p: r() * 9 }))
      c.fillStyle = '#ffffff'
      for (const star of stars) { c.globalAlpha = 0.3 + star.q * 0.5; dot(c, star.x, star.y, star.q) }
      c.globalAlpha = 1
      const bright = stars.filter((q) => q.q > 0.5)
      actors.push((live, t) => {
        for (const star of bright) glow(live, star.x, star.y, 4.5, '#dfe9ff', 0.5 * Math.max(0, Math.sin(t * 1.1 + star.p)) ** 3)
      })
      const full = (1 - Math.cos(s.moon * TAU)) / 2
      glow(c, x, y, 90 * moon ** 0.6, '#c9d8ff', 0.12 + 0.3 * full)
      moonDisc(c, x, y, 13 * moon, s.moon)
    }
  } else if (sun && lit) {
    const low = s.phase !== 'day', disc = low ? 17 : 12, bright = deep ? 0.42 : 1
    glow(c, x, y, low ? 130 : 80, low ? (s.phase === 'dusk' ? '#ffc27a' : '#fff0cf') : '#fffbe6', (low ? 0.75 : 0.85) * bright)
    c.fillStyle = s.phase === 'dusk' ? '#ffe2ae' : fade('#fffbea', deep ? 0.86 : 1)
    dot(c, x, y, disc)
  }
  const many = clouds * (s.wet ? 2.2 : 1) * (w / 360)
  for (let i = 0; i < Math.round(3 * many); i++) {
    // Below the words, and thin where the words are white
    const far = r()
    cloud(s, (r() - 0.5) * w * 1.05, lerp(-82, -122, far), lerp(15, 27, far) * (0.7 + r() * 0.6), (s.night ? 0.22 : deep ? 0.18 : s.phase === 'dusk' ? 0.3 : 0.85) * (0.65 + r() * 0.35), Math.floor(r() * 1e6))
  }
  if (s.wet || s.mood === 'monsoon') {
    // Heavy cloud along the top of the land
    for (let i = 0; i < Math.round(w / 34); i++) cloud(s, (i + r()) * 34 - w / 2, -98 - r() * 22, 20 + r() * 20, s.night ? 0.16 : 0.42, Math.floor(r() * 1e6), true)
  }
  return actors
}

export function cloud(s: Stage, x: number, y: number, size: number, a: number, seed: number, heavy = false) {
  const { c } = s, r = random(seed + 11), n = 6 + Math.floor(r() * 4)
  const low = s.phase === 'dusk' ? '#ff9f8a' : s.phase === 'dawn' ? '#ffd9cf' : '#ffffff'
  const g = c.createLinearGradient(0, y - size * 0.8, 0, y + size * 0.25)
  const crown = heavy ? mix(s.sky.mid, '#ffffff', s.night ? 0.1 : 0.4) : s.night ? '#8fa3d4' : mix(low, '#ffffff', 0.35)
  g.addColorStop(0, fade(crown, a))
  g.addColorStop(1, fade(mix(crown, s.sky.mid, heavy ? 0.75 : 0.6), a * 0.55))
  c.fillStyle = g
  c.beginPath()
  for (let i = 0; i < n; i++) {
    const q = i / (n - 1), puff = size * (0.24 + 0.34 * Math.sin(q * Math.PI) * (0.6 + r() * 0.7))
    const px = x + (q - 0.5) * size * 2.6, py = y - puff * 0.55
    c.moveTo(px + puff, py)
    c.arc(px, py, puff, 0, TAU)
  }
  c.save()
  c.clip()
  // Flat underneath
  c.fillRect(x - size * 2, y - size * 1.6, size * 4, size * 1.6 + size * 0.02)
  c.restore()
}

// ── Land and water ─────────────────────────────────────────────────────────

export interface RidgeOptions { y: number; amp: number; seed: number; color: string; haze?: number; wide?: number; mist?: number; lift?: (x: number) => number }

/** A line of hills. Gives back the height of its edge, to stand things on. */
export function ridge(s: Stage, { y, amp, seed, color, haze = 0, wide = 90, mist = 0.35, lift }: RidgeOptions) {
  const { c, w } = s, n = wander(seed)
  const edge = (x: number) => y - amp * (0.5 + 0.5 * n(x / wide)) - (lift?.(x) ?? 0)
  const g = c.createLinearGradient(0, y - amp, 0, y + amp * 0.6 + 8)
  g.addColorStop(0, s.lit(color, haze))
  g.addColorStop(1, s.lit(color, clamp(haze + mist)))
  c.fillStyle = g
  c.beginPath()
  c.moveTo(-w / 2 - 2, 2)
  for (let x = -w / 2 - 2; x <= w / 2 + 3; x += 2) c.lineTo(x, edge(x))
  c.lineTo(w / 2 + 2, 2)
  c.fill()
  return edge
}

/** Mist lying along a height */
export function mist(s: Stage, y: number, thick: number, a: number) {
  const g = s.c.createLinearGradient(0, y - thick, 0, y + thick)
  g.addColorStop(0, fade(s.sky.low, 0))
  g.addColorStop(0.5, fade(s.sky.low, a))
  g.addColorStop(1, fade(s.sky.low, 0))
  s.c.fillStyle = g
  s.c.fillRect(-s.w / 2, y - thick, s.w, thick * 2)
}

/** Still water from y down to `to`, with everything above it upside down in it */
export function water(s: Stage, y: number, { to = 2, tint = '#3d7f96', deep = 0.55, ripple = 1 } = {}): Actor {
  const { c, w } = s, m = c.getTransform(), k = m.d, cv = c.canvas
  const line0 = Math.round(m.f + y * k), rows = Math.ceil((to - y) * k)
  c.save()
  c.setTransform(1, 0, 0, 1, 0, 0)
  const step = Math.max(1, Math.round(k / 2))
  for (let i = 0; i < rows; i += step) {
    const u = i / k, push = Math.sin(u * 2.1 + Math.sin(u * 0.7) * 2) * (0.25 + u * 0.05) * ripple * k
    // Things look shorter in the water than they are
    const from = Math.max(0, line0 - 1 - Math.round(i * 1.25) - step)
    c.drawImage(cv, 0, from, cv.width, step, 0, line0 + i, cv.width, step)
    c.drawImage(cv, 0, from, cv.width, step, push, line0 + i, cv.width, step)
  }
  c.restore()
  const g = c.createLinearGradient(0, y, 0, to)
  g.addColorStop(0, fade(s.lit(tint), 0.12))
  g.addColorStop(1, fade(s.lit(tint), deep))
  c.fillStyle = g
  c.fillRect(-w / 2, y, w, to - y)
  c.fillStyle = fade(mix(s.sky.low, '#ffffff', 0.3), s.night ? 0.25 : 0.5)
  c.fillRect(-w / 2, y - 0.3, w, 0.6)

  const r = random(77), glints = Array.from({ length: Math.round(w * 0.16) }, () => { const q = r(); return { x: (r() - 0.5) * w, y: lerp(y + 2, to, q), l: lerp(3, 13, q) * (0.6 + r()), p: r() * 9, v: 0.6 + r() } })
  const shine = mix(s.sky.low, '#ffffff', 0.45)
  return (live, t) => {
    live.fillStyle = shine
    for (const q of glints) {
      live.globalAlpha = 0.42 * Math.max(0, Math.sin(t * q.v + q.p)) ** 2
      dot(live, q.x + Math.sin(t * 0.3 + q.p) * 3, q.y, q.l, 0.45)
    }
    live.globalAlpha = 1
  }
}

/** Dabs of colour lying back to a horizon: small and pale far away, large and clear in front */
export function carpet(s: Stage, y0: number, y1: number, colors: string[], { n = 700, size = 3, seed = 5, far = 0.45, flat = 0.55, edge }: { n?: number; size?: number; seed?: number; far?: number; flat?: number; edge?: (x: number) => number } = {}) {
  const { c, w } = s, r = random(seed), count = Math.round(n * (w / 360))
  for (let i = 0; i < count; i++) {
    const q = i / count, near = q ** 1.25, x = (r() - 0.5) * (w + 10)
    const from = edge ? edge(x) : y0
    c.fillStyle = s.lit(colors[Math.floor(r() * colors.length)], Math.round((1 - near) * far * 12) / 12)
    dot(c, x, lerp(from, y1, near) + (r() - 0.5) * size, lerp(0.7, size, near) * (0.6 + r() * 0.7), lerp(0.5, size * flat, near) * (0.7 + r() * 0.5), (r() - 0.5) * 1.2)
  }
}

/** Blades of grass along the front */
export function grass(s: Stage, y: number, tall: number, colors: string[], { n = 150, seed = 8, lean = 0.3, from = -s.w / 2, to = s.w / 2 } = {}) {
  const { c } = s, r = random(seed), count = Math.round(n * ((to - from) / 360))
  for (let i = 0; i < count; i++) {
    const x = lerp(from, to, r()), h = tall * (0.45 + r() * 0.75), bend = (r() - 0.5 + lean) * h * 0.55, wide = 0.8 + r() * 1.1
    c.fillStyle = s.lit(colors[Math.floor(r() * colors.length)])
    c.beginPath()
    c.moveTo(x - wide, y)
    c.quadraticCurveTo(x - wide * 0.4 + bend * 0.2, y - h * 0.6, x + bend, y - h)
    c.quadraticCurveTo(x + wide * 0.6 + bend * 0.3, y - h * 0.5, x + wide, y)
    c.fill()
  }
}
