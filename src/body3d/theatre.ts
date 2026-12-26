import * as T from 'three'
import { POSITION_BY_ID, type PointKind, type PositionId, type SpotId } from '../data/positions'
import type { Heights } from '../data/positionLimits'
import { clamp, mix, smooth, surface } from '../tank3d/kit'
import { Figure } from './figure'
import { airwayOf } from './gear'
import { FLOOR_Y, MATERIAL, Table, type Joints, type Tag } from './furniture'
import { BONES, apart, bend, flat, laid, nearest, packed, sided, worn, type Bone, type Fit, type Stance } from './rig'
import { STAGES, positionOf, setupOf, type Stage } from './stages'
import { SPOTS, between, stanceFrom } from './stances'
import { makeBones, makeLaid, makeParts, warm } from './studio'
import type { V3 } from './sdf'

/**
 * The room: patient, table, light and camera. It draws only when something moves, so a page left
 * open costs no battery. One theatre serves the whole app and moves with the page that shows it.
 */

const { PI, sin, cos, abs, max, min, atan2, asin, exp } = Math
const col = (hex: string) => new T.Color(hex)

const GLOW: Record<PointKind, T.Color> = { pressure: col('#e0202c'), nerve: col('#f0a000'), watch: col('#7a4fd0') }

/** Where a marker stands on the picture, in pixels, and whether that place faces the viewer */
export interface Mark { x: number; y: number; front: boolean }

interface View { yaw: number; pitch: number; dist: number; at: T.Vector3 }

/** What to show: a position, on the way to it (0: before the first step), or with something moved */
export interface Scene { id: PositionId; stage?: number; value?: number }

interface Pad { mesh: T.Mesh; tag: Tag; metal: boolean; fixed: boolean; ride?: Bone }
interface Ready {
  stance: Stance; fit: Fit[]; joints: Joints; open: boolean; expecting: boolean
  /** Made for this way of lying, if it has its own */
  pads: Pad[]
  frames: T.Matrix4[]
  middle: T.Vector3
  outline: T.Vector3[]
}

/** The top of the picture is kept free for the ways of looking (px) */
const HEADROOM = 54

const JOINTS = ['tilt', 'back', 'legs', 'roll'] as const
/** The table's own tilt and roll */
const leaning = (j: Joints) => new T.Matrix4().makeRotationFromEuler(new T.Euler((-j.roll * PI) / 180, 0, (j.tilt * PI) / 180))
const keyOf = ({ id, stage, value }: Scene) => {
  if (value !== undefined) return `${id}@${value}`
  const way = stage === undefined ? undefined : STAGES[id][stage]?.way
  return way ? `${id}:${way}` : id
}
/** How the camera likes to see each position */
const ANGLE: Partial<Record<PositionId, [number, number]>> = { lithotomy: [0.72, 0.5], lloyd: [0.72, 0.5], sitting: [0.4, 0.32], fracture: [0.85, 0.55], jackknife: [0.42, 0.42], kidney: [0.36, 0.5], cesarean: [0.62, 0.52] }

/** Soft boxes in a pale room: what cloth, steel and skin reflect */
function studio(renderer: T.WebGLRenderer): T.Texture {
  const room = new T.Scene()
  room.add(new T.Mesh(surface((u, v) => {
    const t = u * PI, a = v * PI * 2
    return [sin(t) * cos(a) * 50, cos(t) * 50, sin(t) * sin(a) * 50]
  }, 20, 28, { color: (u) => col('#ffffff').multiplyScalar(1.15).lerp(col('#a9bfd2').multiplyScalar(0.62), smooth(0.15, 0.6, u)).lerp(col('#7d8794').multiplyScalar(0.45), smooth(0.6, 1, u)) }), new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })))
  for (const [x, y, z, w, h, k] of [[-14, 32, 16, 18, 18, 7], [30, 16, 10, 10, 18, 3], [-6, 12, -34, 26, 10, 2.4]]) {
    const pane = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(k, k, k), side: T.DoubleSide }))
    pane.position.set(x, y, z)
    pane.lookAt(0, 0, 0)
    room.add(pane)
  }
  const maker = new T.PMREMGenerator(renderer)
  const map = maker.fromScene(room, 0.03).texture
  maker.dispose()
  return map
}

export class Theatre {
  readonly canvas: HTMLCanvasElement
  /** Told after every picture where the markers of the position stand */
  onDraw: ((marks: Mark[]) => void) | null = null
  /** Told when a finger turns or zooms the picture */
  onTurn: (() => void) | null = null
  /** Told when a finger taps the patient: which of the position's points is there, if any */
  onTap: ((point: number | null, x: number, y: number) => void) | null = null

  private renderer: T.WebGLRenderer
  private scene = new T.Scene()
  private camera = new T.PerspectiveCamera(30, 1, 8, 1600)
  private lamp = new T.DirectionalLight('#ffffff', 0.7)
  private table = new Table()
  private figure!: Figure
  /** What pads are made of; the ones just brought in shine a little, so they have their own */
  private stuff = { soft: MATERIAL.soft(), hard: MATERIAL.hard(), newSoft: MATERIAL.soft(), newHard: MATERIAL.hard(), hose: new T.MeshPhysicalMaterial({ vertexColors: true, transparent: true, roughness: 0.4, clearcoat: 0.3, side: T.DoubleSide }) }
  private ready = new Map<string, Ready>()
  private asked = new Map<string, Promise<Ready>>()
  private near = new Map<string, [number, number]>()

  private id: PositionId = 'supine'
  private key = ''
  /** Whose pads are out */
  private padKey = ''
  private from: { stance: Stance; fit: Fit[]; joints: Joints; at: number; time: number } | null = null
  private stance!: Stance
  private joints: Joints = { tilt: 0, back: 0, legs: 0, roll: 0 }
  private chosen: number | null = null
  /** The points coloured on the skin; all of them unless a quiz hides them */
  private lit: number[] | null = null
  private padsOn = true
  /** What has been brought in so far while the steps are played, and what came with this step */
  private brought: Set<Tag> | null = null
  private fresh = new Set<Tag>()
  /** The place this step is about */
  private lookAt?: SpotId
  /** Everything the pads touch goes along with the body, the table's own parts too */
  private follow = false
  /** Working out the other positions behind the scenes */
  private working = false
  private padsIn = 1
  private freshIn = 1
  /** Bones and nerves: 0 hidden, 1 seen through the skin */
  private seen = 0
  private seenGoal = 0
  private through = false
  /** 1 when something stands between the viewer and the chosen point, and must be seen through */
  private veil = 0
  private veilGoal = 0
  private still = false
  private turnNo = 0

  private view: View = { yaw: 0.6, pitch: 0.6, dist: 420, at: new T.Vector3() }
  private goal: View = { yaw: 0.6, pitch: 0.6, dist: 420, at: new T.Vector3() }
  /** Until a finger or a point moves the camera, it keeps the whole patient in the picture */
  private whole = true
  private host: HTMLElement | null = null
  private watcher = new ResizeObserver(() => this.resize())
  private size = { w: 1, h: 1 }
  private ray = new T.Raycaster()
  private raf = 0
  private last = 0

  constructor() {
    this.renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
    this.canvas = this.renderer.domElement
    this.renderer.toneMapping = T.NeutralToneMapping
    this.renderer.toneMappingExposure = 1.02
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = T.PCFShadowMap
    this.scene.environment = studio(this.renderer)
    this.scene.environmentIntensity = 0.62

    const key = new T.DirectionalLight('#fff4e6', 2.1)
    key.position.set(-70, 230, 110)
    key.castShadow = true
    key.shadow.mapSize.set(2048, 2048)
    Object.assign(key.shadow.camera, { left: -130, right: 130, top: 130, bottom: -130, near: 60, far: 480 })
    key.shadow.bias = -0.0005
    key.shadow.normalBias = 0.6
    key.shadow.radius = 3
    this.scene.add(key, this.lamp, this.lamp.target, new T.HemisphereLight('#eef6ff', '#b9a99a', 0.55))

    const floor = new T.Mesh(new T.CircleGeometry(330, 64).rotateX(-PI / 2), new T.ShadowMaterial({ opacity: 0.2 }))
    floor.position.y = FLOOR_Y
    floor.receiveShadow = true
    this.scene.add(floor, this.table.root)

    this.canvas.addEventListener('webglcontextrestored', () => { this.scene.environment = studio(this.renderer); this.draw() })
    this.handle()
  }

  async build() {
    const { parts, gear } = await makeParts()
    this.figure = new Figure(parts, gear)
    this.table.top.add(this.figure.root)
    return this
  }

  // ── What is shown ──────────────────────────────────────────────────────────

  mount(host: HTMLElement) {
    this.host = host
    host.prepend(this.canvas)
    this.watcher.disconnect()
    this.watcher.observe(host)
    this.resize()
  }

  unmount(host: HTMLElement) {
    if (this.host !== host) return
    this.watcher.disconnect()
    this.canvas.remove()
    this.host = null
    this.onDraw = this.onTurn = this.onTap = null
    cancelAnimationFrame(this.raf)
    this.raf = 0
  }

  /**
   * Lay the patient down. With `still` they are simply there; `quick` is for a limit being tried
   * out. True once it is on its way, false when something else was asked for meanwhile.
   */
  async show(to: Scene, o: { still?: boolean; quick?: boolean } = {}): Promise<boolean> {
    const turn = ++this.turnNo, key = keyOf(to), padKey = to.value === undefined ? to.id : key
    const stage: Stage | null = to.stage === undefined ? null : STAGES[to.id][to.stage] ?? null
    const next = await this.prepare(key)
    if (padKey !== key) await this.prepare(padKey)
    if (turn !== this.turnNo) return false
    this.still = !!o.still
    const first = !this.stance, samePads = padKey === this.padKey, now = performance.now()
    if (key !== this.key && !o.still && !first) {
      this.from = { stance: this.stance, fit: this.figure.now(), joints: this.joints, at: now, time: o.quick ? 420 : 1250 }
      // Pads made for another way of lying wait until the body is there
      this.padsIn = samePads || o.quick ? 1 : 0
    } else if (key !== this.key || o.still) {
      this.from = null
      this.padsIn = 1
    }
    const had = this.brought
    this.id = to.id
    this.key = key
    this.padKey = padKey
    this.follow = !!o.quick
    this.chosen = null
    this.lookAt = stage?.look
    this.brought = stage ? new Set(STAGES[to.id].slice(0, to.stage! + 1).flatMap((x) => x.on ?? [])) : null
    this.fresh = new Set(stage?.on ?? [])
    // Seen before, whatever was brought in earlier does not have to arrive again
    this.freshIn = this.fresh.size && !o.still && !(had && [...this.fresh].every((t) => had.has(t))) ? 0 : 1
    this.table.open(next.open)
    this.figure.expecting(next.expecting)
    this.figure.breathing(airwayOf(to.id))
    if (!this.from) this.settle(next)
    this.reveal()
    this.paint()
    this.tidy()
    if (stage?.look) this.look(stage.look, stage.side, 215, true)
    else if (o.quick) this.draw()
    else this.home(first || !!o.still)
    return true
  }

  /** The many ways of a limit that was tried in another position take room for nothing */
  private tidy() {
    for (const [key, r] of this.ready) {
      if (!key.includes('@') || positionOf(key) === this.id) continue
      for (const { mesh } of r.pads) { mesh.geometry.dispose(); mesh.removeFromParent() }
      this.ready.delete(key)
    }
  }

  /** Work out the other positions while nobody is waiting */
  async readyAll() {
    if (this.working) return
    this.working = true
    try {
      for (const id of POSITION_BY_ID.keys()) {
        if (this.ready.has(id)) continue
        // Once the page has been left it stops: the next visit carries on from there
        do await new Promise((done) => setTimeout(done, this.from ? 500 : 250))
        while (this.from && this.host)
        if (!this.host) return
        await this.prepare(id)
      }
      await warm()
    } catch {
      // Each is asked for again when it is needed
    } finally {
      this.working = false
    }
  }

  /** Have these at hand before they are asked for: one after another, until something else is wished for */
  async fetch(...scenes: Scene[]) {
    const wish = ++this.wish
    for (const s of scenes) {
      if (wish !== this.wish) return
      await this.prepare(keyOf(s)).catch(() => {})
    }
  }
  private wish = 0

  setPads(on: boolean) {
    this.padsOn = on
    this.reveal()
    this.draw()
  }

  /** Show the other side of a one-sided position: everything in a mirror */
  mirror(on: boolean) {
    this.table.root.scale.z = on ? -1 : 1
    this.home(true)
  }

  /** See bones and nerves through the skin; true when the bones are there to be seen */
  async see(on: boolean): Promise<boolean> {
    this.through = on
    this.aim()
    if (!on) return true
    return this.bones()
  }
  private boning: Promise<void> | null = null
  private async bones() {
    try {
      await (this.boning ??= makeBones().then((list) => { this.figure.addBones(list); this.draw() }))
      return true
    } catch {
      this.boning = null
      return false
    }
  }

  /** The skin clears for a nerve that is being looked at, and when it is asked for */
  private aim() {
    const pt = this.chosen === null ? null : POSITION_BY_ID.get(this.id)!.points[this.chosen]
    this.seenGoal = this.through || (pt?.nerve && this.lit === null) ? 1 : 0
    if (this.seenGoal) void this.bones()
    this.figure.mark((pt ? [pt] : POSITION_BY_ID.get(this.id)!.points).flatMap((p) => (p.nerve ?? []).map((id) => ({ id, side: p.one ? p.side : undefined }))))
    this.draw()
  }

  /** Colour only these points (a quiz), or all of them again */
  only(list: number[] | null) {
    this.lit = list
    this.aim()
    this.paint()
  }

  /** The table's own parts stay when the pillows and straps are put away */
  private reveal() {
    const { stuff } = this
    for (const [key, r] of this.ready) for (const p of r.pads) {
      p.mesh.visible = key === this.padKey && this.padsIn > 0 && (!this.brought || this.brought.has(p.tag)) && (this.padsOn || p.fixed || !!this.brought)
      const fresh = this.fresh.has(p.tag)
      p.mesh.material = p.tag === 'airway' ? stuff.hose : p.metal ? (fresh ? stuff.newHard : stuff.hard) : fresh ? stuff.newSoft : stuff.soft
    }
  }

  /** Go to one of the position's points, or back to the whole patient */
  choose(i: number | null) {
    this.chosen = i
    this.paint()
    this.aim()
    if (i === null) return this.home()
    const p = POSITION_BY_ID.get(this.id)!.points[i]
    this.look(p.spot, p.side, 128)
  }

  /** Turn to a place. `standing`: as someone beside the table sees it, not from underneath */
  private look(spot: SpotId, side: 'L' | 'R' | undefined, dist: number, standing = false) {
    const r = this.ready.get(this.key)!
    // Where it will be once the body lies still
    const { p, n } = this.placeOf(spot, side, r)
    const level = abs(n.y) > (standing ? 0.7 : 0.82)
    // Someone standing is at the side of the table, never straight in line with it
    const across = standing && abs(n.z) * 1.1 < abs(n.x) ? (abs(n.x) / 1.1) * (abs(n.z) > 0.12 ? Math.sign(n.z) : Math.sign(cos(this.goal.yaw)) || 1) : n.z
    const turn = level ? 0.5 * (Math.sign(this.goal.yaw) || 1) : atan2(n.x, across)
    this.whole = false
    this.goal = {
      // The short way round
      yaw: this.view.yaw + (((turn - this.view.yaw + PI) % (PI * 2)) + PI * 2) % (PI * 2) - PI,
      pitch: clamp(asin(clamp(n.y, -1, 1)) * 0.86 + (n.y >= 0 ? 0.16 : 0), standing ? 0.16 : -0.98, standing ? 0.7 : 1.15),
      dist: dist / min(1, this.camera.aspect * 1.05),
      at: p.clone().multiplyScalar(0.86).add(new T.Vector3(0, p.y * 0.14, 0)),
    }
    this.place(this.goal)
    this.table.root.updateWorldMatrix(true, true)
    const line = p.clone().sub(this.camera.position), far = line.length()
    this.ray.set(this.camera.position, line.normalize())
    this.ray.far = far - 1.5
    this.veilGoal = this.chosen !== null && this.ray.intersectObjects((this.ready.get(this.padKey)?.pads ?? []).filter((m) => m.mesh.visible).map((m) => m.mesh), false).length ? 1 : 0
    this.place(this.view)
    this.draw()
  }

  /** The whole patient again */
  home(now = false) {
    this.whole = true
    this.veilGoal = 0
    const r = this.ready.get(this.key)
    if (!r) return
    const [yaw, pitch] = ANGLE[this.id] ?? [0.42, 0.62], turned = this.table.root.scale.z < 0
    const middle = r.middle.clone(), outline = turned ? r.outline.map((p) => new T.Vector3(p.x, p.y, -p.z)) : r.outline
    if (turned) middle.z *= -1
    this.goal = { yaw, pitch, dist: 400, at: middle }
    this.goal.dist = this.fitted(outline, this.goal)
    if (now || this.still) this.view = { ...this.goal, at: this.goal.at.clone() }
    this.draw()
  }

  /** How high the calf and the ear are above the heart, as the patient lies now (cm) */
  heights(): Heights {
    const r = this.ready.get(this.key)!, lean = leaning(r.joints)
    const y = (bone: Bone, at: V3) => new T.Vector3(...apart(at)).applyMatrix4(r.frames[BONES.indexOf(bone)]).applyMatrix4(lean).y
    const heart = y('chest', [2, 126, 1])
    return { calf: y('calfL', [9.6, 31, -1]) - heart, ear: y('head', [8, 160, -1.2]) - heart }
  }

  // ── Getting a position ready ───────────────────────────────────────────────

  private prepare(key: string): Promise<Ready> {
    const had = this.ready.get(key)
    if (had) return Promise.resolve(had)
    let work = this.asked.get(key)
    if (!work) {
      work = this.workOut(key).finally(() => this.asked.delete(key))
      this.asked.set(key, work)
    }
    return work
  }

  private async workOut(key: string): Promise<Ready> {
    const id = positionOf(key), s = setupOf(key), stance = stanceFrom(s), own = !key.includes(':')
    const joints: Joints = { tilt: s.tilt, back: s.back, legs: s.legs, roll: s.roll ?? 0 }
    // Only the table leans differently: the body and the pads are the same
    const twin = (r: Ready, k: string) => positionOf(k) === id && r.joints.back === joints.back && r.joints.legs === joints.legs && flat(r.stance).every((n, i) => abs(n - flat(stance)[i]) < 1e-6)
    const same = [...this.ready].find(([k, r]) => twin(r, k) && (!own || !k.includes(':')))?.[1]
    let base: Pick<Ready, 'fit' | 'pads'>, body: T.Vector3[]
    if (same) {
      base = { fit: same.fit, pads: own ? same.pads.map((p) => this.pad(p, p.mesh.geometry)) : [] }
      const back = leaning(same.joints).invert()
      body = same.outline.map((p) => p.clone().applyMatrix4(back))
    } else {
      const made = await makeLaid(key)
      base = {
        fit: made.fit,
        pads: made.pads.map((p) => {
          const geo = new T.BufferGeometry()
          geo.setAttribute('position', new T.BufferAttribute(p.pos, 3))
          geo.setAttribute('normal', new T.BufferAttribute(p.normal, 3))
          geo.setAttribute('color', new T.BufferAttribute(p.color, p.color.length / (p.pos.length / 3)))
          geo.setIndex(new T.BufferAttribute(p.index, 1))
          return this.pad(p, geo)
        }),
      }
      body = Array.from({ length: made.outline.length / 3 }, (_, i) => new T.Vector3().fromArray(made.outline, i * 3))
    }
    const lean = leaning(joints), outline = body.map((p) => p.applyMatrix4(lean))
    const middle = new T.Box3().setFromPoints(outline).getCenter(new T.Vector3())
    middle.y -= 8
    const out: Ready = { stance, joints, open: !!s.open, expecting: id === 'cesarean', frames: bend(stance), middle, outline, ...base }
    this.ready.set(key, out)
    return out
  }

  private pad(p: Omit<Pad, 'mesh'>, geo: T.BufferGeometry): Pad {
    const mesh = new T.Mesh(geo, this.stuff.soft)
    mesh.receiveShadow = true
    mesh.castShadow = p.tag !== 'airway'
    mesh.visible = false
    mesh.matrixAutoUpdate = false
    this.table.top.add(mesh)
    return { mesh, tag: p.tag, metal: p.metal, fixed: p.fixed, ride: p.ride }
  }

  /** Bend the body, and take along the pads that ride on it */
  private bendTo(stance: Stance, joints: Joints, a: Fit[], b: Fit[], k: number) {
    this.stance = stance
    this.joints = joints
    this.table.set(joints)
    this.figure.pose(stance, a, b, k)
    const home = this.ready.get(this.padKey)
    if (!home) return
    const away = home.stance !== stance
    for (const p of home.pads) {
      // While the steps are played, what is bolted to the table waits where the body will come to it
      const b2 = p.ride && away && (!p.fixed || this.follow || p.tag === 'boards' || p.tag === 'airway') ? BONES.indexOf(p.ride) : -1
      if (b2 < 0) p.mesh.matrix.identity()
      else p.mesh.matrix.copy(home.frames[b2]).invert().premultiply(this.figure.frames[b2])
      p.mesh.matrixWorldNeedsUpdate = true
    }
  }

  private settle(r: Ready) {
    this.bendTo(r.stance, r.joints, r.fit, r.fit, 1)
  }

  private paint() {
    const p = POSITION_BY_ID.get(this.id)!
    this.figure.glow(p.points.flatMap((pt, i) => {
      if (this.lit ? !this.lit.includes(i) : this.brought && pt.spot !== this.lookAt) return []
      const s = SPOTS[pt.spot], on = this.chosen === i
      const k = this.chosen === null ? 0.88 : on ? 0.98 : 0.35
      const sides = pt.one || s.at[0] === 0 ? [pt.side] : (['L', 'R'] as const)
      return sides.map((side) => ({ at: sided(s.at, side), r: s.r * (on ? 1.1 : 1), k, color: GLOW[pt.kind] }))
    }))
    this.draw()
  }

  /** The point of the skin that stands for a place, found once */
  private skinAt(spot: SpotId, side: 'L' | 'R' | undefined, expecting: boolean): [number, number] {
    const name = `${spot}${side ?? ''}${expecting}`
    let at = this.near.get(name)
    if (!at) this.near.set(name, at = nearest(worn(this.figure.parts, expecting), sided(SPOTS[spot].at, side)))
    return at
  }

  /** A place on the skin in the room: as it is now, or as it will be in another way of lying */
  private placeOf(spot: SpotId, side?: 'L' | 'R', r?: Ready, frames = packed(r ? r.frames : this.figure.frames)) {
    const [part, i] = this.skinAt(spot, side, (r ?? this.ready.get(this.key)!).expecting)
    const { p, n } = this.figure.at(part, i, frames, r?.fit)
    if (r) {
      const m = leaning(r.joints)
      if (this.table.root.scale.z < 0) m.premultiply(new T.Matrix4().makeScale(1, 1, -1))
      return { p: p.applyMatrix4(m), n: n.transformDirection(m) }
    }
    return { p: p.applyMatrix4(this.table.top.matrixWorld), n: n.transformDirection(this.table.top.matrixWorld) }
  }

  /** What a finger touched: the bent skin is worked out only now */
  private touched?: { key: string; body: T.Mesh; rest: Float32Array }
  private tap(x: number, y: number) {
    const r = this.ready.get(this.key)
    if (!this.onTap || !r || this.from) return
    if (this.touched?.key !== this.key) {
      const parts = worn(this.figure.parts, r.expecting), at = laid(parts, r.stance, r.fit)
      const join = (list: Float32Array[]) => { const out = new Float32Array(list.reduce((n, a) => n + a.length, 0)); let n = 0; for (const a of list) { out.set(a, n); n += a.length } return out }
      const index: number[] = []
      let base = 0
      parts.forEach((p) => { if (!p) return; for (const i of p.index) index.push(i + base); base += p.rest.length / 3 })
      const geo = new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(join(at), 3)).setIndex(index)
      this.touched?.body.geometry.dispose()
      this.touched = { key: this.key, body: new T.Mesh(geo, new T.MeshBasicMaterial({ side: T.DoubleSide })), rest: join(parts.map((p) => p?.rest ?? new Float32Array(0))) }
    }
    const { body, rest } = this.touched!
    this.table.top.updateWorldMatrix(true, false)
    body.matrixWorld.copy(this.table.top.matrixWorld)
    const box = this.canvas.getBoundingClientRect()
    this.ray.setFromCamera(new T.Vector2(((x - box.left) / box.width) * 2 - 1, 1 - ((y - box.top) / box.height) * 2), this.camera)
    this.ray.far = Infinity
    const hits = this.ray.intersectObject(body, false)
    // Through an arm or a leg to its other side, but not through the head or the trunk
    const at = hits.filter((h) => h.distance - hits[0].distance < 13).map((h) => new T.Vector3().fromArray(rest, h.face!.a * 3))
    const frames = packed(this.figure.frames), eye = new T.Vector3()
    // How far from the finger a place is on the picture, when it faces the viewer: a finger is wide
    const off = (spot: SpotId, side?: 'L' | 'R') => {
      const { p, n } = this.placeOf(spot, side, undefined, frames)
      if (eye.copy(this.camera.position).sub(p).normalize().dot(n) < 0) return Infinity
      p.addScaledVector(n, 1.2).project(this.camera)
      return Math.hypot(((p.x + 1) / 2) * box.width - (x - box.left), ((1 - p.y) / 2) * box.height - (y - box.top))
    }
    let found: number | null = null, least = Infinity
    POSITION_BY_ID.get(this.id)!.points.forEach((pt, i) => {
      const s = SPOTS[pt.spot]
      for (const side of pt.one || s.at[0] === 0 ? [pt.side] : (['L', 'R'] as const)) {
        const spot = new T.Vector3(...apart(sided(s.at, side)))
        const d = min(...at.map((p) => p.distanceTo(spot) / (s.r + 3.5)), off(pt.spot, side) / 18)
        // Where two points overlap, the one not found yet
        const far = d + (this.lit?.includes(i) ? 1 : 0)
        if (d < 1 && far < least) { least = far; found = i }
      }
    })
    if (hits.length || found !== null) this.onTap(found, x - box.left, y - box.top)
  }

  // ── Camera ─────────────────────────────────────────────────────────────────

  private place(v: View) {
    this.camera.position.set(sin(v.yaw) * cos(v.pitch), sin(v.pitch), cos(v.yaw) * cos(v.pitch)).multiplyScalar(v.dist).add(v.at)
    this.camera.lookAt(v.at)
    this.camera.updateMatrixWorld()
  }

  /** How far away all of these are in the picture */
  private fitted(points: T.Vector3[], v: View): number {
    const p = new T.Vector3(), top = 1 - (2 * HEADROOM) / this.size.h
    let lo = 120, hi = 1100
    for (let i = 0; i < 16; i++) {
      const dist = (lo + hi) / 2
      this.place({ ...v, dist })
      let out = 0
      for (const q of points) {
        p.copy(q).project(this.camera)
        out = max(out, abs(p.x) / 0.92, p.y / top, -p.y / 0.9)
      }
      if (out > 1) lo = dist
      else hi = dist
    }
    return hi
  }

  private handle() {
    const c = this.canvas, on = new Map<number, { x: number; y: number }>()
    const spread = () => { const [a, b] = [...on.values()]; return Math.hypot(a.x - b.x, a.y - b.y) }
    let gap = 0, down = { x: 0, y: 0, at: 0 }
    c.addEventListener('pointerdown', (e) => {
      c.setPointerCapture(e.pointerId)
      down = on.size ? { ...down, at: 0 } : { x: e.clientX, y: e.clientY, at: e.timeStamp }
      on.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (on.size === 2) gap = spread()
    })
    c.addEventListener('pointermove', (e) => {
      const p = on.get(e.pointerId)
      if (!p) return
      const dx = e.clientX - p.x, dy = e.clientY - p.y
      p.x = e.clientX
      p.y = e.clientY
      if (on.size === 1) this.turn(-dx * 0.0085, dy * 0.0075)
      else if (on.size === 2) {
        const now = spread()
        this.zoom(gap / (now || 1))
        gap = now
      }
    })
    const end = (e: PointerEvent) => on.delete(e.pointerId)
    c.addEventListener('pointerup', (e) => {
      end(e)
      if (e.timeStamp - down.at < 450 && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 9) this.tap(e.clientX, e.clientY)
    })
    c.addEventListener('pointercancel', end)
    c.addEventListener('wheel', (e) => {
      // A plain wheel scrolls the page; a pinch on a trackpad arrives as a wheel with ctrl
      if (!e.ctrlKey) return
      e.preventDefault()
      this.zoom(exp(e.deltaY * 0.01))
    }, { passive: false })
  }

  turn(yaw: number, pitch: number) {
    this.whole = false
    this.goal.yaw += yaw
    this.goal.pitch = clamp(this.goal.pitch + pitch, -1.25, 1.45)
    this.onTurn?.()
    this.draw()
  }

  zoom(k: number) {
    this.whole = false
    this.goal.dist = clamp(this.goal.dist * k, 70, 900)
    this.onTurn?.()
    this.draw()
  }

  // ── Drawing ────────────────────────────────────────────────────────────────

  private resize() {
    if (!this.host) return
    const w = this.host.clientWidth, h = this.host.clientHeight
    if (!w || !h) return
    this.size = { w, h }
    this.renderer.setPixelRatio(min(window.devicePixelRatio || 1, 2))
    this.renderer.setSize(w, h)
    this.camera.aspect = w / h
    // What is looked at stands in the middle of the part that is free
    this.camera.setViewOffset(w, h, 0, 0.025 * h - HEADROOM / 2, w, h)
    this.camera.updateProjectionMatrix()
    if (this.whole) this.home(true)
    // Setting the size wipes the picture: draw at once, or it blinks
    this.frame(performance.now())
  }

  private draw() {
    if (this.raf || !this.host) return
    this.last = performance.now()
    this.raf = requestAnimationFrame((t) => this.frame(t))
  }

  private frame(now: number) {
    cancelAnimationFrame(this.raf)
    this.raf = 0
    const r = this.ready.get(this.key)
    if (!r || !this.host) return
    const dt = clamp((now - this.last) / 1000, 0, 0.1)
    this.last = now
    let busy = false

    if (this.from) {
      const { from } = this
      const k = clamp((now - from.at) / from.time), e = smooth(0, 1, k)
      if (k < 1) {
        const joints = Object.fromEntries(JOINTS.map((j) => [j, mix(from.joints[j], r.joints[j], e)])) as unknown as Joints
        this.bendTo(between(from.stance, r.stance, e), joints, from.fit, r.fit, e)
      } else {
        this.from = null
        this.settle(r)
        this.padsIn = max(this.padsIn, 0.001)
        this.reveal()
      }
      busy = true
    } else if (this.padsIn < 1 || this.freshIn < 1) {
      this.padsIn = min(1, this.padsIn + dt * 3.2)
      this.freshIn = min(1, this.freshIn + dt * 2.2)
      busy = true
    }

    const { view, goal } = this, f = this.still ? 1 : 1 - exp(-dt * 7.5)
    view.yaw = mix(view.yaw, goal.yaw, f)
    view.pitch = mix(view.pitch, goal.pitch, f)
    view.dist = mix(view.dist, goal.dist, f)
    view.at.lerp(goal.at, f)
    const far = abs(view.yaw - goal.yaw) + abs(view.pitch - goal.pitch) + abs(view.dist / goal.dist - 1) + view.at.distanceTo(goal.at) / 100
    if (far > 0.0015) busy = true
    this.place(view)

    // From below, the table turns to glass
    this.table.top.updateWorldMatrix(true, false)
    const eye = this.table.top.worldToLocal(this.camera.position.clone())
    const under = smooth(6, -34, eye.y)
    this.veil = this.still ? this.veilGoal : mix(this.veil, this.veilGoal, f)
    if (abs(this.veil - this.veilGoal) > 0.01) busy = true
    this.table.clear(under)
    const { stuff } = this, shade = mix(1, 0.2, max(under, this.veil))
    for (const [m, o] of [[stuff.soft, this.padsIn], [stuff.hard, this.padsIn], [stuff.newSoft, min(this.padsIn, this.freshIn)], [stuff.newHard, min(this.padsIn, this.freshIn)]] as const) {
      m.opacity = o * shade
      m.depthWrite = m.opacity > 0.6
    }
    stuff.hose.opacity = this.padsIn * (1 - this.seen)
    for (const m of [stuff.newSoft, stuff.newHard]) {
      m.emissive.set('#ffd23f')
      m.emissiveIntensity = this.brought ? 0.16 + 0.5 * sin(PI * min(1, this.freshIn)) : 0
    }
    this.seen = this.still ? this.seenGoal : mix(this.seen, this.seenGoal, f)
    if (abs(this.seen - this.seenGoal) > 0.01) busy = true
    else this.seen = this.seenGoal
    this.figure.see(this.seen)
    this.lamp.position.copy(this.camera.position)
    this.lamp.target.position.copy(view.at)
    this.lamp.intensity = mix(0.55, 3.6, under)
    this.renderer.render(this.scene, this.camera)
    this.tell()
    if (busy) this.draw()
  }

  private tell() {
    if (!this.onDraw) return
    const { w, h } = this.size, to = new T.Vector3(), frames = packed(this.figure.frames)
    this.onDraw(POSITION_BY_ID.get(this.id)!.points.map((pt) => {
      const { p, n } = this.placeOf(pt.spot, pt.side, undefined, frames)
      const front = to.copy(this.camera.position).sub(p).normalize().dot(n) > -0.12
      p.addScaledVector(n, 1.2).project(this.camera)
      return { x: ((p.x + 1) / 2) * w, y: ((1 - p.y) / 2) * h, front }
    }))
  }

  /** For checks: the picture as it is now */
  shot(): string {
    this.frame(performance.now())
    this.renderer.render(this.scene, this.camera)
    return this.canvas.toDataURL('image/png')
  }
}

let one: Promise<Theatre> | null = null
/** The one theatre, made the first time it is needed */
export function theTheatre(): Promise<Theatre> {
  one ??= Promise.resolve().then(() => new Theatre().build())
  one.catch(() => { one = null })
  return one
}
