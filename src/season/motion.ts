import { clamp, dot, ease, fade, glow, lerp, mix, petal, random, sprite, TAU, type Actor, type Ctx, type Stage } from './paint'
import { balloon, heartPath, skyLantern } from './builds'

/** What moves in the pictures. Every place is worked out from the time alone, so nothing has to be kept between frames. */

const wrap = (v: number, n: number) => ((v % n) + n) % n

export type Speck = 'petal' | 'leaf' | 'confetti' | 'spark' | 'peep' | 'heart' | 'drop'

function speck(c: Ctx, kind: Speck, x: number, y: number, r: number, turn: number, flip: number, color: string, tip: string) {
  if (kind === 'spark') { glow(c, x, y, r * 3, color, 0.7 * Math.abs(flip)); return }
  c.save()
  c.translate(x, y)
  c.rotate(turn)
  c.scale(1, kind === 'peep' || kind === 'heart' ? 1 : lerp(0.25, 1, Math.abs(flip)))
  if (kind === 'petal') petal(c, 0, r * 0.8, r * 1.7, r * 0.75, 0, color, tip, 0.62)
  else if (kind === 'leaf') petal(c, 0, r * 1.2, r * 2.4, r * 0.55, 0, color, tip, 0.5)
  else if (kind === 'confetti') { c.fillStyle = flip > 0 ? color : tip; c.fillRect(-r * 0.6, -r * 0.4, r * 1.2, r * 0.8) }
  else if (kind === 'heart') { c.fillStyle = color; heartPath(c, 0, 0, r * 0.75); c.fill() }
  else if (kind === 'drop') { c.fillStyle = color; dot(c, 0, 0, r * 0.5, r * 0.62) }
  else {
    for (let i = 0; i < 5; i++) petal(c, 0, 0, r * 1.5, r * 0.55, (i / 5) * TAU, color, tip, 0.62)
    c.fillStyle = '#f3dc8a'
    dot(c, 0, 0, r * 0.24)
  }
  c.restore()
}

export interface DriftOptions { n?: number; size?: number; fall?: number; wind?: number; top?: number; seed?: number; spin?: number }

/** Petals, leaves or paper coming down on the wind */
export function drift(s: Stage, kind: Speck, colors: string[], { n = 16, size = 2.6, fall = 11, wind = 7, top = s.top, seed = 41, spin = 1 }: DriftOptions = {}): Actor {
  const r = random(seed), wide = s.w + 40, deep = -top + 16
  const all = Array.from({ length: Math.round(n * (s.w / 360)) }, () => {
    const near = 0.5 + r() * 0.75, color = s.lit(colors[Math.floor(r() * colors.length)])
    return { x: r() * wide, y: r() * deep, near, p: r() * TAU, v: 0.7 + r() * 0.6, color, tip: mix(color, '#ffffff', 0.4) }
  })
  return (c, t) => {
    for (const q of all) {
      const y = wrap(q.y + t * fall * q.near * q.v, deep)
      const x = wrap(q.x + t * wind * q.near + Math.sin(t * 0.7 * q.v + q.p) * 9 * q.near, wide) - wide / 2
      c.globalAlpha = Math.min(1, (deep - y) / 14, y / 10) * lerp(0.55, 0.95, q.near - 0.4)
      speck(c, kind, x, top - 8 + y, size * q.near, q.p + t * 0.6 * q.v * spin, Math.sin(t * 1.5 * q.v + q.p), q.color, q.tip)
    }
    c.globalAlpha = 1
  }
}

/** Small lights wandering low over the land: fireflies, or dust in the sun */
export function fireflies(s: Stage, n: number, color: string, y0: number, y1: number, size = 1.1, seed = 23): Actor {
  const r = random(seed)
  const all = Array.from({ length: Math.round(n * (s.w / 360)) }, () => ({ x: (r() - 0.5) * s.w, y: lerp(y0, y1, r()), p: r() * TAU, v: 0.3 + r() * 0.5, a: 6 + r() * 14 }))
  return (c, t) => {
    for (const q of all) {
      const on = Math.max(0, Math.sin(t * q.v * 2.2 + q.p)) ** 2
      if (on < 0.03) continue
      const x = q.x + Math.sin(t * q.v + q.p) * q.a, y = q.y + Math.cos(t * q.v * 0.8 + q.p * 2) * q.a * 0.45
      glow(c, x, y, size * 5, color, 0.55 * on)
      c.fillStyle = fade(mix(color, '#ffffff', 0.6), on)
      dot(c, x, y, size * 0.55)
    }
  }
}

export interface Light { x: number; y: number; r: number; color?: string }

/** Candles and lamps breathing */
export function flicker(lights: Light[], a = 0.6, flame = false): Actor {
  return (c, t) => {
    lights.forEach(({ x, y, r, color = '#ffb84f' }, i) => {
      const f = 0.82 + 0.12 * Math.sin(t * 7.3 + i * 2.1) + 0.06 * Math.sin(t * 13.7 + i * 5)
      glow(c, x, y, r * f, color, a * f)
      if (!flame) return
      const tall = r * 0.24 * f, lean = Math.sin(t * 3.1 + i) * 0.16
      petal(c, x, y + tall * 0.25, tall, tall * 0.42, lean, '#ffce5a', '#fff6cf', 0.32)
    })
  }
}

// ── Fireworks ──────────────────────────────────────────────────────────────

const FIRE = [['#ffd36e', '#fff3c9'], ['#ff7d9c', '#ffd7e0'], ['#7fd0ff', '#e4f6ff'], ['#b89bff', '#efe6ff'], ['#7fe8b5', '#e3fff0'], ['#ffa35c', '#ffe6c9']]

/** One shell opening, `age` seconds after it bursts */
export function shell(c: Ctx, x: number, y: number, size: number, age: number, kind: number, [color, pale]: string[], seed: number, a = 1) {
  const life = kind === 1 ? 2.7 : 2
  if (age < 0 || age > life) return
  const q = age / life, out = 1 - (1 - q) ** 3.4, r = random(seed)
  const die = (1 - ease(0.45, 1, q)) * a
  if (q < 0.16) glow(c, x, y, size * 1.7, pale, (1 - q / 0.16) * 0.85 * a)
  glow(c, x, y, size * 2, color, 0.2 * die)
  const n = kind === 2 ? 26 : kind === 1 ? 40 : 46
  c.lineCap = 'round'
  for (let i = 0; i < n; i++) {
    const turn = (i / n) * TAU + r() * 0.12, far = size * (kind === 2 ? 0.95 + r() * 0.05 : i % 3 === 0 ? 0.55 + r() * 0.12 : 0.88 + r() * 0.2)
    const at = (o: number, k: number) => [x + Math.cos(turn) * far * o, y + Math.sin(turn) * far * o + size * (kind === 1 ? 0.75 : 0.22) * k * k]
    const back = Math.max(0, q - (kind === 1 ? 0.3 : 0.12)), outBack = 1 - (1 - back) ** 3.4
    const [px, py] = at(out, q), [bx, by] = at(outBack, back), [mx, my] = at((out + outBack) / 2, (q + back) / 2)
    const sparkle = q > 0.5 ? 0.45 + 0.55 * Math.sin(age * 34 + i * 7) ** 2 : 1
    c.strokeStyle = fade(i % 3 === 0 ? pale : color, die * 0.75 * sparkle)
    c.lineWidth = size * 0.028
    c.beginPath()
    c.moveTo(bx, by)
    c.quadraticCurveTo(mx, my, px, py)
    c.stroke()
    c.fillStyle = fade('#ffffff', die * sparkle * (1 - q * 0.6))
    dot(c, px, py, size * 0.02)
  }
}

/** Shells going up one after another for as long as the picture is looked at, and their light on the water below `line` */
export function fireworks(s: Stage, { lanes = 5, high = [-98, -146], from = -46, line = null as number | null } = {}): Actor {
  const count = Math.max(lanes, Math.round(lanes * (s.w / 420)))
  return (c, t) => {
    for (let lane = 0; lane < count; lane++) {
      const every = 3.7 + lane * 0.47, clock = t + lane * 1.7 + 0.9, turn = Math.floor(clock / every), age = clock - turn * every
      const r = random(turn * 37 + lane * 101 + 7)
      const x = (lerp(lane / count, (lane + 1) / count, 0.15 + r() * 0.7) - 0.46) * s.w * 0.94, y = lerp(high[0], high[1], r()), size = 24 + r() * 17
      const kind = Math.floor(r() * 3), fire = FIRE[Math.floor(r() * FIRE.length)], seed = turn * 11 + lane
      const up = 0.95
      if (age < up) {
        const q = 1 - (1 - age / up) ** 2, py = lerp(from, y, q)
        c.strokeStyle = fade('#ffe3a6', 0.7 * (1 - q * 0.6))
        c.lineWidth = 0.8
        c.beginPath()
        c.moveTo(x, py)
        c.lineTo(x + Math.sin(age * 20) * 0.6, py + 10 * (1 - q) + 2)
        c.stroke()
        continue
      }
      shell(c, x, y, size, age - up, kind, fire, seed)
      if (line !== null) {
        c.save()
        c.beginPath()
        c.rect(-s.w / 2, line, s.w, -line + 2)
        c.clip()
        c.translate(Math.sin(t * 3) * 0.8, line)
        c.scale(1, -0.55)
        c.translate(0, -line)
        shell(c, x, y + 22, size, age - up, kind, fire, seed, 0.38)
        c.restore()
      }
    }
  }
}

// ── Things that rise and fly ───────────────────────────────────────────────

/** Lanterns or balloons going up from the horizon, small and far or large and near */
export function rise(s: Stage, kind: 'lantern' | 'balloon' | 'heart', colors: string[], { n = 9, size = 5, speed = 5, from = -50, seed = 61 } = {}): Actor {
  const r = random(seed), tall = -s.top + from + 24
  const all = Array.from({ length: Math.round(n * (s.w / 360)) }, () => ({ x: (r() - 0.5) * s.w, y: r() * tall, near: 0.35 + r() ** 1.6 * 0.8, p: r() * TAU, color: s.lit(colors[Math.floor(r() * colors.length)]) })).sort((a, b) => a.near - b.near)
  const lamp = kind === 'lantern' ? sprite(s, size * 5, ({ c }) => skyLantern(c, 0, 0, size * 1.15, 1)) : null
  return (c, t) => {
    for (const q of all) {
      const up = wrap(q.y + t * speed * q.near, tall), y = from - up, x = q.x + Math.sin(t * 0.35 + q.p) * 8 * q.near + up * 0.06
      // Going out behind the words
      const clear = lerp(1, ease(200, 260, x + s.w / 2), ease(-112, -132, y))
      const a = Math.min(1, up / 14, (tall - up) / 30) * lerp(0.6, 1, q.near) * clear
      if (a <= 0) continue
      c.globalAlpha = a
      if (lamp) lamp(c, x, y, q.near / 1.15)
      else balloon(c, x, y, size * q.near, q.color, Math.sin(t * 1.3 + q.p) * 0.3, kind === 'heart')
    }
    c.globalAlpha = 1
  }
}

/** Birds far away, or bats nearer */
export function flock(s: Stage, n: number, color: string, { y = -96, size = 3.4, speed = 9, bat = false, seed = 14 } = {}): Actor {
  const r = random(seed), wide = s.w + 80, tone = s.lit(color, bat ? 0 : 0.2)
  const all = Array.from({ length: n }, (_, i) => ({ x: r() * (bat ? wide : 60) + i * (bat ? 0 : 9), y: y + (r() - 0.5) * (bat ? 46 : 14), p: r() * TAU, z: 0.7 + r() * 0.6 }))
  return (c, t) => {
    c.strokeStyle = c.fillStyle = tone
    c.lineCap = 'round'
    for (const q of all) {
      const x = wrap(q.x + t * speed * (bat ? q.z : 1), wide) - wide / 2, by = q.y + Math.sin(t * 0.9 + q.p) * (bat ? 7 : 2)
      const k = size * q.z, up = Math.sin(t * (bat ? 11 : 5) + q.p)
      if (!bat) {
        c.lineWidth = k * 0.2
        c.beginPath()
        c.moveTo(x - k, by - up * k * 0.45)
        c.quadraticCurveTo(x - k * 0.4, by - k * 0.32, x, by)
        c.quadraticCurveTo(x + k * 0.4, by - k * 0.32, x + k, by - up * k * 0.45)
        c.stroke()
        continue
      }
      c.beginPath()
      c.moveTo(x, by + k * 0.35)
      for (const side of [-1, 1]) {
        c.moveTo(x, by + k * 0.35)
        c.quadraticCurveTo(x + side * k * 0.25, by - k * 0.4, x + side * k * 0.55, by - k * (0.25 + up * 0.4))
        c.lineTo(x + side * k * 1.25, by - k * up * 0.55)
        c.quadraticCurveTo(x + side * k * 0.9, by + k * 0.02, x + side * k * 0.85, by + k * (0.28 - up * 0.2))
        c.quadraticCurveTo(x + side * k * 0.5, by + k * 0.02, x, by + k * 0.35)
      }
      c.fill()
      dot(c, x, by, k * 0.2, k * 0.34)
      for (const side of [-1, 1]) { c.beginPath(); c.moveTo(x + side * k * 0.18, by - k * 0.15); c.lineTo(x + side * k * 0.14, by - k * 0.5); c.lineTo(x, by - k * 0.25); c.fill() }
    }
  }
}

/** ฝนที่ตกอยู่จริง */
export function rain(s: Stage, n = 90): Actor {
  const r = random(9), deep = -s.top + 20
  const all = Array.from({ length: Math.round(n * (s.w / 360)) }, () => ({ x: r() * (s.w + 40), y: r() * deep, z: 0.5 + r() * 0.8 }))
  const color = s.sky.ink === '#ffffff' ? '#cfe0f2' : '#6d8296'
  return (c, t) => {
    c.lineCap = 'round'
    for (const q of all) {
      const y = wrap(q.y + t * 190 * q.z, deep), x = wrap(q.x - y * 0.12, s.w + 40) - s.w / 2 - 20
      c.strokeStyle = fade(color, 0.2 + 0.22 * q.z)
      c.lineWidth = 0.5 * q.z
      c.beginPath()
      c.moveTo(x, s.top + y)
      c.lineTo(x + 1.1 * q.z, s.top + y - 9 * q.z)
      c.stroke()
    }
  }
}

// ── A tap ──────────────────────────────────────────────────────────────────

export type Tap = 'firework' | 'splash' | 'lantern' | 'bat' | Speck
export interface Burst { life: number; draw: Actor }

export function burst(s: Stage, kind: Tap, colors: string[], x: number, y: number, seed: number): Burst {
  const r = random(seed * 13 + 5), pick = () => colors[Math.floor(r() * colors.length)]
  if (kind === 'firework') {
    const fire = FIRE[Math.floor(r() * FIRE.length)], style = Math.floor(r() * 3), size = 30 + r() * 12
    return { life: 2.8, draw: (c, t) => shell(c, x, y, size, t, style, fire, seed) }
  }
  if (kind === 'lantern') {
    const all = Array.from({ length: 3 }, (_, i) => ({ dx: (i - 1) * 13 + (r() - 0.5) * 6, size: 4 + r() * 2.5, v: 15 + r() * 8, p: r() * 6 }))
    return { life: 5, draw: (c, t) => { for (const q of all) skyLantern(c, x + q.dx + Math.sin(t + q.p) * 4, y - t * q.v, q.size * ease(0, 0.4, t), clamp((5 - t) / 1.6)) } }
  }
  if (kind === 'bat') {
    const all = Array.from({ length: 7 }, () => ({ a: -r() * Math.PI, v: 26 + r() * 30, p: r() * 6, z: 3 + r() * 2.5 }))
    return {
      life: 2.6,
      draw: (c, t) => {
        c.fillStyle = s.night ? '#0d0a1c' : '#2b2138'
        c.globalAlpha = clamp((2.6 - t) / 0.8)
        for (const q of all) {
          const bx = x + Math.cos(q.a) * q.v * t, by = y + Math.sin(q.a) * q.v * t * 0.8 + Math.sin(t * 6 + q.p) * 3, up = Math.sin(t * 22 + q.p)
          for (const side of [-1, 1]) petal(c, bx, by, q.z * 1.5, q.z * 0.5, side * (1.4 + up * 0.5), c.fillStyle as string)
          dot(c, bx, by, q.z * 0.22, q.z * 0.36)
        }
        c.globalAlpha = 1
      },
    }
  }
  const wet = kind === 'splash', n = wet ? 26 : 18
  const all = Array.from({ length: n }, () => ({ a: wet ? -Math.PI * (0.15 + r() * 0.7) : r() * TAU, v: (wet ? 50 : 34) * (0.45 + r()), size: wet ? 1.2 + r() * 1.6 : 2 + r() * 1.8, p: r() * TAU, color: s.lit(wet ? '#e9f8ff' : pick()) }))
  const life = wet ? 1.1 : 2.2
  return {
    life,
    draw: (c, t) => {
      const q = t / life
      if (wet) {
        c.strokeStyle = fade('#ffffff', 0.6 * (1 - q))
        c.lineWidth = 0.9
        for (const k of [1, 0.6]) { c.beginPath(); c.ellipse(x, y, 34 * ease(0, 1, q) * k, 9 * ease(0, 1, q) * k, 0, 0, TAU); c.stroke() }
      }
      c.globalAlpha = 1 - q ** 2
      for (const p of all) {
        const out = wet ? t : (1 - Math.exp(-t * 2.4)) / 2.4
        const px = x + Math.cos(p.a) * p.v * out * (wet ? 1 : 1.5), py = y + Math.sin(p.a) * p.v * out * (wet ? 1 : 1.4) + (wet ? 95 : 9) * t * t
        speck(c, wet ? 'drop' : kind, px, py, p.size, p.p + t * 3, Math.cos(t * 6 + p.p), p.color, mix(p.color, '#ffffff', 0.4))
      }
      c.globalAlpha = 1
    },
  }
}
