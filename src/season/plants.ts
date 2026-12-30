import { dot, fade, lerp, mix, petal, random, TAU, turned, type Ctx, type Stage } from './paint'

/** Trees and flowers. Colours are given as in full daylight; the stage turns them into the light of the hour. */

// ── Trees ──────────────────────────────────────────────────────────────────

/** Leaves or blossom as dabs, the dark ones under and the light ones on top. `colors` run from shade to light. */
export function canopy(s: Stage, x: number, y: number, rx: number, ry: number, colors: string[], { n = 90, size = 3, haze = 0, seed = 1, base = 0.75 } = {}) {
  const { c } = s, r = random(seed)
  if (base) {
    c.fillStyle = fade(s.lit(colors[0], haze), base)
    dot(c, x, y, rx * 0.86, ry * 0.84)
  }
  for (let i = 0; i < n; i++) {
    const a = r() * TAU, d = Math.sqrt(r()), px = x + Math.cos(a) * rx * d, py = y + Math.sin(a) * ry * d
    const up = 0.55 * (i / n) + 0.45 * (0.5 - (py - y) / (2 * ry) - (px - x) / (5 * rx)) + (r() - 0.5) * 0.25
    c.fillStyle = s.lit(colors[Math.min(colors.length - 1, Math.max(0, Math.floor(up * colors.length)))], haze)
    dot(c, px, py, size * (0.55 + r() * 0.7), size * (0.4 + r() * 0.45), r() * 3)
  }
}

export interface TreeOptions {
  trunk?: string
  colors: string[]
  /** Foliage at the end of each branch: its size as a part of the height, and how much of it */
  puff?: number
  dabs?: number
  size?: number
  /** How far the branches open, and how flat the crown lies */
  open?: number
  flat?: number
  depth?: number
  haze?: number
  seed?: number
  base?: number
  /** Width of the trunk as a part of the height */
  stout?: number
}

/** A tree standing at (x, y), h high */
export function tree(s: Stage, x: number, y: number, h: number, { trunk = '#5b4238', colors, puff = 0.2, dabs = 60, size = 3, open = 0.55, flat = 0.7, depth = 3, haze = 0, seed = 1, base = 0.5, stout = 0.05 }: TreeOptions): number[][] {
  const { c } = s, r = random(seed), tips: number[][] = []
  const grow = (bx: number, by: number, len: number, turn: number, wide: number, left: number) => {
    const bend = turn + (r() - 0.5) * 0.35
    const mx = bx + Math.sin(turn) * len * 0.55, my = by - Math.cos(turn) * len * 0.55
    const ex = mx + Math.sin(bend) * len * 0.45, ey = my - Math.cos(bend) * len * 0.45 * (left < 2 ? flat : 1)
    c.strokeStyle = s.lit(mix(trunk, '#ffffff', left * 0.02), haze)
    c.lineCap = 'round'
    c.lineWidth = wide
    c.beginPath()
    c.moveTo(bx, by)
    c.quadraticCurveTo(mx, my, ex, ey)
    c.stroke()
    if (left <= 0) { tips.push([ex, ey]); return }
    const arms = left === depth ? 3 : 2 + (r() > 0.6 ? 1 : 0)
    for (let i = 0; i < arms; i++) grow(ex, ey, len * (0.62 + r() * 0.2), bend + ((i + 0.5) / arms - 0.5) * 2 * open * (1 + r() * 0.35), wide * 0.6, left - 1)
  }
  grow(x, y, h * 0.36, (r() - 0.5) * 0.14, h * stout, depth)
  tips.sort((a, b) => b[1] - a[1])
  tips.forEach(([px, py], i) => canopy(s, px, py, h * puff * (0.8 + r() * 0.4), h * puff * flat * (0.75 + r() * 0.4), colors, { n: dabs, size, haze, seed: seed * 31 + i, base }))
  return tips
}

/** Round trees and bushes far away, along an edge */
export function grove(s: Stage, edge: (x: number) => number, from: number, to: number, n: number, tall: number, colors: string[], haze: number, seed = 4) {
  const r = random(seed)
  for (let i = 0; i < n; i++) {
    const x = lerp(from, to, (i + r()) / n), h = tall * (0.6 + r() * 0.7)
    canopy(s, x, edge(x) - h * 0.45, h * (0.5 + r() * 0.25), h * 0.55, colors, { n: 26, size: Math.max(1, h * 0.14), haze, seed: seed * 100 + i, base: 1 })
  }
}

export function palm(s: Stage, x: number, y: number, h: number, haze = 0, seed = 2, lean = 0.08) {
  const { c } = s, r = random(seed), tx = x + h * lean, ty = y - h
  c.strokeStyle = s.lit('#6d5747', haze)
  c.lineWidth = h * 0.035
  c.lineCap = 'round'
  c.beginPath()
  c.moveTo(x, y)
  c.quadraticCurveTo(x + h * lean * 0.1, y - h * 0.6, tx, ty)
  c.stroke()
  for (let i = 0; i < 13; i++) {
    const a = lerp(-2.1, 2.1, i / 12) + (r() - 0.5) * 0.2, l = h * (0.3 + r() * 0.1)
    const ex = tx + Math.sin(a) * l, ey = ty - Math.cos(a) * l * 0.55 + Math.abs(Math.sin(a)) * l * 0.42
    c.fillStyle = s.lit(['#2f6b45', '#3f8050', '#58965a'][Math.floor(r() * 3)], haze)
    c.beginPath()
    c.moveTo(tx, ty)
    c.quadraticCurveTo(lerp(tx, ex, 0.5), Math.min(ty, ey) - l * 0.34, ex, ey)
    c.quadraticCurveTo(lerp(tx, ex, 0.55), Math.min(ty, ey) - l * 0.12, tx, ty)
    c.fill()
  }
}

export function pine(s: Stage, x: number, y: number, h: number, { haze = 0, seed = 1, colors = ['#1d4a3c', '#2a6249', '#3d7a58', '#5a9670'] } = {}) {
  const { c } = s, r = random(seed)
  c.fillStyle = s.lit('#5a4034', haze)
  c.fillRect(x - h * 0.025, y - h * 0.14, h * 0.05, h * 0.14)
  const tiers = 6
  for (let i = 0; i < tiers; i++) {
    const q = i / (tiers - 1), cy = y - h * lerp(0.14, 0.86, q), half = h * lerp(0.3, 0.07, q), n = Math.round(lerp(34, 12, q))
    // The shade under each tier, then the needles sweeping out and down
    c.fillStyle = s.lit(colors[0], haze)
    c.beginPath()
    c.moveTo(x, cy - h * 0.2)
    c.quadraticCurveTo(x + half * 0.35, cy - h * 0.06, x + half, cy + h * 0.01)
    c.quadraticCurveTo(x, cy + h * 0.055, x - half, cy + h * 0.01)
    c.quadraticCurveTo(x - half * 0.35, cy - h * 0.06, x, cy - h * 0.2)
    c.fill()
    c.lineCap = 'round'
    for (let j = 0; j < n; j++) {
      const p = (r() - 0.5) * 2, d = r(), bx = x + p * half * d, by = cy - h * 0.16 * (1 - d) - h * 0.015
      c.strokeStyle = s.lit(colors[1 + Math.floor(r() * (colors.length - 1) * (p < 0 ? 1 : 0.75))], haze)
      c.lineWidth = h * 0.012
      c.beginPath()
      c.moveTo(bx, by)
      c.lineTo(bx + p * h * 0.05, by + h * (0.02 + r() * 0.025))
      c.stroke()
    }
  }
}

/** A branch from (x, y) with blossom along it. Gives back where the blossoms are. */
export function branch(s: Stage, x: number, y: number, len: number, turn: number, wide: number, seed: number, bark: string, depth = 3): number[][] {
  const { c } = s, r = random(seed), spots: number[][] = []
  const grow = (bx: number, by: number, l: number, a: number, w: number, left: number) => {
    let px = bx, py = by, q = a
    const steps = 6
    for (let i = 0; i < steps; i++) {
      q += (r() - 0.5) * 0.5
      const nx = px + Math.cos(q) * (l / steps), ny = py + Math.sin(q) * (l / steps)
      c.strokeStyle = s.lit(bark)
      c.lineWidth = w * (1 - (i / steps) * 0.6)
      c.lineCap = 'round'
      c.beginPath()
      c.moveTo(px, py)
      c.lineTo(nx, ny)
      c.stroke()
      px = nx; py = ny
      if (left < depth || i > 1) spots.push([px + (r() - 0.5) * 3, py + (r() - 0.5) * 3])
      if (left > 0 && i > 0 && r() > 0.45) grow(px, py, l * (0.35 + r() * 0.25), q + (r() > 0.5 ? 1 : -1) * (0.5 + r() * 0.5), w * 0.5, left - 1)
    }
  }
  grow(x, y, len, turn, wide, depth)
  return spots
}

// ── Flowers seen from the front ────────────────────────────────────────────

export interface Bloom { n: number; len: number; wide: number; color: string; tip?: string; broad?: number; turn?: number }

/** Rings of petals, back ring first, and what is in the middle */
export function bloom(s: Stage, x: number, y: number, r: number, rings: Bloom[], heart: string, heartSize: number, haze = 0) {
  const { c } = s
  for (const q of rings) for (let i = 0; i < q.n; i++) {
    petal(c, x, y, r * q.len, r * q.wide, (i / q.n) * TAU + (q.turn ?? 0), s.lit(q.color, haze), s.lit(q.tip ?? q.color, haze), q.broad)
  }
  if (heartSize) {
    c.fillStyle = s.lit(heart, haze)
    dot(c, x, y, r * heartSize)
  }
}

export function sunflower(s: Stage, x: number, y: number, r: number, turn = 0) {
  const { c } = s
  bloom(s, x, y, r, [
    { n: 17, len: 1, wide: 0.17, color: '#d98a12', tip: '#f2ab1c', turn },
    { n: 17, len: 0.92, wide: 0.17, color: '#eda11a', tip: '#ffd23f', turn: turn + 0.18 },
  ], '#5a3416', 0.44)
  c.fillStyle = s.lit('#3c2212')
  dot(c, x, y, r * 0.25)
  const q = random(Math.round(x * 7 + y))
  c.fillStyle = s.lit('#9a6428')
  for (let i = 0; i < 26; i++) { const a = i * 2.4, d = Math.sqrt(i / 26) * r * 0.42; dot(c, x + Math.cos(a) * d, y + Math.sin(a) * d, r * 0.028 * (0.7 + q())) }
}

export const daisy = (s: Stage, x: number, y: number, r: number, turn = 0) =>
  bloom(s, x, y, r, [{ n: 12, len: 1, wide: 0.2, color: '#f0a50e', tip: '#ffd42e', turn }], '#c9720c', 0.27)

export function rose(s: Stage, x: number, y: number, r: number, color: string, seed = 1) {
  const { c } = s, q = random(seed)
  const deep = mix(color, '#4a0a24', 0.42), pale = mix(color, '#ffffff', 0.34)
  for (const [n, d, size, tone] of [[7, 0.56, 0.52, 0], [6, 0.4, 0.47, 0.35], [5, 0.24, 0.38, 0.65]] as const) {
    const at = q() * 6
    for (let i = 0; i < n; i++) {
      const a = at + (i / n) * TAU, px = x + Math.cos(a) * r * d, py = y + Math.sin(a) * r * d * 0.92
      c.fillStyle = s.lit(mix(deep, color, tone))
      dot(c, px, py, r * size, r * size * 0.86, a)
      c.fillStyle = s.lit(mix(color, pale, tone * 0.75 + 0.12))
      dot(c, px + Math.cos(a) * r * 0.05, py - r * 0.045, r * size * 0.88, r * size * 0.72, a)
    }
  }
  c.strokeStyle = s.lit(deep)
  c.lineCap = 'round'
  for (let i = 0; i < 4; i++) {
    c.lineWidth = r * 0.07
    c.beginPath()
    c.arc(x + r * 0.02, y, r * (0.07 + i * 0.075), i * 1.7, i * 1.7 + 3.4)
    c.stroke()
  }
}

export function jasmine(s: Stage, x: number, y: number, r: number, turn = 0) {
  bloom(s, x, y, r, [
    { n: 7, len: 1, wide: 0.5, color: '#c9d6dd', tip: '#ffffff', broad: 0.78, turn },
    { n: 6, len: 0.74, wide: 0.42, color: '#d3dfd2', tip: '#ffffff', broad: 0.78, turn: turn + 0.5 },
    { n: 5, len: 0.46, wide: 0.3, color: '#dbe4c0', tip: '#fffef2', broad: 0.78, turn: turn + 0.2 },
  ], '#f3edc0', 0.1)
}

/** ดอกปีบ: a long white tube opening in four, one of them split */
export function peep(s: Stage, x: number, y: number, r: number, turn = 0) {
  const { c } = s
  c.save()
  c.translate(x, y)
  c.rotate(turn)
  petal(c, 0, -r * 1.7, -r * 1.75, r * 0.12, 0, s.lit('#e9efdc'), s.lit('#ffffff'), 0.8)
  c.strokeStyle = s.lit('#f4f6ea')
  c.lineWidth = r * 0.16
  c.beginPath()
  c.moveTo(0, -r * 1.9)
  c.quadraticCurveTo(r * 0.12, -r, 0, 0)
  c.stroke()
  for (const a of [Math.PI, Math.PI * 0.5, Math.PI * 1.5, Math.PI * 0.8, Math.PI * 1.2]) petal(c, 0, 0, r * 0.92, r * 0.34, a, s.lit('#eef1e2'), s.lit('#ffffff'), 0.62)
  c.fillStyle = s.lit('#f6e7a6')
  dot(c, 0, 0, r * 0.15)
  c.restore()
}

/** ดอกพุทธรักษา */
export function canna(s: Stage, x: number, y: number, r: number, seed = 1) {
  const { c } = s, q = random(seed)
  for (const [a, len, wide] of [[-1.15, 1, 0.5], [1.2, 0.95, 0.5], [-0.35, 1.12, 0.55], [0.5, 1.08, 0.52], [2.7, 0.62, 0.42]] as const) {
    petal(c, x, y, r * len, r * wide, a + (q() - 0.5) * 0.2, s.lit('#eb9a12'), s.lit('#ffd84a'), 0.66)
    c.fillStyle = fade(s.lit('#d8551c'), 0.55)
    for (let i = 0; i < 7; i++) { const d = r * len * (0.2 + q() * 0.5), b = a + (q() - 0.5) * 0.45; dot(c, x + Math.sin(b) * d, y - Math.cos(b) * d, r * 0.035) }
  }
  petal(c, x, y, r * 0.5, r * 0.16, 0.15, s.lit('#ffcf3a'), s.lit('#fff0a8'))
}

/** A water lily or lotus seen a little from above, open */
export function lotus(s: Stage, x: number, y: number, r: number, color: string, open = 1.25) {
  const { c } = s, pale = mix(color, '#ffffff', 0.55), deep = mix(color, '#5c0f3c', 0.22)
  for (const [n, len, spread, tone] of [[9, 1, 1, 0], [8, 0.95, 0.82, 0.4], [6, 0.86, 0.55, 0.8], [3, 0.74, 0.26, 1]] as const) {
    for (let i = 0; i < n; i++) {
      const q = (i / (n - 1)) * 2 - 1, a = q * open * spread
      petal(c, x + q * r * 0.12, y, r * len * (1 - Math.abs(q) * 0.12), r * 0.24, a, s.lit(mix(pale, '#ffffff', tone * 0.4)), s.lit(mix(deep, color, 0.35 + tone * 0.65)), 0.56)
    }
  }
  for (const a of [-1.55, -1.1, 1.1, 1.55]) petal(c, x, y + r * 0.04, r * 0.72, r * 0.2, a, s.lit(mix(pale, '#ffffff', 0.25)), s.lit(color), 0.6)
}

export function lilyPad(s: Stage, x: number, y: number, r: number, haze = 0, turn = 0.4) {
  const { c } = s
  c.fillStyle = s.lit('#24583f', haze)
  dot(c, x, y + r * 0.05, r, r * 0.33)
  c.fillStyle = s.lit('#4b8c5a', haze)
  c.beginPath()
  c.ellipse(x, y, r * 0.98, r * 0.3, 0, turn, turn + TAU - 0.35)
  c.lineTo(x, y)
  c.fill()
  c.strokeStyle = fade(s.lit('#8fc27f', haze), 0.5)
  c.lineWidth = Math.max(0.25, r * 0.025)
  for (let i = 0; i < 7; i++) {
    const a = turn + 0.5 + i * 0.8
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(x + Math.cos(a) * r * 0.85, y + Math.sin(a) * r * 0.25)
    c.stroke()
  }
}

/** ดอกกระเจียว: green bracts under, pink ones standing up */
export function krachiao(s: Stage, x: number, y: number, h: number, seed = 1) {
  const { c } = s, r = random(seed), lean = (r() - 0.5) * h * 0.12, top = y - h * 0.5
  for (const a of [-0.42, 0.34, 0.08]) petal(c, x, y, h * (0.62 + r() * 0.2), h * 0.075, a + (r() - 0.5) * 0.15, s.lit('#3f7a45'), s.lit('#7fb563'), 0.45)
  c.strokeStyle = s.lit('#5f934f')
  c.lineWidth = h * 0.028
  c.beginPath()
  c.moveTo(x, y)
  c.quadraticCurveTo(x, y - h * 0.3, x + lean, top)
  c.stroke()
  for (let i = 0; i < 5; i++) for (const side of [-1, 1]) petal(c, x + lean, top - h * i * 0.032, h * 0.13, h * 0.05, side * (1.15 - i * 0.12), s.lit('#5d8f55'), s.lit(mix('#b7c98a', '#d977a8', i / 5)), 0.6)
  for (const [lift, len, wide, spread, n, tone] of [[0.15, 0.24, 0.07, 0.95, 5, 0], [0.19, 0.27, 0.072, 0.6, 4, 0.35], [0.23, 0.28, 0.07, 0.25, 3, 0.7]] as const) {
    for (let i = 0; i < n; i++) petal(c, x + lean, top - h * lift, h * len, h * wide, ((i / (n - 1)) * 2 - 1) * spread, s.lit(mix('#f6d3e4', '#ffffff', tone * 0.4)), s.lit(mix('#cf4f95', '#ee86b9', tone)), 0.6)
  }
}

export function leaf(c: Ctx, x: number, y: number, len: number, wide: number, turn: number, color: string, vein: string) {
  petal(c, x, y, len, wide, turn, color, color, 0.5)
  c.save()
  c.translate(x, y)
  c.rotate(turn)
  c.strokeStyle = vein
  c.lineWidth = Math.max(0.3, wide * 0.09)
  c.beginPath()
  c.moveTo(0, 0)
  c.lineTo(0, -len * 0.9)
  c.stroke()
  c.restore()
}

/** ช่อราชพฤกษ์ hanging down from (x, y) */
export function raceme(s: Stage, x: number, y: number, len: number, seed: number, haze = 0) {
  const { c } = s, r = random(seed)
  c.strokeStyle = s.lit('#7f9a3c', haze)
  c.lineWidth = 0.8
  c.beginPath()
  c.moveTo(x, y)
  c.lineTo(x + (r() - 0.5) * 3, y + len)
  c.stroke()
  const n = Math.round(len * 1.5)
  for (let i = 0; i < n; i++) {
    const q = i / n, half = lerp(len * 0.17, 1, q ** 1.3), px = x + (r() - 0.5) * 2 * half, py = y + q * len
    const size = lerp(3.2, 1.2, q) * (0.8 + r() * 0.4) * Math.min(1.2, len / 46)
    if (q > 0.86) { c.fillStyle = s.lit('#c9c73f', haze); dot(c, px, py, size * 0.7); continue }
    const turn = r() * 6
    for (let k = 0; k < 5; k++) petal(c, px, py, size, size * 0.42, turn + k * (TAU / 5), s.lampLit('#e8a80f', haze), s.lampLit(r() > 0.4 ? '#ffd633' : '#ffe975', haze), 0.62)
  }
}

export function pumpkin(s: Stage, x: number, y: number, r: number, face: boolean) {
  const { c } = s
  for (const [d, tone] of [[-0.62, 0.28], [0.62, 0.36], [-0.34, 0.1], [0.34, 0.16], [0, 0]] as const) {
    const g = c.createRadialGradient(x + d * r - r * 0.12, y - r * 0.95, r * 0.05, x + d * r, y - r * 0.7, r * 0.95)
    g.addColorStop(0, s.lit(mix('#ffb057', '#7a2c0c', tone * 0.5)))
    g.addColorStop(1, s.lit(mix('#d9631a', '#5b1d0c', tone)))
    c.fillStyle = g
    dot(c, x + d * r, y - r * 0.68, r * 0.45, r * 0.7)
  }
  c.strokeStyle = s.lit('#5e7a34')
  c.lineWidth = r * 0.16
  c.lineCap = 'round'
  c.beginPath()
  c.moveTo(x, y - r * 1.3)
  c.quadraticCurveTo(x, y - r * 1.6, x + r * 0.22, y - r * 1.66)
  c.stroke()
  if (!face) return
  c.fillStyle = s.lamps ? '#ffe27a' : s.lit('#4a1d10')
  for (const side of [-1, 1]) {
    c.beginPath()
    c.moveTo(x + side * r * 0.5, y - r * 0.72)
    c.lineTo(x + side * r * 0.32, y - r * 1.04)
    c.lineTo(x + side * r * 0.14, y - r * 0.72)
    c.fill()
  }
  c.beginPath()
  c.moveTo(x - r * 0.62, y - r * 0.52)
  c.quadraticCurveTo(x, y - r * 0.3, x + r * 0.62, y - r * 0.52)
  c.quadraticCurveTo(x + r * 0.3, y - r * 0.1, x + r * 0.12, y - r * 0.14)
  c.lineTo(x + r * 0.1, y - r * 0.26)
  c.lineTo(x - r * 0.1, y - r * 0.26)
  c.lineTo(x - r * 0.12, y - r * 0.14)
  c.quadraticCurveTo(x - r * 0.3, y - r * 0.1, x - r * 0.62, y - r * 0.52)
  c.fill()
}

/** กระทง: banana-leaf petals round a cup, flowers, a candle and joss sticks */
export function krathong(s: Stage, x: number, y: number, r: number, color = '#f2a0bd') {
  const { c } = s
  turned(s, x, y, r, [[0.72, 0], [0.86, 0.16], [0.82, 0.3]], '#4d8a4a')
  for (const [n, len, tone] of [[11, 0.72, '#2f6e3f'], [10, 0.54, '#58a052']] as const) {
    for (let i = 0; i < n; i++) { const q = (i / (n - 1)) * 2 - 1; petal(c, x + q * r * 0.7, y - r * 0.18, r * len * (1 - Math.abs(q) * 0.18), r * 0.17, q * 0.75, s.lit(tone), s.lit(mix(tone, '#d8efa0', 0.4)), 0.4) }
  }
  for (const [dx, dy, q, tone] of [[-0.36, 0.42, 0.2, color], [0.36, 0.42, 0.2, '#ffd257'], [-0.12, 0.5, 0.2, '#ffffff'], [0.16, 0.5, 0.2, color]] as const) {
    bloom(s, x + dx * r, y - dy * r, r * q, [{ n: 8, len: 1, wide: 0.3, color: mix(tone, '#a04a3a', 0.15), tip: tone }], '#ffcf4a', 0.3)
  }
  c.fillStyle = s.lamps ? '#fff0c0' : s.lit('#fff0c0')
  c.fillRect(x - r * 0.05, y - r * 1.02, r * 0.1, r * 0.46)
  c.strokeStyle = s.lit('#b05a3a')
  c.lineWidth = r * 0.03
  for (const d of [-0.14, 0.14, 0.21]) { c.beginPath(); c.moveTo(x + d * r * 0.7, y - r * 0.55); c.lineTo(x + d * r * 1.5, y - r * 1.08); c.stroke() }
}
