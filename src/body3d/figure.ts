import * as T from 'three'
import { B, BONES, JOINT, apart, bend, blend, packed, type Fit, type PartData, type Stance } from './rig'
import type { Airway, Gear } from './gear'
import type { Piece } from './skeleton'
import type { V3 } from './sdf'
import type { NerveId } from '../data/positions'
import { Nerves } from './nerves'

/**
 * The patient on the page. The graphics chip bends the body: every frame it is told only how the
 * sixteen bones lie, and moves each point itself. The colours of pressure points and the look
 * through the skin are worked out there too.
 */

const SPOTS = 16
/** A coloured place, in standing space */
export interface Glow { at: V3; r: number; k: number; color: T.Color }

const BEND_HEAD = `
attribute vec4 bone;
attribute vec4 load;
attribute vec3 offA;
attribute vec3 offB;
attribute vec3 norA;
attribute vec3 norB;
uniform mat4 uBone[${BONES.length}];
uniform float uMix;
varying vec3 vRest;
mat4 carried() {
  return uBone[int(bone.x + 0.5)] * load.x + uBone[int(bone.y + 0.5)] * load.y + uBone[int(bone.z + 0.5)] * load.z + uBone[int(bone.w + 0.5)] * load.w;
}
`
const BEND_NORMAL = `
vec3 objectNormal = normalize(mat3(uBone[int(bone.x + 0.5)]) * mix(norA, norB, uMix));
`
const BEND_POINT = `
vRest = position;
vec3 transformed = (carried() * vec4(position, 1.0)).xyz + mat3(uBone[int(bone.x + 0.5)]) * mix(offA, offB, uMix);
`

const NOISE = `
float hashOf(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float grain(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hashOf(i), hashOf(i + vec3(1, 0, 0)), f.x), mix(hashOf(i + vec3(0, 1, 0)), hashOf(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hashOf(i + vec3(0, 0, 1)), hashOf(i + vec3(1, 0, 1)), f.x), mix(hashOf(i + vec3(0, 1, 1)), hashOf(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
`

/** Stiff pieces that move together, as one mesh that is put in its place by hand */
function joined(g: Piece[], mat: T.Material): T.Mesh {
  const geo = new T.BufferGeometry()
  const join = (f: 'pos' | 'normal' | 'color') => { const out = new Float32Array(g.reduce((n, p) => n + p[f].length, 0)); let n = 0; for (const p of g) { out.set(p[f], n); n += p[f].length } return out }
  const index: number[] = []
  let n = 0
  for (const p of g) { for (const i of p.index) index.push(i + n); n += p.pos.length / 3 }
  geo.setAttribute('position', new T.BufferAttribute(join('pos'), 3))
  geo.setAttribute('normal', new T.BufferAttribute(join('normal'), 3))
  geo.setAttribute('color', new T.BufferAttribute(join('color'), 3))
  geo.setIndex(index)
  const mesh = new T.Mesh(geo, mat)
  mesh.matrixAutoUpdate = false
  mesh.frustumCulled = false
  return mesh
}

export class Figure {
  readonly root = new T.Group()
  parts: PartData[]
  /** The bent bones of the moment */
  frames: T.Matrix4[] = BONES.map(() => new T.Matrix4())
  private u = {
    uBone: { value: this.frames },
    uMix: { value: 1 },
    uSpot: { value: Array.from({ length: SPOTS }, () => new T.Vector4()) },
    uGlow: { value: Array.from({ length: SPOTS }, () => new T.Vector4()) },
    uSpots: { value: 0 },
    /** 0: skin as it is; 1: seen through */
    uSee: { value: 0 },
  }
  private skins: T.Mesh[] = []
  /** Lays down only how near the skin is, so that just its outside is blended over the bones */
  private veils: T.Mesh[] = []
  private inside = new T.Group()
  private pieces: { mesh: T.Mesh; a: number; b: number; k: number }[] = []
  private nerves = new Nerves()
  /** Tubes, tape and lines on the outside */
  private gear: { mesh: T.Mesh; bone: number; kind: Gear['kind'] }[] = []
  private plastic = [
    new T.MeshPhysicalMaterial({ vertexColors: true, transparent: true, roughness: 0.42, clearcoat: 0.35, side: T.DoubleSide }),
    new T.MeshPhysicalMaterial({ vertexColors: true, transparent: true, roughness: 0.3, clearcoat: 0.6, side: T.DoubleSide, depthWrite: false }),
  ]
  private airway: Airway | null = 'front'
  private worn = new WeakMap<Fit, [T.BufferAttribute, T.BufferAttribute]>()
  private a: Fit[] = []
  private b: Fit[] = []

  constructor(parts: PartData[], gear: Gear[]) {
    this.parts = parts
    const groups = new Map<string, Gear[]>()
    for (const g of gear) { const name = `${g.a}${g.kind}${g.clear}`; groups.set(name, [...(groups.get(name) ?? []), g]) }
    for (const g of groups.values()) {
      const mesh = joined(g, this.plastic[g[0].clear ? 1 : 0])
      mesh.castShadow = !g[0].clear
      mesh.receiveShadow = true
      mesh.renderOrder = g[0].clear ? 8 : 7
      this.root.add(mesh)
      this.gear.push({ mesh, bone: g[0].a, kind: g[0].kind })
    }
    for (const p of parts) {
      const geo = new T.BufferGeometry()
      geo.setAttribute('position', new T.BufferAttribute(p.rest, 3))
      geo.setAttribute('normal', new T.BufferAttribute(p.rest, 3))
      geo.setAttribute('color', new T.BufferAttribute(p.tint, 3))
      geo.setAttribute('bone', new T.BufferAttribute(p.bones, 4))
      geo.setAttribute('load', new T.BufferAttribute(p.weights, 4))
      geo.setIndex(new T.BufferAttribute(p.index, 1))
      const m = new T.Mesh(geo, this.dress(p.name))
      m.castShadow = m.receiveShadow = true
      m.frustumCulled = false
      m.renderOrder = 6
      const depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking })
      this.bending(depth)
      m.customDepthMaterial = depth
      const veil = new T.Mesh(geo, new T.MeshBasicMaterial({ colorWrite: false, transparent: true }))
      this.bending(veil.material as T.Material)
      veil.frustumCulled = false
      veil.renderOrder = 5
      veil.visible = false
      this.skins.push(m)
      this.veils.push(veil)
      this.root.add(veil, m)
    }
    const line = new T.Mesh(this.nerves.geo, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, envMapIntensity: 1.4 }))
    line.frustumCulled = false
    this.inside.add(line)
    this.inside.visible = false
    this.root.add(this.inside)
  }

  /** Teach a material to bend with the bones */
  private bending(m: T.Material, more?: (s: T.WebGLProgramParametersWithUniforms) => void) {
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u)
      s.vertexShader = s.vertexShader
        .replace('#include <common>', `#include <common>\n${BEND_HEAD}`)
        .replace('#include <beginnormal_vertex>', BEND_NORMAL)
        .replace('#include <begin_vertex>', BEND_POINT)
      more?.(s)
    }
    // Two materials of one kind must not share a program that was taught different things
    m.customProgramCacheKey = () => `bent-${m.type}-${more ? m.name : ''}`
  }

  private dress(name: PartData['name']): T.Material {
    const bare = name === 'skin' || name === 'bump'
    const m = bare
      ? new T.MeshPhysicalMaterial({ transparent: true, vertexColors: true, roughness: 0.5, sheen: 0.35, sheenRoughness: 0.55, sheenColor: new T.Color('#ffb59a'), specularIntensity: 0.55 })
      : new T.MeshPhysicalMaterial({ transparent: true, vertexColors: true, roughness: 0.86, sheen: 0.6, sheenRoughness: 0.5, side: T.DoubleSide })
    m.name = name
    const skin = bare
    this.bending(m, (s) => {
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>
varying vec3 vRest;
uniform vec4 uSpot[${SPOTS}];
uniform vec4 uGlow[${SPOTS}];
uniform int uSpots;
uniform float uSee;
${NOISE}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
float lit = 0.0;
for (int i = 0; i < ${SPOTS}; i++) {
  if (i >= uSpots) break;
  vec3 d = (vRest - uSpot[i].xyz) / uSpot[i].w;
  float g = uGlow[i].a * exp(-dot(d, d) * 1.1);
  diffuseColor.rgb = mix(diffuseColor.rgb, uGlow[i].rgb, clamp(g, 0.0, 1.0));
  lit = max(lit, g);
}
${skin ? 'diffuseColor.rgb *= 0.965 + 0.07 * grain(vRest * 5.5);' : ''}`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
${skin
    // Fine pores
    ? `{ vec3 q = vRest * 9.0; float e = 0.35, g0 = grain(q);
  vec3 dg = vec3(grain(q + vec3(e, 0, 0)) - g0, grain(q + vec3(0, e, 0)) - g0, grain(q + vec3(0, 0, e)) - g0);
  normal = normalize(normal - 0.085 * dg); }`
    // The weave of the cloth
    : `{ float w = sin(vRest.x * 26.0) * sin(vRest.y * 26.0); normal = normalize(normal + 0.045 * w); }`}`)
        .replace('#include <opaque_fragment>', `#include <opaque_fragment>
{
  float edge = 1.0 - abs(dot(normal, normalize(vViewPosition)));
  float seen = ${skin ? '0.13 + 0.8 * pow(edge, 2.4)' : '0.05 + 0.34 * pow(edge, 2.0)'};
  gl_FragColor.a *= mix(1.0, clamp(max(seen, lit * 0.62), 0.0, 1.0), uSee);
}`)
    })
    return m
  }

  /** How the breathing tube leaves the mouth; none for a patient who is awake */
  breathing(way: Airway | null) {
    this.airway = way
    this.dressed()
  }
  private dressed() {
    const k = 1 - this.u.uSee.value
    for (const { mesh, kind } of this.gear) mesh.visible = k > 0.02 && (kind === 'lines' || (kind === 'eyes' ? !!this.airway : kind === this.airway))
    this.plastic[0].opacity = k
    this.plastic[1].opacity = 0.62 * k
  }

  /** The belly of a woman at term */
  expecting(on: boolean) {
    this.parts.forEach((p, i) => { if (p.name === 'bump') this.skins[i].visible = on })
    if (this.inside.visible) this.veils.forEach((v, i) => { v.visible = this.skins[i].visible })
  }

  // ── Bending ────────────────────────────────────────────────────────────────

  /** Lay the body in a stance, on the way (k) from fit a to fit b */
  pose(stance: Stance, a: Fit[], b: Fit[], k: number) {
    this.frames = bend(stance)
    this.u.uBone.value = this.frames
    this.u.uMix.value = k
    if (a !== this.a || b !== this.b) this.wear(a, b)
    for (const g of this.gear) { g.mesh.matrix.copy(this.frames[g.bone]); g.mesh.matrixWorldNeedsUpdate = true }
    if (this.inside.visible) this.within()
  }

  private wear(a: Fit[], b: Fit[]) {
    this.a = a
    this.b = b
    const of = (f: Fit) => {
      let had = this.worn.get(f)
      if (!had) this.worn.set(f, had = [new T.BufferAttribute(f.off, 3), new T.BufferAttribute(f.normal, 3)])
      return had
    }
    this.skins.forEach(({ geometry: g }, i) => {
      const [offA, norA] = of(a[i]), [offB, norB] = of(b[i])
      g.setAttribute('offA', offA)
      g.setAttribute('norA', norA)
      g.setAttribute('offB', offB)
      g.setAttribute('norB', norB)
    })
  }

  /** The folds as they are at this moment, when a movement is broken off half way */
  now(): Fit[] {
    const k = this.u.uMix.value
    if (k >= 1) return this.b
    const mix = (p: Float32Array, q: Float32Array) => { const out = new Float32Array(p.length); for (let i = 0; i < p.length; i++) out[i] = p[i] + (q[i] - p[i]) * k; return out }
    return this.a.map((f, i) => ({ off: mix(f.off, this.b[i].off), normal: mix(f.normal, this.b[i].normal) }))
  }

  /** Where one point of the skin is now, and which way it faces */
  at(part: number, i: number, frames = packed(this.frames), fit?: Fit[]): { p: T.Vector3; n: T.Vector3 } {
    const { rest, bones } = this.parts[part], m = new Float32Array(12), k = fit ? 1 : this.u.uMix.value, q = i * 3, h = bones[i * 4] * 12
    blend(this.parts[part], i, frames, m)
    const A = (fit ?? this.a)[part], Z = (fit ?? this.b)[part], p = [0, 0, 0], n = [0, 0, 0]
    for (let r = 0; r < 3; r++) {
      p[r] = m[r * 4] * rest[q] + m[r * 4 + 1] * rest[q + 1] + m[r * 4 + 2] * rest[q + 2] + m[r * 4 + 3]
      for (let c = 0; c < 3; c++) {
        const t = frames[h + r * 4 + c]
        p[r] += t * (A.off[q + c] + (Z.off[q + c] - A.off[q + c]) * k)
        n[r] += t * (A.normal[q + c] + (Z.normal[q + c] - A.normal[q + c]) * k)
      }
    }
    return { p: new T.Vector3().fromArray(p), n: new T.Vector3().fromArray(n).normalize() }
  }

  // ── Colours, and the look inside ───────────────────────────────────────────

  glow(places: Glow[]) {
    const list = places.slice(0, SPOTS)
    list.forEach((s, i) => {
      const [x, y, z] = apart(s.at)
      this.u.uSpot.value[i].set(x, y, z, s.r)
      this.u.uGlow.value[i].set(s.color.r, s.color.g, s.color.b, s.k)
    })
    this.u.uSpots.value = list.length
  }

  /** How much of the inside shows (0–1) */
  see(k: number) {
    this.u.uSee.value = k
    this.dressed()
    const on = k > 0.01
    if (on === this.inside.visible) return
    this.inside.visible = on
    this.veils.forEach((v, i) => { v.visible = on && this.skins[i].visible })
    if (on) this.within()
  }

  mark(list: { id: NerveId; side?: 'L' | 'R' }[]) { this.nerves.mark(list) }

  get hasBones() { return this.pieces.length > 0 }
  addBones(list: Piece[]) {
    const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 })
    // All that one bone of the rig carries is one mesh
    const groups = new Map<string, Piece[]>()
    for (const p of list) groups.set(`${p.a}-${p.b}-${p.k}`, [...(groups.get(`${p.a}-${p.b}-${p.k}`) ?? []), p])
    for (const g of groups.values()) {
      const mesh = joined(g, mat)
      this.inside.add(mesh)
      this.pieces.push({ mesh, a: g[0].a, b: g[0].b, k: g[0].k })
    }
    if (this.inside.visible) this.within()
  }

  /** Put bones and nerves where the bent body has them */
  private within() {
    const qa = new T.Quaternion(), qb = new T.Quaternion(), pivot = new T.Vector3(), to = new T.Vector3()
    for (const { mesh, a, b, k } of this.pieces) {
      if (k === 0) mesh.matrix.copy(this.frames[a])
      else {
        // Between two bones: turned part of the way about the joint they share
        const joint = JOINT[a === B.pelvis || (a === B.chest && b !== B.pelvis) || (a === B.neck && b === B.head) ? b : a]
        qa.setFromRotationMatrix(this.frames[a])
        qb.setFromRotationMatrix(this.frames[b])
        to.set(...joint).applyMatrix4(this.frames[a])
        mesh.matrix.makeRotationFromQuaternion(qa.slerp(qb, k))
        pivot.set(...joint).applyMatrix4(mesh.matrix)
        mesh.matrix.setPosition(to.sub(pivot))
      }
      mesh.matrixWorldNeedsUpdate = true
    }
    this.nerves.pose(this.frames)
  }
}
