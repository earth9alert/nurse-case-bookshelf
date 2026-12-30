import type { LookId } from './calendar'
import { moodOf } from './looks'
import { airship, balloon, boat, bridge, bulbs, cake, chedi, hut, lantern, mahanakhon, prang, present, tower, viharn } from './builds'
import { drift, fireflies, fireworks, flicker, flock, rain, rise, type Light, type Tap } from './motion'
import {
  carpet, clamp, cloud, dot, fade, glow, grass, lerp, line, mist, mix, moonDisc, paintSky, petal, poly, random, ridge, sprite, stage, TAU, turned, wander, water,
  type Actor, type Ctx, type Stage, type View,
} from './paint'
import { bloom, branch, canna, canopy, daisy, grove, jasmine, krachiao, krathong, leaf, lilyPad, lotus, palm, peep, pine, pumpkin, raceme, rose, sunflower, tree } from './plants'

/** The 26 pictures of the year, and 3 for days of her own. Each paints what stands still and gives back what moves. */

interface Scene {
  paint: (s: Stage) => Actor[]
  /** What a tap throws up, and its colours */
  tap: Tap
  colors: string[]
}

const PINK = ['#b8527c', '#d9739a', '#ef9dbb', '#fbc6d8', '#ffe6ee']
const GREEN = ['#2f5f3e', '#437a49', '#5f9654', '#86b468']
const FIELD = ['#4f8b4c', '#69a355', '#8cbd66', '#b3d480']
const PAPER = ['#ff7a8a', '#ffc94a', '#5cc3e8', '#8f8bf0', '#6fd3a2']

const sides = (s: Stage) => [-s.w / 2, s.w / 2] as const
/** Extra pieces for a wide picture */
const more = (s: Stage, n: number) => Math.round(n * (s.w / 360))

const PARTY = ['#ff8fab', '#ffd166', '#8fd8c2', '#b9a2f0', '#8ecbf5']

const SCENES: Record<LookId, Scene> = {
  // ── วันพิเศษของเรา ──
  birthday: {
    tap: 'confetti', colors: PARTY,
    paint(s) {
      const [L, R] = sides(s), out = paintSky(s, { clouds: 1.1 }), { c } = s
      ridge(s, { y: -54, amp: 24, seed: 71, color: '#8fb6a4', haze: 0.55 })
      const mid = ridge(s, { y: -36, amp: 10, seed: 74, color: '#6fa06c', haze: 0.24, wide: 120 })
      grove(s, mid, L, R, more(s, 20), 21, ['#3f7352', '#5b9463', '#86b878'], 0.24, 72)
      const near = ridge(s, { y: -17, amp: 5, seed: 78, color: '#7cb866', wide: 150, mist: 0.08 })
      carpet(s, -20, 2, ['#8fcb74', '#74b35f', '#a9dc8a', '#ffd9e4', '#fff3c9'], { n: 420, size: 2, edge: near })

      // Flags and lamps from one side to the other
      const rope = (q: number, y: number, sag: number) => [lerp(L - 4, R + 4, q), y + Math.sin(q * Math.PI) * sag + Math.sin(q * Math.PI * 3) * 2]
      for (const [y, sag, seed] of [[-128, 27, 0], [-112, 16, 2]] as const) {
        line(c, Array.from({ length: 50 }, (_, i) => rope(i / 49, y, sag)), 0.6, fade(s.lit('#7a5560'), 0.8))
        if (seed) continue
        const n = more(s, 21)
        for (let i = 0; i < n; i++) {
          const [ax, ay] = rope((i + 0.12) / n, y, sag), [bx, by] = rope((i + 0.88) / n, y, sag), tone = PARTY[i % 5]
          poly(c, [[ax, ay], [bx, by], [(ax + bx) / 2, (ay + by) / 2 + 13]], s.lampLit(tone))
          poly(c, [[ax, ay], [(ax + bx) / 2, (ay + by) / 2], [(ax + bx) / 2, (ay + by) / 2 + 13]], s.lampLit(mix(tone, '#ffffff', 0.28)))
        }
      }
      const n = more(s, 14), lamps: Light[] = Array.from({ length: n }, (_, i) => { const [x, y] = rope((i + 0.5) / n, -112, 16); return { x, y: y + 2.6, r: s.lamps ? 13 : 5, color: '#ffd98a' } })
      for (const q of lamps) { line(c, [[q.x, q.y - 2.6], [q.x, q.y - 1]], 0.8, s.lit('#5b4048')); c.fillStyle = s.lamps ? '#fff3cf' : s.lit('#fff0c4'); dot(c, q.x, q.y, 1.7, 2) }

      // The table with the cake
      const x = L + s.w * 0.6, top = -25, half = 50
      c.fillStyle = 'rgba(30,40,30,0.16)'; dot(c, x + 4, -2, half * 1.12, 5)
      const cloth = c.createLinearGradient(x - half, 0, x + half, 0)
      for (const [q, tone] of [[0, '#e9dfe6'], [0.3, '#ffffff'], [0.65, '#f6eef0'], [1, '#cfc0d2']] as const) cloth.addColorStop(q, s.lampLit(tone))
      c.fillStyle = cloth
      c.beginPath()
      c.moveTo(x - half, top)
      for (let i = 0; i <= 10; i++) c.lineTo(x - half * 1.05 + (i / 10) * half * 2.1, i % 2 ? -4.5 : -2)
      c.lineTo(x + half, top)
      c.fill()
      for (let i = 1; i < 10; i++) line(c, [[x - half + i * half * 0.2, top + 5], [x - half * 1.05 + i * half * 0.21, -5]], 0.7, fade(s.lit('#a992ac'), 0.35))
      c.fillStyle = s.lampLit('#fffdfa'); dot(c, x, top, half, 5.4)
      c.fillStyle = s.lampLit('#f8a9bf')
      for (let i = 0; i < 26; i++) { const a = Math.PI * (i / 25); dot(c, x - Math.cos(a) * half * 0.995, top + Math.sin(a) * 5.2 + 2.4, 1.9) }
      const flames = cake(s, x, top + 1, 1.06)
      if (s.lamps) glow(c, x, top - 62, 66, '#ffc46e', 0.4)
      // Cupcakes beside it
      for (const [dx, tone] of [[-42, '#b9a2f0'], [-33.5, '#ffd166'], [36, '#8fd8c2'], [44, '#ff8fab']] as const) {
        poly(c, [[x + dx - 3.6, top - 3.6], [x + dx + 3.6, top - 3.6], [x + dx + 2.6, top + 1.6], [x + dx - 2.6, top + 1.6]], s.lampLit(mix(tone, '#7a4a5a', 0.25)))
        for (const [oy, q] of [[-4.6, 4.2], [-6.8, 3], [-8.6, 1.7]]) { c.fillStyle = s.lampLit(mix(tone, '#ffffff', 0.45 + oy * -0.03)); dot(c, x + dx, top + oy, q, q * 0.62) }
        c.fillStyle = s.lampLit('#e23d5c'); dot(c, x + dx, top - 10, 1.1)
      }

      const gifts: [number, number, number, string, string][] = [[-68, 17, 14, '#8ecbf5', '#ffffff'], [-83, 13, 19, '#ff8fab', '#ffe9a8'], [66, 15, 18, '#b9a2f0', '#fff3cf'], [80, 17, 12, '#ffd166', '#ff7f9f']]
      for (const [dx, w, h, tone, band] of gifts) if (x + dx < R - 4 && x + dx > L + 4) present(s, x + dx, -0.5, w, h, tone, band)

      // Two bunches of balloons, each held by one knot
      const bunches = [{ x: L + Math.min(44, s.w * 0.12), y: -14, k: 1 }, { x: R - Math.min(24, s.w * 0.07), y: -22, k: 1.08 }]
      const held = bunches.flatMap((b, j) => [[-16, 62, 9.5], [15, 66, 9], [-3, 50, 10.5], [1, 79, 9.5], [-22, 82, 8]].map(([dx, dy, r], i) => ({ knot: b, x: b.x + dx * b.k * (j ? 0.85 : 1), y: b.y - dy * b.k, r: r * b.k, color: s.lit(PARTY[(i * 2 + j) % 5]), p: i * 1.9 + j })))
      out.push((live, t) => {
        for (const q of held) {
          const dx = Math.sin(t * 0.8 + q.p) * 3.4, dy = Math.sin(t * 1.1 + q.p * 2) * 1.2
          live.strokeStyle = fade(q.color, 0.75)
          live.lineWidth = 0.45
          live.beginPath()
          live.moveTo(q.knot.x, q.knot.y)
          live.quadraticCurveTo(q.knot.x + (q.x - q.knot.x) * 0.2, lerp(q.knot.y, q.y, 0.55), q.x + dx, q.y + dy + q.r)
          live.stroke()
          balloon(live, q.x + dx, q.y + dy, q.r, q.color, 0)
        }
      })
      for (const [i, b] of bunches.entries()) present(s, b.x, b.y + 13, 15, 13, i ? '#8fd8c2' : '#ffd166', i ? '#ffffff' : '#ff8fab')
      out.push(flicker(lamps, s.lamps ? 0.75 : 0.35), flicker(flames.map(([fx, fy]) => ({ x: fx, y: fy, r: s.lamps ? 11 : 6, color: '#ffc45a' })), 0.8, true),
        drift(s, 'confetti', PARTY, { n: 22, size: 1.8, fall: 9 }))
      return out
    },
  },

  anniversary: {
    tap: 'heart', colors: ['#f0507e', '#ff8fae', '#ffc2d2', '#ffd98a'],
    paint(s) {
      const [L, R] = sides(s), out = paintSky(s, { clouds: 1.1, moon: 1.15 }), { c } = s
      ridge(s, { y: -62, amp: 32, seed: 83, color: '#9d86a8', haze: 0.62, wide: 76 })
      ridge(s, { y: -52, amp: 18, seed: 86, color: '#7f6f92', haze: 0.4, wide: 100 })
      grove(s, () => -46, L, R, more(s, 24), 10, ['#4a5f5c', '#65796a', '#8d9a78'], 0.34, 85)
      out.push(water(s, -45, { to: -6, tint: '#6b86a8', deep: 0.45 }))
      const near = ridge(s, { y: -14, amp: 5, seed: 88, color: '#6d9a62', wide: 130, mist: 0.1 })
      carpet(s, -17, 2, ['#82b06c', '#668f58', '#a2c886'], { n: 330, size: 2, edge: near })

      const x = L + s.w * 0.62, k = 2.9, cy = -64, r = random(84)
      const heart = (a: number, q = 1) => [x + 16 * Math.sin(a) ** 3 * k * q, cy - (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * k * q]
      // A path of petals up to it
      for (let i = 0; i < 260; i++) {
        const q = r(), wide = lerp(30, 9, q)
        c.fillStyle = s.lampLit(['#f9b3c4', '#ffdbe4', '#ee6d90', '#fff1f3'][Math.floor(r() * 4)])
        dot(c, x + (1 - q) * -14 + (r() + r() - 1) * wide, lerp(1, -13, q), lerp(1.7, 0.8, q), lerp(0.8, 0.4, q), r() * 3)
      }
      if (s.lamps) glow(c, x, cy + 4, 82, '#ffb46a', 0.42)
      // The stand, then leaves, then the roses, the far side first
      line(c, [[x - 15, -9], [x, -20], [x + 15, -9]], 2.4, s.lampLit('#8a6248'))
      const ring = Array.from({ length: 58 }, (_, i) => [...heart((i / 58) * TAU, 0.97 + r() * 0.08), 4 + r() * 3, r()])
      line(c, Array.from({ length: 61 }, (_, i) => heart((i / 60) * TAU)), 4, s.lampLit('#3f6b48'))
      for (const [px, py, size] of ring) for (let j = 0; j < 3; j++) leaf(c, px, py, size * (1.5 + r() * 0.6), size * 0.55, r() * TAU, s.lampLit(['#2f6844', '#437f50', '#6fa568'][j]), fade(s.lit('#b9dba4'), 0.5))
      const roses = { ...s, lit: s.lampLit }
      ring.sort((a, b) => a[1] - b[1]).forEach(([px, py, size, tone], i) => rose(roses, px, py, size, ['#e23d6c', '#f58ba9', '#ffe3e6', '#c9264f', '#ffb9a8'][Math.floor(tone * 5)], i + 5))
      for (const dx of [-24, -15, -6, 5, 14, 23]) { const size = 6.5 - Math.abs(dx) * 0.09; rose(roses, x + dx, -8 + Math.abs(dx) * 0.12, size, ['#f58ba9', '#e23d6c', '#ffe3e6'][Math.abs(dx) % 3], dx + 60) }

      // Inside the heart: the years in lights, or a small heart of them
      const digits = s.years ? String(Math.min(99, s.years)) : '', step = digits.length > 1 ? 4.5 : 5.2
      const lights = (digits ? bulbs(digits, x, cy + step * 3 + 2, step) : Array.from({ length: 22 }, (_, i) => heart((i / 22) * TAU, 0.44))).map(([bx, by]) => ({ x: bx, y: by, r: s.lamps ? 6.5 : 4.5, color: '#ffc765' }))
      // On a plate in the shape of the number, as the letters over a theatre
      if (digits) for (const [grow, tone] of [[0.92, '#f3c677'], [0.76, '#8e1f42']] as const) { c.fillStyle = s.lampLit(tone); for (const q of lights) { c.beginPath(); c.roundRect(q.x - step * grow, q.y - step * grow, step * grow * 2, step * grow * 2, step * 0.5); c.fill() } }
      for (const q of lights) {
        c.fillStyle = s.lit('#5e1a30'); dot(c, q.x + 0.3, q.y + 0.4, step * 0.36)
        c.fillStyle = s.lamps ? '#fff6da' : '#fff0c4'; dot(c, q.x, q.y, step * 0.31)
      }

      // Candles in glasses along the grass and little lights out on the water
      const glasses: number[][] = []
      for (let i = 0; i < more(s, 13); i++) {
        const gx = L + ((i + 0.5) / more(s, 13)) * s.w + (r() - 0.5) * 9, near = Math.abs(gx - x) < 34
        if (near) continue
        const gy = -3 - r() * 8, h = 7.5 + r() * 3.5
        c.fillStyle = s.lampLit('#fff6e4'); c.fillRect(gx - 1.7, gy - h * 0.6, 3.4, h * 0.6)
        c.fillStyle = 'rgba(255,255,255,0.28)'; c.fillRect(gx - 3, gy - h, 6, h)
        c.fillStyle = 'rgba(255,255,255,0.6)'; c.fillRect(gx - 2.5, gy - h, 0.7, h); dot(c, gx, gy - h, 3, 0.7)
        glasses.push([gx, gy - h * 0.6])
      }
      const afloat = Array.from({ length: more(s, 9) }, () => ({ x: L + r() * s.w, y: lerp(-40, -21, r()), p: r() * 6 })).filter((q) => Math.abs(q.x - x) > 26)
      out.push((live, t) => {
        for (const q of afloat) {
          const fx = q.x + Math.sin(t * 0.25 + q.p) * 5, fy = q.y + Math.sin(t * 0.9 + q.p) * 0.4, z = lerp(0.6, 1.25, (q.y + 40) / 19)
          glow(live, fx, fy - z, z * (s.lamps ? 9 : 5), '#ffc56a', 0.75)
          live.fillStyle = s.lampLit('#ff9db3')
          for (const a of [-0.9, -0.3, 0.3, 0.9]) petal(live, fx, fy + z * 0.5, z * 3.6, z * 1.1, a, s.lampLit('#ee6d90'), s.lampLit('#ffd3de'))
          for (let i = 1; i < 4; i++) { live.fillStyle = fade('#ffd08a', 0.32 / i); live.fillRect(fx - z * 1.4 + Math.sin(t * 2 + i + q.p) * 0.6, fy + z * (0.6 + i), z * 2.8, 0.5) }
        }
      }, flicker(lights, s.lamps ? 0.5 : 0.4), flicker(glasses.map(([gx, gy]) => ({ x: gx, y: gy, r: s.lamps ? 12 : 6, color: '#ffb95a' })), 0.75, true),
      rise(s, 'heart', ['#ee4b78', '#ff7f9f', '#ffb0c4'], { n: 4, size: 6, speed: 5, from: -44, seed: 33 }),
      drift(s, 'petal', ['#f2799a', '#ffc2d0', '#ffe3e6'], { n: 12, size: 2.2, top: -112 }))
      return out
    },
  },

  ourday: {
    tap: 'petal', colors: PARTY,
    paint(s) {
      const [L, R] = sides(s), out = paintSky(s, { clouds: 1.4 }), { c } = s
      ridge(s, { y: -58, amp: 34, seed: 121, color: '#86a3c4', haze: 0.62, wide: 70 })
      const mid = ridge(s, { y: -42, amp: 22, seed: 124, color: '#7bab93', haze: 0.34, wide: 92 })
      grove(s, mid, L, R, more(s, 22), 11, ['#4a7f66', '#68a077', '#95c288'], 0.3, 122)
      mist(s, -40, 11, 0.6)
      ridge(s, { y: -26, amp: 11, seed: 127, color: '#86bd72', haze: 0.08, wide: 130 })
      // ทุ่งคอสมอส: far as colour, near as flowers
      const near = ridge(s, { y: -13, amp: 9, seed: 129, color: '#6fae60', wide: 140, mist: 0 })
      carpet(s, -29, 2, ['#f58fb4', '#ffc4d8', '#c9a4f0', '#ffffff', '#7fbd6c', '#94cc7c'], { n: 900, size: 2, edge: (x) => near(x) - 9 })

      const ships = [
        { q: 0.7, y: -88, r: 29, tones: ['#ff7f96', '#ff7f96', '#fff4e2', '#ffd166', '#ffd166', '#fff4e2'], haze: 0, p: 0 },
        { q: 0.4, y: -90, r: 12.5, tones: ['#8f8bf0', '#ffffff'], haze: 0.22, p: 2 },
        { q: 0.93, y: -72, r: 9.5, tones: ['#4fb8a8', '#fff0c4'], haze: 0.26, p: 4 },
        ...(s.w > 480 ? [{ q: 0.2, y: -96, r: 17, tones: ['#5cb3e8', '#5cb3e8', '#ffffff'], haze: 0.1, p: 1.2 }, { q: 0.56, y: -70, r: 7.5, tones: ['#ff9f6b', '#fff0d8'], haze: 0.36, p: 3 }] : []),
      ].map((b) => ({ ...b, x: L + b.q * s.w, draw: sprite(s, b.r * 2.35, (on) => airship(on, 0, -b.r * 0.55, b.r, b.tones, b.haze)) })).sort((a, b) => a.r - b.r)
      out.push((live, t) => {
        for (const b of ships) b.draw(live, b.x + Math.sin(t * 0.13 + b.p) * b.r * 0.5, b.y + b.r * 0.55 + Math.sin(t * 0.3 + b.p) * 3)
      }, flock(s, 5, fade(s.sky.ink, 0.45), { y: -112, size: 2.8 }))

      // Close by, taller towards the corners
      const r = random(125), tall = Array.from({ length: more(s, 46) }, () => {
        const side = r() < 0.5 ? -1 : 1, d = r() ** 1.5 * Math.min(0.48, 190 / s.w), x = (side > 0 ? R : L) - side * d * s.w
        return { x, y: -7 - (1 - d / 0.48) ** 2 * 46 * (0.3 + r() * 0.7), size: 5.4 + r() * 4, tone: Math.floor(r() * 4), lean: (r() - 0.5) * 12, turn: r() * 6 }
      }).sort((a, b) => a.y - b.y)
      for (const f of tall) line(c, [[f.x - f.lean, 2], [f.x - f.lean * 0.4, f.y * 0.5], [f.x, f.y]], 0.8, s.lit('#568f50'))
      grass(s, 2, 13, ['#5b9a52', '#79b566', '#4a8646'], { n: 150, lean: 0.35 })
      for (const f of tall) {
        const [color, tip] = [['#d9628f', '#ff9dbf'], ['#e58fb4', '#ffd9e6'], ['#a277d6', '#d9bdf7'], ['#e6dfe8', '#ffffff']][f.tone]
        bloom(s, f.x, f.y, f.size, [{ n: 8, len: 1, wide: 0.36, color, tip, broad: 0.74, turn: f.turn }], '#f3b72e', 0.24)
      }
      out.push(drift(s, 'petal', ['#ff9dbf', '#ffffff', '#d9bdf7'], { n: 10, size: 1.8, top: -100 }))
      return out
    },
  },

  // ── เทศกาล ──
  newyear: {
    tap: 'firework', colors: PAPER,
    paint(s) {
      const [L, R] = sides(s), out = paintSky(s, { clouds: 0.8 }), r = random(12), bank = -43
      for (let x = L - 6; x < R; x += 7 + r() * 8) tower(s, x, bank, 7 + r() * 7, 12 + r() * 26, '#8b9db8', 0.62, Math.floor(r() * 999))
      mahanakhon(s, L + s.w * 0.44, bank, 63, 0.3)
      for (let x = L - 4; x < R; x += 10 + r() * 14) if (Math.abs(x - (L + s.w * 0.47)) > 9) tower(s, x, bank, 8 + r() * 8, 10 + r() * 30, '#7488a8', 0.34, Math.floor(r() * 999))
      grove(s, () => bank + 1, L, R, more(s, 26), 7, ['#33564f', '#46705c', '#5f8a68'], 0.25, 3)
      const lamps = bridge(s, R - Math.min(74, s.w * 0.2), bank + 1, 62, Math.min(118, s.w * 0.29))
      prang(s, L + Math.min(66, s.w * 0.17), bank + 1, 50, 0.06)
      if (s.lamps) for (const [x, y] of lamps) glow(s.c, x, y, 4.5, '#ffcf7a', 0.85)
      const shine = water(s, bank, { tint: '#2f6d94', ripple: 1.3 })

      // The year on a landing by the river
      const { c } = s, year = String(s.date.getFullYear() + (s.date.getMonth() > 5 ? 1 : 0) + 543), step = 2.75, px = L + s.w * 0.5
      const spots = bulbs(year, px, -9, step), half = step * 13.4
      c.fillStyle = s.lit('#8a5a44')
      c.fillRect(px - half - 6, -6.4, half * 2 + 12, 8)
      c.fillStyle = s.lit('#b27a58')
      c.fillRect(px - half - 6, -7.4, half * 2 + 12, 1.8)
      if (!s.lamps) { c.fillStyle = s.lit('#fff7ea'); c.fillRect(px - half - 1, -28.6, half * 2 + 2, 21.6) }
      for (const [x, y] of spots) {
        if (s.lamps) glow(c, x, y, 3.4, '#ffb648', 0.75)
        c.fillStyle = s.lamps ? '#fff6dc' : s.lit('#e2446f')
        dot(c, x, y, s.lamps ? 1.12 : 1.36)
      }
      const boats = [{ x: L + s.w * 0.12, y: -22, l: 26, v: 2.4 }, { x: R - s.w * 0.1, y: -29, l: 19, v: -1.8 }]
      out.push((live, t) => {
        for (const b of boats) {
          const x = ((b.x - L + t * b.v) % (s.w + 60) + s.w + 60) % (s.w + 60) + L - 30, y = b.y + Math.sin(t + b.l) * 0.4
          boat(live, x, y, b.l, s.lit('#6b4436'), s.lit('#d9a35c'))
          if (s.lamps) for (let i = 0; i < 6; i++) glow(live, x + (i / 5 - 0.5) * b.l * 0.8, y - b.l * 0.1, 3.2, '#ffcb6e', 0.8)
        }
      }, shine)
      if (s.lamps) out.push(fireworks(s, { from: bank, line: bank }))
      else out.push(rise(s, 'balloon', PAPER, { n: 7, size: 6, from: bank }), drift(s, 'confetti', PAPER, { n: 20, size: 1.9, fall: 8, top: -120 }))
      return out
    },
  },

  children: {
    tap: 'confetti', colors: PAPER,
    paint(s) {
      const [L, R] = sides(s), out = paintSky(s, { clouds: 1.7 }), { c } = s
      ridge(s, { y: -52, amp: 26, seed: 4, color: '#7fb0b4', haze: 0.55 })
      ridge(s, { y: -40, amp: 18, seed: 9, color: '#86bd76', haze: 0.22, wide: 120 })
      const near = ridge(s, { y: -22, amp: 14, seed: 22, color: '#7cc163', wide: 140, mist: 0 })
      grove(s, near, L + s.w * 0.62, R, 5, 15, GREEN, 0.1, 9)
      carpet(s, -26, 2, ['#8ed06c', '#a6de78', '#6fb457', '#ffffff', '#ffd34f'], { n: 420, size: 2.1, edge: (x) => near(x) + 3 })
      // กังหันกระดาษ, turning
      const wheels = [0.1, 0.25, 0.4].map((q, i) => ({ x: L + q * s.w, y: -34 - (i % 2) * 9, r: 13 - (i % 2) * 2.5, i }))
      for (const q of wheels) line(c, [[q.x, 0], [q.x, q.y]], 1.1, s.lit('#fff4e2'))
      out.push((live, t) => {
        for (const q of wheels) for (let k = 0; k < 8; k++) {
          petal(live, q.x, q.y, q.r, q.r * 0.34, t * (1.3 + q.i * 0.35) + (k / 8) * TAU, s.lit(PAPER[(k + q.i) % 5]), s.lit(mix(PAPER[(k + q.i) % 5], '#ffffff', 0.35)), 0.8)
        }
        live.fillStyle = s.lit('#fff6d8')
        for (const q of wheels) dot(live, q.x, q.y, q.r * 0.16)
      })
      // ว่าวจุฬา and ว่าวปักเป้า
      const kites = [{ x: 0.63, y: -108, r: 18, star: true, tone: PAPER[0] }, { x: 0.82, y: -84, r: 13, star: false, tone: PAPER[1] }, { x: 0.46, y: -86, r: 11, star: false, tone: PAPER[3] }]
      out.push((live, t) => {
        for (const k of kites) {
          const x = L + k.x * s.w + Math.sin(t * 0.7 + k.r) * 7, y = k.y + Math.sin(t * 1.1 + k.r * 2) * 4, a = Math.sin(t * 0.9 + k.r) * 0.16
          live.strokeStyle = fade(s.sky.ink, 0.35)
          live.lineWidth = 0.35
          live.beginPath()
          live.moveTo(x, y)
          live.quadraticCurveTo(x - 16, y + 44, L + s.w * 0.52, near(L + s.w * 0.52))
          live.stroke()
          live.save()
          live.translate(x, y)
          live.rotate(a + 0.2)
          const tone = s.lit(k.tone), pale = s.lit(mix(k.tone, '#ffffff', 0.6))
          if (k.star) {
            for (const [turn, len, wide] of [[0, 1.05, 0.34], [1.3, 1.25, 0.36], [-1.3, 1.25, 0.36], [2.5, 0.95, 0.3], [-2.5, 0.95, 0.3]]) petal(live, 0, 0, k.r * len, k.r * wide, turn, tone, pale, 0.5)
          } else {
            poly(live, [[0, -k.r], [k.r * 0.95, -k.r * 0.2], [0, k.r], [-k.r * 0.95, -k.r * 0.2]], tone)
            poly(live, [[0, -k.r], [k.r * 0.95, -k.r * 0.2], [0, k.r]], pale)
            live.strokeStyle = tone
            live.lineWidth = 0.9
            live.beginPath()
            live.moveTo(0, k.r)
            for (let i = 1; i <= 12; i++) live.lineTo(Math.sin(t * 3 - i * 0.6) * (1 + i * 0.35), k.r + i * k.r * 0.24)
            live.stroke()
          }
          live.restore()
        }
      }, rise(s, 'balloon', PAPER, { n: 4, size: 5.5, seed: 8 }))
      return out
    },
  },

  cny: {
    tap: 'confetti', colors: ['#e23b32', '#f6c14e', '#ffd98a', '#ff8d7a'],
    paint(s) {
      const [L, R] = sides(s), out = paintSky(s, { clouds: 0.8 }), { c } = s
      ridge(s, { y: -50, amp: 44, seed: 31, color: '#9a7f94', haze: 0.6, wide: 62 })
      ridge(s, { y: -34, amp: 24, seed: 12, color: '#7d5b6e', haze: 0.3, wide: 80 })
      mist(s, -40, 16, 0.5)
      // เก๋งจีน on the hill
      const px = L + s.w * 0.24, tiers = 4
      for (let i = 0; i < tiers; i++) {
        const y = -26 - i * 15, half = 15 - i * 2.6
        c.fillStyle = s.lit('#a83a34', 0.1)
        c.fillRect(px - half * 0.62, y - 12, half * 1.24, 12.5)
        c.fillStyle = s.lamps ? '#ffd27c' : s.lit('#5e2430', 0.1)
        for (const d of [-0.36, 0, 0.36]) c.fillRect(px + d * half - 1.4, y - 9, 2.8, 6.5)
        c.fillStyle = s.lit('#3f5c58', 0.08)
        c.beginPath()
        c.moveTo(px - half * 1.45, y - 13.5)
        c.quadraticCurveTo(px - half * 0.75, y - 11, px - half * 0.5, y - 17.5)
        c.lineTo(px + half * 0.5, y - 17.5)
        c.quadraticCurveTo(px + half * 0.75, y - 11, px + half * 1.45, y - 13.5)
        c.quadraticCurveTo(px + half * 0.9, y - 9.6, px, y - 9.8)
        c.quadraticCurveTo(px - half * 0.9, y - 9.6, px - half * 1.45, y - 13.5)
        c.fill()
        line(c, [[px - half * 1.45, y - 13.5], [px - half * 0.7, y - 10.6], [px, y - 10], [px + half * 0.7, y - 10.6], [px + half * 1.45, y - 13.5]], 0.7, s.lit('#f0c25a'))
        if (s.lamps) glow(c, px, y - 6, half * 1.7, '#ffb45a', 0.4)
      }
      line(c, [[px, -88], [px, -97]], 1.1, s.lit('#f0c25a'))
      const near = ridge(s, { y: -12, amp: 13, seed: 41, color: '#94656a', wide: 120, mist: 0.1 })
      grove(s, near, L, R, more(s, 15), 11, ['#7a4f60', '#a3687a', '#cf8f98'], 0.12, 6)
      // กิ่งเหมย from the right
      const spots = branch(s, R + 6, -30, 128, Math.PI * 1.08, 5.2, 27, '#4a2c30')
      const q = random(3)
      for (const [x, y] of spots) {
        const size = 2.1 + q() * 2.4
        if (q() < 0.22) { c.fillStyle = s.lit('#d43c62'); dot(c, x, y, size * 0.45); continue }
        bloom(s, x, y, size, [{ n: 5, len: 1, wide: 0.5, color: '#e0557f', tip: '#ffb9cd', broad: 0.68, turn: q() * 6 }], '#ffe08a', 0.2)
      }
      // Two strings of lanterns
      const strings = [{ y: -84, sag: 16, n: more(s, 7), r: 5.6 }, { y: -66, sag: 12, n: more(s, 5), r: 7.6 }]
      const hung = strings.flatMap((st, k) => Array.from({ length: st.n }, (_, i) => { const u = (i + 0.5 + k * 0.2) / st.n; return { x: L + u * s.w, y: st.y + Math.sin(u * Math.PI) * st.sag - 6, r: st.r, p: i * 1.3 + k } }))
      for (const st of strings) line(c, Array.from({ length: 30 }, (_, i) => [L - 4 + (i / 29) * (s.w + 8), st.y + Math.sin((i / 29) * Math.PI) * st.sag - 6]), 0.6, fade(s.lit('#5b2a33'), 0.8))
      out.push((live, t) => {
        for (const h of hung) {
          if (s.lamps) glow(live, h.x, h.y + h.r * 1.3, h.r * 3.4, '#ff7a3c', 0.42 + 0.06 * Math.sin(t * 2 + h.p))
          lantern(live, h.x, h.y, h.r, s.lamps, Math.sin(t * 0.9 + h.p) * 0.09, s.lamps ? '#e8402f' : s.lit('#dd3a33'), s.lamps ? '#ffd06a' : s.lit('#f4c152'))
        }
      }, drift(s, 'petal', ['#ffb9cd', '#f58aa8'], { n: 11, size: 1.9, top: -110 }))
      return out
    },
  },

  valentine: {
    tap: 'heart', colors: ['#f0507e', '#ff8fae', '#ffc2d2', '#d92f62'],
    paint(s) {
      const [L, R] = sides(s), out = paintSky(s, { clouds: 1.5 }), { c } = s
      ridge(s, { y: -46, amp: 30, seed: 17, color: '#c58ba6', haze: 0.6 })
      ridge(s, { y: -32, amp: 20, seed: 6, color: '#b56f90', haze: 0.32, wide: 110 })
      const near = ridge(s, { y: -14, amp: 12, seed: 29, color: '#7d9a6c', wide: 130, mist: 0.1 })
      carpet(s, -20, 2, ['#8fae74', '#6d8f5e', '#f5a3bb', '#ffd3de'], { n: 330, size: 2.4, edge: near })
      out.push(rise(s, 'heart', ['#ee4b78', '#ff7f9f', '#ffb0c4', '#d63a68'], { n: 8, size: 7.5, speed: 6, from: -34 }))
      // พุ่มกุหลาบ in both corners, lower towards the middle
      const r = random(8), roses: number[][] = []
      for (let i = 0; i < more(s, 34); i++) {
        const side = i % 2 ? 1 : -1, d = r() ** 1.3 * Math.min(0.46, 150 / s.w), x = (side > 0 ? R : L) - side * d * s.w
        roses.push([x, -5 - (1 - d / 0.46) ** 1.6 * 46 * (0.3 + r() * 0.7), 7.5 + r() * 5.5, r()])
      }
      for (const [x, y, size] of roses) for (let k = 0; k < 5; k++) { const a = r() * TAU; leaf(c, x, y, size * (1.4 + r() * 0.5), size * 0.5, a, s.lit(['#2f6844', '#437f50', '#5b9a5e'][k % 3]), fade(s.lit('#a9cf95'), 0.5)) }
      roses.sort((a, b) => a[1] - b[1]).forEach(([x, y, size, tone], i) => rose(s, x, y, size, ['#e23d6c', '#f2799a', '#f9b3c4', '#c9264f'][Math.floor(tone * 4)], i + 2))
      out.push(drift(s, 'petal', ['#f2799a', '#e23d6c', '#ffc2d0'], { n: 9, size: 2.5, top: -100 }))
      return out
    },
  },

  makha: {
    tap: 'lantern', colors: ['#ffc861'],
    paint(s) {
      const [L] = sides(s), out = paintSky(s, { moon: 1.35 }), { c } = s
      ridge(s, { y: -48, amp: 26, seed: 14, color: '#a58a78', haze: 0.55 })
      grove(s, () => -34, L, L + s.w, more(s, 22), 24, ['#46604c', '#5f7d55', '#87a062'], 0.34, 7)
      const gx = L + s.w * 0.55
      if (s.lamps) glow(c, gx, -50, 95, '#ffb75a', 0.4)
      viharn(s, gx - 60, -20, 56, '#c5562f', 0.06)
      chedi(s, gx, -20, 86, '#e9b548')
      grove(s, () => -16, gx + 40, gx + 110, 5, 26, ['#3d5a43', '#557650', '#7c9a5c'], 0.12, 8)
      // ลานวัด
      const g = c.createLinearGradient(0, -21, 0, 0)
      g.addColorStop(0, s.lit('#e6d3b2')); g.addColorStop(1, s.lit('#b79d7d'))
      c.fillStyle = g
      c.fillRect(L, -20, s.w, 22)
      // เวียนเทียน: people going round with candles, the far side passing behind the base
      const n = more(s, 26), ring = Math.min(150, s.w * 0.4)
      const walk = (live: Ctx, t: number, front: boolean) => {
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU - t * 0.05, y = -11 + Math.sin(a) * 6.5
          if (Math.sin(a) > -0.15 !== front) continue
          const x = gx - 6 + Math.cos(a) * ring, k = 1 + Math.sin(a) * 0.25, step = Math.abs(Math.sin(t * 2.4 + i * 2)) * 0.35
          live.fillStyle = s.lit(['#fdfaf4', '#f4ede2', '#ffffff'][i % 3])
          live.beginPath()
          live.ellipse(x, y - 4.2 * k - step, 1.55 * k, 4.3 * k, 0, 0, TAU)
          live.fill()
          live.fillStyle = s.lit('#4a3530')
          dot(live, x, y - 9.4 * k - step, 1.35 * k)
          const f = 0.85 + 0.15 * Math.sin(t * 8 + i * 3)
          glow(live, x - 2 * k, y - 6.6 * k - step, (s.lamps ? 8 : 3.6) * k, '#ffc05a', (s.lamps ? 0.8 : 0.5) * f)
          petal(live, x - 2 * k, y - 5.6 * k - step, 2.1 * k, 0.8 * k, 0, '#ffd76a', '#fff6d2', 0.35)
        }
      }
      out.push((live, t) => { walk(live, t, false); walk(live, t, true) }, fireflies(s, 9, '#ffd88a', -70, -20))
      return out
    },
  },

  visakha: {
    tap: 'petal', colors: ['#f59cc0', '#ffd3e2', '#ffffff'],
    paint(s) {
      const [L, R] = sides(s), out = paintSky(s, { moon: 1.35 }), { c } = s
      ridge(s, { y: -58, amp: 24, seed: 33, color: '#8b93b5', haze: 0.58 })
      grove(s, () => -50, L, R, more(s, 24), 17, ['#46665c', '#5d8166', '#86a374'], 0.36, 5)
      const x = L + s.w * 0.48
      if (s.lamps) glow(c, x, -74, 74, '#ffc873', 0.42)
      viharn(s, x + 44, -48, 34, '#b9512f', 0.2)
      chedi(s, x, -48, 70, '#f1e6d2', 0.08)
      const shine = water(s, -48, { tint: '#3f6f88', deep: 0.62 })
      pond(s, '#ee7fae', -42, 19)
      out.push(shine, fireflies(s, 13, '#ffe3a0', -60, -8), drift(s, 'petal', ['#f7a8c8', '#ffe0ea'], { n: 6, size: 2.2, top: -90 }))
      return out
    },
  },

  songkran: {
    tap: 'splash', colors: ['#ffffff'],
    paint(s) {
      const [L, R] = sides(s), out = paintSky(s, { clouds: 1.3 }), { c } = s
      ridge(s, { y: -58, amp: 22, seed: 19, color: '#7fa6a2', haze: 0.55 })
      grove(s, () => -52, L, R, more(s, 26), 13, ['#4b7d58', '#69995c', '#97b866'], 0.32, 12)
      const shine = water(s, -51, { to: -28, tint: '#3fa6bd', deep: 0.5 })
      const sand = ridge(s, { y: -26, amp: 8, seed: 51, color: '#f0d49c', wide: 120, mist: 0 })
      carpet(s, -26, 2, ['#f6dfae', '#e6c68a', '#fbeac4', '#d9b679'], { n: 380, size: 2.6, far: 0.1, edge: (x) => sand(x) + 2 })
      // เจดีย์ทราย with paper flags
      const mound = (x: number, y: number, h: number, seed: number) => {
        turned(s, x, y, h, [[0.62, 0], [0.6, 0.06], [0.5, 0.1], [0.48, 0.2], [0.38, 0.24], [0.34, 0.36], [0.24, 0.42], [0.17, 0.62], [0.09, 0.8], [0.02, 1]], '#e9c684', 0, 0.42, s.lampLit)
        const q = random(seed)
        for (let i = 0; i < 5; i++) {
          const d = (i / 4 - 0.5) * 2, fx = x + d * h * 0.42, fy = y - h * (0.62 - Math.abs(d) * 0.42), tall = h * (0.5 + q() * 0.22), top = fy - tall, tone = PAPER[(i + seed) % 5]
          line(c, [[fx, fy], [fx + d * 3, top]], 0.7, s.lit('#a77b4c'))
          poly(c, Array.from({ length: 11 }, (_, k) => [fx + d * 3 + (k % 2 ? 4.6 : 0.4) * h / 34, top + (k / 10) * tall * 0.66]).concat([[fx + d * 2.6, top + tall * 0.66]]), s.lit(tone))
        }
        for (let i = 0; i < 7; i++) { c.fillStyle = s.lit(['#ffffff', '#ffd24d', '#f58aa8'][i % 3]); dot(c, x + (i / 6 - 0.5) * h * 0.98, y - h * 0.12, h * 0.045) }
      }
      mound(L + s.w * 0.64, -17, 34, 2)
      mound(L + s.w * 0.79, -11, 44, 4)
      mound(L + s.w * 0.93, -16, 30, 1)
      // ขันน้ำลอยดอกมะลิและกุหลาบ
      const bx = L + Math.min(70, s.w * 0.2), by = -4, h = 34
      c.fillStyle = 'rgba(120,80,40,0.22)'
      dot(c, bx + 5, by + 1, 34, 5)
      turned(s, bx, by, h, [[0.4, 0], [0.42, 0.05], [0.3, 0.1], [0.3, 0.14], [0.62, 0.3], [0.8, 0.52], [0.86, 0.74], [0.9, 0.76]], '#cfd6e0', 0, 0.42)
      c.strokeStyle = fade(s.lit('#8f9db4'), 0.8)
      c.lineWidth = 0.6
      for (let i = 0; i < 15; i++) { const q = (i / 14 - 0.5) * 2; c.beginPath(); c.moveTo(bx + q * h * 0.56, by - h * 0.32); c.quadraticCurveTo(bx + q * h * 0.7, by - h * 0.46, bx + q * h * 0.8, by - h * 0.62); c.stroke() }
      c.fillStyle = s.lit('#aab6c8')
      dot(c, bx, by - h * 0.76, h * 0.9, h * 0.2)
      c.fillStyle = s.lit('#7fd0e4')
      dot(c, bx, by - h * 0.745, h * 0.82, h * 0.16)
      const q = random(6)
      for (let i = 0; i < 17; i++) { const a = q() * TAU, d = Math.sqrt(q()), x = bx + Math.cos(a) * d * h * 0.7, y = by - h * 0.76 + Math.sin(a) * d * h * 0.1; if (i % 3) jasmine(s, x, y, 2.6, a); else rose(s, x, y, 3.4, i % 2 ? '#f0668f' : '#ffb0c0', i) }
      // ราชพฤกษ์ over the right side
      const twigs = branch(s, R + 5, -124, 66, Math.PI * 0.95, 3.4, 14, '#6a5142', 2), far = random(3)
      for (let i = 0; i < 7; i++) petal(c, R - far() * 62, -122 + far() * 6, 12, 3.4, 1.2 + far() * 3.6, s.lit('#4f8a48'), s.lit('#84b65c'))
      twigs.filter((_, i) => i % 2 === 0).slice(0, 6).forEach(([x, y], i) => raceme(s, x, y, 24 + far() * 18, 70 + i))
      const r = random(15), jets = Array.from({ length: more(s, 5) }, (_, i) => ({ x: L + ((i + 0.5) / more(s, 5)) * s.w, p: r() * 6, v: 0.8 + r() * 0.5 }))
      out.push(shine, (live, t) => {
        // Water thrown in arcs across the front
        for (const j of jets) for (let i = 0; i < 9; i++) {
          const life = (t * 0.55 * j.v + j.p + i * 0.03) % 1.9
          if (life > 1) continue
          const x = j.x + (life - 0.5) * 78 + i * 1.6, y = -30 - Math.sin(life * Math.PI) * (34 + i * 2.4)
          live.fillStyle = fade(s.lit(i % 3 ? '#dff6ff' : '#ffffff'), 0.85 * Math.sin(life * Math.PI))
          dot(live, x, y, 0.9 + (i % 4) * 0.42, 1.1 + (i % 4) * 0.5, 0.6)
        }
      }, drift(s, 'petal', ['#ffd633', '#ffe975'], { n: 8, size: 1.7, top: -110 }))
      return out
    },
  },

  nurse: {
    tap: 'peep', colors: ['#ffffff', '#f4f6ea'],
    paint(s) {
      const [L, R] = sides(s), out = paintSky(s, { clouds: 1.4 }), { c } = s
      ridge(s, { y: -46, amp: 22, seed: 24, color: '#8bb4bd', haze: 0.6 })
      grove(s, () => -32, L, R, more(s, 22), 17, ['#4d7f66', '#6a9a70', '#96ba83'], 0.34, 16)
      // โรงพยาบาล
      const hx = L + s.w * 0.3, y = -20, wide = Math.min(118, s.w * 0.33)
      const block = (x: number, w: number, h: number, tone: string) => {
        const g = c.createLinearGradient(x, 0, x + w, 0)
        g.addColorStop(0, s.lit('#ffffff')); g.addColorStop(1, s.lit(tone))
        c.fillStyle = g
        c.fillRect(x, y - h, w, h)
        c.fillStyle = s.lit('#5fb0ae')
        c.fillRect(x - 1, y - h - 1.8, w + 2, 2.2)
        const q = random(Math.round(w * h))
        for (let wy = y - h + 5; wy < y - 8; wy += 8.4) for (let wx = x + 4; wx < x + w - 5; wx += 7.6) {
          c.fillStyle = s.lamps ? (q() > 0.3 ? '#ffe3a4' : '#5a6b8c') : s.lit('#8fc4d6')
          c.fillRect(wx, wy, 4.8, 4.6)
          c.fillStyle = fade(s.lit('#ffffff'), 0.5)
          c.fillRect(wx + 2.2, wy, 0.4, 4.6)
        }
      }
      block(hx - wide / 2, wide * 0.36, 34, '#dbe7ea')
      block(hx + wide * 0.14, wide * 0.36, 30, '#d3e0e4')
      block(hx - wide * 0.16, wide * 0.33, 52, '#e2ecee')
      // A heart over the door, and the door
      c.fillStyle = s.lit('#ffffff')
      dot(c, hx, y - 45, 6.6)
      c.fillStyle = s.lamps ? '#ff7f98' : s.lit('#ec5f7e')
      c.save(); c.translate(hx, y - 45); c.beginPath(); c.moveTo(0, 4.1); c.bezierCurveTo(-6.6, -0.4, -3.4, -5.2, 0, -1.8); c.bezierCurveTo(3.4, -5.2, 6.6, -0.4, 0, 4.1); c.fill(); c.restore()
      c.fillStyle = s.lamps ? '#ffedbd' : s.lit('#7eb4c4')
      c.fillRect(hx - 7, y - 11, 14, 11)
      if (s.lamps) glow(c, hx, y - 5, 26, '#ffd68c', 0.5)
      poly(c, [[hx - 12, y - 11], [hx + 12, y - 11], [hx + 10, y - 13.5], [hx - 10, y - 13.5]], s.lit('#5fb0ae'))
      const near = ridge(s, { y: -13, amp: 9, seed: 37, color: '#7fbb74', wide: 150, mist: 0 })
      carpet(s, -18, 2, ['#8fc97c', '#72ad66', '#a9d88e', '#ffffff', '#ffffff'], { n: 420, size: 2.1, far: 0.2, edge: near })
      // ต้นปีบ, in flower
      const tips = tree(s, R - Math.min(72, s.w * 0.19), -3, 116, { trunk: '#8d7a68', colors: ['#2f6048', '#3f7a54', '#5c9a64', '#86ba7a'], puff: 0.15, dabs: 46, size: 3.4, open: 0.62, flat: 0.72, seed: 5, stout: 0.055 })
      const q = random(9)
      for (const [x, ty] of tips) for (let i = 0; i < 4; i++) peep(s, x + (q() - 0.5) * 24, ty + 2 + q() * 16, 3.5 + q() * 1.7, (q() - 0.5) * 0.9)
      for (let i = 0; i < more(s, 16); i++) { const u = q(), x = R - u * s.w * 0.62; peep(s, x, -3 - q() * 9, 3 + q() * 1.2, q() * TAU) }
      out.push(drift(s, 'peep', ['#ffffff', '#f6f8ec'], { n: 13, size: 2.8, fall: 13, wind: -5, spin: 2.4, top: -122 }))
      return out
    },
  },

  phansa: {
    tap: 'spark', colors: ['#ffc65c', '#ffe5a8'],
    paint(s) {
      const [L, R] = sides(s), out = paintSky(s, { clouds: 1 }), { c } = s
      ridge(s, { y: -52, amp: 26, seed: 44, color: '#7f9aa0', haze: 0.6 })
      grove(s, () => -40, L, R, more(s, 24), 17, ['#3f6b4e', '#588458', '#82a566'], 0.36, 21)
      viharn(s, L + s.w * 0.2, -34, 44, '#c1532e', 0.16)
      paddies(s, -36, ['#4f9450', '#6fb258', '#97cf6a', '#b9e07f'])
      // ต้นเทียนพรรษา on its carved stand
      const x = L + s.w * 0.62, y = -9, h = 92
      if (s.lamps) glow(c, x, y - h, 90, '#ffb95a', 0.45)
      c.fillStyle = 'rgba(40,60,30,0.25)'
      dot(c, x, y + 2, 38, 5)
      turned(s, x, y, 26, [[1.3, 0], [1.34, 0.12], [1.16, 0.2], [1.1, 0.34], [0.94, 0.42], [0.86, 0.62], [0.62, 0.72], [0.56, 1]], '#e39a2c', 0, 0.34, s.lampLit)
      turned(s, x, y - 24, h - 24, [[0.12, 0], [0.125, 0.04], [0.105, 0.08], [0.1, 0.3], [0.118, 0.33], [0.1, 0.36], [0.094, 0.62], [0.112, 0.65], [0.094, 0.68], [0.088, 0.96], [0.074, 1]], '#f7bd45', 0, 0.34, s.lampLit)
      for (let i = 0; i < 11; i++) {
        const cy = y - 27 - i * 5.8, half = lerp(7, 5.2, i / 10)
        for (const d of [-0.62, 0, 0.62]) petal(c, x + d * half + (i % 2 ? 0.8 : -0.8), cy, 5.4, 2.1, d * 0.5, s.lampLit('#c9791c'), s.lampLit('#ffe08a'), 0.5)
      }
      const q = random(31)
      for (let k = 0; k < 3; k++) for (let i = 0; i < 13; i++) { const u = i / 12 - 0.5, half = [33, 27, 20][k]; petal(c, x + u * 2 * half, y - [1.5, 8, 15][k], 7.4, 2.8, u * 0.9, s.lampLit('#b7651a'), s.lampLit(['#ffd468', '#ffe9a6', '#f7b23e'][k]), 0.5) }
      for (let i = 0; i < 15; i++) lotus(s, x + (i / 14 - 0.5) * 78, y + 2 + q() * 3, 5.2, i % 2 ? '#f08db4' : '#fff1f6', 0.9)
      grass(s, 1, 14, ['#4d8f4c', '#78b45a', '#a5d56e'], { n: 130 })
      out.push(flicker([{ x, y: y - h - 1, r: s.lamps ? 36 : 24 }], s.lamps ? 0.85 : 0.6, true))
      if (s.lamps) out.push(fireflies(s, 10, '#ffe08a', -46, -10))
      else out.push(flock(s, 5, '#ffffff', { y: -88, size: 3.2 }))
      return out
    },
  },

  mother: {
    tap: 'petal', colors: ['#ffffff', '#eef4ff'],
    paint(s) {
      const [L, R] = sides(s), out = paintSky(s, { clouds: 1.6 }), { c } = s
      ridge(s, { y: -56, amp: 34, seed: 15, color: '#7f9fca', haze: 0.62, wide: 70 })
      ridge(s, { y: -42, amp: 26, seed: 27, color: '#6a90bd', haze: 0.38, wide: 90 })
      mist(s, -44, 16, 0.45)
      const near = ridge(s, { y: -22, amp: 14, seed: 38, color: '#5f9aa0', haze: 0.08, wide: 120, mist: 0.1 })
      carpet(s, -26, 2, ['#5f9f7c', '#7cb88a', '#4c8a6c', '#ffffff', '#eaf3ff'], { n: 420, size: 2.6, edge: near })
      // พุ่มมะลิ
      const r = random(18), heads: number[][] = []
      for (let i = 0; i < more(s, 30); i++) {
        const side = i % 2 ? 1 : -1, d = r() ** 1.3 * Math.min(0.5, 175 / s.w), x = (side > 0 ? R : L) - side * d * s.w
        heads.push([x, -5 - (1 - d / 0.5) ** 1.5 * (side > 0 ? 58 : 36) * (0.35 + r() * 0.65), 7 + r() * 6])
      }
      for (const [x, y, size] of heads) for (let k = 0; k < 6; k++) leaf(c, x, y, size * (1.5 + r() * 0.7), size * 0.62, r() * TAU, s.lit(['#1f5c45', '#2f7552', '#4a9062'][k % 3]), fade(s.lit('#a9d6ae'), 0.5))
      for (let i = 0; i < more(s, 14); i++) { const [x, y, size] = heads[Math.floor(r() * heads.length)], a = (r() - 0.5) * 2.2; petal(c, x + Math.sin(a) * size, y - Math.cos(a) * size, size * 0.85, size * 0.24, a, s.lit('#d9e6c4'), s.lit('#ffffff'), 0.62) }
      heads.sort((a, b) => a[1] - b[1]).forEach(([x, y, size]) => jasmine(s, x, y, size, r() * 3))
      out.push(drift(s, 'petal', ['#ffffff', '#f3f7ff'], { n: 14, size: 2.5, fall: 8 }), fireflies(s, 8, '#ffffff', -90, -20))
      return out
    },
  },

  moon: {
    tap: 'spark', colors: ['#ffe39a', '#fff4d0'],
    paint(s) {
      const [L] = sides(s), out = paintSky(s, { sun: false, moon: 0.01, clouds: 0.7 }), { c } = s
      const mx = L + s.w * 0.66, my = -76, mr = 39
      glow(c, mx, my, 122, s.lamps ? '#ffe2a0' : '#fff6dc', s.lamps ? 0.55 : 0.7)
      moonDisc(c, mx, my, mr, s.lamps ? s.moon : 0.5, s.lamps ? '#ffeab4' : '#fffaf0', 0.1)
      for (let i = 0; i < 4; i++) cloud(s, mx + (i - 1.6) * 44, my + 25 + (i % 2) * 9, 19, s.night ? 0.32 : 0.7, 50 + i)
      ridge(s, { y: -34, amp: 22, seed: 25, color: '#6f6f9d', haze: 0.46 })
      const hill = ridge(s, { y: -8, amp: 8, seed: 46, color: '#3f4470', haze: 0.04, wide: 130, mist: 0.12, lift: (x) => 26 * Math.exp(-(((x - mx) / 74) ** 2)) })
      grass(s, 2, 12, ['#4a5080', '#5c659a', '#373b63'], { n: 170, lean: 0.4 })
      for (let i = 0; i < 40; i++) { const x = mx - 62 + i * 3.1; line(c, [[x, hill(x) + 2], [x + 1.6, hill(x) - 3 - (i % 4)]], 0.8, s.lit('#4a5080')) }
      // Two rabbits looking up
      const rabbit = (x: number, k: number, face: number, tone: string) => {
        const y = hill(x) + 1.5, fur = s.lit(tone), dark = s.lit(mix(tone, '#6b6fa5', 0.42))
        c.fillStyle = dark; dot(c, x - face * 5.6 * k, y - 4.4 * k, 2.5 * k)
        c.fillStyle = fur; dot(c, x, y - 6.2 * k, 5.9 * k, 6.6 * k, face * -0.22)
        c.fillStyle = dark; dot(c, x - face * 1.5 * k, y - 3.6 * k, 4.1 * k, 3.7 * k)
        c.fillStyle = fur; dot(c, x + face * 2.4 * k, y - 1 * k, 4 * k, 1.5 * k)
        petal(c, x + face * 1.2 * k, y - 17 * k, 11 * k, 2.2 * k, face * -0.42, dark, fur, 0.55)
        petal(c, x + face * 2.6 * k, y - 17 * k, 11.4 * k, 2.3 * k, face * -0.1, fur, mix(fur, '#f0a9b8', 0.4), 0.55)
        c.fillStyle = fur; dot(c, x + face * 2.9 * k, y - 15 * k, 4.4 * k, 3.9 * k, face * -0.35)
        c.fillStyle = s.lit('#3a2f45'); dot(c, x + face * 4.6 * k, y - 16 * k, 0.62 * k)
        c.fillStyle = s.lit('#f08ea2'); dot(c, x + face * 7 * k, y - 15.2 * k, 0.55 * k)
      }
      rabbit(mx - 21, 1.05, 1, '#ffffff')
      rabbit(mx + 12, 0.8, -1, '#f4e6da')
      // กิ่งหอมหมื่นลี้ from the left, with lanterns
      const spots = branch(s, L - 6, -54, 92, -0.12, 4, 12, '#3c3350'), q = random(4)
      for (const [x, y] of spots) {
        petal(c, x, y, 6.5, 1.9, q() * TAU, s.lit('#3d6a5a'), s.lit('#6a9a78'))
        for (let k = 0; k < 3; k++) { c.fillStyle = s.lit(['#ffb53c', '#ffd98a'][k % 2]); dot(c, x + (q() - 0.5) * 5, y + (q() - 0.5) * 5, 1) }
      }
      const hung = [[L + 30, -58, 6.5], [L + 57, -60, 5]]
      out.push((live, t) => {
        for (const [x, y, k] of hung) {
          if (s.lamps) glow(live, x, y + k * 1.3, k * 4.4, '#ffa24a', 0.5)
          lantern(live, x, y, k, s.lamps, Math.sin(t * 0.9 + x) * 0.1, s.lit(s.lamps ? '#ff9b56' : '#e8824a'), s.lit('#ffd98a'))
        }
      }, fireflies(s, 16, '#ffe39a', -64, -6))
      return out
    },
  },

  okphansa: {
    tap: 'spark', colors: ['#ffb84d', '#ffe1a0', '#ff8a5c'],
    paint(s) {
      const [L, R] = sides(s), out = paintSky(s, { moon: 1.2 }), { c } = s
      ridge(s, { y: -56, amp: 34, seed: 52, color: '#7c84a4', haze: 0.52, wide: 70 })
      grove(s, () => -50, L, R, more(s, 28), 13, ['#3d5c58', '#547564', '#7b9a72'], 0.32, 31)
      // เรือไฟ: a naga and a tall sail, drawn in lamps
      const bx = L + s.w * 0.52, y = -49, lamps: number[][] = [], add = (pts: number[][], gap = 3.1) => {
        for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / gap)); for (let k = 0; k < n; k++) lamps.push([bx + lerp(a[0], b[0], k / n), y - lerp(a[1], b[1], k / n)]) }
      }
      const along = (f: (q: number) => number[], n = 26) => Array.from({ length: n + 1 }, (_, i) => f(i / n))
      add([[-92, 3], [88, 3]]); add([[-88, 7], [86, 7]])
      // The naga's body in waves, neck up and head forward
      add(along((q) => [lerp(84, -70, q), 13 + Math.sin(q * 15) * 5]))
      add(along((q) => [-70 - Math.sin(q * 2.6) * 20, 13 + q * 35]))
      add([[-80, 48], [-92, 52], [-104, 46], [-93, 45], [-103, 41], [-88, 40]]); add([[-82, 50], [-84, 62], [-76, 53], [-74, 60], [-71, 47]])
      add([[84, 13], [98, 22], [93, 34], [104, 44]])
      // พระธาตุ in the middle, with a roof either side
      add([[-20, 20], [-15, 34], [-9, 40], [-6, 56], [-2, 66], [0, 82]]); add([[20, 20], [15, 34], [9, 40], [6, 56], [2, 66], [0, 82]])
      add([[-15, 34], [15, 34]]); add([[-20, 20], [20, 20]]); add([[-7, 48], [7, 48]])
      for (const d of [-1, 1]) { add([[d * 28, 20], [d * 40, 44], [d * 52, 20]]); add([[d * 32, 28], [d * 48, 28]]) }
      const hull = s.lit('#3b2b38')
      c.fillStyle = hull
      c.beginPath(); c.moveTo(bx - 100, y - 6); c.quadraticCurveTo(bx - 88, y + 1, bx - 70, y + 1); c.lineTo(bx + 78, y + 1); c.quadraticCurveTo(bx + 92, y, bx + 100, y - 6); c.fill()
      for (const [x, ly] of lamps) if (ly < y - 9) line(c, [[x, ly], [x, y - 2]], 0.14, fade(hull, 0.5))
      if (s.lamps) glow(c, bx, y - 34, 112, '#ff9a4a', 0.4)
      for (const [x, ly] of lamps) { glow(c, x, ly, s.lamps ? 3.8 : 3, '#ffab46', 0.75); c.fillStyle = s.lamps ? '#fff0c4' : '#ffb74a'; dot(c, x, ly, 0.92) }
      const shine = water(s, y + 1, { tint: '#2f5578', deep: 0.55, ripple: 1.5 })
      const r = random(90), small = Array.from({ length: more(s, 13) }, () => ({ x: L + r() * s.w, y: lerp(-36, -6, r()), v: 1 + r() * 1.6 }))
      for (let i = 0; i < more(s, 26); i++) { const x = L + r() * s.w; line(c, [[x, 2], [x + (r() - 0.4) * 8, -9 - r() * 15]], 0.9, s.lit('#4d6b4f')) }
      out.push(shine, (live, t) => {
        for (let i = 0; i < lamps.length; i += 3) { const [x, ly] = lamps[(i + Math.floor(t * 5) * 7) % lamps.length]; glow(live, x, ly, 4.6, '#ffd07a', 0.7) }
        for (const q of small) { const x = ((q.x - L + t * q.v) % s.w + s.w) % s.w + L, k = lerp(0.6, 1.3, (q.y + 36) / 30); glow(live, x, q.y, 8 * k, '#ffb04e', 0.55); live.fillStyle = s.lit('#5c4334'); dot(live, x, q.y + 1.2 * k, 2.4 * k, 0.8 * k); petal(live, x, q.y + 0.6 * k, 3 * k, 1.1 * k, Math.sin(t * 5 + q.x) * 0.2, '#ffcf62', '#fff5cf', 0.35) }
      })
      return out
    },
  },

  halloween: {
    tap: 'bat', colors: ['#2b2138'],
    paint(s) {
      const [L, R] = sides(s), out = paintSky(s, { moon: 1.8, clouds: 1 }), { c } = s
      ridge(s, { y: -46, amp: 30, seed: 61, color: '#8a6a94', haze: 0.52, wide: 70 })
      ridge(s, { y: -30, amp: 20, seed: 63, color: '#6b4c7a', haze: 0.26, wide: 90 })
      mist(s, -34, 14, 0.42)
      const near = ridge(s, { y: -12, amp: 10, seed: 67, color: '#4a3558', wide: 130, mist: 0.06 })
      // A bare tree
      const tx = R - Math.min(52, s.w * 0.15)
      branch(s, tx, near(tx) + 4, 72, -Math.PI / 2 - 0.12, 6.5, 19, '#3a2838', 4)
      branch(s, tx + 1, near(tx) - 22, 46, -Math.PI * 0.8, 3.4, 23, '#3a2838', 3)
      const face = [[0.12, 13.5, true], [0.27, 8.5, false], [0.4, 11, true], [0.56, 7, false], [0.68, 9.5, true]] as const
      for (const [q, r] of face) { c.fillStyle = 'rgba(20,8,24,0.3)'; dot(c, L + q * s.w + 2, -3, r * 1.15, r * 0.24) }
      grass(s, 2, 9, ['#5c4a5e', '#7a5f58', '#8f7050'], { n: 100 })
      for (const [q, r, smile] of face) pumpkin(s, L + q * s.w, -2, r, smile)
      grass(s, 3, 6, ['#6a5560', '#8a6a55'], { n: 80, seed: 4 })
      if (s.lamps) out.push(flicker(face.filter((f) => f[2]).map(([q, r]) => ({ x: L + q * s.w, y: -2 - r * 0.6, r: r * 2.6, color: '#ffa03c' })), 0.55))
      out.push(flock(s, more(s, 7), s.night ? '#0d0a1c' : '#3a2a48', { bat: true, size: 4.6, speed: 13, y: -100 }), drift(s, 'leaf', ['#c4622a', '#e08a35', '#9a4a34'], { n: 8, size: 2, top: -100 }))
      return out
    },
  },

  krathong: {
    tap: 'lantern', colors: ['#ffc861'],
    paint(s) {
      const [L, R] = sides(s), out = paintSky(s, { moon: 1.35 }), { c } = s
      ridge(s, { y: -62, amp: 24, seed: 71, color: '#7f8fae', haze: 0.55 })
      grove(s, () => -57, L, R, more(s, 26), 16, ['#3f6460', '#56806a', '#7fa278'], 0.36, 41)
      const x = L + s.w * 0.3
      if (s.lamps) glow(c, x, -70, 62, '#ffc06a', 0.42)
      viharn(s, x + 30, -55, 30, '#b9502f', 0.2)
      chedi(s, x, -55, 50, '#ecd9b2', 0.14)
      palm(s, L + s.w * 0.84, -55, 40, 0.24, 3); palm(s, L + s.w * 0.9, -55, 31, 0.28, 6, -0.12)
      const shine = water(s, -55, { tint: '#28587c', deep: 0.66, ripple: 1.2 })
      // กระทง, the nearest one still and the rest floating by
      const r = random(55), floats = Array.from({ length: more(s, 10) }, (_, i) => { const q = (i + r()) / more(s, 10); return { x: r() * s.w, y: lerp(-49, -17, q ** 1.2), k: lerp(2.2, 7.5, q ** 1.2), v: lerp(0.9, 2.6, q), p: r() * 6, color: ['#f59cbc', '#ffd257', '#c69cf0', '#ffffff'][i % 4] } })
        .map((q) => ({
          ...q,
          show: sprite(s, q.k * 2.8, (on) => {
            if (s.lamps) { glow(on.c, 0, q.k * 0.7, q.k * 2, '#ffb14c', 0.42); glow(on.c, 0, -q.k * 0.4, q.k * 2.3, '#ffc668', 0.55) }
            krathong(on, 0, 0, q.k, q.color)
          }),
        }))
      const nx = L + s.w * 0.68, ny = -7, big = 22
      c.fillStyle = fade(s.lit('#12304a'), 0.4)
      dot(c, nx, ny + 1, big * 1.15, 4)
      if (s.lamps) glow(c, nx, ny + 5, 30, '#ffb858', 0.35)
      krathong(s, nx, ny, big)
      out.push(rise(s, 'lantern', ['#ffc861'], { n: 11, size: 4.8, speed: 5, from: -56 }), shine, (live, t) => {
        for (const q of floats) {
          const fx = ((q.x + t * q.v) % (s.w + 40) + s.w + 40) % (s.w + 40) + L - 20, fy = q.y + Math.sin(t * 1.2 + q.p) * 0.5
          q.show(live, fx, fy)
          petal(live, fx, fy - q.k * 0.98, q.k * 0.5, q.k * 0.17, Math.sin(t * 5 + q.p) * 0.2, '#ffcf62', '#fff5cf', 0.35)
        }
      }, flicker([{ x: nx, y: ny - big * 1.03, r: s.lamps ? 25 : 14 }], 0.8, true))
      return out
    },
  },

  father: {
    tap: 'petal', colors: ['#ffd84a', '#ffb52e', '#fff0a8'],
    paint(s) {
      const [L, R] = sides(s), out = paintSky(s, { clouds: 0.9 }), { c } = s
      ridge(s, { y: -66, amp: 38, seed: 81, color: '#7d95b8', haze: 0.66, wide: 64 })
      ridge(s, { y: -52, amp: 30, seed: 84, color: '#6b8f9f', haze: 0.44, wide: 74 })
      mist(s, -54, 14, 0.75)
      ridge(s, { y: -38, amp: 24, seed: 87, color: '#5f9478', haze: 0.24, wide: 84 })
      mist(s, -36, 9, 0.5)
      // นาขั้นบันได
      const n = wander(5)
      for (let i = 0; i < 6; i++) {
        const q = i / 5, y = lerp(-30, 0, q), wave = (x: number) => y - 7 * n(x / 90 + q * 1.4) * (1 - q * 0.3)
        c.beginPath(); c.moveTo(L - 2, 4)
        for (let x = L - 2; x <= R + 3; x += 3) c.lineTo(x, wave(x))
        c.lineTo(R + 2, 4)
        c.fillStyle = s.lit(mix('#b7c862', '#6f9f4a', (i % 2) * 0.55 + q * 0.2), 0.16 * (1 - q)); c.fill()
        c.strokeStyle = fade(s.lit('#f4e58c', 0.1), 0.65); c.lineWidth = lerp(0.6, 1.4, q)
        c.beginPath(); for (let x = L - 2; x <= R + 3; x += 3) c.lineTo(x, wave(x)); c.stroke()
      }
      hut(s, L + s.w * 0.44, -17, 17, 0.08)
      // กอพุทธรักษา on both sides
      const r = random(19), clump = (x0: number, dir: number, many: number, tall: number) => {
        for (let i = 0; i < many; i++) { const x = x0 + dir * r() * 62, h = tall * (0.5 + r() * 0.6), a = (r() - 0.5) * 1.3; leaf(c, x, 4, h, h * 0.24, a, s.lit(['#2f6b45', '#418350', '#5c9c58'][i % 3]), fade(s.lit('#b6d99a'), 0.6)) }
        for (let i = 0; i < Math.ceil(many / 2.6); i++) {
          const x = x0 + dir * (4 + r() * 50), h = tall * (0.75 + r() * 0.5)
          line(c, [[x, 2], [x + (r() - 0.5) * 4, -h]], 1.5, s.lit('#4d8a4c'))
          for (let k = 0; k < 3; k++) petal(c, x, -h * (0.82 - k * 0.06), 7, 1.7, (k - 1) * 0.6, s.lit('#6fa04c'), s.lit('#e2a93a'))
          canna(s, x - 4, -h + 4, 7 + r() * 2, i * 7 + 1); canna(s, x + 3, -h - 3, 8.5 + r() * 2.5, i * 5 + 3)
        }
      }
      clump(R + 4, -1, 13, 56); clump(L - 4, 1, 10, 37)
      out.push(drift(s, 'petal', ['#ffd84a', '#ffb52e'], { n: 8, size: 2.3, top: -110 }), flock(s, 6, '#4a5a78', { y: -100, size: 3 }))
      return out
    },
  },

  christmas: {
    tap: 'spark', colors: ['#ffe08a', '#ff9d9d', '#a8e6ff'],
    paint(s) {
      const [L] = sides(s), out = paintSky(s, { clouds: 0.9 }), { c } = s
      ridge(s, { y: -58, amp: 36, seed: 91, color: '#7d98ac', haze: 0.66, wide: 66 })
      ridge(s, { y: -42, amp: 26, seed: 93, color: '#5f8790', haze: 0.42, wide: 76 })
      mist(s, -44, 14, 0.7)
      const r = random(13), mid = ridge(s, { y: -26, amp: 14, seed: 95, color: '#4d7a72', haze: 0.2, wide: 100 })
      for (let i = 0; i < more(s, 15); i++) { const x = L + ((i + r()) / more(s, 15)) * s.w; pine(s, x, mid(x) + 4, 22 + r() * 20, { haze: 0.36, seed: i + 3 }) }
      mist(s, -24, 9, 0.5)
      const near = ridge(s, { y: -7, amp: 8, seed: 97, color: '#5b8f72', wide: 140, mist: 0 })
      carpet(s, -10, 2, ['#6fa384', '#8dbb98', '#d9ebe2', '#ffffff'], { n: 240, size: 2.2, far: 0.1, edge: near })
      for (const [q, h] of [[0.06, 54], [0.17, 38], [0.46, 32], [0.97, 50]]) pine(s, L + q * s.w, 1, h, { seed: Math.round(q * 100) })
      // ต้นที่ประดับไฟ
      const x = L + s.w * 0.75, h = 104, lights: Light[] = [], tones = ['#ffd257', '#ff7b7b', '#7fd3ff', '#ffffff', '#ff9ed0']
      if (s.lamps) glow(c, x, -h * 0.45, 84, '#ffcf7a', 0.4)
      pine(s, x, 0, h, { seed: 40 })
      for (let i = 0; i < 6; i++) {
        const y0 = -h * lerp(0.2, 0.86, i / 5), half = h * lerp(0.25, 0.05, i / 5)
        const at = (q: number) => [x + (q * 2 - 1) * half, y0 + Math.sin(q * Math.PI) * h * 0.035 + (q - 0.5) * h * 0.03]
        line(c, Array.from({ length: 12 }, (_, k) => at(k / 11)), 0.7, fade(s.lit('#ffe9b0'), 0.75))
        const n = Math.max(3, Math.round(half / 3.1))
        for (let k = 0; k <= n; k++) { const [lx, ly] = at(k / n); lights.push({ x: lx, y: ly, r: s.lamps ? 7 : 4.5, color: tones[(k + i) % 5] }) }
      }
      for (const [dx, dy, tone] of [[-0.13, 0.2, '#d8423f'], [0.11, 0.24, '#f0b93a'], [-0.04, 0.38, '#f0b93a'], [0.1, 0.47, '#d8423f'], [-0.07, 0.56, '#e8f1f4'], [0.02, 0.7, '#d8423f'], [0.18, 0.13, '#e8f1f4']] as const) {
        c.fillStyle = s.lit(tone); dot(c, x + dx * h, -dy * h, 2.7)
        c.fillStyle = 'rgba(255,255,255,0.7)'; dot(c, x + dx * h - 0.8, -dy * h - 0.9, 0.7)
      }
      for (const q of lights) { c.fillStyle = mix(q.color!, '#ffffff', 0.5); dot(c, q.x, q.y, 0.85) }
      for (let i = 0; i < 5; i++) { petal(c, x, -h - 3, 7.5, 2.5, (i / 5) * TAU, '#ffd34d', '#fff3b8', 0.32) }
      for (const [dx, w, tall, tone, band] of [[-23, 13, 10, '#d8504f', '#ffe08a'], [18, 11, 8, '#4f8fb8', '#ffffff'], [29, 9, 12, '#e8b13f', '#c6403f']] as const) {
        c.fillStyle = s.lit(tone); c.fillRect(x + dx - w / 2, -tall, w, tall + 1)
        c.fillStyle = s.lit(band); c.fillRect(x + dx - 1, -tall, 2, tall + 1); c.fillRect(x + dx - w / 2, -tall * 0.62, w, 1.7)
        for (const a of [-0.9, 0.9]) petal(c, x + dx, -tall, 4.4, 1.7, a, s.lit(band))
      }
      out.push((live, t) => lights.forEach((q, i) => glow(live, q.x, q.y, q.r, q.color!, (s.lamps ? 0.85 : 0.6) * (0.35 + 0.65 * Math.max(0, Math.sin(t * 1.4 + i * 2.4))))),
        flicker([{ x, y: -h - 3, r: 24, color: '#ffe08a' }], 0.7), fireflies(s, 26, s.lamps ? '#ffffff' : '#fff2c4', -120, -4, 0.8))
      return out
    },
  },

  // ── ดอกไม้และทุ่งนา ──
  sakura: {
    tap: 'petal', colors: ['#f58fb4', '#ffc4d8', '#ffffff'],
    paint(s) {
      const [L, R] = sides(s), out = paintSky(s, { clouds: 0.8 })
      ridge(s, { y: -72, amp: 42, seed: 101, color: '#8a9cc4', haze: 0.68, wide: 60 })
      ridge(s, { y: -54, amp: 34, seed: 103, color: '#7892ab', haze: 0.46, wide: 70 })
      mist(s, -58, 14, 0.8)
      const mid = ridge(s, { y: -36, amp: 24, seed: 106, color: '#6d9289', haze: 0.26, wide: 86 })
      grove(s, mid, L, R, more(s, 26), 14, PINK.slice(0, 4), 0.3, 51)
      grove(s, mid, L, R, more(s, 12), 13, ['#416e5c', '#5a8a68', '#80a878'], 0.3, 52)
      mist(s, -30, 9, 0.6)
      const near = ridge(s, { y: -9, amp: 11, seed: 109, color: '#6fa06a', wide: 130, mist: 0 })
      carpet(s, -12, 2, ['#7eb074', '#96c486', '#f7b9cf', '#ffdbe7'], { n: 330, size: 2.3, far: 0.15, edge: near })
      tree(s, L + s.w * 0.11, 0, 78, { trunk: '#5d4048', colors: PINK, puff: 0.13, dabs: 42, size: 2.5, open: 0.7, flat: 0.62, seed: 8, base: 0.35, stout: 0.05 })
      tree(s, R - s.w * 0.15, 3, 122, { trunk: '#54383f', colors: PINK, puff: 0.115, dabs: 46, size: 2.9, open: 0.72, flat: 0.6, seed: 15, base: 0.32, stout: 0.052 })
      out.push(drift(s, 'petal', ['#f9a9c4', '#ffd3e0', '#f58fb4'], { n: 26, size: 2, wind: -9 }))
      return out
    },
  },

  trumpet: {
    tap: 'petal', colors: ['#e58ac0', '#f7b8da', '#ffffff'],
    paint(s) {
      const [L, R] = sides(s), out = paintSky(s, { clouds: 1.2 }), { c } = s
      const tones = ['#b05a94', '#cf7cb0', '#e9a3cb', '#f8c9e1', '#fff0f8'], vx = L + s.w * 0.56
      ridge(s, { y: -48, amp: 14, seed: 111, color: '#a88fae', haze: 0.62 })
      grove(s, () => -44, L, R, more(s, 24), 20, tones, 0.42, 61)
      // The path narrowing away between the trees, pink with fallen flowers
      const g = c.createLinearGradient(0, -46, 0, 0)
      g.addColorStop(0, s.lit('#c9d3a4', 0.4)); g.addColorStop(1, s.lit('#86b062'))
      c.fillStyle = g
      c.fillRect(L, -46, s.w, 48)
      poly(c, [[vx - 3, -46], [vx + 3, -46], [vx + 104, 2], [vx - 118, 2]], s.lit('#d8c2c6'))
      carpet(s, -45, 2, tones, { n: 900, size: 2.8, far: 0.3, seed: 12 })
      for (const [d, k] of [[0.085, 0.3], [0.15, 0.46], [0.27, 0.72], [0.47, 1.12]] as const) for (const side of [-1, 1]) {
        const x = vx + side * d * Math.max(320, s.w * 0.9), y = lerp(-44, 5, (k - 0.2) / 0.92)
        if (x > L - 60 && x < R + 60) tree(s, x, y, 104 * k, { trunk: '#77606a', colors: tones, puff: 0.15, dabs: 40, size: 3.1 * k + 0.5, open: 0.62, flat: 0.75, haze: clamp(0.4 - k * 0.42), seed: Math.round(k * 50) + side + 2, base: 0.45 })
      }
      out.push(drift(s, 'petal', ['#efa9d0', '#f9cfe4', '#dd84b8'], { n: 22, size: 2.6 }))
      return out
    },
  },

  ratcha: {
    tap: 'petal', colors: ['#ffd633', '#ffe975', '#f2b415'],
    paint(s) {
      const [L, R] = sides(s), out = paintSky(s, { clouds: 1.5 }), yellow = ['#c98a12', '#e8ab17', '#ffca2c', '#ffe05c', '#fff3a6']
      ridge(s, { y: -50, amp: 26, seed: 121, color: '#86a9a6', haze: 0.58 })
      const mid = ridge(s, { y: -34, amp: 16, seed: 124, color: '#8fae63', haze: 0.28, wide: 110 })
      grove(s, mid, L, R, more(s, 9), 21, yellow, 0.24, 71)
      grove(s, mid, L, R, more(s, 11), 13, GREEN, 0.3, 72)
      const near = ridge(s, { y: -13, amp: 12, seed: 127, color: '#9ebd5a', wide: 130, mist: 0 })
      carpet(s, -16, 2, ['#a9c964', '#8db153', '#ffd83e', '#c4da78'], { n: 420, size: 2.3, far: 0.2, edge: near })
      hut(s, L + s.w * 0.24, -15, 24, 0.06)
      tree(s, L + s.w * 0.5, 1, 66, { trunk: '#6a5548', colors: yellow, puff: 0.16, dabs: 44, size: 2.6, open: 0.62, flat: 0.8, seed: 7, base: 0.4 })
      // ช่อคูน hanging in front
      const spots = branch(s, R + 6, -122, 92, Math.PI * 0.94, 4, 33, '#6a5142', 2), q = random(2)
      for (let i = 0; i < 9; i++) petal(s.c, R - q() * 92, -121 + q() * 7, 14, 4, 1.2 + q() * 3.6, s.lit('#4f8a48'), s.lit('#84b65c'))
      spots.filter((_, i) => i % 2 === 0).slice(0, 9).forEach(([x, y], i) => raceme(s, x, y, 34 + q() * 26, 200 + i))
      out.push(drift(s, 'petal', ['#ffd633', '#ffe975'], { n: 18, size: 2, fall: 9 }))
      return out
    },
  },

  flame: {
    tap: 'petal', colors: ['#f2552c', '#ff8a4a', '#ffc04a'],
    paint(s) {
      const [L, R] = sides(s), out = paintSky(s, { clouds: 1.8 }), red = ['#9e2a20', '#cf3f22', '#ee5a2b', '#ff8145', '#ffb46a']
      ridge(s, { y: -48, amp: 24, seed: 131, color: '#86a5a0', haze: 0.58 })
      const mid = ridge(s, { y: -34, amp: 13, seed: 134, color: '#7ea865', haze: 0.3, wide: 110 })
      grove(s, mid, L, R, more(s, 14), 14, GREEN, 0.32, 81)
      grove(s, mid, L, R, more(s, 5), 19, red, 0.3, 82)
      ridge(s, { y: -18, amp: 9, seed: 137, color: '#86b85c', wide: 150, mist: 0 })
      carpet(s, -22, 2, FIELD, { n: 420, size: 2.6, far: 0.25 })
      const x = L + s.w * 0.68
      s.c.fillStyle = fade(s.lit('#3c5a34'), 0.35)
      dot(s.c, x + 6, -6, Math.min(94, s.w * 0.27), 7)
      const tips = tree(s, x, -4, 116, { trunk: '#6d5648', colors: red, puff: 0.17, dabs: 74, size: 3.2, open: 0.98, flat: 0.4, seed: 21, base: 0.6, stout: 0.062 })
      const q = random(5)
      for (const [tx, ty] of tips) canopy(s, tx + (q() - 0.5) * 16, ty + 8, 11, 4, ['#3d6a3c', '#57864a', '#7ea65c'], { n: 13, size: 2.6, seed: Math.round(tx), base: 0 })
      tree(s, L + s.w * 0.1, -14, 54, { trunk: '#6d5648', colors: red, puff: 0.17, dabs: 40, size: 2.1, open: 0.95, flat: 0.42, haze: 0.14, seed: 26, base: 0.6 })
      for (let i = 0; i < more(s, 90); i++) { s.c.fillStyle = s.lit(red[1 + Math.floor(q() * 4)]); dot(s.c, x + (q() - 0.5) * 190, -8 + q() * 9, 1.5, 0.7, q() * 3) }
      out.push(drift(s, 'petal', ['#f2552c', '#ff8a4a'], { n: 17, size: 2.4 }), flock(s, 5, '#4a5570', { y: -104 }))
      return out
    },
  },

  rice: {
    tap: 'splash', colors: ['#ffffff'],
    paint(s) {
      const [L, R] = sides(s), out = paintSky(s, { clouds: 1.2 }), { c } = s
      ridge(s, { y: -58, amp: 32, seed: 141, color: '#7796a0', haze: 0.6, wide: 72 })
      mist(s, -58, 12, 0.6)
      grove(s, () => -46, L, R, more(s, 26), 12, ['#3e6b50', '#54845a', '#7ea368'], 0.36, 91)
      palm(s, L + s.w * 0.15, -46, 36, 0.26, 4); palm(s, L + s.w * 0.2, -46, 27, 0.3, 9, -0.1)
      hut(s, L + s.w * 0.72, -42, 30, 0.1)
      const shine = water(s, -42, { tint: '#6f9aa2', deep: 0.35, ripple: 0.7 })
      // คันนา, and seedlings in rows
      for (const [y, h, d] of [[-41.5, 1.6, 0.4], [-30, 2.6, 0.8], [-13, 4.4, 1.6]]) { c.fillStyle = s.lit('#6f8a4c', 0.12); c.beginPath(); c.moveTo(L, y); for (let x = L; x <= R + 6; x += 6) c.lineTo(x, y - Math.sin(x * 0.05 * d + y) * 1.1); c.lineTo(R + 6, y + h); c.lineTo(L, y + h); c.fill() }
      const r = random(66)
      for (let row = 0; row < 12; row++) {
        const q = row / 11, y = lerp(-37, 2, q ** 1.35), k = lerp(0.3, 1.25, q ** 1.2), gap = lerp(5, 17, q)
        for (let x = L - gap * (row % 2) * 0.5; x < R + gap; x += gap) for (let i = 0; i < 6; i++) petal(c, x + (r() - 0.5) * 2 * k, y, (9 + r() * 6) * k, 1.05 * k, (i / 5 - 0.5) * 1.1 + 0.1, s.lit('#4d9a4a', 0.25 * (1 - q)), s.lit(r() > 0.5 ? '#a9df6c' : '#7fc558', 0.25 * (1 - q)), 0.4)
      }
      const egret = (x: number, y: number, k: number, face: number) => {
        line(c, [[x, y], [x, y - 5 * k]], 0.35 * k, s.lit('#5c5a50')); line(c, [[x + 1.5 * k, y], [x + 1.2 * k, y - 5 * k]], 0.35 * k, s.lit('#5c5a50'))
        c.fillStyle = s.lit('#ffffff'); dot(c, x + 0.4 * k, y - 6.4 * k, 3.5 * k, 1.9 * k, face * 0.35)
        c.strokeStyle = s.lit('#ffffff'); c.lineWidth = 0.95 * k; c.beginPath(); c.moveTo(x + face * 3 * k, y - 7.2 * k); c.bezierCurveTo(x + face * 6 * k, y - 9 * k, x + face * 2.4 * k, y - 11 * k, x + face * 4.4 * k, y - 13 * k); c.stroke()
        line(c, [[x + face * 4.4 * k, y - 13 * k], [x + face * 7.4 * k, y - 12.3 * k]], 0.55 * k, s.lit('#e8b23c'))
      }
      egret(L + s.w * 0.36, -25, 1.05, 1); egret(L + s.w * 0.45, -21, 1.25, -1); egret(L + s.w * 0.9, -27, 0.9, -1)
      out.push(shine)
      if (!s.wet) out.push(rain(s, 26))
      out.push(flock(s, 4, '#ffffff', { y: -92, size: 3 }))
      return out
    },
  },

  krachiao: {
    tap: 'petal', colors: ['#e06aa6', '#f5a9cc', '#ffffff'],
    paint(s) {
      const [L, R] = sides(s), out = paintSky(s, { clouds: 1 }), { c } = s
      ridge(s, { y: -58, amp: 26, seed: 151, color: '#7f97a8', haze: 0.62, wide: 80 })
      mist(s, -56, 12, 0.8)
      const mid = ridge(s, { y: -42, amp: 13, seed: 154, color: '#6c9a68', haze: 0.32, wide: 100 })
      grove(s, mid, L, R, more(s, 13), 21, ['#3a6549', '#507e52', '#77a062'], 0.34, 101)
      mist(s, -40, 9, 0.65)
      ridge(s, { y: -32, amp: 6, seed: 157, color: '#6aa65a', wide: 140, mist: 0 })
      carpet(s, -33, 0, ['#5d9c50', '#7ab55e', '#98ca70', '#e887b6', '#d9609c'], { n: 620, size: 2.4, far: 0.4 })
      // หินงาม
      for (const [q, w, h] of [[0.86, 26, 17], [0.94, 20, 25], [0.05, 18, 12]]) {
        const x = L + q * s.w
        const g = c.createLinearGradient(x - w, 0, x + w, 0); g.addColorStop(0, s.lit('#a79f9a', 0.1)); g.addColorStop(1, s.lit('#6a6368', 0.1))
        c.fillStyle = g
        c.beginPath(); c.moveTo(x - w * 0.6, -21); c.quadraticCurveTo(x - w * 0.4, -22 - h * 0.5, x - w * 0.95, -22 - h * 0.62); c.quadraticCurveTo(x - w * 0.5, -23 - h * 1.05, x, -23 - h); c.quadraticCurveTo(x + w * 0.7, -23 - h * 1.05, x + w * 0.9, -22 - h * 0.6); c.quadraticCurveTo(x + w * 0.4, -22 - h * 0.45, x + w * 0.65, -21); c.fill()
      }
      const r = random(17), rows = 7
      for (let row = 0; row < rows; row++) {
        const q = row / (rows - 1), n = Math.round(more(s, lerp(30, 10, q)))
        for (let i = 0; i < n; i++) { const x = L + ((i + r()) / n) * s.w; krachiao(s, x, lerp(-25, 7, q) + r() * 3, lerp(9, 47, q ** 1.3) * (0.85 + r() * 0.3), row * 90 + i) }
      }
      out.push(fireflies(s, 12, '#fff0f8', -60, -14, 0.9), drift(s, 'petal', ['#f5a9cc'], { n: 6, size: 1.9, top: -90 }))
      return out
    },
  },

  lotus: {
    tap: 'petal', colors: ['#ee5f93', '#ffb0cb', '#ffffff'],
    paint(s) {
      const [L, R] = sides(s), out = paintSky(s, { clouds: 1.1 }), { c } = s
      ridge(s, { y: -60, amp: 30, seed: 161, color: '#8297ac', haze: 0.62, wide: 76 })
      grove(s, () => -53, L, R, more(s, 28), 10, ['#446f5a', '#5c8764', '#86a773'], 0.4, 111)
      const shine = water(s, -52, { tint: '#547f92', deep: 0.5 })
      carpet(s, -50, -22, ['#d95388', '#ee7ba6', '#4c8a5c', '#6aa468', '#f7a6c2'], { n: 460, size: 2.3, far: 0.42, flat: 0.4 })
      // เรือลำเล็ก among them
      const bx = L + s.w * 0.36
      boat(c, bx, -30, 46, s.lit('#6d4a38'), s.lit('#c08a58'))
      c.fillStyle = s.lit('#4f7fa8'); dot(c, bx + 11, -37.5, 3.2, 5.2)
      c.fillStyle = s.lit('#6a4636'); dot(c, bx + 11, -44, 2.1)
      poly(c, [[bx + 5.4, -44.2], [bx + 11, -49], [bx + 16.6, -44.2]], s.lit('#d9b26a'))
      line(c, [[bx + 8, -41], [bx + 23, -26]], 0.8, s.lit('#a67a4c'))
      pond(s, '#e4457f', -30, 20)
      out.push(shine, drift(s, 'petal', ['#ff9dbd'], { n: 4, size: 1.9, top: -80 }), flock(s, 6, '#f8fbff', { y: -98, size: 3 }))
      return out
    },
  },

  goldrice: {
    tap: 'leaf', colors: ['#f0c04a', '#ffe08a', '#d99a2c'],
    paint(s) {
      const [L, R] = sides(s), out = paintSky(s, { clouds: 1.1 }), { c } = s
      ridge(s, { y: -56, amp: 28, seed: 171, color: '#94a0a8', haze: 0.6, wide: 76 })
      grove(s, () => -44, L, R, more(s, 26), 13, ['#4d6f4c', '#6a8a52', '#97a75c'], 0.38, 121)
      palm(s, L + s.w * 0.86, -43, 38, 0.24, 5); palm(s, L + s.w * 0.92, -43, 29, 0.28, 7, -0.1)
      paddies(s, -42, ['#d79a2c', '#eab844', '#f7d266', '#c98a28'])
      hut(s, L + s.w * 0.68, -28, 33, 0.05)
      // รวงข้าว bending in front
      const r = random(27)
      for (let i = 0; i < more(s, 74); i++) {
        const x = L + r() * s.w, h = 24 + r() * 26, lean = 7 + r() * 13, tone = s.lit(['#b5872c', '#cfa03a', '#a3862f'][i % 3])
        c.strokeStyle = tone; c.lineWidth = 0.75
        c.beginPath(); c.moveTo(x, 3); c.quadraticCurveTo(x + lean * 0.1, -h * 0.75, x + lean * 0.62, -h); c.quadraticCurveTo(x + lean * 1.15, -h * 1.03, x + lean * 1.45, -h * 0.74); c.stroke()
        for (let k = 0; k < 13; k++) {
          const q = k / 12, px = lerp(lerp(x + lean * 0.62, x + lean * 1.15, q), lerp(x + lean * 1.15, x + lean * 1.45, q), q), py = -h * lerp(lerp(1, 1.03, q), lerp(1.03, 0.74, q), q)
          petal(c, px, py, 3.3, 0.95, 1.5 + q * 1.5 + (k % 2 ? 0.6 : -0.6), s.lit('#d08f26'), s.lit(r() > 0.5 ? '#ffe07a' : '#f3bf4a'), 0.5)
        }
        if (i % 3 === 0) petal(c, x, 3, h * 0.95, 1.5, -0.2 - r() * 0.35, s.lit('#8f9a3e'), s.lit('#d9cf6a'), 0.35)
      }
      out.push(flock(s, 8, '#5a5560', { y: -98, size: 3 }), fireflies(s, 15, '#ffeeb0', -60, -8, 0.8), drift(s, 'leaf', ['#e8b84a'], { n: 6, size: 1.6, top: -80 }))
      return out
    },
  },

  buatong: {
    tap: 'petal', colors: ['#ffd42e', '#ffb51c', '#fff0a0'],
    paint(s) {
      const [L] = sides(s), out = paintSky(s, { clouds: 0.8 }), { c } = s, gold = ['#e09a12', '#f5b91c', '#ffd232', '#8aa845', '#6d9240']
      ridge(s, { y: -76, amp: 40, seed: 181, color: '#7f96c0', haze: 0.7, wide: 58 })
      ridge(s, { y: -62, amp: 32, seed: 184, color: '#7a96ac', haze: 0.52, wide: 66 })
      mist(s, -64, 12, 0.85)
      const a = ridge(s, { y: -46, amp: 24, seed: 187, color: '#a9a448', haze: 0.34, wide: 84 })
      carpet(s, -60, -26, gold, { n: 520, size: 1.7, far: 0.5, seed: 3, edge: a })
      mist(s, -40, 8, 0.55)
      const b = ridge(s, { y: -24, amp: 20, seed: 191, color: '#a2a23c', haze: 0.08, wide: 100 })
      carpet(s, -34, 2, gold, { n: 760, size: 2.7, far: 0.24, seed: 4, edge: b })
      const r = random(33)
      for (let i = 0; i < more(s, 26); i++) {
        const q = i / more(s, 26), x = L + r() * s.w, y = lerp(-20, -3, q) - r() * 10 * q, size = lerp(4, 10.5, q) * (0.85 + r() * 0.3)
        line(c, [[x, 4], [x, y]], 0.9, s.lit('#5f8238'))
        for (let k = 0; k < 2; k++) petal(c, x, y + size * 0.7, size * 1.5, size * 0.5, (k ? 1 : -1) * (1.6 + r() * 0.5), s.lit('#4a7634'), s.lit('#86ab4c'))
        daisy(s, x, y, size, r() * 3)
      }
      out.push(drift(s, 'petal', ['#ffd42e', '#ffe880'], { n: 9, size: 1.9, top: -100 }), flock(s, 5, '#4f5f7a', { y: -108, size: 2.8 }))
      return out
    },
  },

  sunflower: {
    tap: 'petal', colors: ['#ffc92e', '#ffe27a', '#f09a14'],
    paint(s) {
      const [L, R] = sides(s), out = paintSky(s, { clouds: 1.3 }), { c } = s
      // เขาจีนแล: steep limestone hills
      const peak = (list: number[][]) => (x: number) => list.reduce((m, [at, h, w]) => Math.max(m, h * (1 - Math.abs((x - (L + at * s.w)) / (w * Math.max(1, s.w / 420))) ** 2.6)), 0)
      ridge(s, { y: -48, amp: 8, seed: 201, color: '#8199ac', haze: 0.6, wide: 22, lift: peak([[0.08, 34, 44], [0.26, 24, 32], [0.93, 42, 50], [0.62, 20, 30]]) })
      ridge(s, { y: -44, amp: 7, seed: 204, color: '#66899a', haze: 0.4, wide: 18, lift: peak([[0.42, 46, 34], [0.55, 33, 27], [0.8, 26, 30]]) })
      grove(s, () => -42, L, R, more(s, 30), 9, ['#426b4d', '#5a8558', '#86a464'], 0.34, 131)
      ridge(s, { y: -40, amp: 2, seed: 207, color: '#6f9440', wide: 120, mist: 0 })
      carpet(s, -41, -8, ['#ffcb2e', '#f5b01c', '#ffdf62', '#6f9a42', '#52803a'], { n: 980, size: 3.3, far: 0.32, seed: 6 })
      const r = random(44)
      const n = more(s, 34)
      for (let i = 0; i < n; i++) {
        const q = i / n, x = L + r() * s.w, y = lerp(-31, -7, q ** 1.1) - r() * 5 * q, size = lerp(2.8, 13.5, q ** 1.5)
        if (q > 0.35) {
          line(c, [[x, 5], [x + 1, y]], size * 0.13, s.lit('#5d8a3c'))
          for (const d of [-1, 1]) leaf(c, x, y + size * (1 + r() * 0.5), size * 1.35, size * 0.62, d * (1.5 + r() * 0.35), s.lit(d > 0 ? '#4c7e3a' : '#659a48'), fade(s.lit('#b6d47c'), 0.6))
        }
        sunflower(s, x, y, size, r() * 0.5)
      }
      out.push(drift(s, 'petal', ['#ffc92e', '#ffe27a'], { n: 8, size: 2, top: -90 }), flock(s, 5, '#55657c', { y: -106, size: 2.8 }))
      if (s.lamps) out.push(fireflies(s, 12, '#ffe79a', -50, -8))
      return out
    },
  },
}

/** Pads and open lotuses, larger and further apart towards the front */
function pond(s: Stage, color: string, y0: number, n: number) {
  const r = random(58), many = more(s, n), L = -s.w / 2
  const spots = Array.from({ length: many }, (_, i) => { const q = i / (many - 1); return { x: L + ((i * 0.618 + r() * 0.12) % 1) * s.w, y: lerp(y0, -2, q ** 1.15), k: lerp(4, 15.5, q ** 1.25) } })
  for (const { x, y, k } of spots) for (let i = 0; i < 2; i++) lilyPad(s, x + (r() - 0.5) * k * 2.6, y + (r() - 0.3) * k * 0.4, k * (0.8 + r() * 0.5), 0, r() * TAU)
  spots.forEach(({ x, y, k }, i) => {
    const color2 = i % 4 === 3 ? mix(color, '#ffffff', 0.7) : color
    s.c.fillStyle = fade(s.lit('#173c4c'), 0.25)
    dot(s.c, x, y + k * 0.12, k * 0.8, k * 0.18)
    if (i % 5 === 1) { line(s.c, [[x, y], [x + 1, y - k * 1.1]], k * 0.07, s.lit('#5a8a50')); for (const a of [-0.28, 0.28, 0]) petal(s.c, x + 1, y - k * 0.95, k * 0.95, k * 0.27, a, s.lit(mix(color2, '#ffffff', 0.35)), s.lit(color2), 0.42) }
    else lotus(s, x, y, k, color2)
  })
}

/** Rice in strips lying back to the trees */
function paddies(s: Stage, y0: number, colors: string[]) {
  const { c } = s, [L] = sides(s), r = random(28)
  const g = c.createLinearGradient(0, y0, 0, 0)
  g.addColorStop(0, s.lit(colors[2], 0.4)); g.addColorStop(1, s.lit(colors[0]))
  c.fillStyle = g
  c.fillRect(L, y0, s.w, 2 - y0)
  for (let i = 0; i < more(s, 1100); i++) {
    const q = (i / more(s, 1100)) ** 0.9, y = lerp(y0, 3, q ** 1.35), h = lerp(1, 7.5, q), x = L + r() * s.w
    c.strokeStyle = s.lit(colors[Math.floor(r() * colors.length)], Math.round((1 - q) * 5) / 12)
    c.lineWidth = lerp(0.4, 1.1, q)
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + h * 0.25 * (r() - 0.2), y - h); c.stroke()
  }
  for (const q of [0.12, 0.34, 0.68]) line(c, Array.from({ length: 20 }, (_, i) => [L + (i / 19) * s.w, lerp(y0, 3, q) + Math.sin(i * 0.5 + q * 9) * 0.7]), lerp(0.7, 2, q), fade(s.lit(mix(colors[0], '#5a5a34', 0.4), 0.15), 0.6))
}

// ── Putting one on a canvas ────────────────────────────────────────────────

export interface Picture { stage: Stage; actors: Actor[]; tap: Tap; colors: string[] }

/** Sets a canvas up for the picture's units; the picture is `view.width` × `view.height` CSS pixels */
export function setUp(canvas: HTMLCanvasElement, view: View, density: number): Ctx {
  canvas.width = Math.round(view.width * density)
  canvas.height = Math.round(view.height * density)
  const c = canvas.getContext('2d')!, k = (view.land / 130) * density
  c.setTransform(k, 0, 0, k, canvas.width / 2, canvas.height)
  return c
}

export function paint(c: Ctx, id: LookId, view: View): Picture {
  const s = stage(c, view), { paint: draw, tap, colors } = SCENES[id]
  const actors = draw(s)
  if (view.wet) actors.push(rain(s, 130))
  // Under words in white, a little more depth
  if (s.sky.ink === '#ffffff') {
    const g = c.createLinearGradient(0, s.top, 0, -100)
    g.addColorStop(0, `rgba(8,12,34,${s.phase === 'day' || s.phase === 'dawn' ? 0.34 : 0.22})`)
    g.addColorStop(1, 'rgba(8,12,34,0)')
    c.fillStyle = g
    c.fillRect(-s.w / 2, s.top, s.w, -100 - s.top)
  }
  return { stage: s, actors, tap, colors }
}

/** Clouds and stars of its own for each picture */
const seedOf = (id: string) => [...id].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) % 997, 7)

export const viewOf = (id: LookId, rest: Omit<View, 'mood' | 'seed'>): View => ({ ...rest, mood: moodOf(id, rest.wet), seed: seedOf(id) })
