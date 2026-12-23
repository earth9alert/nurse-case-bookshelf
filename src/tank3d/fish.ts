import * as T from 'three'
import { FISH_KINDS, type FishKind, type Palette } from '../utils/aquarium'
import {
  Motion, add3, blob, body, clamp, dice, drawn, fbm, fin, finTexture, merge, mix, moved, once, path, place, smooth, surface, tube, turned, wet,
  type Body, type Ctx, type FinShape, type V3,
} from './kit'

/** The creatures, sculpted facing +x with +y up. Every one is moved by the same few numbers (Mood). */

const { PI, sin, cos, abs, sqrt, max, min, hypot } = Math
const TAU = PI * 2

export interface Mood {
  time: number
  /** Tail beat */
  phase: number
  /** Turning: how much the body curls */
  bend: number
  shut: number
  happy: number
  gape: number
  puff: number
  /** What it looks at, in the tank */
  look: T.Vector3 | null
  night: number
}
export const CALM: Mood = { time: 1, phase: 0.6, bend: 0, shut: 0, happy: 0, gape: 0, puff: 0, look: null, night: 0 }

export interface Creature {
  root: T.Group
  pose: (m: Mood) => void
  /** Which side it shows: a ray leans over so its back is seen */
  lean: number
  dispose: () => void
}

const col = (hex: string) => new T.Color(hex)
const blend = (a: string, b: string, k: number) => {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
  const [x, y] = [p(a), p(b)]
  return `#${x.map((v, i) => Math.round(mix(v, y[i], k)).toString(16).padStart(2, '0')).join('')}`
}

// ── Skin ─────────────────────────────────────────────────────────────────────

const paint = (name: string, draw: (c: Ctx, w: number, h: number) => void) => once(`paint ${name}`, () => drawn(512, 256, draw, { down: true }))

/** Dark back, bright flank, pale belly, with a little life in it */
function ground(c: Ctx, w: number, h: number, p: Palette, belly = p.light, line = 0.62) {
  const g = c.createLinearGradient(0, 0, 0, h)
  g.addColorStop(0, blend(p.base, p.dark, 0.62))
  g.addColorStop(0.2, blend(p.base, p.dark, 0.16))
  g.addColorStop(line - 0.2, p.base)
  g.addColorStop(line + 0.08, blend(p.base, belly, 0.55))
  g.addColorStop(min(1, line + 0.26), belly)
  c.fillStyle = g
  c.fillRect(0, 0, w, h)
  const rnd = dice(4)
  for (let i = 0; i < 420; i++) {
    c.fillStyle = i % 2 ? 'rgba(255,255,255,0.09)' : 'rgba(30,10,30,0.06)'
    c.beginPath()
    c.arc(rnd() * w, rnd() * h, 1 + rnd() * 5, 0, TAU)
    c.fill()
  }
}
function blush(c: Ctx, w: number, h: number, k: number, u: number, v: number, r = 0.055) {
  c.save()
  c.translate(u * w, v * h)
  c.scale(1, k * 0.8)
  const g = c.createRadialGradient(0, 0, 0, 0, 0, r * w)
  g.addColorStop(0, 'rgba(255,88,120,0.62)')
  g.addColorStop(1, 'rgba(255,88,120,0)')
  c.fillStyle = g
  c.fillRect(-w, -w, w * 2, w * 2)
  c.restore()
}
/** A band round the body; bow pushes its middle forward */
function band(c: Ctx, w: number, h: number, u: number, wide: number, bow: number, fill: string) {
  c.beginPath()
  for (let i = 0; i <= 24; i++) { const v = i / 24; c.lineTo((u - wide / 2 - bow * sin(v * PI) + 0.008 * sin(v * 17)) * w, v * h) }
  for (let i = 24; i >= 0; i--) { const v = i / 24; c.lineTo((u + wide / 2 - bow * 0.55 * sin(v * PI) + 0.008 * sin(v * 13 + 1)) * w, v * h) }
  c.closePath()
  c.fillStyle = fill
  c.fill()
}

// ── Eyes and mouths ──────────────────────────────────────────────────────────

const eyeMap = (iris: string) => once(`iris ${iris}`, () => drawn(256, 256, (c, w) => {
  const m = w / 2
  c.fillStyle = '#fbfdff'
  c.fillRect(0, 0, w, w)
  const ring = c.createRadialGradient(m, m, w * 0.1, m, m, w * 0.36)
  ring.addColorStop(0, blend(iris, '#ffffff', 0.45))
  ring.addColorStop(0.6, iris)
  ring.addColorStop(1, blend(iris, '#0b0a1c', 0.72))
  c.fillStyle = ring
  c.beginPath()
  c.arc(m, m, w * 0.355, 0, TAU)
  c.fill()
  // Fibres of the iris
  const rnd = dice(9)
  for (let i = 0; i < 150; i++) {
    const a = rnd() * TAU
    c.strokeStyle = i % 3 ? 'rgba(255,255,255,0.2)' : 'rgba(10,5,30,0.28)'
    c.lineWidth = 0.8 + rnd() * 1.6
    c.beginPath()
    c.moveTo(m + cos(a) * w * 0.2, m + sin(a) * w * 0.2)
    c.lineTo(m + cos(a + 0.06) * w * (0.29 + rnd() * 0.06), m + sin(a + 0.06) * w * (0.29 + rnd() * 0.06))
    c.stroke()
  }
  c.fillStyle = '#0c0a18'
  c.beginPath()
  c.arc(m, m, w * 0.235, 0, TAU)
  c.fill()
  // The spark that makes it look alive, whichever way the light falls
  c.fillStyle = '#fff'
  c.beginPath()
  c.ellipse(m - w * 0.085, m - w * 0.105, w * 0.07, w * 0.08, -0.5, 0, TAU)
  c.fill()
  c.fillStyle = 'rgba(255,255,255,0.75)'
  c.beginPath()
  c.arc(m + w * 0.1, m + w * 0.1, w * 0.028, 0, TAU)
  c.fill()
}))

const ball = () => once('eye', () => surface((u, v) => {
  const t = u * PI, a = v * TAU
  return [sin(t) * cos(a), sin(t) * sin(a), cos(t)]
}, 14, 22, { uv: (_u, _v, p) => (p[2] > -0.1 ? [0.5 + p[0] * 0.5, 0.5 + p[1] * 0.5] : [0.02, 0.02]) }))
/** Half a shell over the eye, dark along its edge like a lash */
const lid = (color: string) => once(`lid ${color}`, () => surface((u, v) => {
  const t = clamp(u) * PI * 0.5, a = v * TAU
  return [sin(t) * cos(a) * 1.09, cos(t) * 1.09, -sin(t) * sin(a) * 1.09]
}, 11, 22, { color: (u) => (u > 0.93 ? col('#3a2438') : col(color)) }))

const eyeMaterial = (iris: string) => once(`eye ${iris}`, () => wet(new T.MeshPhysicalMaterial({ map: eyeMap(iris), roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.03 })))
/** Anything rigid with its colours in the mesh */
const plain = () => once('plain', () => wet(new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.25 })))

interface Eye { root: T.Group; pose: (m: Mood) => void }
const local = new T.Vector3()

export function eye(at: V3, facing: V3, r: number, iris: string, skin: string, frown = 0): Eye {
  const root = new T.Group()
  root.position.set(...at)
  root.scale.setScalar(r)
  root.quaternion.setFromRotationMatrix(new T.Matrix4().lookAt(new T.Vector3(...facing), new T.Vector3(), new T.Vector3(0, 1, 0)))
  const globe = new T.Mesh(ball(), eyeMaterial(iris))
  const upper = new T.Mesh(lid(skin), plain()), lower = new T.Mesh(lid(skin), plain())
  const brow = new T.Group()
  brow.rotation.z = frown * Math.sign(at[2] || 1) * 0.62
  brow.add(upper)
  root.add(globe, brow, lower)
  let gx = 0, gy = 0
  return {
    root,
    pose: (m) => {
      let wx = 0, wy = 0
      if (m.look) {
        root.worldToLocal(local.copy(m.look)).normalize()
        wx = clamp(Math.atan2(local.x, max(0.2, local.z)), -0.5, 0.5)
        wy = clamp(-Math.asin(clamp(local.y, -1, 1)), -0.4, 0.4)
      }
      gx += (wx - gx) * 0.15
      gy += (wy - gy) * 0.15
      globe.rotation.set(gy, gx, 0)
      // The pole of each half shell: behind the eye when open, swung over it when closed
      upper.rotation.x = mix(-PI / 2 + 0.46 + abs(frown) * 0.62, 0.66, max(m.shut, m.happy * 0.12))
      lower.rotation.x = PI + mix(mix(PI / 2 - 0.12, 0.48, m.shut), 0.24, m.happy)
    },
  }
}

/** The mouth: a smile pressed into the face, and an opening that shows when it eats */
function mouth(b: Body, y: number, half: number, curl: number, lip: string, jaws?: Plan['jaws']): { root: T.Group; pose: (m: Mood) => void } {
  const root = new T.Group()
  const line = (t: number): V3 => {
    const z = (t * 2 - 1) * half, h = y + curl * (t * 2 - 1) ** 2
    return [b.front(h, z) + 0.05, h, z]
  }
  const smile = new T.Mesh(tube(line, (t) => 0.34 * sqrt(max(0, sin(clamp(t, 0.02, 0.98) * PI))) + 0.06, 26, 8, { color: col('#6b2438') }), plain())
  const open = new T.Group()
  if (jaws) { open.position.set(jaws[0], jaws[1], 0); open.rotation.z = jaws[2] } else open.position.set(b.front(y, 0) - 0.15, y - 0.2, 0)
  open.add(
    new T.Mesh(once('throat', () => blob(() => 1, [0.75, 1, 1], 10, { color: col('#6d1f33') })), plain()),
    new T.Mesh(once(`lip ${lip}`, () => tube((t) => [0.28, cos(t * TAU) * 1.02, sin(t * TAU) * 1.02], () => 0.3, 26, 8, { color: col(lip) })), plain()),
  )
  root.add(smile, open)
  return {
    root,
    pose: (m) => {
      open.visible = m.gape > 0.06
      smile.visible = !open.visible
      const k = 0.5 + 1.9 * m.gape
      open.scale.set(k, k, k * (jaws?.[3] ?? 1))
    },
  }
}

// ── Fish with fins ───────────────────────────────────────────────────────────

interface Plan {
  sections: number[][]
  square?: number
  lumps?: (x: number, a: number) => number
  scales?: [number, number, number, number]
  sheen: number
  gloss?: number
  metal?: number
  amp: number
  /** k: how flat a circle must be painted to look round on the body */
  draw: (c: Ctx, w: number, h: number, p: Palette, k: number) => void
  /** See-through fins */
  fins: (b: Body, p: Palette) => T.BufferGeometry[]
  /** Solid parts that bend with the body */
  solid?: (b: Body, p: Palette) => T.BufferGeometry[]
  /** The pair of fins it steers with: where they sit, and their shape from there */
  arms: { x: number; a: number; open: number; beat: number; shape: (p: Palette) => FinShape }
  /** frown: how low the brow hangs */
  eye: { x: number; a: number; r: number; iris: (p: Palette) => string; frown?: number }
  mouth: [y: number, half: number, curl: number]
  /** A mouth that opens under the snout instead: where, how far it tips down, how wide */
  jaws?: [x: number, y: number, tip: number, wide: number]
  extra?: (root: T.Group, b: Body, p: Palette, motion: Motion) => ((m: Mood) => void) | void
}

const fade = (a: string, b: string, from = 0, to = 1) => {
  const [x, y] = [col(a), col(b)]
  return (_s: number, r: number) => x.clone().lerp(y, smooth(from, to, r))
}
/** With a painted edge */
const edged = (a: string, b: string, edge: string, at = 0.86) => {
  const f = fade(a, b), e = col(edge)
  return (s: number, r: number) => f(s, r).lerp(e, smooth(at, at + 0.05, r))
}
/** A fin along the back or the belly between two places */
const along = (b: Body, side: 1 | -1, from: number, to: number, edge: number[][], o: Omit<FinShape, 'root' | 'edge'>): T.BufferGeometry =>
  fin({ ...o, edge, root: [0, 0.25, 0.5, 0.75, 1].map((k) => { const x = mix(from, to, k); return [x, side > 0 ? b.top(x) - 0.7 : b.bottom(x) + 0.7, 0] }) })

const PLANS: Record<Exclude<FishKind, 'jelly' | 'turtle' | 'ray'>, Plan> = {
  gold: {
    sections: [[15.6, 0, 0, 0], [15.1, 2.5, 2.4, 2.5], [13.4, 5.4, 5, 5.3], [9.8, 8.8, 8.4, 7.9], [4, 11.5, 11.4, 9.6], [-2, 10.8, 11.4, 8.9], [-7, 7.2, 7.8, 5.8], [-10.5, 4, 4.2, 3], [-12.8, 3.1, 3.2, 1.8]],
    // The bramble cap of an oranda
    lumps: (x, a) => 0.055 * smooth(6, 10, x) * smooth(1.5, 0.7, abs(a)) * (fbm(x * 0.9, a * 5, 2) * 2 - 0.4),
    scales: [19, 15, 0.42, 0.33], sheen: 0.32, amp: 0.55,
    draw: (c, w, h, p, k) => { ground(c, w, h, p); blush(c, w, h, k, 0.27, 0.62) },
    fins: (b, p) => {
      const color = edged(p.base, p.accent, blend(p.accent, '#ffffff', 0.55), 0.8)
      const half = (z: number, y: number) => fin({
        root: [[-11.4, 2.6 * y, 0], [-12.6, 0.4 * y, z * 0.06]], edge: [[-24, 16.5 * y, z * 0.5], [-32, 13 * y, z], [-33, 6 * y, z * 1.25], [-26, 1.2 * y, z], [-20, -0.6 * y, z * 0.4]],
        rays: 11, rows: 16, bow: [-1, 2.4 * y, z * 0.35], pleat: 0.6, flutter: 2.6, scallop: 0.07, color,
      })
      return [
        half(6, 1), half(-6, 1), half(6, -1), half(-6, -1),
        along(b, 1, 7, -8, [[3.5, 18], [-2, 21], [-9, 19.4], [-13, 14], [-14.5, 9.6]], { rays: 12, rows: 10, pleat: 0.34, flutter: 1.2, color, bow: [1.5, 0, 0] }),
        fin({ root: [[-5, -8.6, 1], [-9.4, -4.9, 0.6]], edge: [[-9, -17, 3], [-14, -15.6, 3.4], [-15.5, -10, 2.4]], rays: 6, pleat: 0.3, flutter: 1.4, color }),
        fin({ root: [[-5, -8.6, -1], [-9.4, -4.9, -0.6]], edge: [[-9, -17, -3], [-14, -15.6, -3.4], [-15.5, -10, -2.4]], rays: 6, pleat: 0.3, flutter: 1.4, color }),
        fin({ root: [[3.6, -10.6, 2.6], [0, -10.8, 2.6]], edge: [[1, -17.5, 6], [-4, -17.5, 7], [-5.4, -13, 5]], rays: 6, pleat: 0.25, flutter: 1, color }),
        fin({ root: [[3.6, -10.6, -2.6], [0, -10.8, -2.6]], edge: [[1, -17.5, -6], [-4, -17.5, -7], [-5.4, -13, -5]], rays: 6, pleat: 0.25, flutter: 1, color }),
      ]
    },
    arms: { x: 5.4, a: 1.95, open: 0.7, beat: 0.42, shape: (p) => ({ root: [[0.6, 1.4, 0], [0, -1.6, 0]], edge: [[-5, 3, 0], [-9, -0.6, 0], [-8, -4.4, 0], [-3.4, -5, 0]], rays: 8, pleat: 0.25, flutter: 0.7, color: fade(p.base, p.accent) }) },
    eye: { x: 9.6, a: 1.18, r: 3.9, iris: () => '#c9772a' },
    mouth: [-1.7, 2.7, 1],
  },

  clown: {
    sections: [[15.6, 0, 0, 0], [15.1, 2.3, 2.3, 2.4], [13.2, 5.1, 5, 4.9], [9, 8.3, 8.2, 6.8], [3, 10.1, 9.8, 7.4], [-4, 9.1, 8.8, 6.3], [-9.5, 5.3, 5.2, 3.8], [-12.6, 3.8, 3.8, 2.4], [-14, 3.5, 3.5, 1.3]],
    scales: [30, 20, 0.2, 0.3], sheen: 0.14, amp: 0.85,
    draw: (c, w, h, p, k) => {
      ground(c, w, h, p, blend(p.base, p.light, 0.75), 0.7)
      for (const [u, wide, bow] of [[0.345, 0.1, 0.018], [0.61, 0.13, 0.075], [0.915, 0.07, 0.01]]) {
        band(c, w, h, u, wide + 0.036, bow, '#17131f')
        band(c, w, h, u, wide, bow, '#fffdf8')
      }
      blush(c, w, h, k, 0.22, 0.64, 0.05)
    },
    fins: (b, p) => {
      const color = edged(p.base, blend(p.base, p.light, 0.25), '#17131f', 0.74)
      return [
        fin({ root: [[-13, 3.4, 0], [-13, -3.4, 0]], edge: [[-19, 9, 0], [-24, 7.6, 0], [-25.6, 0, 0], [-24, -7.6, 0], [-19, -9, 0]], rays: 10, pleat: 0.3, flutter: 0.7, scallop: 0.03, color }),
        along(b, 1, 9.5, -1.2, [[9, 12.6], [5, 15.8], [1, 15], [-1.6, 11.8]], { rays: 9, pleat: 0.32, scallop: 0.12, flutter: 0.35, color }),
        along(b, 1, -1, -10, [[-1.8, 13.4], [-6, 15.4], [-11, 12.6], [-12.4, 7.6]], { rays: 8, pleat: 0.28, flutter: 0.6, color }),
        along(b, -1, -1.5, -10, [[-3.4, -13.6], [-7.4, -14.6], [-11.6, -11.4], [-12.4, -7]], { rays: 8, pleat: 0.28, flutter: 0.6, color }),
        fin({ root: [[4.4, -9.2, 2], [1, -9.4, 2]], edge: [[2.6, -15, 4], [-2.4, -15.6, 4.6], [-4, -11.6, 3.4]], rays: 5, pleat: 0.2, flutter: 0.5, color }),
        fin({ root: [[4.4, -9.2, -2], [1, -9.4, -2]], edge: [[2.6, -15, -4], [-2.4, -15.6, -4.6], [-4, -11.6, -3.4]], rays: 5, pleat: 0.2, flutter: 0.5, color }),
      ]
    },
    arms: { x: 3.4, a: 1.86, open: 0.75, beat: 0.62, shape: (p) => ({ root: [[0.4, 1.8, 0], [0, -1.8, 0]], edge: [[-4.6, 4.8, 0], [-9.6, 2.4, 0], [-9.6, -2.8, 0], [-4.4, -5, 0]], rays: 9, pleat: 0.25, flutter: 0.5, scallop: 0.03, color: edged(p.base, blend(p.base, p.light, 0.25), '#17131f', 0.76) }) },
    eye: { x: 10.6, a: 1.2, r: 3.3, iris: () => '#d8842a' },
    mouth: [-1.4, 2.6, 1],
  },

  betta: {
    sections: [[14, 0, 0.3, 0], [13.4, 1.9, 1.8, 1.8], [11.5, 4.2, 4.2, 3.7], [7, 6.8, 6.8, 5.2], [1, 7.5, 7.6, 5.2], [-5, 6.2, 6.2, 4.2], [-10, 3.8, 3.8, 2.6], [-12.8, 3.2, 3.2, 1.5]],
    scales: [25, 13, 0.36, 0.26], sheen: 0.75, gloss: 0.26, metal: 0.25, amp: 0.55,
    draw: (c, w, h, p, k) => { ground(c, w, h, { ...p, light: blend(p.light, p.base, 0.25) }, blend(p.light, p.base, 0.35), 0.74); blush(c, w, h, k, 0.25, 0.62, 0.045) },
    fins: (b, p) => {
      const [x, y, z] = [col(blend(p.base, p.dark, 0.25)), col(p.accent), col(blend(p.accent, '#ffffff', 0.5))]
      const silk = (_s: number, r: number) => x.clone().lerp(y, smooth(0.1, 0.7, r)).lerp(z, smooth(0.86, 1, r))
      return [
        fin({ root: [[-11.8, 3, 0], [-12.4, 0, 0], [-11.8, -3, 0]], edge: [[-19, 22, 1], [-32, 19, -1.5], [-40, 8, 1.5], [-41, -5, -1.5], [-34, -18, 1.5], [-20, -23, -1]], rays: 21, rows: 22, pleat: 0.95, flutter: 4.4, scallop: 0.1, color: silk, bow: [0, 0, 1] }),
        along(b, 1, 3, -9.5, [[0, 17], [-7, 25], [-17, 25.6], [-22, 17], [-21, 9]], { rays: 14, rows: 16, pleat: 0.7, flutter: 3, scallop: 0.1, color: silk, bow: [2, 0, 0] }),
        along(b, -1, 5, -10, [[2, -15], [-5, -25], [-16, -28], [-23, -20], [-21.6, -10]], { rays: 16, rows: 16, pleat: 0.7, flutter: 3.2, scallop: 0.1, color: silk, bow: [2, 0, 0] }),
        fin({ root: [[7, -6.2, 1.4], [5.4, -6.6, 1.4]], edge: [[4, -19, 4.4], [1, -20, 5], [2.4, -13, 3.4]], rays: 4, rows: 10, pleat: 0.3, flutter: 1.8, color: silk }),
        fin({ root: [[7, -6.2, -1.4], [5.4, -6.6, -1.4]], edge: [[4, -19, -4.4], [1, -20, -5], [2.4, -13, -3.4]], rays: 4, rows: 10, pleat: 0.3, flutter: 1.8, color: silk }),
      ]
    },
    arms: { x: 5, a: 1.86, open: 0.8, beat: 0.6, shape: (p) => ({ root: [[0.3, 1.1, 0], [0, -1.1, 0]], edge: [[-4, 3.4, 0], [-8, 1.2, 0], [-7.6, -2.4, 0], [-3.4, -3.4, 0]], rays: 7, pleat: 0.2, flutter: 0.8, color: fade(p.base, blend(p.accent, '#ffffff', 0.4)) }) },
    eye: { x: 9.6, a: 1.16, r: 2.95, iris: () => '#3fb8c4' },
    mouth: [0.2, 1.9, 0.8],
  },

  tang: {
    sections: [[15, 0, 0.3, 0], [14.4, 2.1, 2.1, 2], [12, 5.8, 5.8, 4.2], [7, 10, 9.8, 6], [0, 11.8, 11.4, 6.4], [-6, 9.4, 9.2, 5], [-11, 4.2, 4.2, 2.6], [-13.8, 2.5, 2.5, 1.5]],
    scales: [46, 34, 0.1, 0.24], sheen: 0.3, gloss: 0.3, amp: 0.7,
    draw: (c, w, h, p, k) => {
      ground(c, w, h, p, blend(p.base, p.light, 0.5), 0.78)
      c.strokeStyle = '#141433'
      c.lineCap = c.lineJoin = 'round'
      c.lineWidth = h * 0.13
      c.beginPath()
      c.moveTo(w * 0.2, h * 0.3)
      c.bezierCurveTo(w * 0.36, h * 0.12, w * 0.68, h * 0.12, w * 0.97, h * 0.46)
      c.stroke()
      c.lineWidth = h * 0.1
      c.beginPath()
      c.moveTo(w * 0.86, h * 0.42)
      c.bezierCurveTo(w * 0.7, h * 0.68, w * 0.5, h * 0.64, w * 0.43, h * 0.5)
      c.bezierCurveTo(w * 0.4, h * 0.42, w * 0.42, h * 0.3, w * 0.48, h * 0.22)
      c.stroke()
      // Yellow wedge into the tail
      c.fillStyle = p.accent
      c.beginPath()
      c.moveTo(w, h * 0.2); c.lineTo(w * 0.82, h * 0.5); c.lineTo(w, h * 0.8)
      c.fill()
      blush(c, w, h, k, 0.25, 0.63, 0.045)
    },
    fins: (b, p) => [
      fin({ root: [[-12.6, 2.4, 0], [-13, 0, 0], [-12.6, -2.4, 0]], edge: [[-25, 12, 0], [-22.4, 5, 0], [-21.6, 0, 0], [-22.4, -5, 0], [-25, -12, 0]], rays: 12, pleat: 0.26, flutter: 0.8, scallop: 0.03, color: edged(p.accent, p.accent, '#141433', 0.93) }),
      along(b, 1, 10, -11, [[8, 13], [2, 16.6], [-6, 15], [-12.4, 9.4], [-13.6, 5.4]], { rays: 18, pleat: 0.24, flutter: 0.5, scallop: 0.04, color: edged(p.dark, p.base, '#141433', 0.84) }),
      along(b, -1, 4, -11, [[2, -14.4], [-5, -15.4], [-11.6, -10.6], [-13.4, -5.6]], { rays: 15, pleat: 0.24, flutter: 0.5, scallop: 0.04, color: edged(p.dark, p.base, '#141433', 0.84) }),
    ],
    arms: { x: 4.6, a: 1.76, open: 0.7, beat: 0.6, shape: (p) => ({ root: [[0.3, 1.5, 0], [0, -1.5, 0]], edge: [[-6, 5, 0], [-9.4, 2, 0], [-8, -2.6, 0], [-3.4, -4, 0]], rays: 9, pleat: 0.22, flutter: 0.6, color: fade(p.accent, blend(p.accent, '#ffffff', 0.35)) }) },
    eye: { x: 9.6, a: 1.12, r: 3.5, iris: () => '#7a4bd0' },
    mouth: [-1.3, 2, 0.9],
  },

  puffer: {
    sections: [[12.6, 0, 0, 0], [12.1, 2.8, 2.8, 3], [9.8, 6.8, 7, 7.2], [5, 10.4, 10.6, 10.6], [0, 11.6, 12, 11.8], [-5, 9.4, 9.8, 9.2], [-9, 5, 5.2, 4.4], [-12.4, 2.6, 2.6, 1.8]],
    scales: undefined, sheen: 0.1, gloss: 0.34, amp: 0.34,
    draw: (c, w, h, p, k) => {
      ground(c, w, h, p, '#fffdf2', 0.56)
      const rnd = dice(21)
      for (let i = 0; i < 46; i++) {
        const u = 0.18 + rnd() * 0.76, v = rnd() * 0.5, r = (0.012 + rnd() * 0.02) * w * (1.15 - v)
        c.fillStyle = p.accent
        c.globalAlpha = 0.75
        c.beginPath()
        c.ellipse(u * w, v * h, r, r * k * (0.85 + rnd() * 0.3), 0, 0, TAU)
        c.fill()
      }
      c.globalAlpha = 1
      blush(c, w, h, k, 0.25, 0.6, 0.05)
    },
    fins: (b, p) => {
      const color = fade(p.accent, blend(p.base, '#ffffff', 0.35))
      return [
        fin({ root: [[-11.4, 2.2, 0], [-11.8, -2.2, 0]], edge: [[-17, 6, 0], [-20.6, 4, 0], [-21.4, 0, 0], [-20.6, -4, 0], [-17, -6, 0]], rays: 8, pleat: 0.26, flutter: 0.7, scallop: 0.03, color }),
        along(b, 1, -4.5, -8.5, [[-6.4, 14.6], [-10, 15], [-12, 10.4]], { rays: 6, pleat: 0.22, flutter: 1, color }),
        along(b, -1, -5, -8.5, [[-7, -14], [-10.4, -13.6], [-12, -9.6]], { rays: 6, pleat: 0.22, flutter: 1, color }),
      ]
    },
    arms: { x: 1.6, a: 1.7, open: 0.85, beat: 0.75, shape: (p) => ({ root: [[0.4, 2.2, 0], [0, -2.2, 0]], edge: [[-3.4, 5.4, 0], [-7.4, 3.4, 0], [-7.6, -2.6, 0], [-3.4, -5, 0]], rays: 8, pleat: 0.24, flutter: 0.6, color: fade(p.base, blend(p.base, '#ffffff', 0.45)) }) },
    eye: { x: 7.4, a: 1.06, r: 4.1, iris: () => '#3e9fb0' },
    mouth: [-1.6, 2.5, 0.9],
    extra: (root, b, p, motion) => {
      // A coat of soft spines that stands up when it puffs
      const n = 170, golden = PI * (3 - sqrt(5))
      const thorn = once('thorn', () => surface((u, v) => { const r = 0.42 * (1 - clamp(u)) ** 0.8, a = v * TAU; return [cos(a) * r, u * 3.4, sin(a) * r] }, 5, 7))
      const mesh = new T.InstancedMesh(thorn, wet(new T.MeshPhysicalMaterial({ roughness: 0.4, clearcoat: 0.4 })), n)
      const spots: { at: V3; out: T.Quaternion }[] = []
      const tint = [col(blend(p.accent, p.dark, 0.3)), col('#fff6df')]
      for (let i = 0; i < n; i++) {
        const y = 1 - (2 * (i + 0.5)) / n, a = i * golden, k = sqrt(1 - y * y)
        const x = cos(a) * k * 11 - 0.5
        if (x > 8 || x < -9) { spots.push({ at: [0, 0, 0], out: new T.Quaternion() }); mesh.setColorAt(i, tint[0]); continue }
        const angle = Math.atan2(sin(a) * k, y)
        spots.push({ at: b.on(x, angle), out: new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(...b.out(x, angle))) })
        mesh.setColorAt(i, tint[abs(angle) > 1.75 ? 1 : 0])
      }
      mesh.castShadow = false
      root.add(mesh)
      const m4 = new T.Matrix4(), v = new T.Vector3(), s = new T.Vector3()
      let last = -1
      return (m) => {
        if (abs(m.puff - last) < 0.004) return
        last = m.puff
        spots.forEach(({ at, out }, i) => {
          const [along, across] = motion.swell(at[0]), size = at[1] || at[2] ? 0.34 + 0.95 * m.puff : 0
          mesh.setMatrixAt(i, m4.compose(v.set(at[0] * along, at[1] * across, at[2] * across), out, s.set(size, size, size)))
        })
        mesh.instanceMatrix.needsUpdate = true
      }
    },
  },

  angel: {
    sections: [[13.6, 0, 0.4, 0], [13, 1.8, 1.8, 1.7], [10.6, 5.2, 4.8, 3.4], [5, 10.8, 10.4, 5], [-1, 13.4, 13.2, 5.2], [-6, 9.8, 9.8, 4], [-10, 4, 4, 2.2], [-12.4, 2.8, 2.8, 1.2]],
    scales: [30, 26, 0.2, 0.3], sheen: 0.55, gloss: 0.26, metal: 0.18, amp: 0.45,
    draw: (c, w, h, p, k) => {
      ground(c, w, h, p, blend(p.light, '#ffffff', 0.4), 0.7)
      c.globalAlpha = 0.86
      for (const [u, wide] of [[0.15, 0.045], [0.42, 0.075], [0.66, 0.1], [0.93, 0.06]]) band(c, w, h, u, wide, 0.02, p.accent)
      c.globalAlpha = 1
      blush(c, w, h, k, 0.27, 0.62, 0.045)
    },
    fins: (b, p) => {
      const color = (s: number, r: number) => col(p.base).lerp(col(p.accent), smooth(0.15, 0.9, r) * 0.75).lerp(col('#ffffff'), 0.4 * smooth(0.6, 1, s) * r)
      return [
        fin({ root: [[-11.6, 2.8, 0], [-12, -2.8, 0]], edge: [[-24, 9.6, 0], [-22, 5, 0], [-22.4, 0, 0], [-22, -5, 0], [-24, -9.6, 0]], rays: 11, pleat: 0.24, flutter: 1, color: fade(p.base, '#ffffff') }),
        along(b, 1, 4, -10, [[-3, 24], [-13, 34], [-14.6, 25], [-13.4, 15], [-14.6, 6.6]], { rays: 15, rows: 18, pleat: 0.34, flutter: 2.2, color, bow: [2.5, 1, 0] }),
        along(b, -1, 3, -10, [[-3, -24], [-13, -35], [-14.6, -25], [-13.4, -15], [-14.6, -6.6]], { rays: 15, rows: 18, pleat: 0.34, flutter: 2.2, color, bow: [2.5, -1, 0] }),
        fin({ root: [[6.4, -9, 1], [5.2, -10, 1]], edge: [[0, -29, 3], [-1.4, -30, 3.4]], rays: 2, rows: 14, flutter: 2.4, color, bow: [3, 0, 1] }),
        fin({ root: [[6.4, -9, -1], [5.2, -10, -1]], edge: [[1, -27, -3], [-0.4, -28, -3.4]], rays: 2, rows: 14, flutter: 2.4, color, bow: [3, 0, -1] }),
      ]
    },
    arms: { x: 3.6, a: 1.7, open: 0.8, beat: 0.6, shape: (p) => ({ root: [[0.3, 1.4, 0], [0, -1.4, 0]], edge: [[-5, 3.6, 0], [-8.6, 1, 0], [-7, -2.6, 0], [-3, -3.4, 0]], rays: 7, pleat: 0.2, flutter: 0.6, color: fade(p.base, '#ffffff') }) },
    eye: { x: 8.6, a: 1.2, r: 3.1, iris: () => '#d2452f' },
    mouth: [-0.8, 1.7, 0.8],
  },

  shark: {
    sections: [[22.4, 0.4, 0, 0], [21.8, 2.2, 1.5, 2.8], [18.6, 5.2, 3.9, 5.9], [11.5, 8, 6.4, 7.7], [2, 8.5, 7, 7.7], [-7, 6, 5.2, 5.2], [-14, 3.2, 3, 2.8], [-20, 1.8, 1.8, 1.2]],
    square: 2.25, sheen: 0.05, gloss: 0.4, amp: 1,
    draw: (c, w, h, p, k) => {
      ground(c, w, h, p, p.light, 0.7)
      // The white belly begins with a clear line that dips behind the gills
      c.fillStyle = p.light
      c.beginPath()
      c.moveTo(0, h * 0.5)
      c.bezierCurveTo(w * 0.16, h * 0.56, w * 0.3, h * 0.72, w * 0.46, h * 0.62)
      c.bezierCurveTo(w * 0.62, h * 0.55, w * 0.8, h * 0.64, w, h * 0.6)
      c.lineTo(w, h); c.lineTo(0, h)
      c.fill()
      c.strokeStyle = blend(p.dark, '#101522', 0.3)
      c.lineCap = 'round'
      c.lineWidth = 3.4
      for (let i = 0; i < 5; i++) {
        c.beginPath()
        c.moveTo(w * (0.335 + i * 0.021), h * (0.36 + i * 0.012))
        c.quadraticCurveTo(w * (0.352 + i * 0.021), h * 0.46, w * (0.336 + i * 0.021), h * (0.58 - i * 0.01))
        c.stroke()
      }
      blush(c, w, h, k, 0.21, 0.56, 0.035)
    },
    fins: () => [],
    solid: (b, p) => {
      const color = (_s: number, r: number) => col(p.accent).lerp(col(p.dark), smooth(0.55, 1, r) * 0.75)
      // Around the snout from one cheek to the other: s from -1 to 1
      const jaw = (s: number): V3 => { const k = abs(s); return b.on(mix(20.4, 13.4, k ** 1.5), Math.sign(s || 1) * mix(PI, 1.72, k ** 0.62)) }
      const lips = Array.from({ length: 17 }, (_, i) => { const s = i / 8 - 1, at = jaw(s); return add3(at, b.out(at[0], Math.atan2(at[2], at[1])), 0.12) })
      const line = path(lips)
      const teeth = Array.from({ length: 26 }, (_, i) => {
        const k = (i + 0.5) / 26, at = line(k), next = line(min(1, k + 0.01)), size = (0.75 + 0.5 * sin(k * PI)) * (i % 2 ? 1 : 0.8)
        const turn = Math.atan2(-(next[2] - at[2]), next[0] - at[0])
        return moved(surface((u, v) => { const r = 0.62 * (1 - clamp(u)) ** 0.9, a = v * TAU; return [cos(a) * r, -u * 1.75, sin(a) * r * 0.42] }, 4, 8, { color: col('#ffffff'), flip: true }), place(at[0], at[1] + 0.12, at[2], 0, turn, 0, size))
      })
      const grin = tube(line, (t) => 0.42 * sqrt(max(0, sin(clamp(t, 0.02, 0.98) * PI))) + 0.06, 44, 8, { color: col('#5a2036') })
      return [
        along(b, 1, 6, -3.4, [[1.4, 15], [-2.6, 19], [-5, 18], [-5.4, 8]], { thick: 1.15, rows: 12, scallop: 0, color, bow: [1.4, 0, 0] }),
        along(b, 1, -12, -15.4, [[-15, 6], [-17, 6.4], [-17.4, 3]], { thick: 0.5, scallop: 0, color }),
        along(b, -1, -11, -14.6, [[-14, -5.6], [-16.4, -6], [-16.8, -2.6]], { thick: 0.5, scallop: 0, color }),
        fin({ root: [[-17.6, 1.6, 0], [-20, 0, 0]], edge: [[-26, 12.6, 0], [-30.6, 15.4, 0], [-28, 8, 0], [-24.6, 0.6, 0]], thick: 0.9, rows: 12, scallop: 0, color, bow: [-0.6, 0, 0] }),
        fin({ root: [[-17.6, -1.4, 0], [-20, 0.6, 0]], edge: [[-23, -7.6, 0], [-26, -9, 0], [-25.4, -4, 0], [-24, 0.6, 0]], thick: 0.8, rows: 10, scallop: 0, color }),
        grin, ...teeth,
      ]
    },
    arms: { x: 7, a: 2.02, open: 0.95, beat: 0.12, shape: (p) => ({ root: [[3, 0, 0], [-2.6, 0, 0]], edge: [[-7, -4.6, 0], [-11.6, -7, 0], [-10.4, -3.6, 0], [-5.4, -0.6, 0]], thick: 0.85, rows: 10, scallop: 0, color: (_s, r) => col(p.accent).lerp(col(p.dark), smooth(0.6, 1, r) * 0.7), bow: [1.5, 0, 0] }) },
    eye: { x: 14.6, a: 1.14, r: 2.75, iris: () => '#2f5f8f', frown: 0.75 },
    mouth: [-2.2, 0.01, 0], jaws: [18.6, -3, -0.95, 2.3],
  },

  lion: {
    sections: [[15, 0, 0, 0], [14.4, 2.5, 2.5, 2.6], [12, 5.6, 5.6, 5.3], [6.4, 8.6, 8.2, 6.9], [0, 8.8, 8.2, 6.4], [-6, 6.2, 6, 4.4], [-11, 3.6, 3.6, 2.4], [-13.8, 3, 3, 1.4]],
    scales: [34, 20, 0.16, 0.3], sheen: 0.12, amp: 0.42,
    draw: (c, w, h, p, k) => {
      ground(c, w, h, { ...p, base: p.light, dark: blend(p.light, p.base, 0.35) }, p.light)
      const rnd = dice(12)
      for (let i = 0; i < 15; i++) {
        const u = 0.03 + i * 0.066, wide = i % 2 ? 0.014 : 0.036
        band(c, w, h, u + rnd() * 0.012, wide + 0.012, 0.03, blend(p.dark, p.base, 0.3))
        band(c, w, h, u + rnd() * 0.004, wide, 0.03, p.base)
      }
      blush(c, w, h, k, 0.24, 0.62, 0.04)
    },
    fins: (b, p) => {
      const banded = (n: number, from = 0) => (_s: number, r: number) => col(p.light).lerp(col(p.base), smooth(0.35, 0.6, 0.5 + 0.5 * sin(r * n * TAU + from)))
      const spots = (s: number, r: number) => col(p.light).lerp(col(p.base), smooth(0.62, 0.7, fbm(s * 9, r * 6, 3) * 1.15))
      const sail = (z: number, s: number) => fin({
        root: [[5, -1, 6.2 * s], [3.4, -4.6, 5.8 * s], [3.4, -6, 4.6 * s]],
        edge: [[9, 17, z * 0.72], [-3, 21, z * 1.1], [-14, 15, z * 1.28], [-19, 3, z * 1.3], [-16, -10, z * 1.12], [-7, -18, z * 0.72]],
        rays: 13, rows: 18, pleat: 0.5, flutter: 1.7, scallop: 0.42, color: banded(4.5), bow: [-1, 0, 4 * s],
      })
      return [
        sail(15, 1), sail(-15, -1),
        fin({ root: [[-13, 2.8, 0], [-13, -2.8, 0]], edge: [[-21, 9, 0], [-26, 6, 0], [-27.6, 0, 0], [-26, -6, 0], [-21, -9, 0]], rays: 10, rows: 10, pleat: 0.26, flutter: 1, color: spots }),
        along(b, 1, -5, -11, [[-7, 14], [-13, 14.4], [-15.4, 7]], { rays: 8, pleat: 0.26, flutter: 1, color: spots }),
        along(b, -1, -4, -11, [[-6.4, -14.6], [-12.6, -14], [-15, -7]], { rays: 8, pleat: 0.26, flutter: 1, color: spots }),
        along(b, 1, 9, -5, [[9, 13], [3, 15], [-3, 14.4], [-7, 11]], { rays: 12, pleat: 0.3, flutter: 0.3, scallop: 0.5, color: banded(1.5) }),
      ]
    },
    solid: (b, p) => {
      // Thirteen banded spines along the back, and the horns over its eyes
      const spine = (from: V3, to: V3, r: number, bands: number) => tube((t) => add3([mix(from[0], to[0], t), mix(from[1], to[1], t), mix(from[2], to[2], t)], [-1.4, 0, 0], sin(t * PI)), (t) => r * (1 - t) ** 0.7 + 0.02, 16, 7, {
        color: (u) => col(p.light).lerp(col(p.base), smooth(0.35, 0.6, 0.5 + 0.5 * sin(u * bands * TAU))), flex: (u) => [0, 0, 0.7 * u * u, from[0] * 0.3],
      })
      return [
        ...Array.from({ length: 13 }, (_, i) => { const k = i / 12, x = mix(9.4, -5, k); return spine([x, b.top(x) - 0.6, 0], [x - 1 - k * 7, b.top(x) + 9.5 + 6.5 * sin(0.4 + k * 2.4), (i % 2 ? 1 : -1) * 0.8], 0.5, 3.5) }),
        spine([10, 6, 3.4], [11.4, 11.4, 5.4], 0.5, 2), spine([10, 6, -3.4], [11.4, 11.4, -5.4], 0.5, 2),
        spine([13.6, -3.2, 1.8], [13.4, -8.4, 3], 0.4, 1.5), spine([13.6, -3.2, -1.8], [13.4, -8.4, -3], 0.4, 1.5),
      ]
    },
    arms: { x: 3, a: 2.2, open: 0.5, beat: 0.2, shape: (p) => ({ root: [[0.4, 0.8, 0], [0, -0.8, 0]], edge: [[-3, -8, 0], [-6, -8, 0], [-6, -4, 0]], rays: 5, pleat: 0.2, flutter: 0.6, color: fade(p.base, p.light) }) },
    eye: { x: 9.8, a: 1.1, r: 3.2, iris: (p) => p.accent, frown: 0.45 },
    mouth: [-1.6, 2.7, 0.9],
  },

  dragon: {
    sections: [[21.4, 3, -3, 0], [20.8, 4.2, -0.8, 1.7], [17.8, 5, 2.6, 3.5], [11.5, 5.8, 6, 4.9], [2, 6.2, 7.6, 5.3], [-8, 5.6, 6.6, 4.3], [-16, 3.7, 4.1, 2.5], [-20.6, 2.6, 2.8, 1.3]],
    square: 2.5, scales: [15, 8, 0.95, 0.24], sheen: 0.85, gloss: 0.2, metal: 0.5, amp: 0.95,
    draw: (c, w, h, p, k) => {
      ground(c, w, h, p, p.light, 0.72)
      // Plates of gold on the cheeks
      const g = c.createRadialGradient(w * 0.2, h * 0.5, 4, w * 0.2, h * 0.5, w * 0.09)
      g.addColorStop(0, blend(p.light, '#ffffff', 0.4))
      g.addColorStop(0.8, p.light)
      g.addColorStop(1, 'rgba(255,240,190,0)')
      c.fillStyle = g
      c.fillRect(0, 0, w * 0.4, h)
      c.strokeStyle = blend(p.dark, '#000000', 0.1)
      c.lineWidth = 3
      c.beginPath()
      c.arc(w * 0.165, h * 0.5, w * 0.085, -1.15, 1.15)
      c.stroke()
      blush(c, w, h, k, 0.17, 0.6, 0.03)
    },
    fins: (b, p) => {
      const color = (_s: number, r: number) => col(p.dark).lerp(col(p.base), smooth(0, 0.35, r)).lerp(col(p.accent), smooth(0.4, 0.95, r))
      return [
        fin({ root: [[-19, 2.5, 0], [-20, 0, 0], [-19, -2.6, 0]], edge: [[-26, 8, 0], [-31, 6, 0], [-32.6, 0, 0], [-31, -6.4, 0], [-26, -8.6, 0]], rays: 12, rows: 10, pleat: 0.3, flutter: 0.9, scallop: 0.02, color }),
        along(b, 1, -7, -18, [[-9.4, 11.6], [-15, 14], [-21, 12], [-23.4, 6]], { rays: 14, rows: 10, pleat: 0.3, flutter: 0.9, color, bow: [1, 0, 0] }),
        along(b, -1, -3, -18, [[-5.4, -13], [-13, -15.4], [-21, -12.6], [-23.4, -6]], { rays: 18, rows: 10, pleat: 0.3, flutter: 0.9, color, bow: [1, 0, 0] }),
      ]
    },
    solid: (_b, p) => [1, -1].map((s) => tube((t) => [20.6 + 8.5 * sin(t * 1.9), 0.6 + 5 * t - 11 * t * t, s * (0.9 + 5.4 * t)], (t) => 0.42 * (1 - t) ** 0.7 + 0.05, 24, 7, { color: (u) => col(p.base).lerp(col(p.light), u), flex: (u) => [0, 1.5 * u * u, 1.2 * u * u * s, u * 2] })),
    arms: { x: 9, a: 2.1, open: 0.5, beat: 0.35, shape: (p) => ({ root: [[1, 0.8, 0], [-0.6, -0.8, 0]], edge: [[-6, -2, 0], [-14, -6.4, 0], [-11, -7.4, 0], [-3.4, -4.6, 0]], rays: 8, rows: 10, pleat: 0.24, flutter: 0.8, color: fade(p.base, p.accent) }) },
    eye: { x: 16, a: 1.02, r: 2.6, iris: (p) => p.accent, frown: 0.5 },
    mouth: [1.4, 1.7, 0.8],
  },
}

/** Skin a fish wears over its body: colour from the painting, scales from the material */
function finned(kind: keyof typeof PLANS, color: number, p: Palette): Creature {
  const plan = PLANS[kind]
  const b = once(`body ${kind}`, () => body(plan.sections, { square: plan.square, lumps: plan.lumps }))
  const motion = new Motion(b.nose, b.nose - b.tail)
  motion.uAmp.value = plan.amp
  const round = (b.nose - b.tail) / (TAU * max(...plan.sections.map((s) => (s[1] + s[2] + 2 * s[3]) / 4)))
  const map = paint(`${kind}${color}`, (c, w, h) => plan.draw(c, w, h, p, round))
  const root = new T.Group()
  const own: T.Material[] = []
  const material = <M extends T.Material>(m: M) => { own.push(m); return m }

  const skin = material(wet(new T.MeshPhysicalMaterial({
    map, roughness: plan.gloss ?? 0.38, metalness: plan.metal ?? 0, clearcoat: 0.7, clearcoatRoughness: 0.18,
  }), { motion, swim: true, puff: kind === 'puffer', scales: plan.scales, sheen: plan.sheen, through: 0.05 }))
  const trunk = new T.Mesh(b.geo, skin)
  trunk.castShadow = true
  root.add(trunk)

  const solid = plan.solid && once(`solid ${kind}${color}`, () => merge(plan.solid!(b, p)))
  if (solid) {
    const mesh = new T.Mesh(solid, material(wet(new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.2, side: T.DoubleSide }), { motion, swim: true })))
    mesh.castShadow = true
    root.add(mesh)
  }

  const film = (m: Motion, swim: boolean) => material(wet(new T.MeshPhysicalMaterial({
    map: finTexture(), vertexColors: true, transparent: true, side: T.DoubleSide, depthWrite: false, roughness: 0.32, clearcoat: 0.35, clearcoatRoughness: 0.3,
  }), { motion: m, swim, through: 0.34, sheen: plan.sheen * 0.45 }))
  const sheets = once(`fins ${kind}${color}`, () => { const all = plan.fins(b, p); return all.length ? merge(all) : null })
  if (sheets) {
    const mesh = new T.Mesh(sheets, film(motion, true))
    mesh.castShadow = true
    root.add(mesh)
  }

  // What must not bend rides on the head, which only rocks
  const head = new T.Group()
  root.add(head)
  const armGeo = once(`arm ${kind}${color}`, () => fin(plan.arms.shape(p)))
  const armSkin = plan.arms.shape(p).thick
    ? material(wet(new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.4, clearcoat: 0.6, side: T.DoubleSide }), { motion }))
    : film(motion, false)
  const arms = [1, -1].map((side) => {
    const pivot = new T.Group()
    const at = b.on(plan.arms.x, plan.arms.a * side), out = b.out(plan.arms.x, plan.arms.a * side)
    pivot.position.set(...add3(at, out, -0.4))
    pivot.scale.z = side
    const mesh = new T.Mesh(armGeo, armSkin)
    mesh.castShadow = Boolean(plan.arms.shape(p).thick)
    pivot.add(mesh)
    head.add(pivot)
    return { pivot, side }
  })
  const lids = blend(p.base, p.dark, 0.12)
  const eyes = [1, -1].map((side) => {
    const at = b.on(plan.eye.x, plan.eye.a * side), out = b.out(plan.eye.x, plan.eye.a * side)
    const e = eye(add3(at, out, -plan.eye.r * 0.42), add3(out, [0.42, 0.04, 0]), plan.eye.r, plan.eye.iris(p), lids, plan.eye.frown)
    head.add(e.root)
    return e
  })
  const eyeAt = eyes.map((e) => e.root.position.toArray() as V3), armAt = arms.map((a) => a.pivot.position.toArray() as V3)
  const lips = mouth(b, ...plan.mouth, blend(p.base, p.light, plan.jaws ? 0.9 : 0.3), plan.jaws)
  head.add(lips.root)
  const extra = plan.extra?.(head, b, p, motion)

  return {
    root, lean: 0,
    pose: (m) => {
      motion.uPhase.value = m.phase
      motion.uWave.value = m.time * 2.1 + m.phase * 0.35
      motion.uBend.value = m.bend
      motion.uPuff.value = m.puff
      const k = (b.nose - plan.eye.x) / motion.uLen.value
      head.position.z = motion.uLen.value * plan.amp * (0.025 + 0.17 * k * k) * sin(m.phase - 2.7 * k)
      arms.forEach(({ pivot, side }) => { pivot.rotation.y = side * (plan.arms.open + plan.arms.beat * sin(m.phase * 0.85 + (side > 0 ? 0 : 0.5))) })
      // The face rides out on a puffed body
      const swell = (o: T.Object3D, [x, y, z]: V3) => { const [along, across] = motion.swell(x); o.position.set(x * along, y * across, z * across) }
      eyes.forEach((e, i) => { swell(e.root, eyeAt[i]); e.pose(m) })
      arms.forEach(({ pivot }, i) => swell(pivot, armAt[i]))
      const [along, across] = motion.swell(b.nose)
      lips.root.scale.set(along, across, across)
      lips.pose(m)
      extra?.(m)
    },
    dispose: () => own.forEach((m) => m.dispose()),
  }
}

// ── The others ───────────────────────────────────────────────────────────────

function jelly(color: number, p: Palette): Creature {
  const root = new T.Group(), top = new T.Group(), motion = new Motion()
  const own: T.Material[] = []
  const glass = (opacity: number, glow: number, tint: string, vertex = false) => {
    const m = wet(new T.MeshPhysicalMaterial({
      color: vertex ? '#ffffff' : tint, vertexColors: vertex, transparent: true, opacity, side: T.DoubleSide, depthWrite: false,
      roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.08, emissive: tint, emissiveIntensity: glow,
    }), { motion, through: 0.3, sheen: 0.5 })
    own.push(m)
    return m
  }
  const bell = once('bell', () => turned((t) => {
    const k = clamp((t - 0.1) / 0.9)
    return t < 0.1 ? [mix(11.2, 13.8, t * 10), mix(0.4, -1.4, sin(t * 5 * PI) * 0.5 + t * 5)] : [13.8 * cos(k * PI / 2) ** 0.82, -1.4 + 14.8 * sin(k * PI / 2)]
  }, 34, 64, { wobble: (t, a) => 0.035 * cos(a * 14) * (1 - clamp(t * 1.6)) ** 2 }))
  const outer = glass(0.46, 0.16, p.base), inner = glass(0.6, 0.22, p.light), hearts = glass(0.9, 0.5, p.dark), lace = glass(0.82, 0.12, p.accent, true)
  const cap = new T.Mesh(bell, outer)
  cap.renderOrder = 3
  cap.castShadow = true
  const core = new T.Mesh(bell, inner)
  core.scale.set(0.72, 0.68, 0.72)
  core.position.y = 0.6
  core.renderOrder = 1
  top.add(core, cap)
  // Veins from the crown to the rim, and four rings of its heart
  const veins = once('veins', () => merge(Array.from({ length: 16 }, (_, i) => {
    const a = (i / 16) * TAU
    return tube((t) => { const k = mix(0.96, 0.06, t), r = 13.3 * cos(k * PI / 2) ** 0.82; return [cos(a) * r, -1.4 + 14.3 * sin(k * PI / 2), sin(a) * r] }, () => 0.17, 18, 5)
  })))
  const vein = new T.Mesh(veins, inner)
  vein.renderOrder = 2
  const rings = new T.Mesh(once('rings', () => merge([0, 1, 2, 3].map((i) => moved(tube((t) => { const a = (t - 0.5) * 4.6; return [cos(a) * 2.5, 0, sin(a) * 2.5] }, (t) => 0.95 * sqrt(sin(clamp(t, 0.02, 0.98) * PI)) + 0.05, 20, 9), place(cos(i * PI / 2 + 0.8) * 4.4, 7.4, sin(i * PI / 2 + 0.8) * 4.4, 0, -(i * PI / 2 + 0.8), 0))))), hearts)
  top.add(vein, rings)
  // Lacy arms in the middle, threads round the rim
  const arms = once(`arms ${color}`, () => merge([
    ...Array.from({ length: 5 }, (_, i) => {
      const a = (i / 5) * TAU + 0.3, c = cos(a), s = sin(a)
      return fin({
        root: [[c * 1.4 - s * 1.4, 2, s * 1.4 + c * 1.4], [c * 1.4 + s * 1.4, 2, s * 1.4 - c * 1.4]], edge: [[c * 6 - s * 3, -26, s * 6 + c * 3], [c * 6 + s * 3, -24, s * 6 - c * 3]],
        rays: 4, rows: 26, pleat: 1.5, flutter: 3.4, scallop: 0.05, side: [c, 0, s], bow: [c * 2, 0, s * 2],
        color: (_x, r) => col(blend(p.light, '#ffffff', 0.4)).lerp(col(p.accent), r),
      })
    }),
    ...Array.from({ length: 22 }, (_, i) => {
      const a = (i / 22) * TAU, long = 19 + 11 * fbm(i * 3.1, 1)
      return tube((t) => [cos(a) * (12.2 - 1.5 * t) + sin(t * 7 + i) * 0.8 * t, -0.8 - long * t, sin(a) * (12.2 - 1.5 * t) + cos(t * 6 + i) * 0.8 * t], (t) => 0.34 * (1 - t * 0.7), 20, 5, {
        color: (u) => col(p.light).lerp(col(p.base), u), flex: (u) => [cos(a) * 2.6 * u, 0, sin(a) * 2.6 * u + 1.4 * u, i * 0.55 - u * 3],
      })
    }),
  ]))
  const fringe = new T.Mesh(arms, lace)
  fringe.castShadow = true
  root.add(top, fringe)
  const eyes = [1, -1].map((s) => {
    const e = eye([s * 4.3, 2.6, 11.7], [s * 0.2, 0.02, 1], 2.5, blend(p.dark, '#3a2a6a', 0.4), p.base)
    top.add(e.root)
    return e
  })
  const smile = new T.Mesh(once('jelly smile', () => tube((t) => { const x = (t * 2 - 1) * 1.7; return [x, -0.2 + 0.75 * (x / 1.7) ** 2, 13.6] }, (t) => 0.3 * sqrt(max(0, sin(clamp(t, 0.03, 0.97) * PI))) + 0.05, 16, 7, { color: col('#7c2a4c') })), plain())
  const rosy = once('rosy', () => new T.MeshBasicMaterial({ color: '#ff5f8e', transparent: true, opacity: 0.4, depthWrite: false }))
  const cheeks = [1, -1].map((s) => {
    const m = new T.Mesh(once('cheek', () => new T.CircleGeometry(1.5, 20)), rosy)
    m.position.set(s * 7, 0.1, 12)
    m.rotation.y = s * 0.55
    m.scale.y = 0.65
    m.renderOrder = 4
    return m
  })
  top.add(smile, ...cheeks)
  return {
    root, lean: 0,
    pose: (m) => {
      const squeeze = sin(m.phase) * 0.1
      top.scale.set(1 + squeeze, 1 - squeeze, 1 + squeeze)
      motion.uWave.value = m.phase * 0.8
      outer.emissiveIntensity = 0.16 + m.night * 0.75
      inner.emissiveIntensity = 0.22 + m.night * 0.9
      hearts.emissiveIntensity = 0.5 + m.night * 1.6
      lace.emissiveIntensity = 0.12 + m.night * 0.5
      eyes.forEach((e) => e.pose(m))
    },
    dispose: () => own.forEach((m) => m.dispose()),
  }
}

/** Plates with grooves between them, as colour and as height */
function plates(name: string, seeds: [number, number][], tone: (edge: number, id: number, x: number, y: number) => string | [number, number, number]) {
  return once(`plates ${name}`, () => {
    const n = 220
    const edges = new Float32Array(n * n), ids = new Uint8Array(n * n)
    for (let y = 0, k = 0; y < n; y++) {
      for (let x = 0; x < n; x++, k++) {
        const wx = x / n + 0.012 * sin(y * 0.11), wy = y / n + 0.012 * sin(x * 0.13)
        let a = 9, b = 9, id = 0
        seeds.forEach(([sx, sy], i) => { const d = hypot(sx - wx, sy - wy); if (d < a) { b = a; a = d; id = i } else if (d < b) b = d })
        edges[k] = b - a
        ids[k] = id
      }
    }
    const fill = (data: boolean) => drawn(n, n, (c) => {
      const img = c.createImageData(n, n), px = new T.Color()
      for (let k = 0; k < n * n; k++) {
        if (data) { const v = smooth(0, 0.05, edges[k]) * 200 + 40 * sqrt(clamp(edges[k] * 4)); img.data.set([v, v, v, 255], k * 4); continue }
        const t = tone(edges[k], ids[k], (k % n) / n, Math.floor(k / n) / n)
        if (typeof t === 'string') { px.set(t); px.convertLinearToSRGB(); img.data.set([px.r * 255, px.g * 255, px.b * 255, 255], k * 4) } else img.data.set([...t, 255], k * 4)
      }
      c.putImageData(img, 0, 0)
    }, { data })
    return { map: fill(false), bump: fill(true) }
  })
}

function turtle(color: number, p: Palette): Creature {
  const root = new T.Group(), motion = new Motion()
  const seeds: [number, number][] = [[0.13, 0.5], [0.32, 0.5], [0.52, 0.5], [0.72, 0.5], [0.89, 0.5]]
  for (const s of [-1, 1]) for (const x of [0.2, 0.41, 0.62, 0.81]) seeds.push([x, 0.5 + s * 0.255])
  for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; seeds.push([0.5 + cos(a) * 0.485, 0.5 + sin(a) * 0.485]) }
  const rgb = (h: string) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); return c as V3 }
  const [hi, lo, line] = [rgb(blend(p.accent, '#ffe2a8', 0.5)), rgb(blend(p.accent, '#2b1410', 0.32)), rgb(blend(p.accent, '#160a08', 0.7))]
  const tiles = plates(`shell${color}`, seeds, (edge, id, x, y) => {
    // Rays out of the middle of each plate, like tortoiseshell
    const [sx, sy] = seeds[id], a = Math.atan2(y - sy, x - sx)
    const k = clamp(0.25 + 0.9 * fbm(a * 3.2 + id * 7, hypot(x - sx, y - sy) * 9, id, 3)) * smooth(0.12, 0.02, abs(edge - 0.06) < 0.02 ? 0.05 : 0)
    const g = smooth(0.004, 0.022, edge)
    return [0, 1, 2].map((i) => mix(line[i], mix(lo[i], hi[i], k), g)) as V3
  })
  const [rx, ry, rz] = [15.6, 9.8, 13]
  const dome = once('dome', () => surface((u, v) => {
    const t = clamp(u) * PI * 0.5, a = v * TAU, r = sin(t)
    return [-1 + cos(a) * rx * r, 0.6 + ry * cos(t) ** 0.85, -sin(a) * rz * r]
  }, 30, 56, { uv: (_u, _v, q) => [0.5 + (q[0] + 1) / (2 * rx), 0.5 + q[2] / (2 * rz)] }))
  const shell = new T.Mesh(dome, once(`carapace ${color}`, () => wet(new T.MeshPhysicalMaterial({ map: tiles.map, bumpMap: tiles.bump, bumpScale: 5, roughness: 0.3, clearcoat: 0.9, clearcoatRoughness: 0.14 }))))
  const under = new T.Mesh(once(`under ${color}`, () => merge([
    tube((t) => [-1 + cos(t * TAU) * (rx + 0.1), 0.5, sin(t * TAU) * (rz + 0.1)], (t) => 1.15 + 0.16 * cos(t * TAU * 24), 96, 9, { color: col(blend(p.accent, '#2b1410', 0.35)) }),
    blob(() => 1, [rx * 0.97, 4.4, rz * 0.95], 16, { color: (_u, _v, q) => col('#f7e6b4').lerp(col('#d9b56c'), smooth(0.06, 0, abs(sin(q[0] * 0.42)) * 0.4) * 0.7) }),
    tube((t) => [-15 - 4.5 * t, -0.6 - t, 0], (t) => 1.7 * (1 - t) ** 0.8, 8, 9, { color: col(p.base) }),
  ])), plain())
  shell.castShadow = under.castShadow = true
  const neck = new T.Group()
  const skinTone = (seed: number) => (_s: number, r: number) => col(p.base).lerp(col(p.dark), smooth(0.44, 0.62, fbm(_s * 6 + seed, r * 7, 5, 3)) * 0.85).lerp(col(p.light), 0.25)
  const h = once('turtle head', () => body([[26, 0, 0.3, 0], [25.4, 2, 1.9, 2.1], [23, 4.8, 4, 4.5], [19, 5.8, 4.7, 5.3], [14.6, 4, 3.6, 3.9], [10, 3.2, 3.2, 3.2], [7, 3, 3, 3]], { rings: 30, sides: 28 }))
  const face = new T.Mesh(h.geo, once(`turtle skin ${color}`, () => wet(new T.MeshPhysicalMaterial({ map: paint(`turtle${color}`, (c, w, hh) => {
    ground(c, w, hh, p, blend(p.light, '#fff6d8', 0.6), 0.66)
    const rnd = dice(31)
    c.lineWidth = 3
    for (let i = 0; i < 46; i++) {
      const x = (0.16 + rnd() * 0.84) * w, y = rnd() * 0.52 * hh, r = 8 + rnd() * 11
      c.beginPath()
      for (let k = 0; k < 7; k++) c.lineTo(x + cos(k * TAU / 6 + 0.4) * r * (0.8 + rnd() * 0.3), y + sin(k * TAU / 6 + 0.4) * r * 0.8)
      c.closePath()
      c.fillStyle = p.dark
      c.globalAlpha = 0.62
      c.fill()
      c.globalAlpha = 1
    }
    blush(c, w, hh, 0.72, 0.24, 0.58, 0.05)
  }), roughness: 0.42, clearcoat: 0.5 }))))
  face.castShadow = true
  neck.add(face)
  const eyes = [1, -1].map((s) => {
    const at = h.on(20.8, 1.12 * s), out = h.out(20.8, 1.12 * s)
    const e = eye(add3(at, out, -1.1), add3(out, [0.5, 0, 0]), 2.7, '#4a7f3a', blend(p.base, p.dark, 0.1))
    neck.add(e.root)
    return e
  })
  const lips = mouth(h, -1.2, 2.5, 1, p.light)
  neck.add(lips.root)
  const flipper = (front: boolean) => once(`flipper ${front}${color}`, () => fin(front
    ? { root: [[3, 0, 0], [-3, 0, 0]], edge: [[-1, -1.5, 15], [-7.4, -2.4, 20.5], [-9.4, -1.8, 15], [-7, -0.8, 6]], thick: 1.25, rows: 16, scallop: 0, side: [0, 1, 0], bow: [3.4, 0, 0], color: skinTone(1) }
    : { root: [[2, 0, 0], [-2.4, 0, 0]], edge: [[-3, -0.6, 8.4], [-7.4, -1, 10], [-7.6, -0.6, 5.6]], thick: 1, rows: 10, scallop: 0, side: [0, 1, 0], bow: [1.2, 0, 0], color: skinTone(4) }))
  const limbs = [[9.4, 7.4, 1, true], [9.4, -7.4, -1, true], [-11, 7, 1, false], [-11, -7, -1, false]].map(([x, z, s, front]) => {
    const pivot = new T.Group()
    pivot.position.set(x as number, 0.2, z as number)
    pivot.scale.z = s as number
    const mesh = new T.Mesh(flipper(front as boolean), once('hide', () => wet(new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.45, clearcoat: 0.5, side: T.DoubleSide }))))
    mesh.castShadow = true
    pivot.add(mesh)
    root.add(pivot)
    return { pivot, s: s as number, front: front as boolean }
  })
  root.add(shell, under, neck)
  root.children.forEach((c) => { c.position.y -= 1.5 })
  return {
    root, lean: 0.34,
    pose: (m) => {
      const row = m.phase * 0.62
      motion.uWave.value = row
      for (const { pivot, s, front } of limbs) {
        const k = sin(row + (front ? 0 : 1.6))
        pivot.rotation.x = s * (front ? -0.1 - 0.55 * k : 0.1 + 0.25 * k)
        pivot.rotation.y = s * (front ? 0.12 + 0.32 * cos(row) : 0.25 * k)
      }
      neck.rotation.z = 0.05 * sin(row * 0.5)
      neck.rotation.y = 0.07 * sin(m.time * 0.7) + m.bend * 0.6
      eyes.forEach((e) => e.pose(m))
      lips.pose(m)
    },
    dispose: () => {},
  }
}

function ray(color: number, p: Palette): Creature {
  const root = new T.Group(), motion = new Motion()
  const span = 25
  // Thick in the middle, thin as a leaf at the wing tips
  const sheet = (up: number) => surface((c, v) => {
    const s = v * 2 - 1, k = clamp(abs(s)), chord = clamp(c)
    const front = 13.6 - 3.4 * smooth(0, 0.22, k) - 13 * k ** 1.7, rear = -10.5 + 7.5 * smooth(0.05, 1, k)
    const thick = (up > 0 ? 5 : 3) * (1 - smooth(0, 0.62, k) * 0.86) * (1 - k * 0.6)
    return [mix(front, rear, chord), up * thick * sqrt(max(0, 1 - (chord * 2 - 1) ** 2)) + 3.4 * k * k, s * span]
  }, 30, 60, {
    flip: up < 0,
    uv: (c, v) => [c, up > 0 ? abs(v * 2 - 1) * 0.5 : 0.5 + abs(v * 2 - 1) * 0.5],
    flex: (c, v) => { const k = abs(v * 2 - 1); return [0, 8.5 * k ** 1.8, 0, -k * 1.5 - c * 0.7] },
  })
  const map = paint(`ray${color}`, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h / 2)
    g.addColorStop(0, blend(p.base, p.dark, 0.45))
    g.addColorStop(0.45, p.base)
    g.addColorStop(1, p.dark)
    c.fillStyle = g
    c.fillRect(0, 0, w, h / 2)
    const rnd = dice(17)
    for (let i = 0; i < 90; i++) {
      const v = rnd() ** 0.8 * 0.47, u = 0.16 + rnd() * 0.78, r = 2 + rnd() * 5.5
      c.fillStyle = p.accent
      c.globalAlpha = 0.85
      c.beginPath()
      c.ellipse(u * w, v * h, r * 1.7, r * 0.62, 0, 0, TAU)
      c.fill()
      if (r > 5) { c.globalAlpha = 1; c.fillStyle = blend(p.base, p.dark, 0.3); c.beginPath(); c.ellipse(u * w, v * h, r * 0.85, r * 0.3, 0, 0, TAU); c.fill() }
    }
    c.globalAlpha = 1
    c.fillStyle = p.light
    c.fillRect(0, h / 2, w, h / 2)
    const dusk = c.createLinearGradient(0, h * 0.8, 0, h)
    dusk.addColorStop(0, 'rgba(0,0,0,0)')
    dusk.addColorStop(1, p.base)
    c.fillStyle = dusk
    c.fillRect(0, h * 0.8, w, h * 0.2)
    c.strokeStyle = blend(p.light, p.dark, 0.45)
    c.lineWidth = 3
    for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(w * (0.36 + i * 0.05), h * 0.54); c.lineTo(w * (0.375 + i * 0.05), h * 0.585); c.stroke() }
  })
  const wings = new T.Mesh(once('wings', () => merge([sheet(1), sheet(-1)])), wet(new T.MeshPhysicalMaterial({ map, roughness: 0.34, clearcoat: 0.7, clearcoatRoughness: 0.18 }), { motion, sheen: 0.12 }))
  const rest = new T.Mesh(once(`ray rest ${color}`, () => merge([
    tube((t) => [-9.6 - 30 * t, 0.4 - 1.4 * sin(t * 2), 0], (t) => 1.05 * (1 - t) ** 1.3 + 0.12, 30, 8, { color: (u) => col(p.base).lerp(col(p.dark), u), flex: (u) => [0, 1.2 * u, 4 * u * u, -u * 3] }),
    // The two scoops beside its mouth, curled like horns
    ...[1, -1].map((s) => fin({ root: [[12, 0.2, s * 3.2], [10.4, 0.2, s * 5.8]], edge: [[17.8, -2.4, s * 2.2], [18.6, -1.6, s * 3.6]], thick: 0.85, rows: 14, scallop: 0, side: [0, 1, 0], bow: [0.8, 1.2, s * 2.2], color: (_s, r) => col(p.base).lerp(col(p.dark), smooth(0.2, 1, r)) })),
    fin({ root: [[-7, 1.6, 0], [-9.8, 0.8, 0]], edge: [[-10.4, 4.6, 0], [-12, 3.6, 0]], thick: 0.4, scallop: 0, color: col(p.dark) }),
  ])), wet(new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.38, clearcoat: 0.6, side: T.DoubleSide }), { motion }))
  wings.castShadow = rest.castShadow = true
  root.add(wings, rest)
  const eyes = [1, -1].map((s) => {
    const e = eye([9.2, 2.3, s * 5.2], [0.62, 0.5, s * 0.85], 2.45, '#2d3f86', p.base)
    root.add(e.root)
    return e
  })
  const smile = new T.Mesh(once('ray smile', () => tube((t) => { const z = (t * 2 - 1) * 2.4; return [13.5 - 0.12 * z * z, 0.1 + 0.16 * z * z, z] }, (t) => 0.32 * sqrt(max(0, sin(clamp(t, 0.03, 0.97) * PI))) + 0.05, 18, 7, { color: col('#5f2440') })), plain())
  root.add(smile)
  return {
    root, lean: 0.8,
    pose: (m) => {
      motion.uWave.value = m.phase * 0.5
      root.children.forEach((c) => { if (c !== wings && c !== rest) c.visible = true })
      eyes.forEach((e) => e.pose(m))
    },
    dispose: () => { (wings.material as T.Material).dispose(); (rest.material as T.Material).dispose() },
  }
}

export function creature(kind: FishKind, color: number): Creature {
  const { colors } = FISH_KINDS.find((k) => k.id === kind)!
  const i = colors[color] ? color : 0
  if (kind === 'jelly') return jelly(i, colors[i])
  if (kind === 'turtle') return turtle(i, colors[i])
  if (kind === 'ray') return ray(i, colors[i])
  return finned(kind, i, colors[i])
}
