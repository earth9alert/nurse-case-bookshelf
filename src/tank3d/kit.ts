import * as T from 'three'

/**
 * Modelling tools for the tank: everything in it is sculpted from formulas, no model files.
 * A surface is a function of (u, v); a body is a row of cross-sections; a fin is a sheet from its
 * root to its edge. One material treatment ("wet") gives them scales, swimming, swaying and the
 * light that falls through water. Lengths are tank units: a small fish is about 40 long.
 */

export type V3 = [number, number, number]
type Rgb = T.Color

const { PI, sin, cos, abs, sqrt, min, max, floor, hypot } = Math
export const TAU = PI * 2
export const clamp = (v: number, lo = 0, hi = 1) => min(max(v, lo), hi)
export const mix = (a: number, b: number, k: number) => a + (b - a) * k
export const smooth = (a: number, b: number, x: number) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k) }
export const mix3 = (a: V3, b: V3, k: number): V3 => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)]
export const add3 = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const unit = (a: V3): V3 => { const l = hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }

/** The same numbers every time, so a rock keeps its shape */
export function dice(seed: number) {
  let s = seed * 7919 + 17
  return () => (s = (s * 16807) % 2147483647) / 2147483647
}

const hash = (x: number, y: number, z: number) => {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1440662683)
  n = Math.imul(n ^ (n >>> 13), 1274126177)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}

/** Smooth noise, 0–1 */
export function noise(x: number, y: number, z = 0): number {
  const xi = floor(x), yi = floor(y), zi = floor(z)
  const f = (k: number) => k * k * (3 - 2 * k)
  const u = f(x - xi), v = f(y - yi), w = f(z - zi)
  const at = (a: number, b: number, c: number) => hash(xi + a, yi + b, zi + c)
  return mix(
    mix(mix(at(0, 0, 0), at(1, 0, 0), u), mix(at(0, 1, 0), at(1, 1, 0), u), v),
    mix(mix(at(0, 0, 1), at(1, 0, 1), u), mix(at(0, 1, 1), at(1, 1, 1), u), v), w)
}
export function fbm(x: number, y: number, z = 0, octaves = 4): number {
  let sum = 0, amp = 0.5
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise(x, y, z)
    x = x * 2.03 + 7.1; y = y * 2.03 + 3.7; z = z * 2.03 + 1.3
    amp *= 0.5
  }
  return sum
}

/** Smooth curve through values at even steps, without overshooting them */
export function curve(values: number[]): (t: number) => number {
  const n = values.length - 1
  const d = values.slice(1).map((v, i) => v - values[i])
  const m = values.map((_, i) => (i === 0 ? d[0] : i === n ? d[n - 1] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])))
  return (t) => {
    const x = clamp(t) * n, i = min(floor(x), n - 1), f = x - i
    const f2 = f * f, f3 = f2 * f
    return (2 * f3 - 3 * f2 + 1) * values[i] + (f3 - 2 * f2 + f) * m[i] + (3 * f2 - 2 * f3) * values[i + 1] + (f3 - f2) * m[i + 1]
  }
}
/** The same for points */
export function path(points: number[][]): (t: number) => V3 {
  const [x, y, z] = [0, 1, 2].map((i) => curve(points.map((p) => p[i] ?? 0)))
  return (t) => [x(t), y(t), z(t)]
}

// ── Meshes ───────────────────────────────────────────────────────────────────

export interface Skin {
  color?: Rgb | ((u: number, v: number, p: V3) => Rgb)
  /** How far each point sways (x, y, z) and where in the wave it is */
  flex?: (u: number, v: number, p: V3) => [number, number, number, number]
  uv?: (u: number, v: number, p: V3) => [number, number]
  /** Turn it inside out */
  flip?: boolean
}

const WHITE = new T.Color('#ffffff')

function build(nu: number, nv: number, at: (u: number, v: number) => [V3, V3], o: Skin): T.BufferGeometry {
  const count = (nu + 1) * (nv + 1)
  const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), col = new Float32Array(count * 3)
  const uv = new Float32Array(count * 2), flex = new Float32Array(count * 4)
  const index: number[] = []
  let k = 0
  for (let i = 0; i <= nu; i++) {
    for (let j = 0; j <= nv; j++, k++) {
      const u = i / nu, v = j / nv
      const [p, n] = at(u, v)
      const c = typeof o.color === 'function' ? o.color(u, v, p) : o.color ?? WHITE
      pos.set(p, k * 3)
      nor.set(o.flip ? [-n[0], -n[1], -n[2]] : n, k * 3)
      col.set([c.r, c.g, c.b], k * 3)
      uv.set(o.uv ? o.uv(u, v, p) : [u, v], k * 2)
      if (o.flex) flex.set(o.flex(u, v, p), k * 4)
      if (i < nu && j < nv) {
        const a = k, b = k + nv + 1, c1 = k + 1, d = b + 1
        if (o.flip) index.push(a, c1, b, b, c1, d)
        else index.push(a, b, c1, b, d, c1)
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(pos, 3))
  g.setAttribute('normal', new T.BufferAttribute(nor, 3))
  g.setAttribute('color', new T.BufferAttribute(col, 3))
  g.setAttribute('uv', new T.BufferAttribute(uv, 2))
  g.setAttribute('flex', new T.BufferAttribute(flex, 4))
  g.setIndex(index)
  return g
}

/** Normal of f at (u, v), from the points next to it */
function normalAt(f: (u: number, v: number) => V3, u: number, v: number): V3 {
  const e = 1e-3
  for (const at of [u, clamp(u, 0.012, 0.988)]) {
    const a = add3(f(min(1, at + e), v), f(max(0, at - e), v), -1)
    const b = add3(f(at, v + e), f(at, v - e), -1)
    const n = cross(a, b)
    if (hypot(...n) > 1e-7) return unit(n)
  }
  return [0, 1, 0]
}

/** A surface from a formula. f must also answer just outside 0–1 in v. */
export const surface = (f: (u: number, v: number) => V3, nu: number, nv: number, o: Skin = {}) =>
  build(nu, nv, (u, v) => [f(u, v), normalAt(f, u, v)], o)

/** A round tube along a path; the radius may change on the way and close at the ends */
export function tube(line: (t: number) => V3, radius: (t: number) => number, along: number, sides: number, o: Skin = {}): T.BufferGeometry {
  // The frame is carried along the path so the tube never twists
  const frames: { p: V3; a: V3; b: V3 }[] = []
  let a: V3 = [0, 0, 0]
  for (let i = 0; i <= along; i++) {
    const t = i / along, e = 0.002
    const dir = unit(add3(line(min(1, t + e)), line(max(0, t - e)), -1))
    if (i === 0) a = abs(dir[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]
    const dot = a[0] * dir[0] + a[1] * dir[1] + a[2] * dir[2]
    a = unit(add3(a, dir, -dot))
    frames.push({ p: line(t), a, b: cross(dir, a) })
  }
  return build(along, sides, (u, v) => {
    const { p, a, b } = frames[Math.round(u * along)]
    const n = add3([a[0] * cos(v * TAU), a[1] * cos(v * TAU), a[2] * cos(v * TAU)], b, -sin(v * TAU))
    return [add3(p, n, radius(u)), n]
  }, o)
}

/** Turned on a wheel: profile gives [radius, height] from bottom to top */
export const turned = (profile: (t: number) => [number, number], along: number, sides: number, o: Skin & { wobble?: (t: number, a: number) => number } = {}) =>
  surface((u, v) => {
    const [r, y] = profile(clamp(u)), a = v * TAU
    const k = r * (1 + (o.wobble?.(u, a) ?? 0))
    return [cos(a) * k, y, -sin(a) * k]
  }, along, sides, { ...o, flip: !o.flip })

/** A lump: a ball whose radius depends on the direction */
export const blob = (radius: (d: V3) => number, scale: V3, detail: number, o: Skin = {}) =>
  surface((u, v) => {
    const t = clamp(u) * PI, a = v * TAU
    const d: V3 = [sin(t) * cos(a), cos(t), -sin(t) * sin(a)]
    const r = radius(d)
    return [d[0] * r * scale[0], d[1] * r * scale[1], d[2] * r * scale[2]]
  }, detail, detail * 2, o)

/** One of three's own shapes, made to fit with the rest */
export function part(g: T.BufferGeometry, color: Rgb | ((p: V3) => Rgb), place?: T.Matrix4): T.BufferGeometry {
  if (place) g.applyMatrix4(place)
  const p = g.getAttribute('position'), n = p.count
  const col = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    const c = typeof color === 'function' ? color([p.getX(i), p.getY(i), p.getZ(i)]) : color
    col.set([c.r, c.g, c.b], i * 3)
  }
  g.setAttribute('color', new T.BufferAttribute(col, 3))
  g.setAttribute('flex', new T.BufferAttribute(new Float32Array(n * 4), 4))
  if (!g.index) g.setIndex([...Array(n).keys()])
  return g
}
export const place = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, s: number | V3 = 1) =>
  new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(...(typeof s === 'number' ? [s, s, s] as V3 : s)))

export const moved = (g: T.BufferGeometry, m: T.Matrix4) => g.applyMatrix4(m)

/** Several meshes as one */
export function merge(list: T.BufferGeometry[]): T.BufferGeometry {
  const out = new T.BufferGeometry()
  for (const [name, size] of [['position', 3], ['normal', 3], ['color', 3], ['uv', 2], ['flex', 4]] as const) {
    const all = new Float32Array(list.reduce((n, g) => n + g.getAttribute('position').count, 0) * size)
    let at = 0
    for (const g of list) {
      all.set(g.getAttribute(name).array, at)
      at += g.getAttribute('position').count * size
    }
    out.setAttribute(name, new T.BufferAttribute(all, size))
  }
  const index: number[] = []
  let base = 0
  for (const g of list) {
    const ix = g.index!.array
    for (let i = 0; i < ix.length; i++) index.push(ix[i] + base)
    base += g.getAttribute('position').count
    g.dispose()
  }
  out.setIndex(index)
  return out
}

// ── Bodies and fins ──────────────────────────────────────────────────────────

export interface Body {
  geo: T.BufferGeometry
  nose: number
  tail: number
  /** On the skin at x, at an angle from the back (0) to the belly (π); minus is the other side */
  on: (x: number, angle: number) => V3
  /** Straight out from the skin there */
  out: (x: number, angle: number) => V3
  top: (x: number) => number
  bottom: (x: number) => number
  /** The face at height y and z to the side */
  front: (y: number, z: number) => number
}

/** A body from cross-sections, nose to tail: [x, height above the axis, depth below it, half width] */
export function body(sections: number[][], o: { rings?: number; sides?: number; square?: number; lumps?: (x: number, angle: number) => number } = {}): Body {
  const { rings = 44, sides = 36, square = 2.15, lumps } = o
  const [cx, ct, cb, cw] = [0, 1, 2, 3].map((i) => curve(sections.map((s) => s[i])))
  const nose = sections[0][0], tail = sections[sections.length - 1][0]
  const pow = (k: number) => Math.sign(k) * abs(k) ** (2 / square)
  const at = (t: number, angle: number): V3 => {
    const x = cx(t), top = ct(t), bot = cb(t)
    const k = 1 + (lumps?.(x, angle) ?? 0)
    return [x, (top - bot) / 2 + ((top + bot) / 2) * pow(cos(angle)) * k, cw(t) * pow(sin(angle)) * k]
  }
  const tOf = (x: number) => {
    let lo = 0, hi = 1
    for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; if (cx(m) > x) lo = m; else hi = m }
    return (lo + hi) / 2
  }
  const f = (u: number, v: number) => at(u, (v * 2 - 1) * PI)
  return {
    geo: surface(f, rings, sides, { uv: (_, v, p) => [clamp((nose - p[0]) / (nose - tail)), abs(v * 2 - 1)] }),
    nose, tail,
    on: (x, angle) => at(tOf(x), angle),
    out: (x, angle) => normalAt(f, tOf(x), (angle / PI + 1) / 2),
    top: (x) => at(tOf(x), 0)[1],
    bottom: (x) => at(tOf(x), PI)[1],
    front: (y, z) => {
      let lo = (nose + tail) / 2, hi = nose
      for (let i = 0; i < 24; i++) {
        const m = (lo + hi) / 2, t = tOf(m), top = ct(t), bot = cb(t)
        const h = (top + bot) / 2 || 1e-6, w = cw(t) || 1e-6
        if (abs((y - (top - bot) / 2) / h) ** square + abs(z / w) ** square < 1) lo = m
        else hi = m
      }
      return (lo + hi) / 2
    },
  }
}

export interface FinShape {
  /** Along the body, front to back */
  root: number[][]
  /** The free edge, matching the root */
  edge: number[][]
  rays?: number
  /** Rows from root to edge */
  rows?: number
  /** Bends the rays: how far their middle is pushed */
  bow?: V3
  /** Depth of the folds between rays */
  pleat?: number
  /** How far the edge flutters */
  flutter?: number
  /** Cut in between the ray tips, as a part of the length */
  scallop?: number
  /** 0 at the root, 1 at the edge */
  color: Rgb | ((s: number, r: number) => Rgb)
  /** Half the thickness at the root: a solid fin, for sharks and flippers */
  thick?: number
  /** Which way the sheet flutters and folds; to the side unless given */
  side?: V3
}

/** A fin: rays from the root to the edge with a skin between them */
export function fin(o: FinShape): T.BufferGeometry {
  const root = path(o.root), edge = path(o.edge)
  const rays = o.rays ?? 9, rows = o.rows ?? 8
  const side = o.side ?? [0, 0, 1], bow = o.bow ?? [0, 0, 0]
  const at = (r: number, s: number): V3 => {
    const cut = 1 - (o.scallop ?? 0.05) * abs(sin(s * rays * PI)) ** 0.7
    const p = add3(mix3(root(s), edge(s), r * cut), bow, sin(clamp(r) * PI * 0.9))
    return add3(p, side, (o.pleat ?? 0) * cos(s * rays * TAU) * r)
  }
  const skin: Skin = {
    color: (r, s) => (typeof o.color === 'function' ? o.color(s, r) : o.color),
    uv: (r, s) => [s * rays, r],
    flex: (r, s) => { const k = (o.flutter ?? 0) * r ** 1.6; return [side[0] * k, side[1] * k, side[2] * k, s * 2.6 - r * 2.2] },
  }
  if (!o.thick) return surface(at, rows, rays * 3, skin)
  const half = (sign: number) => {
    const f = (r: number, s: number) => add3(at(r, s), side, sign * o.thick! * sqrt(max(0, 1 - clamp(r) ** 2)) * sqrt(max(0, sin(clamp(s) * PI))))
    const n = normalAt(f, 0.5, 0.5)
    return surface(f, rows, 14, { ...skin, flip: (n[0] * side[0] + n[1] * side[1] + n[2] * side[2]) * sign < 0 })
  }
  return merge([half(1), half(-1)])
}

// ── Textures ─────────────────────────────────────────────────────────────────

export type Ctx = CanvasRenderingContext2D

export function drawn(w: number, h: number, draw: (c: Ctx, w: number, h: number) => void, o: { data?: boolean; repeat?: boolean; /** Row 0 of the canvas is v = 0 */ down?: boolean } = {}): T.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d')!, w, h)
  const t = new T.CanvasTexture(canvas)
  if (!o.data) t.colorSpace = T.SRGBColorSpace
  if (o.repeat) t.wrapS = t.wrapT = T.RepeatWrapping
  t.flipY = !o.down
  t.anisotropy = 4
  return t
}

/** Fine grain for sand, stone and shell, as height */
export const grain = lazy(() => drawn(256, 256, (c, w, h) => {
  const img = c.createImageData(w, h)
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i += 4) {
      // Wrapped noise, so the tile repeats without a seam
      const k = (a: number, b: number) => fbm(a / 9, b / 9, 0, 4)
      const u = x / w, v = y / h
      const n = mix(mix(k(x, y), k(x - w, y), u), mix(k(x, y - h), k(x - w, y - h), u), v)
      img.data[i] = img.data[i + 1] = img.data[i + 2] = clamp(n * 0.75 + hash(x, y, 3) * 0.3) * 255
      img.data[i + 3] = 255
    }
  }
  c.putImageData(img, 0, 0)
}, { data: true, repeat: true }))

/** Rays and the clearer skin between them; one ray per repeat */
export const finTexture = lazy(() => {
  const t = drawn(64, 128, (c, w, h) => {
    const img = c.createImageData(w, h)
    for (let y = 0, i = 0; y < h; y++) {
      for (let x = 0; x < w; x++, i += 4) {
        const r = 1 - y / h, s = abs((x / w) * 2 - 1)
        const ray = smooth(0.7, 1, s), fork = smooth(0.24, 0, s) * smooth(0.45, 0.8, r)
        const bright = 0.84 + 0.16 * r - 0.3 * max(ray, fork * 0.7) * (1 - r * 0.5)
        const alpha = mix(1, 0.62, smooth(0.05, 0.6, r)) + 0.3 * max(ray, fork) + 0.18 * smooth(0.93, 1, r)
        img.data[i] = img.data[i + 1] = img.data[i + 2] = clamp(bright) * 255
        img.data[i + 3] = clamp(alpha) * 255
      }
    }
    c.putImageData(img, 0, 0)
  }, { repeat: true })
  t.wrapT = T.ClampToEdgeWrapping
  return t
})

export function lazy<V>(make: () => V): () => V {
  let value: V | undefined
  return () => (value ??= make())
}
const kept = new Map<string, unknown>()
/** Made once under this name and kept: two goldfish share one body */
export function once<V>(name: string, make: () => V): V {
  if (!kept.has(name)) kept.set(name, make())
  return kept.get(name) as V
}

// ── The wet look ─────────────────────────────────────────────────────────────

/** Light and time, the same for everything in the water */
export const water = {
  uTime: { value: 0 },
  /** How much brighter the sun is where the surface gathers it: the net of light on everything */
  uDapple: { value: 0.8 },
  /** Light from the open water behind, on every outline */
  uRim: { value: new T.Color(0.2, 0.4, 0.5) },
}

/** How one creature is moving; its parts share it */
export class Motion {
  /** How much a point of the body at x swells when puffed (the same as in the shader) */
  swell(x: number): [along: number, across: number] {
    const n = this.uNose.value, l = this.uLen.value, p = this.uPuff.value
    const k = smooth(n - l * 1.02, n - l * 0.62, x) * (1 - 0.55 * smooth(n - l * 0.35, n, x))
    return [1 + 0.14 * p * k, 1 + 0.5 * p * k]
  }
  uPhase = { value: 0 }
  uWave = { value: 0 }
  uAmp = { value: 0 }
  uBend = { value: 0 }
  uPuff = { value: 0 }
  uNose: { value: number }
  uLen: { value: number }
  constructor(nose = 0, length = 1) {
    this.uNose = { value: nose }
    this.uLen = { value: length }
  }
}
const REST = new Motion()

const VERTEX = /* glsl */`
attribute vec4 flex;
uniform float uTime, uPhase, uWave, uAmp, uBend, uPuff, uNose, uLen;
varying vec3 vWorld;
varying vec2 vSkin;
float swimZ(float x) {
  float k = (uNose - x) / uLen;
  return uLen * (uAmp * (0.025 + 0.17 * k * k) * sin(uPhase - 2.7 * k) + uBend * k * k);
}
vec3 moving(vec3 p) {
  #ifdef PUFF
    float round = smoothstep(uNose - uLen * 1.02, uNose - uLen * 0.62, p.x) * (1.0 - 0.55 * smoothstep(uNose - uLen * 0.35, uNose, p.x));
    p.yz *= 1.0 + 0.5 * uPuff * round;
    p.x *= 1.0 + 0.14 * uPuff * round;
  #endif
  #ifdef SWAY
    p += flex.xyz * (sin(uTime * 1.1 + flex.w + modelMatrix[3].x * 0.05) + 0.35 * sin(uTime * 2.3 + flex.w * 1.7));
  #else
    p += flex.xyz * sin(uWave + flex.w);
  #endif
  #ifdef SWIM
    p.z += swimZ(p.x);
  #endif
  return p;
}
`

const FRAGMENT = /* glsl */`
uniform float uTime;
uniform vec3 uRim;
uniform float uDapple;
uniform vec4 uScales;
uniform float uSheen, uThrough;
varying vec3 vWorld;
varying vec2 vSkin;
float web(vec2 p, float t) {
  p += 0.6 * vec2(sin(p.y * 1.3 + t), cos(p.x * 1.1 - t * 0.8));
  p += 0.4 * vec2(sin(p.y * 2.3 - t * 1.2), cos(p.x * 2.1 + t));
  float a = 1.0 - abs(sin(p.x + sin(p.y)));
  float b = 1.0 - abs(cos(p.y * 1.1 + cos(p.x)));
  return pow(a, 5.0) + pow(b, 5.0);
}
#ifdef SCALES
// Roof tiles: each scale lies over the one behind it. x: height, y: its edge, z: its own number
vec3 scaleAt(vec2 g) {
  for (float i = 0.0; i < 4.0; i++) {
    float row = floor(g.x) - 1.0 + i;
    float shift = 0.5 * mod(row, 2.0);
    vec2 mid = vec2(row, floor(g.y - shift) + 0.5 + shift);
    vec2 d = g - mid;
    float r = length(d / vec2(1.42, 0.585));
    if (r < 1.0) return vec3((0.35 + 0.65 * smoothstep(-0.7, 1.1, d.x)) * (1.0 - 0.8 * smoothstep(0.8, 1.0, r)) + 0.12 * cos(d.y * 4.0), smoothstep(0.7, 1.0, r), fract(sin(dot(mid, vec2(12.99, 78.23))) * 43758.5));
  }
  return vec3(0.0);
}
#endif
vec3 dent(vec3 pos, vec3 n, float height, float facing) {
  vec3 sx = dFdx(pos), sy = dFdy(pos);
  vec3 r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1) * facing;
  // The step from one scale to the next must not flash
  vec2 dh = clamp(vec2(dFdx(height), dFdy(height)), -0.16, 0.16);
  vec3 g = sign(det) * (dh.x * r1 + dh.y * r2);
  return normalize(abs(det) * n - g);
}
`

export interface WetLook {
  motion?: Motion
  /** Part of a swimming body: bends with it */
  swim?: boolean
  puff?: boolean
  /** Rooted in the sand: sways with the water */
  sway?: boolean
  /** Scales along and around the body, how deep they are, and where the bare head ends (0–1) */
  scales?: [number, number, number, number]
  /** Mother-of-pearl shimmer */
  sheen?: number
  /** Light coming through from behind */
  through?: number
}

export function wet<M extends T.MeshStandardMaterial>(m: M, o: WetLook = {}): M {
  const motion = o.motion ?? REST
  m.defines = {
    ...m.defines,
    ...(o.swim && { SWIM: 1 }), ...(o.puff && { PUFF: 1 }), ...(o.sway && { SWAY: 1 }), ...(o.scales && { SCALES: 1 }),
  }
  const own = {
    uScales: { value: new T.Vector4(...(o.scales ?? [1, 1, 0, 0])) },
    uSheen: { value: o.sheen ?? 0 },
    uThrough: { value: o.through ?? 0 },
  }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, water, own, {
      uPhase: motion.uPhase, uWave: motion.uWave, uAmp: motion.uAmp, uBend: motion.uBend, uPuff: motion.uPuff, uNose: motion.uNose, uLen: motion.uLen,
    })
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${VERTEX}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        #ifdef SWIM
          float lean = swimZ(position.x + 0.5) - swimZ(position.x - 0.5);
          objectNormal = normalize(objectNormal - vec3(lean * objectNormal.z, 0.0, 0.0));
        #endif`)
      .replace('#include <begin_vertex>', 'vec3 transformed = moving(vec3(position));')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 inTank = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          inTank = instanceMatrix * inTank;
        #endif
        vWorld = (modelMatrix * inTank).xyz;
        vSkin = uv;`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAGMENT}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float glint = 0.5;
        #ifdef SCALES
          vec3 tile = scaleAt(vSkin * uScales.xy);
          float covered = smoothstep(uScales.w, uScales.w + 0.1, vSkin.x) * (1.0 - smoothstep(0.93, 1.0, vSkin.x)) * (1.0 - 0.6 * smoothstep(0.75, 1.0, vSkin.y));
          diffuseColor.rgb *= 1.0 - covered * min(1.0, uScales.z * 1.6) * (0.42 * tile.y * tile.y - 0.12 * (tile.z - 0.5) - 0.16 * tile.x * (1.0 - tile.y));
          glint = tile.z;
        #endif`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        #ifdef SCALES
          normal = dent(-vViewPosition, normal, tile.x * covered * uScales.z, faceDirection);
        #endif`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        vec3 up = inverseTransformDirection(normal, viewMatrix);
        float seen = saturate(dot(normal, geometryViewDir));
        float dapple = web((vWorld.xz + vWorld.y * vec2(0.45, -0.3)) * 0.05, uTime * 0.75);
        reflectedLight.directDiffuse *= 0.86 + uDapple * dapple;
        reflectedLight.directDiffuse += diffuseColor.rgb * uThrough * (0.55 + 0.45 * up.y);
        reflectedLight.indirectSpecular += uRim * pow(1.0 - seen, 3.0) * (0.6 + 0.4 * up.y);
        reflectedLight.indirectSpecular += uSheen * (0.5 + 0.5 * cos(6.283 * (seen * 1.3 + glint * 0.5 + vSkin.x) + vec3(0.0, 2.1, 4.2))) * pow(1.0 - seen, 1.4) * 0.6;`)
  }
  return m
}
