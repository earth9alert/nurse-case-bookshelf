import { dot, fade, glow, lerp, line, mix, petal, poly, random, turned, type Ctx, type Stage } from './paint'
import { rose } from './plants'

/** Buildings, boats and small things people make */

// Outlines for turned(): [half width, height up from the foot], as parts of the height
const CHEDI = [[0.36, 0], [0.36, 0.05], [0.32, 0.05], [0.32, 0.1], [0.28, 0.1], [0.28, 0.15], [0.24, 0.16], [0.225, 0.22], [0.21, 0.3], [0.175, 0.38], [0.1, 0.44], [0.075, 0.45], [0.075, 0.5], [0.09, 0.5], [0.07, 0.54], [0.074, 0.555], [0.056, 0.59], [0.06, 0.605], [0.043, 0.65], [0.046, 0.665], [0.03, 0.72], [0.018, 0.84], [0.004, 1]]
const PRANG = [[0.26, 0], [0.26, 0.07], [0.22, 0.08], [0.21, 0.16], [0.18, 0.17], [0.17, 0.26], [0.135, 0.28], [0.125, 0.4], [0.1, 0.42], [0.1, 0.56], [0.09, 0.7], [0.066, 0.82], [0.034, 0.9], [0.012, 0.93], [0.004, 1]]

export function chedi(s: Stage, x: number, y: number, h: number, color = '#e2b04a', haze = 0) {
  turned(s, x, y, h, CHEDI, color, haze, 0.34, s.lampLit)
  s.c.strokeStyle = fade(s.lampLit(mix(color, '#7a4a1c', 0.5), haze), 0.6)
  s.c.lineWidth = Math.max(0.3, h * 0.006)
  for (const [a, b] of [[0.34, 0.05], [0.3, 0.1], [0.26, 0.155], [0.222, 0.225], [0.09, 0.5]]) { s.c.beginPath(); s.c.moveTo(x - a * h, y - b * h); s.c.lineTo(x + a * h, y - b * h); s.c.stroke() }
}

/** พระปรางค์วัดอรุณ with its four smaller ones */
export function prang(s: Stage, x: number, y: number, h: number, haze = 0) {
  const tone = '#e3d3bd', { c } = s
  for (const d of [-0.42, 0.42, -0.27, 0.27]) turned(s, x + d * h, y, h * 0.42, PRANG, tone, haze + 0.06, 0.34, s.lampLit)
  turned(s, x, y, h, PRANG, tone, haze, 0.34, s.lampLit)
  c.strokeStyle = fade(s.lit('#a88a72', haze), 0.6)
  c.lineWidth = Math.max(0.3, h * 0.006)
  for (let i = 0; i < 12; i++) { const b = 0.06 + i * 0.066, half = lerp(0.23, 0.07, i / 11); c.beginPath(); c.moveTo(x - half * h, y - b * h); c.lineTo(x + half * h, y - b * h); c.stroke() }
  if (s.lamps) {
    for (const [d, b, q] of [[0, 0.12, 0.34], [0, 0.42, 0.22], [-0.42, 0.1, 0.16], [0.42, 0.1, 0.16]]) glow(c, x + d * h, y - b * h, q * h, '#ffb95e', 0.55)
  }
}

/** A temple hall from the front: tiers of steep roof, gold edges, light in the door */
export function viharn(s: Stage, x: number, y: number, h: number, roof = '#c8552f', haze = 0) {
  const { c, lampLit: lit } = s, wall = y - h * 0.34
  c.fillStyle = lit('#f3e9da', haze)
  c.fillRect(x - h * 0.4, wall, h * 0.8, h * 0.34)
  c.fillStyle = lit('#c9b9a4', haze)
  for (const d of [-0.37, -0.22, 0.17, 0.32]) c.fillRect(x + d * h, wall, h * 0.05, h * 0.34)
  c.fillStyle = s.lamps ? '#ffd27a' : s.lit('#7d3a22', haze)
  c.beginPath()
  c.moveTo(x - h * 0.08, y)
  c.lineTo(x - h * 0.08, y - h * 0.18)
  c.lineTo(x, y - h * 0.29)
  c.lineTo(x + h * 0.08, y - h * 0.18)
  c.lineTo(x + h * 0.08, y)
  c.fill()
  const gable = (half: number, foot: number, peak: number, color: string) => {
    c.fillStyle = color
    c.beginPath()
    c.moveTo(x, y - peak * h)
    c.quadraticCurveTo(x + half * h * 0.32, y - lerp(foot, peak, 0.38) * h, x + half * h, y - foot * h)
    c.lineTo(x + half * h * 0.94, y - (foot - 0.035) * h)
    c.lineTo(x - half * h * 0.94, y - (foot - 0.035) * h)
    c.lineTo(x - half * h, y - foot * h)
    c.quadraticCurveTo(x - half * h * 0.32, y - lerp(foot, peak, 0.38) * h, x, y - peak * h)
    c.fill()
  }
  const gold = lit('#f0c04c', haze), deep = lit(mix(roof, '#3c1020', 0.3), haze)
  gable(0.56, 0.31, 0.72, gold); gable(0.53, 0.32, 0.69, deep)
  gable(0.45, 0.42, 0.86, gold); gable(0.42, 0.43, 0.83, lit(roof, haze))
  gable(0.3, 0.44, 0.76, gold); gable(0.26, 0.46, 0.71, lit('#2f6b52', haze))
  c.fillStyle = gold
  dot(c, x, y - h * 0.55, h * 0.05)
  line(c, [[x, y - h * 0.84], [x + h * 0.01, y - h * 0.95], [x - h * 0.015, y - h]], h * 0.022, gold)
  if (s.lamps) glow(c, x, y - h * 0.12, h * 0.42, '#ffc163', 0.5)
}

/** A block of the city, windows lit after dark */
export function tower(s: Stage, x: number, y: number, wide: number, h: number, color: string, haze: number, seed: number) {
  const { c } = s, r = random(seed)
  const g = c.createLinearGradient(x, 0, x + wide, 0)
  g.addColorStop(0, s.lit(mix(color, '#ffffff', 0.18), haze))
  g.addColorStop(1, s.lit(mix(color, '#28304a', 0.2), haze))
  c.fillStyle = g
  c.fillRect(x, y - h, wide, h)
  const cap = r()
  if (cap > 0.7) c.fillRect(x + wide * 0.25, y - h - h * 0.07, wide * 0.5, h * 0.07)
  else if (cap > 0.45) poly(c, [[x, y - h], [x + wide, y - h - wide * 0.45], [x + wide, y - h]], s.lit(color, haze))
  if (cap > 0.8) c.fillRect(x + wide * 0.48, y - h * 1.2, 0.5, h * 0.14)
  const step = 2.7
  for (let wy = y - h + 2; wy < y - 1.6; wy += step) for (let wx = x + 1.1; wx < x + wide - 1; wx += 2.1) {
    const on = r()
    if (s.lamps) {
      if (on < 0.4) continue
      c.fillStyle = on > 0.93 ? '#cfe6ff' : on > 0.7 ? '#ffe2a0' : '#d99a5a'
      c.globalAlpha = (1 - haze) * (on > 0.7 ? 0.95 : 0.5)
    } else { c.fillStyle = s.lit(on > 0.75 ? '#e8f2f8' : '#5f7690', haze); c.globalAlpha = 0.4 }
    c.fillRect(wx, wy, 1.05, 1.35)
  }
  c.globalAlpha = 1
}

/** ตึกมหานคร: a tall one with pieces missing on its way up */
export function mahanakhon(s: Stage, x: number, y: number, h: number, haze: number) {
  tower(s, x, y, h * 0.2, h, '#8aa0ba', haze, 21)
  const { c } = s, r = random(5)
  c.fillStyle = s.lit('#51657f', Math.min(1, haze + 0.1))
  for (let i = 0; i < 16; i++) { const q = i / 16, side = r() > 0.5; c.fillRect(side ? x + h * (0.2 - 0.05 - r() * 0.04) : x, y - h * (0.35 + q * 0.6), h * (0.05 + r() * 0.04), h * 0.03) }
}

/** สะพานพระราม 8: one leaning mast and a fan of cables */
export function bridge(s: Stage, x: number, y: number, h: number, reach: number, haze = 0.15): number[][] {
  const { c } = s, deck = y - h * 0.16, gold = s.lit('#f1cf7a', haze), lamps: number[][] = []
  const mast = [x, y - h]
  c.lineCap = 'round'
  for (let i = 1; i <= 14; i++) {
    const q = i / 14, px = x - reach * q
    line(c, [[mast[0], mast[1] + h * 0.05 + (1 - q) * h * 0.25], [px, deck]], 0.45, fade(s.lamps ? '#ffdf94' : gold, s.lamps ? 0.75 : 0.8))
    if (i <= 7) line(c, [[mast[0], mast[1] + h * 0.05 + (1 - i / 7) * h * 0.25], [x + reach * 0.3 * (i / 7), deck]], 0.45, fade(s.lamps ? '#ffdf94' : gold, 0.7))
  }
  line(c, [[x - h * 0.13, y], [x - h * 0.035, y - h * 0.5], [x, y - h]], h * 0.035, s.lit('#e9e2d2', haze))
  line(c, [[x + h * 0.13, y], [x + h * 0.035, y - h * 0.5], [x, y - h]], h * 0.035, s.lit('#d2c9b8', haze))
  c.fillStyle = s.lit('#8b8f9c', haze)
  c.fillRect(x - reach - 20, deck, reach * 1.3 + 60, h * 0.035)
  for (let px = x - reach - 14; px < x + reach * 0.3 + 34; px += 7) lamps.push([px, deck - 1.2])
  return lamps
}

/** กระท่อมปลายนา */
export function hut(s: Stage, x: number, y: number, h: number, haze = 0) {
  const { c } = s, wood = s.lit('#7a5a43', haze)
  for (const d of [-0.4, -0.05, 0.4]) c.fillRect(x + d * h, y - h * 0.45, h * 0.045, h * 0.45)
  c.fillStyle = wood
  for (const d of [-0.42, -0.08, 0.37]) c.fillRect(x + d * h, y - h * 0.6, h * 0.05, h * 0.6)
  c.fillRect(x - h * 0.5, y - h * 0.34, h, h * 0.05)
  c.fillStyle = s.lit('#a98058', haze)
  c.fillRect(x - h * 0.4, y - h * 0.62, h * 0.42, h * 0.3)
  if (s.lamps) { c.fillStyle = '#ffd684'; c.fillRect(x + h * 0.08, y - h * 0.58, h * 0.2, h * 0.22); glow(c, x + h * 0.18, y - h * 0.46, h * 0.6, '#ffbf66', 0.5) }
  poly(c, [[x - h * 0.64, y - h * 0.55], [x - h * 0.32, y - h], [x + h * 0.36, y - h], [x + h * 0.64, y - h * 0.55]], s.lit('#c39a5c', haze))
  poly(c, [[x + h * 0.36, y - h], [x + h * 0.64, y - h * 0.55], [x + h * 0.4, y - h * 0.55]], s.lit('#94703f', haze))
  c.strokeStyle = fade(s.lit('#7d5a30', haze), 0.55)
  c.lineWidth = h * 0.012
  for (let i = 0; i < 14; i++) { const q = i / 13; c.beginPath(); c.moveTo(x + lerp(-0.32, 0.36, q) * h, y - h); c.lineTo(x + lerp(-0.64, 0.6, q) * h, y - h * 0.55); c.stroke() }
}

/** A long narrow boat lying on the water at y */
export function boat(c: Ctx, x: number, y: number, len: number, hull: string, rim: string) {
  c.fillStyle = hull
  c.beginPath()
  c.moveTo(x - len * 0.5, y - len * 0.13)
  c.quadraticCurveTo(x - len * 0.36, y + len * 0.02, x - len * 0.2, y + len * 0.025)
  c.lineTo(x + len * 0.26, y + len * 0.025)
  c.quadraticCurveTo(x + len * 0.42, y + len * 0.01, x + len * 0.5, y - len * 0.07)
  c.quadraticCurveTo(x + len * 0.3, y - len * 0.02, x, y - len * 0.022)
  c.quadraticCurveTo(x - len * 0.34, y - len * 0.03, x - len * 0.5, y - len * 0.13)
  c.fill()
  c.strokeStyle = rim
  c.lineWidth = len * 0.014
  c.beginPath()
  c.moveTo(x - len * 0.5, y - len * 0.13)
  c.quadraticCurveTo(x - len * 0.34, y - len * 0.03, x, y - len * 0.022)
  c.quadraticCurveTo(x + len * 0.3, y - len * 0.02, x + len * 0.5, y - len * 0.07)
  c.stroke()
}

/** โคมแดง hanging from (x, y) */
export function lantern(c: Ctx, x: number, y: number, r: number, lit: boolean, swing: number, body = '#d8342c', trim = '#f2bd4a') {
  c.save()
  c.translate(x, y)
  c.rotate(swing)
  c.strokeStyle = trim
  c.lineWidth = r * 0.07
  c.beginPath()
  c.moveTo(0, 0)
  c.lineTo(0, r * 0.5)
  c.stroke()
  const g = c.createRadialGradient(-r * 0.2, r * 1.2, r * 0.1, 0, r * 1.3, r * 1.1)
  g.addColorStop(0, lit ? '#ffd68a' : mix(body, '#ffffff', 0.35))
  g.addColorStop(lit ? 0.55 : 0.5, body)
  g.addColorStop(1, mix(body, '#4a0812', 0.5))
  c.fillStyle = g
  dot(c, 0, r * 1.3, r, r * 0.8)
  c.strokeStyle = fade(trim, 0.45)
  c.lineWidth = r * 0.035
  for (const q of [0.3, 0.68]) { c.beginPath(); c.ellipse(0, r * 1.3, r * q, r * 0.8, 0, 0, 7); c.stroke() }
  c.fillStyle = trim
  c.fillRect(-r * 0.4, r * 0.46, r * 0.8, r * 0.13)
  c.fillRect(-r * 0.4, r * 2.02, r * 0.8, r * 0.13)
  c.strokeStyle = body
  c.lineWidth = r * 0.05
  for (const d of [-0.16, -0.05, 0.05, 0.16]) { c.beginPath(); c.moveTo(d * r, r * 2.14); c.lineTo(d * r * 1.3, r * 2.85); c.stroke() }
  c.restore()
}

/** โคมลอย, warm from below */
export function skyLantern(c: Ctx, x: number, y: number, r: number, a: number) {
  c.globalAlpha = a
  glow(c, x, y, r * 4, '#ffb04a', 0.4 * a)
  const g = c.createLinearGradient(0, y - r * 1.2, 0, y + r)
  g.addColorStop(0, '#f08b3c')
  g.addColorStop(0.6, '#ffc766')
  g.addColorStop(1, '#fff3c4')
  c.fillStyle = g
  c.beginPath()
  c.moveTo(x - r * 0.62, y + r)
  c.bezierCurveTo(x - r * 1.1, y - r * 0.2, x - r * 0.8, y - r * 1.3, x, y - r * 1.3)
  c.bezierCurveTo(x + r * 0.8, y - r * 1.3, x + r * 1.1, y - r * 0.2, x + r * 0.62, y + r)
  c.fill()
  c.globalAlpha = 1
}

export function balloon(c: Ctx, x: number, y: number, r: number, color: string, sway: number, heart = false) {
  c.strokeStyle = fade(color, 0.7)
  c.lineWidth = Math.max(0.35, r * 0.05)
  c.beginPath()
  c.moveTo(x, y + r * 1.1)
  c.bezierCurveTo(x + sway * r, y + r * 1.9, x - sway * r, y + r * 2.6, x + sway * r * 0.6, y + r * 3.4)
  c.stroke()
  const g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.05, x, y, r * 1.25)
  g.addColorStop(0, mix(color, '#ffffff', 0.65))
  g.addColorStop(0.4, color)
  g.addColorStop(1, mix(color, '#3a1030', 0.3))
  c.fillStyle = g
  if (heart) heartPath(c, x, y, r)
  else { c.beginPath(); c.ellipse(x, y, r * 0.9, r * 1.08, 0, 0, 7); c.moveTo(x, y + r); c.lineTo(x + r * 0.14, y + r * 1.2); c.lineTo(x - r * 0.14, y + r * 1.2) }
  c.fill()
}

export function heartPath(c: Ctx, x: number, y: number, r: number) {
  c.beginPath()
  c.moveTo(x, y + r * 1.05)
  c.bezierCurveTo(x - r * 1.7, y - r * 0.15, x - r * 0.85, y - r * 1.35, x, y - r * 0.45)
  c.bezierCurveTo(x + r * 0.85, y - r * 1.35, x + r * 1.7, y - r * 0.15, x, y + r * 1.05)
}

/** A present with its ribbon; (x, y) is the middle of its foot */
export function present(s: Stage, x: number, y: number, w: number, h: number, tone: string, band: string) {
  const { c, lit } = s, g = c.createLinearGradient(x - w / 2, 0, x + w / 2, 0)
  g.addColorStop(0, lit(mix(tone, '#ffffff', 0.18)))
  g.addColorStop(1, lit(mix(tone, '#2c2234', 0.2)))
  c.fillStyle = g
  c.fillRect(x - w / 2, y - h, w, h)
  c.fillStyle = lit(mix(tone, '#ffffff', 0.3))
  c.fillRect(x - w / 2 - 0.7, y - h - 0.6, w + 1.4, h * 0.24)
  c.fillStyle = lit(band)
  c.fillRect(x - w * 0.08, y - h - 0.6, w * 0.16, h + 0.6)
  for (const a of [-0.95, 0.95]) { petal(c, x, y - h - 0.4, w * 0.42, w * 0.17, a, lit(band), lit(mix(band, '#ffffff', 0.4))) }
  for (const a of [-1.9, 1.9]) petal(c, x, y - h - 0.6, w * 0.3, w * 0.07, a, lit(band))
  dot(c, x, y - h - 0.8, w * 0.07)
}

const FROST = '#fff8ee'
/** One round of the cake, icing running down from its top edge */
function tier(s: Stage, x: number, y: number, half: number, h: number, tone: string, seed: number) {
  const { c, lampLit: lit } = s, flat = half * 0.17, r = random(seed)
  const g = c.createLinearGradient(x - half, 0, x + half, 0)
  g.addColorStop(0, lit(mix(tone, '#5a2036', 0.14))); g.addColorStop(0.3, lit(mix(tone, '#ffffff', 0.35))); g.addColorStop(0.62, lit(tone)); g.addColorStop(1, lit(mix(tone, '#4a1a3a', 0.28)))
  c.fillStyle = g
  c.beginPath()
  c.moveTo(x - half, y - h)
  c.lineTo(x - half, y)
  c.ellipse(x, y, half, flat, 0, Math.PI, 0, true)
  c.lineTo(x + half, y - h)
  c.fill()
  const n = Math.round(half / 1.55)
  for (let i = 0; i <= n; i++) {
    const a = Math.PI * (i / n), px = x - Math.cos(a) * half * 0.985, py = y - h + Math.sin(a) * flat, run = h * (0.14 + r() * 0.34)
    line(c, [[px, py], [px, py + run]], half * 0.115, lit(mix(FROST, '#c79aa8', 0.1 + 0.32 * (i / n))))
  }
  c.fillStyle = lit(mix(FROST, '#e8b8c4', 0.12)); dot(c, x, y - h, half, flat)
  c.fillStyle = lit(FROST); dot(c, x - half * 0.06, y - h - flat * 0.12, half * 0.9, flat * 0.8)
  // A string of cream around the foot
  for (let i = 0; i <= n * 1.3; i++) {
    const a = Math.PI * (i / (n * 1.3))
    c.fillStyle = lit(mix('#ffffff', '#d9a6b6', 0.35 * (i / (n * 1.3))))
    dot(c, x - Math.cos(a) * half * 1.01, y + Math.sin(a) * flat - 0.5, half * 0.062)
  }
}

/** A cake of three rounds; gives back where its candles burn */
export function cake(s: Stage, x: number, y: number, k: number): number[][] {
  const { c, lampLit: lit } = s
  turned(s, x, y, 10 * k, [[1.15, 0], [1.1, 0.06], [0.4, 0.2], [0.3, 0.5], [0.42, 0.74], [3.1, 0.86], [3.15, 1]], '#f6efe6', 0, 0.34, lit)
  tier(s, x, y - 10 * k, 27 * k, 19 * k, '#f7a8bd', 3)
  tier(s, x, y - 29 * k, 19.5 * k, 17 * k, '#fdf0dc', 7)
  tier(s, x, y - 46 * k, 12 * k, 14 * k, '#f58ba9', 11)
  for (const [dx, dy, r, tone] of [[-21, 27.5, 4.4, '#e23d6c'], [-14.5, 29.8, 3.7, '#ffb3c6'], [20.5, 27.6, 4.2, '#f2799a'], [15, 46, 3.6, '#e23d6c'], [9.6, 47.6, 3, '#ffc9d6'], [-13.6, 45.6, 3.2, '#f2799a']] as const) {
    for (const a of [-1.5, 0.6, 2.2]) petal(c, x + dx * k, y - dy * k, r * 1.6 * k, r * 0.55 * k, a + dx, lit('#4f8f5a'), lit('#8fc486'))
    rose({ ...s, lit }, x + dx * k, y - dy * k, r * k, tone, dx + 40)
  }
  const flames: number[][] = []
  for (const [i, dx] of [-7.4, -3.7, 0, 3.7, 7.4].entries()) {
    const px = x + dx * k, foot = y - (60 + (i % 2 ? 0.8 : -0.6)) * k, tall = 9 * k, tone = ['#7fcdf0', '#ffd166', '#b9a2f0', '#8fd8c2', '#ff9ebb'][i]
    line(c, [[px, foot], [px, foot - tall]], 1.7 * k, lit(tone))
    for (let q = 0; q < 3; q++) line(c, [[px - 0.75 * k, foot - tall * (0.22 + q * 0.3)], [px + 0.75 * k, foot - tall * (0.34 + q * 0.3)]], 0.55 * k, lit('#ffffff'))
    flames.push([px, foot - tall])
  }
  return flames
}

/** A hot-air balloon: (x, y) is the middle of the round part */
export function airship(s: Stage, x: number, y: number, r: number, tones: string[], haze = 0) {
  const { c, lit } = s, neck = 1.42, at = (v: number) => (v < 0.44 ? Math.sqrt(1 - ((0.44 - v) / 0.44) ** 2) : lerp(1, 0.2, ((v - 0.44) / 0.56) ** 1.55))
  const top = y - r, tall = r * (1 + neck), gores = 14
  const edge = (u: number) => Array.from({ length: 25 }, (_, i) => [x + Math.sin(u) * at(i / 24) * r, top + (i / 24) * tall])
  for (let i = 0; i < gores; i++) {
    const a = (i / gores - 0.5) * Math.PI, b = ((i + 1.04) / gores - 0.5) * Math.PI, mid = (a + b) / 2
    const shade = mid < -0.5 ? 0.12 * (-mid - 0.5) : 0.24 * Math.max(0, mid + 0.1), tone = tones[i % tones.length]
    poly(c, [...edge(a), ...edge(Math.min(b, Math.PI / 2)).reverse()], lit(mix(mix(tone, '#ffffff', Math.max(0, 0.26 - Math.abs(mid + 0.45) * 0.28)), '#2c2244', shade), haze))
  }
  if (s.lamps) glow(c, x, y + r * 0.7, r * 1.5, '#ffb45c', 0.5 * (1 - haze))
  const foot = top + tall, basket = foot + r * 0.42
  for (const d of [-1, 1]) line(c, [[x + d * r * 0.19, foot], [x + d * r * 0.14, basket]], Math.max(0.3, r * 0.022), lit('#6b4a3a', haze))
  c.fillStyle = lit('#9a6239', haze)
  c.fillRect(x - r * 0.16, basket, r * 0.32, r * 0.22)
  c.fillStyle = lit('#d79a5c', haze)
  c.fillRect(x - r * 0.18, basket - r * 0.01, r * 0.36, r * 0.05)
  if (s.lamps) glow(c, x, foot + r * 0.1, r * 0.4, '#ffe0a0', 0.9)
}

/** A number in light bulbs */
const DIGITS = ['01110100011001110101110011000101110', '00100011000010000100001000010001110', '01110100010000100010001000100011111', '11111000100010000010000011000101110', '00010001100101010010111110001000010', '11111100001111000001000011000101110', '00110010001000011110100011000101110', '11111000010001000100010000100001000', '01110100011000101110100011000101110', '01110100011000101111000010001001100']
export function bulbs(text: string, x: number, y: number, step: number): number[][] {
  const out: number[][] = [], wide = text.length * 6 - 1
  ;[...text].forEach((ch, i) => [...DIGITS[Number(ch)]].forEach((on, k) => {
    if (on === '1') out.push([x + (i * 6 + (k % 5) - (wide - 1) / 2) * step, y + (Math.floor(k / 5) - 6) * step])
  }))
  return out
}
