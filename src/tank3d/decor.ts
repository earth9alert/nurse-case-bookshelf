import * as T from 'three'
import type { DecorKind } from '../utils/aquarium'
import { chestOpen } from '../utils/tankOverlay'
import { CALM, eye } from './fish'
import {
  TAU, add3, blob, clamp, dice, drawn, fbm, grain, merge, mix, moved, once, part, path, place, smooth, surface, tube, turned, unit, wet,
  type Ctx, type V3, type WetLook,
} from './kit'

/** What stands on the sand. Each piece has its foot at the origin and faces +z. Sizes follow DECOR_SIZE. */

const { PI, sin, cos, abs, sqrt, max, min, hypot } = Math

export interface Piece {
  root: T.Group
  /** t: its own time; night: 0–1 */
  pose: (t: number, night: number) => void
}

const col = (hex: string) => new T.Color(hex)
const ramp = (...stops: string[]) => {
  const all = stops.map(col)
  return (k: number) => { const x = clamp(k) * (all.length - 1), i = min(Math.floor(x), all.length - 2); return all[i].clone().lerp(all[i + 1], x - i) }
}

type Look = WetLook & T.MeshPhysicalMaterialParameters
/** Painted in the mesh, a little shiny, like wet clay */
const skin = (name: string, { sway, scales, sheen, through, ...m }: Look = {}) =>
  once(`decor ${name}`, () => wet(new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.55, clearcoat: 0.35, clearcoatRoughness: 0.35, ...m }), { sway, scales, sheen, through }))

function put(root: T.Object3D, geo: T.BufferGeometry, material: T.Material, shadow = true): T.Mesh {
  const mesh = new T.Mesh(geo, material)
  mesh.castShadow = shadow
  mesh.receiveShadow = true
  root.add(mesh)
  return mesh
}
const still = () => {}

// ── Plants ───────────────────────────────────────────────────────────────────

/** How far the water carries something at height y */
const drift = (y: number, tall: number, reach: number): [number, number, number, number] => {
  const k = clamp(y / tall) ** 1.6
  return [reach * k, 0, reach * 0.4 * k, -2.6 * (y / tall)]
}

function kelp(root: T.Group) {
  put(root, once('kelp', () => {
    const rnd = dice(5), tint = ramp('#1f5a3a', '#3f9150', '#8fc455', '#d3dc6a'), parts: T.BufferGeometry[] = []
    for (const [x0, z0, tall, lean] of [[-6, -2, 86, 2], [3, 3, 68, 5], [9, -4, 76, -3], [-1, -6, 54, -6]]) {
      const line = path([0, 0.2, 0.4, 0.6, 0.8, 1].map((k) => [x0 + lean * k + 2.4 * sin(k * 7 + x0), tall * k, z0 + 2 * cos(k * 6 + x0)]))
      parts.push(tube(line, (t) => mix(1.4, 0.45, t), 26, 8, { color: (u) => tint(u * 0.7), flex: (_u, _v, p) => drift(p[1], 88, 9) }))
      const leaves = Math.round(tall / 3.7)
      for (let i = 1; i <= leaves; i++) {
        const k = i / leaves, root0 = line(k * 0.99), a = i * 2.4 + rnd() * 0.7, long = mix(16, 9, k) * (0.85 + rnd() * 0.3), wide = long * 0.25
        const dir: V3 = [cos(a), 0, sin(a) * 0.75], side: V3 = [-dir[2], dir[0] > 0 ? -0.62 : 0.62, dir[0]], phase = rnd() * 6
        const base = drift(root0[1], 88, 9)
        // A gas bladder where each blade begins, then the blade with its rippled edges
        parts.push(moved(blob(() => 1, [1.25, 1.6, 1.25], 5, { color: tint(0.45 + k * 0.5), flex: () => base }), place(root0[0] + dir[0] * 1.5, root0[1] + 0.8, root0[2] + dir[2] * 1.5)))
        parts.push(surface((u, v) => {
          const s = v * 2 - 1, w = wide * sin(clamp(u, 0.02, 0.985) ** 0.75 * PI) ** 0.8
          const c = add3(add3(root0, dir, 2.2 + long * u), [0, 1, 0], long * (0.75 * u - 0.55 * u * u) + 0.5)
          return add3(add3(c, side, s * w), [0, 1, 0], sin(u * 15 + phase) * 0.55 * abs(s))
        }, 14, 4, {
          color: (u, v) => tint(0.34 + k * 0.5 + u * 0.2 - 0.2 * (1 - abs(v * 2 - 1)) ** 4),
          flex: (u) => [base[0] + 1.4 * u, 0.9 * u, base[2] + 1.2 * u, base[3] - u * 1.3],
        }))
      }
    }
    return merge(parts)
  }), skin('leaf', { sway: true, side: T.DoubleSide, through: 0.34, roughness: 0.42 }))
  return still
}

function grass(root: T.Group) {
  put(root, once('grass', () => {
    const rnd = dice(8), tint = ramp('#1d6b4a', '#38a062', '#8fdb7c', '#dcf5a0')
    return merge(Array.from({ length: 46 }, (_, i) => {
      const a = i * 2.4, r = 1.5 + 8.5 * sqrt(i / 46), tall = mix(39, 17, r / 10) * (0.75 + rnd() * 0.35), lean = 0.1 + (r / 10) * 0.55, wide = 0.95 + rnd() * 0.5
      const x0 = cos(a) * r * 1.05, z0 = sin(a) * r * 0.7, out: V3 = [cos(a + rnd() - 0.5), 0, sin(a + rnd() - 0.5)], shade = rnd() * 0.16
      return surface((u, v) => {
        const s = v * 2 - 1, w = wide * (1 - clamp(u) ** 2.2) ** 0.8 * (0.55 + 0.45 * smooth(0, 0.25, u)), k = lean * tall * u * u
        return [x0 + out[0] * k - out[2] * s * w, tall * (u - lean * 0.28 * u * u), z0 + out[2] * k + out[0] * s * w + abs(s) * 0.35]
      }, 11, 2, { color: (u, v) => tint(u * 0.86 + shade - 0.12 * (1 - abs(v * 2 - 1))), flex: (u, _v, p) => { const d = drift(p[1], 42, 6.5); return [d[0], -0.6 * u * u, d[2], d[3] + i * 0.05] } })
    }))
  }), skin('leaf'))
  return still
}

// ── Reef ─────────────────────────────────────────────────────────────────────

function coral(root: T.Group) {
  const build = once('coral', () => {
    const rnd = dice(31), parts: T.BufferGeometry[] = [], polyps: T.BufferGeometry[] = []
    const tint = ramp('#b8405e', '#f0687c', '#ff9f98', '#fff0e2')
    const grow = (from: V3, dir: V3, r: number, long: number, level: number) => {
      const bend = (rnd() - 0.5) * 0.5
      const to: V3 = add3(from, dir, long), mid = add3(add3(from, dir, long * 0.55), [dir[1] * bend, -dir[0] * bend, 0.2], long * 0.3)
      const last = level === 0, tip = r * (last ? 0.62 : 0.76)
      const line = path([from, mid, to])
      const heat = (4 - level) / 4.4
      parts.push(tube(line, (t) => mix(r, tip, t) * (last ? sqrt(max(0, 1 - smooth(0.72, 1, t) ** 2)) + 0.02 : 1) * (1 + 0.1 * sin(t * 19 + r * 9)), last ? 10 : 7, 8, { color: (u) => tint(heat + u * 0.24) }))
      for (let i = 0; i < 3 + level; i++) {
        const t = 0.15 + rnd() * 0.8, p = line(t), a = rnd() * TAU, off: V3 = unit([cos(a) * dir[1] , -cos(a) * dir[0], sin(a)])
        polyps.push(moved(blob(() => 1, [0.56, 0.56, 0.56], 3), place(...add3(p, off, mix(r, tip, t) * 0.96))))
      }
      if (last) return
      const n = level === 4 ? 4 : rnd() < 0.35 ? 3 : 2
      for (let i = 0; i < n; i++) {
        const spread = (i / (n - 1) - 0.5) * (level === 4 ? 2 : 1.15) + (rnd() - 0.5) * 0.3, c = cos(spread), s = sin(spread)
        grow(to, unit([dir[0] * c + dir[1] * s, dir[1] * c - dir[0] * s + 0.16, dir[2] * 0.8 + (rnd() - 0.5) * 0.9]), tip, long * (0.72 + rnd() * 0.16), level - 1)
      }
    }
    grow([0, -1.5, 0], [0, 1, 0], 4.4, 10.5, 4)
    return { stem: merge(parts), polyps: merge(polyps) }
  })
  put(root, build.stem, skin('coral', { bumpMap: grain(), bumpScale: 3, roughness: 0.6, through: 0.12 }))
  const glow = skin('polyps', { vertexColors: false, color: '#fff1dd', emissive: '#ff8fb0', emissiveIntensity: 0.05, roughness: 0.4 })
  put(root, build.polyps, glow, false)
  return (_t: number, night: number) => { glow.emissiveIntensity = 0.05 + night * 1.5 }
}

function sponge(root: T.Group) {
  put(root, once('sponge', () => {
    const tint = ramp('#4c2f8f', '#8a5bd6', '#c79bf5', '#ffe3a8'), dark = col('#38205f')
    return merge([[0, 0, 44, 6.2, 0, 0], [-10, 2, 32, 5.2, 0.26, 0.05], [10, 1, 36, 5.4, -0.22, -0.04], [-4, 8, 21, 4.6, 0.12, 0.34], [7, 8, 16, 4, -0.2, 0.3], [-14, -3, 20, 3.8, 0.42, -0.1]].map(([x, z, tall, r, lean, fore], i) =>
      moved(turned((t) => {
        // Up the outside, over the lip, down into the dark
        if (t < 0.72) { const k = t / 0.72; return [r * (0.72 + 0.34 * k + 0.07 * sin(k * 9 + i)), tall * k] }
        if (t < 0.84) { const a = ((t - 0.72) / 0.12) * PI; return [r * 1.06 - r * 0.17 * (1 - cos(a)), tall + r * 0.17 * sin(a)] }
        return [r * 0.72 * (1 - 0.25 * ((t - 0.84) / 0.16)), tall - ((t - 0.84) / 0.16) * tall * 0.5]
      }, 46, 40, {
        wobble: (t, a) => (t < 0.76 ? 0.05 * cos(a * 11) + 0.1 * (fbm(a * 1.6, t * 7, i) - 0.5) : 0),
        color: (u, v) => (u > 0.86 ? dark : u > 0.74 ? tint(1) : tint(0.08 + (u / 0.72) * 0.68 + 0.08 * cos(v * TAU * 11))),
      }), place(x, -1.5, z, fore, 0, lean))))
  }), skin('sponge', { bumpMap: grain(), bumpScale: 4, roughness: 0.66, through: 0.1, side: T.DoubleSide }))
  return still
}

function anemone(root: T.Group) {
  put(root, once('anemone', () => {
    const arm = ramp('#7d2f6d', '#d65a93', '#ff9ec0', '#fff3c9')
    const foot = turned((t) => [mix(10.5, 12.5, sin(t * PI)) * (1 - smooth(0.82, 1, t)) + 0.01, t * 11], 20, 44, { wobble: (_t, a) => 0.04 * cos(a * 16), color: (u, v) => ramp('#8f3b4f', '#cf6a5e', '#f2a27f')(u + 0.1 * cos(v * TAU * 16)) })
    return merge([foot, ...Array.from({ length: 74 }, (_, i) => {
      const k = sqrt((i + 0.5) / 74), a = i * 2.39996, r = 11 * k, long = 13 + 7 * fbm(i * 1.7, 2) + 3 * (1 - k)
      const from: V3 = [cos(a) * r, 10.4 - 2.2 * k * k, sin(a) * r], out: V3 = [cos(a), 0, sin(a)]
      const line = (t: number): V3 => add3(add3(from, out, long * (0.1 + 0.56 * k) * t * (1 + 0.3 * t)), [0, 1, 0], long * (t * (1.05 - 0.3 * k) - 0.42 * k * t * t))
      return tube(line, (t) => mix(1.25, 0.75, t) * (1 - smooth(0.8, 0.84, t)) + 1.25 * sqrt(max(0, 1 - ((t - 0.9) / 0.102) ** 2)) * smooth(0.8, 0.84, t), 21, 7, { color: (u) => arm(u < 0.8 ? u * 0.72 : 1), flex: (u) => [3 * u ** 1.5, 0.7 * u, 2 * u ** 1.5, i * 0.21 - u * 1.6] })
    })])
  }), skin('anemone', { sway: true, through: 0.26, roughness: 0.32, clearcoat: 0.7 }))
  return still
}

function rock(root: T.Group) {
  put(root, once('rock', () => {
    const stone = ramp('#474f63', '#7a8399', '#b3bccb', '#e3e6ec'), moss = ramp('#2f6b45', '#69a955', '#b9d877')
    const lump = (x: number, z: number, size: V3, seed: number, turn: number, detail = 14) => moved(blob((d) => {
      // Broken faces first, then weathering
      const ridge = 1 - abs(fbm(d[0] * 1.5 + seed, d[1] * 1.5, d[2] * 1.5, 3) * 2 - 0.9)
      return 0.76 + 0.34 * ridge ** 2 + 0.16 * (fbm(d[0] * 5, d[1] * 5 + seed, d[2] * 5, 3) - 0.45)
    }, size, detail, {
      color: (_u, _v, p) => {
        const h = p[1] / size[1], n = fbm(p[0] * 0.24 + seed, p[1] * 0.24, p[2] * 0.24, 4)
        const layers = 0.08 * sin(p[1] * 1.5 + n * 9)
        return stone(0.22 + h * 0.32 + (n - 0.4) * 0.8 + layers).lerp(moss(0.3 + n * 0.8), smooth(0.45, 0.72, h * 0.72 + n * 0.62) * 0.95)
      },
    }), place(x, size[1] * 0.36, z, 0, turn))
    return merge([
      lump(-8, -2, [19, 24, 15], 3, 0.4, 36), lump(13, 3, [15, 15, 13], 11, 2.1, 30), lump(1, 10, [9, 7.5, 7.5], 19, 1, 20),
      lump(-21, 7, [5.5, 4, 4.5], 23, 0.2), lump(25, 8, [4, 3, 3.6], 29, 2.4),
    ])
  }), skin('stone', { bumpMap: grain(), bumpScale: 9, roughness: 0.82, clearcoat: 0.12 }))
  return still
}

// ── The castle ───────────────────────────────────────────────────────────────

const bricks = () => once('bricks', () => {
  const draw = (height: boolean) => (c: Ctx, w: number, h: number) => {
    c.fillStyle = height ? '#000' : '#a8857c'
    c.fillRect(0, 0, w, h)
    const rnd = dice(6), rows = 8, long = 4
    for (let r = 0; r < rows; r++) {
      for (let i = -1; i <= long; i++) {
        const bw = w / long, bh = h / rows, x = (i + (r % 2) / 2) * bw, k = rnd()
        c.fillStyle = height ? `rgb(${[0, 0, 0].map(() => 165 + k * 90).join(',')})` : `hsl(${22 + k * 14} ${30 + k * 22}% ${76 + k * 14}%)`
        c.beginPath()
        const [x0, y0, x1, y1, q] = [x + 3, r * bh + 3, x + bw - 3, (r + 1) * bh - 3, 5]
        c.moveTo(x0 + q, y0); c.arcTo(x1, y0, x1, y1, q); c.arcTo(x1, y1, x0, y1, q); c.arcTo(x0, y1, x0, y0, q); c.arcTo(x0, y0, x1, y0, q)
        c.fill()
      }
    }
  }
  return { map: drawn(256, 256, draw(false), { repeat: true }), bump: drawn(256, 256, draw(true), { repeat: true, data: true }) }
})

function castle(root: T.Group) {
  const build = once('castle', () => {
    const wall: T.BufferGeometry[] = [], roofs: T.BufferGeometry[] = [], lights: T.BufferGeometry[] = [], trim: T.BufferGeometry[] = []
    const white = col('#ffffff'), pale = col('#fff1e2'), gold = col('#ffcf4d')
    const arch = (w: number, h: number) => { const s = new T.Shape(); s.moveTo(-w, 0); s.lineTo(-w, h); s.absarc(0, h, w, PI, 0, true); s.lineTo(w, 0); return s }
    const opening = (x: number, y: number, z: number, turn: number, w: number, h: number, list: T.BufferGeometry[], tint: T.Color) => {
      const m = place(x, y, z, 0, turn)
      list.push(part(new T.ShapeGeometry(arch(w, h), 10), tint, m.clone()))
      const frame = (t: number): V3 => { const s = t * (2 * h + PI * w); return s < h ? [-w, s, 0.1] : s < h + PI * w ? [-cos((s - h) / w) * w, h + sin((s - h) / w) * w, 0.1] : [w, 2 * h + PI * w - s, 0.1] }
      trim.push(moved(tube(frame, () => w * 0.24, 26, 7, { color: pale }), m.clone()))
      trim.push(part(new T.BoxGeometry(w * 2.9, w * 0.4, w * 0.7), pale, m.clone().multiply(new T.Matrix4().makeTranslation(0, -w * 0.12, w * 0.1))))
    }
    const tower = (x: number, z: number, r: number, foot: number, tall: number, roof: number) => {
      wall.push(moved(turned((t) => {
        // A flared foot, straight up, then out to carry the battlements
        const k = clamp(t / 0.9)
        return [r * (1 + 0.16 * (1 - smooth(0, 0.16, k)) + 0.15 * smooth(0.88, 0.96, k)) * (t > 0.95 ? 1 - (t - 0.95) * 3 : 1), foot + (tall - foot) * k]
      }, 40, 40, { color: white, uv: (u, v) => [v * Math.round(r * 0.62), (u * (tall - foot)) / 17] }), place(x, 0, z)))
      for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; wall.push(part(new T.BoxGeometry(r * 0.42, 3.4, r * 0.24), white, place(x + cos(a) * r * 1.06, tall + 1.4, z + sin(a) * r * 1.06, 0, PI / 2 - a))) }
      roofs.push(moved(turned((t) => [r * 1.13 * (1 - t) ** 1.22 + 0.12, tall + 1.5 + roof * t - 1.3 * (1 - t) ** 6], 34, 40, { color: (u) => ramp('#a83c63', '#e8648a', '#ff9db4')(0.2 + u * 0.9), uv: (u, v) => [u * 0.86 + 0.04, v] }), place(x, 0, z)))
      trim.push(part(new T.SphereGeometry(1.05, 14, 10), gold, place(x, tall + roof + 2, z)))
    }
    tower(-20, 3, 8.2, 0, 39, 20)
    tower(20, 3, 8.2, 0, 31, 18)
    tower(0, -4, 7, 30, 50, 19)
    // The hall between the towers, with its own battlements and gate
    wall.push(moved(surface((u, v) => { const a = (v - 0.25) * TAU, k = 0.34, x = Math.sign(cos(a)) * abs(cos(a)) ** k * 16, z = Math.sign(sin(a)) * abs(sin(a)) ** k * 10; return [x, u * 33, -z] }, 20, 72, { color: white, flip: true, uv: (u, v) => [v * 11, u * 1.9] }), place(0, 0, -1)))
    wall.push(part(new T.BoxGeometry(31, 1.4, 19), white, place(0, 32.6, -1)))
    for (let i = 0; i < 6; i++) wall.push(part(new T.BoxGeometry(3.4, 3.6, 2.2), white, place(-12.5 + i * 5, 34.6, 8)))
    opening(0, 0, 9.35, 0, 6, 10.5, trim, col('#4a2b22'))
    for (let i = 0; i < 4; i++) trim.push(part(new T.BoxGeometry(2.5, 15 - abs(i - 1.5) * 1.7, 0.8), col(i % 2 ? '#9a6236' : '#84502b'), place(-4.05 + i * 2.7, 7.4 - abs(i - 1.5) * 0.85, 9.6)))
    for (const y of [4, 10.4]) trim.push(part(new T.BoxGeometry(11, 1, 0.6), col('#5d6070'), place(0, y, 10.2)))
    trim.push(moved(tube((t) => [cos(t * TAU) * 1.1, sin(t * TAU) * 1.1, 0], () => 0.26, 20, 7, { color: gold }), place(2.4, 7.2, 10.6)))
    const glass = col('#5b3a63')
    for (const [x, y, z, turn] of [[-20, 24, 11.35, 0], [20, 17, 11.35, 0], [0, 38.5, 3.2, 0], [-8.6, 21, 9.25, 0], [8.6, 21, 9.25, 0], [-26, 17, 8.7, -0.8], [26, 11.5, 8.7, 0.8]]) opening(x, y, z, turn, 2, 3.4, lights, glass)
    trim.push(part(new T.CylinderGeometry(0.32, 0.42, 9, 8), col('#8c6a56'), place(0, 74, -4)))
    // Ivy climbing the left tower
    const rnd = dice(44), leaf = ramp('#2f6b45', '#5da455', '#a8d06c')
    for (let i = 0; i < 70; i++) {
      const k = rnd(), a = 0.5 + rnd() * 1.5 + k * 0.6, r = 8.4 + (1 - smooth(0, 0.16, k)) * 1.2
      trim.push(moved(blob(() => 1, [1.35, 0.95, 0.55], 4, { color: leaf(rnd()) }), place(-20 + cos(a) * r, k ** 1.4 * 28, 3 + sin(a) * r, 0, PI / 2 - a, rnd() * 3, 0.7 + rnd() * 0.7)))
    }
    const flag = surface((u, v) => [u * 11, (v - 0.5) * 5.6 * (1 - u * 0.25), 0], 14, 4, { color: (_u, v) => (abs(v - 0.5) < 0.17 ? white : gold), flex: (u) => [0, 0.5 * u, 1.9 * u, -u * 5] })
    return { wall: merge(wall), roofs: merge(roofs), lights: merge(lights), trim: merge(trim), flag }
  })
  const tex = bricks()
  put(root, build.wall, skin('brick', { map: tex.map, bumpMap: tex.bump, bumpScale: 3.4, roughness: 0.75, clearcoat: 0.15 }))
  put(root, build.roofs, skin('tiles', { scales: [13, 22, 1, -0.2], roughness: 0.36, clearcoat: 0.6 }))
  put(root, build.trim, skin('trim', { side: T.DoubleSide }))
  const lamp = skin('lamp', { emissive: '#ffb84d', emissiveIntensity: 0, roughness: 0.15, clearcoat: 1 })
  put(root, build.lights, lamp, false)
  const flag = put(root, build.flag, skin('flag', { sway: true, side: T.DoubleSide, through: 0.3 }))
  flag.position.set(0.3, 76, -4)
  return (_t: number, night: number) => { lamp.emissiveIntensity = night * 2.6 }
}

// ── Small things ─────────────────────────────────────────────────────────────

const planks = () => once('planks', () => {
  const draw = (height: boolean) => (c: Ctx, w: number, h: number) => {
    const rnd = dice(3), n = 4
    for (let i = 0; i < n; i++) {
      const y = (i * h) / n, ph = h / n, k = rnd()
      c.fillStyle = height ? '#c8c8c8' : `hsl(${25 + k * 7} ${50 + k * 8}% ${36 + k * 11}%)`
      c.fillRect(0, y, w, ph)
      for (let g = 0; g < 26; g++) {
        const gy = y + rnd() * ph, bow = (rnd() - 0.5) * 12
        c.strokeStyle = height ? 'rgba(0,0,0,0.25)' : g % 3 ? 'rgba(60,26,8,0.28)' : 'rgba(255,205,140,0.2)'
        c.lineWidth = 0.8 + rnd() * 1.8
        c.beginPath()
        c.moveTo(0, gy)
        c.bezierCurveTo(w * 0.3, gy + bow, w * 0.6, gy - bow, w, gy)
        c.stroke()
      }
      c.fillStyle = height ? '#000' : '#331705'
      c.fillRect(0, y, w, 4)
    }
  }
  return { map: drawn(256, 256, draw(false), { repeat: true }), bump: drawn(256, 256, draw(true), { repeat: true, data: true }) }
})

function chest(root: T.Group) {
  const [W, D, H] = [17.5, 11.5, 15]
  const build = once('chest', () => {
    const white = col('#ffffff'), gold = ramp('#b8690a', '#ffb81f', '#ffe27a')
    const bar = (w: number, h: number, d: number, x: number, y: number, z: number, rx = 0) => part(new T.BoxGeometry(w, h, d, 6, 1, 1), (p) => gold(0.42 + 0.3 * fbm(p[0] * 0.5, p[1] * 0.5, p[2] * 0.5)), place(x, y, z, rx))
    const stud = (x: number, y: number, z: number) => moved(blob(() => 1, [0.75, 0.75, 0.75], 7, { color: gold(0.7) }), place(x, y, z))
    const arc = (r: number, x0: number, x1: number, o = {}) => surface((u, v) => { const a = v * PI; return [mix(x0, x1, u), sin(a) * r * 0.82, -cos(a) * r] }, 8, 26, { color: white, uv: (u, v) => [u, v * 1.6], flip: true, ...o })
    const end = (x: number) => { const s = new T.Shape(); s.absellipse(0, 0, D, D * 0.82, 0, PI, false, 0); return part(new T.ShapeGeometry(s, 18), white, place(x, 0, 0, 0, (Math.sign(x) * PI) / 2)) }
    const strap = (x: number, w: number) => arc(D + 0.45, x - w / 2, x + w / 2, { color: (_u: number, v: number) => gold(0.45 + 0.25 * sin(v * PI)) })
    const rnd = dice(77)
    const loot = [moved(blob(() => 1, [W - 1.8, 7.4, D - 1.6], 18, { color: gold(0.35) }), place(0, H - 4.6, 0))]
    for (let i = 0; i < 90; i++) {
      const a = rnd() * TAU, r = sqrt(rnd()), x = cos(a) * r * (W - 3.4), z = sin(a) * r * (D - 3)
      loot.push(part(new T.CylinderGeometry(1.75, 1.75, 0.5, 16), gold(0.45 + rnd() * 0.45), place(x, H - 4.4 + 7.4 * sqrt(max(0, 1 - (x / (W - 1.6)) ** 2 - (z / (D - 1.4)) ** 2)), z, (rnd() - 0.5) * 1.5, rnd() * 3, (rnd() - 0.5) * 1.5)))
    }
    const gems: T.BufferGeometry[] = []
    for (const [x, y, z, s, c] of [[-7, 1.7, 3.4, 2, '#ff3f6c'], [3.4, 2.2, 4.2, 2.3, '#29c7ff'], [9.4, 1.3, 1, 1.8, '#5be37d'], [-2, 2.8, -1, 1.7, '#b56bff'], [-11, 1, -1, 1.5, '#ffffff']] as const) {
      gems.push(part(new T.OctahedronGeometry(s, 0), col(c), place(x, H + y + 1, z, 0.3 + x, 0.5, 0.2)))
    }
    return {
      box: merge([
        part(new T.BoxGeometry(W * 2, H, 1.6), white, place(0, H / 2, D - 0.8)), part(new T.BoxGeometry(W * 2, H, 1.6), white, place(0, H / 2, -D + 0.8)),
        part(new T.BoxGeometry(1.6, H, D * 2), white, place(W - 0.8, H / 2, 0)), part(new T.BoxGeometry(1.6, H, D * 2), white, place(-W + 0.8, H / 2, 0)),
      ]),
      metal: merge([
        ...[-10.5, 10.5].map((x) => bar(3.2, H + 0.4, D * 2 + 1.2, x, H / 2, 0)), bar(W * 2 + 1.2, 2, 1.2, 0, H - 1, D), bar(W * 2 + 1.2, 2, 1.2, 0, 1, D),
        ...[-1, 1].map((s) => bar(1.2, 2, D * 2 + 1.2, s * W, H - 1, 0)), ...[-10.5, 10.5].flatMap((x) => [3.4, 7.4, 11.2].map((y) => stud(x, y, D + 0.9))),
        moved(tube((t) => [cos(t * TAU) * 2, sin(t * TAU) * 2.6 - 1, 0], () => 0.45, 22, 8, { color: gold(0.6) }), place(0, 6, D + 1.4)),
        bar(6.4, 7.4, 1.6, 0, H - 4.6, D + 0.5),
      ]),
      lid: merge([arc(D, -W, W), arc(D - 1.5, -W, W, { flip: false }), end(W), end(-W)]),
      lidMetal: merge([strap(-10.5, 3.2), strap(10.5, 3.2), strap(-W + 0.6, 1.8), strap(W - 0.6, 1.8), bar(W * 2 + 1.2, 1.6, 1.2, 0, 0.6, D), bar(4.6, 4, 1.4, 0, 0.2, D + 0.9), ...[-10.5, 10.5].flatMap((x) => [0.35, 0.7, 1.05].map((a) => stud(x, sin(a) * (D + 0.6) * 0.82, cos(a) * (D + 0.6))))]),
      loot: merge(loot), gems: merge(gems),
    }
  })
  const tex = planks()
  const wood = skin('wood', { map: tex.map, bumpMap: tex.bump, bumpScale: 2.4, roughness: 0.6, side: T.DoubleSide })
  const metal = skin('metal', { metalness: 0.42, roughness: 0.3, clearcoat: 0.8, side: T.DoubleSide }), jewel = skin('jewel', { roughness: 0.04, clearcoat: 1, through: 0.5, sheen: 0.4, flatShading: true })
  put(root, build.box, wood)
  put(root, build.metal, metal)
  put(root, build.loot, metal)
  put(root, build.gems, jewel)
  const lid = new T.Group(), hinge = new T.Group()
  hinge.position.set(0, H, -D)
  lid.position.z = D
  put(lid, build.lid, wood)
  put(lid, build.lidMetal, metal)
  hinge.add(lid)
  root.add(hinge)
  root.rotation.y = 0.32
  return (t: number) => { hinge.rotation.x = -1.02 * smooth(0, 1, chestOpen(t)) }
}

function shell(root: T.Group) {
  const build = once('shell', () => {
    const ribs = 11
    const valve = (up: number) => {
      const at = (lift: number) => (u: number, v: number): V3 => {
        const a = (v - 0.5) * 2.5, r = clamp(u), edge = 1 + 0.055 * cos(a * ribs * 2.51)
        const reach = 19 * r * edge * (0.92 + 0.08 * cos(a * 1.3)), rib = 0.62 * cos(a * ribs * 2.51) * r
        return [sin(a) * reach * 0.92, up * (8.6 * sin(min(1, r * 1.04) ** 0.72 * PI * 0.93) ** 0.8 * (1 - 0.28 * a * a) + rib + lift), cos(a) * reach - 9]
      }
      const tint = up > 0 ? ramp('#c95a86', '#ff9cbd', '#ffd9e4', '#fff5ec') : ramp('#b64f7a', '#f08cb0', '#ffc9da')
      const bands = (u: number, v: number) => tint(0.1 + u * 0.72 + 0.12 * sin(u * 26) + 0.1 * cos((v - 0.5) * 2.5 * ribs * 2.51))
      return merge([surface(at(0), 26, 96, { color: bands, flip: up < 0 }), surface(at(-0.9), 18, 60, { color: (u) => ramp('#ffd6ea', '#fff4fb', '#e9d6ff')(u), flip: up > 0 })])
    }
    const lip = tube((t) => { const a = (t - 0.5) * 2.4, w = 1 + 0.07 * sin(t * 40); return [sin(a) * 14 * w, 0.4 + 0.7 * sin(t * 55), cos(a) * 15.4 * w - 9] }, (t) => 1.9 * sqrt(sin(clamp(t, 0.02, 0.98) * PI)) + 0.1, 90, 10, { color: (u) => ramp('#ff8fb4', '#ffc2d4')(0.5 + 0.5 * sin(u * 55)) })
    return { top: valve(1), bottom: valve(-1), lip }
  })
  const nacre = skin('nacre', { roughness: 0.3, clearcoat: 0.8, sheen: 0.45, side: T.DoubleSide })
  const lower = new T.Group(), upper = new T.Group()
  put(lower, build.bottom, nacre)
  put(lower, build.lip, skin('mantle', { roughness: 0.3, clearcoat: 1, through: 0.2 }))
  const pearl = put(lower, once('pearl', () => blob(() => 1, [4.5, 4.5, 4.5], 24)), skin('pearl', { vertexColors: false, color: '#fdf6ff', roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.04, sheen: 0.7, emissive: '#ffd9f2', emissiveIntensity: 0.06 }))
  pearl.position.set(0, 3.8, 1.5)
  put(upper, build.top, nacre)
  upper.position.set(0, 1, -8)
  upper.children[0].position.z = 8
  lower.add(upper)
  lower.position.y = 6
  lower.rotation.x = 0.14
  root.add(lower)
  const light = pearl.material as T.MeshPhysicalMaterial
  return (t: number, night: number) => {
    upper.rotation.x = -0.42 - 0.3 * (0.5 + 0.5 * sin(t * 0.7))
    light.emissiveIntensity = 0.06 + night * 0.9
  }
}

function star(root: T.Group) {
  const build = once('star', () => {
    const tint = ramp('#c8421f', '#ff8a45', '#ffbe7a', '#fff0d2')
    // Five round arms: how far it reaches in each direction
    const reach = (a: number) => { const k = abs(((((a - PI / 2) / TAU) * 5 + 5.5) % 1) - 0.5) * 2; return mix(13.6, 5.9, smooth(0, 1, k ** 0.72)) }
    const high = (u: number, a: number) => 4.9 * sqrt(max(0, 1 - clamp(u) ** 2.3)) * (0.78 + 0.22 * smooth(5, 13, reach(a) * (1 - u)))
    const side = (s: number) => surface((u, v) => { const a = v * TAU, r = reach(a) * clamp(u); return [cos(a) * r, sin(a) * r, s * high(u, a) * (s > 0 ? 1 : 0.4)] }, 26, 110, {
      flip: s < 0, color: (u, v) => tint(0.24 + 0.42 * (1 - u) + 0.34 * smooth(0.5, 0, abs((((v - 0.25) * 5 + 5.5) % 1) - 0.5) * 3)),
    })
    const beads: T.BufferGeometry[] = []
    for (let i = 0; i < 5; i++) {
      const a = PI / 2 + (i * TAU) / 5
      for (let j = 0; j < 6; j++) for (const s of j ? [-1, 0, 1] : [0]) {
        const u = 0.4 + j * 0.1, r = reach(a) * u, w = s * (1 - u) * 5.4, x = cos(a) * r - sin(a) * w, y = sin(a) * r + cos(a) * w
        if (hypot(x, y - 0.4) < 6.2) continue
        const b = Math.atan2(y, x), at = hypot(x, y) / reach(b)
        beads.push(moved(blob(() => 1, [1, 1, 1], 4, { color: tint(1) }), place(x, y, high(at, b) - 0.05, 0, 0, 0, (s ? 0.42 : 0.66) * (1.25 - u * 0.5))))
      }
    }
    return merge([side(1), side(-1), ...beads])
  })
  const lean = new T.Group()
  put(lean, build, skin('star', { bumpMap: grain(), bumpScale: 2.2, roughness: 0.55, through: 0.12 }))
  const eyes = [-1, 1].map((s) => { const e = eye([s * 3.1, 1.5, 4], [s * 0.12, 0.05, 1], 1.95, '#6a4a2a', '#f58a4a'); lean.add(e.root); return e })
  put(lean, once('star smile', () => tube((t) => { const x = (t * 2 - 1) * 1.9; return [x, -1.9 + 0.9 * (x / 1.9) ** 2, 5.05] }, (t) => 0.34 * sqrt(sin(clamp(t, 0.03, 0.97) * PI)) + 0.04, 16, 7, { color: col('#7a2716') })), skin('ink'))
  lean.position.y = 11
  root.add(lean)
  return (t: number, night: number) => {
    lean.rotation.set(-0.3, 0.12 * sin(t * 0.4), 0.12 + 0.07 * sin(t * 0.5))
    const blink = sin(t * 0.8) > 0.985 ? 1 : 0
    eyes.forEach((e) => e.pose({ ...CALM, shut: max(blink, night) }))
  }
}

const MAKE: Record<DecorKind, (root: T.Group) => Piece['pose']> = {
  kelp, grass, coral, tube: sponge, anemone, rock, castle, chest, shell, star,
}

export function piece(kind: DecorKind): Piece {
  const root = new T.Group(), inner = new T.Group()
  const pose = MAKE[kind](inner)
  root.add(inner)
  return { root, pose }
}


