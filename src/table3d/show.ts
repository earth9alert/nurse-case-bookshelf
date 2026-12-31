import * as T from 'three'
import { FOOTPRINT } from '../data/traySizes'
import { theStage, type Show, type Stage, type View } from '../stage3d/stage'
import { ALL, freeSpot, inRows, SURFACES, type Place, type Places, type Surface } from '../utils/table'
import { SurgeonHand } from './hand'
import { instrument, modelOf, type ModelId } from './models'

/** The draped tables with the instruments on them, the tray of the game with the surgeon's hand, and one instrument up close */

const { PI, sin, cos, min, max, hypot, abs, exp } = Math
const clamp = (v: number, a = 0, b = 1) => min(max(v, a), b)
const ease = (k: number) => { const t = clamp(k); return t * t * (3 - 2 * t) }

/** Where the middle of each table is */
const AT: Record<Surface, T.Vector3> = { back: new T.Vector3(0, 0, -27), mayo: new T.Vector3(0, 5, 28) }
export type Focus = 'both' | Surface

interface Item {
  id: ModelId
  root: ReturnType<typeof instrument>
  /** Turned about its middle: the model's own middle is its joint */
  shift: number
  at: T.Vector3
  goal: T.Vector3
  yaw: number
  goalYaw: number
  open: number
  goalOpen: number
  shake: number
}

/** The weave of the cloth, and the creases it was folded along when it was packed */
let weave: T.CanvasTexture | null = null
function clothMap(): T.CanvasTexture {
  if (weave) return weave
  const n = 512, c = document.createElement('canvas'), g = c.getContext('2d')!
  c.width = c.height = n
  g.fillStyle = '#808080'
  g.fillRect(0, 0, n, n)
  for (let i = 0; i < 9000; i++) {
    const v = 116 + ((i * 7919) % 25)
    g.fillStyle = `rgba(${v},${v},${v},0.5)`
    g.fillRect((i * 131) % n, (i * 2741) % n, i % 2 ? 5 : 1, i % 2 ? 1 : 5)
  }
  for (const [at, up] of [[n / 2, 1], [n - 1, 0]]) for (const turn of [0, 1]) {
    const s = turn ? g.createLinearGradient(0, at - 5, 0, at + 5) : g.createLinearGradient(at - 5, 0, at + 5, 0)
    s.addColorStop(0, 'rgba(128,128,128,0)')
    s.addColorStop(0.5, up ? 'rgba(210,210,210,0.9)' : 'rgba(50,50,50,0.9)')
    s.addColorStop(1, 'rgba(128,128,128,0)')
    g.fillStyle = s
    if (turn) g.fillRect(0, at - 5, n, 10)
    else g.fillRect(at - 5, 0, 10, n)
  }
  weave = new T.CanvasTexture(c)
  weave.wrapS = weave.wrapT = T.RepeatWrapping
  weave.anisotropy = 8
  return weave
}

/** A table under a sheet: flat on top, falling in folds round the edge */
function drape(w: number, d: number, fall: number, color: string): T.Mesh {
  const round = 1.6, corner = 3, U = 150, V = 26, pos: number[] = [], index: number[] = []
  const iw = w / 2 - corner, id = d / 2 - corner
  const rim = 4 * (iw + id) + 2 * PI * corner
  // Round the edge of the table, with its outward direction
  const edge = (s: number): [number, number, number, number] => {
    let k = ((s % rim) + rim) % rim
    const arc = (PI / 2) * corner
    for (const [len, x, z, ux, uz] of [[2 * iw, -iw, id + corner, 1, 0], [2 * id, iw + corner, id, 0, -1], [2 * iw, iw, -id - corner, -1, 0], [2 * id, -iw - corner, -id, 0, 1]] as const) {
      if (k < len) return [x + ux * k, z + uz * k, -uz, ux]
      k -= len
      if (k < arc) {
        const a = k / corner, nx = -uz, nz = ux, cx = x + ux * len - nx * corner, cz = z + uz * len - nz * corner
        const ox = nx * cos(a) + ux * sin(a), oz = nz * cos(a) + uz * sin(a)
        return [cx + ox * corner, cz + oz * corner, ox, oz]
      }
      k -= arc
    }
    return [0, 0, 0, 1]
  }
  pos.push(0, 0, 0)
  for (let j = 0; j <= V; j++) for (let i = 0; i < U; i++) {
    const s = (i / U) * rim, [x, z, nx, nz] = edge(s)
    if (j < 5) {
      // The top itself, with rings of its own so that the light runs over it softly
      const k = (j + 1) / 5.6
      pos.push(x * k, 0, z * k)
      continue
    }
    const down = ((j - 5) / (V - 5)) * (fall + round), bend = min(down / round, PI / 2)
    const low = max(0, down - round * (PI / 2)), wave = (low / fall) * (0.9 * sin(s * 0.52) + 0.55 * sin(s * 1.13 + 1.2)) + low * 0.07
    pos.push(x + nx * (sin(bend) * round - round * 0.4 + wave), -(1 - cos(bend)) * round - low, z + nz * (sin(bend) * round - round * 0.4 + wave))
  }
  for (let i = 0; i < U; i++) index.push(0, 1 + i, 1 + ((i + 1) % U))
  for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) {
    const a = 1 + j * U + i, b = 1 + j * U + ((i + 1) % U), c = a + U, e = b + U
    index.push(a, c, b, b, c, e)
  }
  const geo = new T.BufferGeometry(), uv: number[] = []
  // One fold of the pack is 26 cm; what hangs down goes on in the same measure
  for (let i = 0; i < pos.length; i += 3) uv.push((pos[i] - Math.sign(pos[i]) * pos[i + 1]) / 26 + 0.25, (pos[i + 2] - Math.sign(pos[i + 2]) * pos[i + 1]) / 26 + 0.25)
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(index)
  geo.computeVertexNormals()
  const mesh = new T.Mesh(geo, new T.MeshPhysicalMaterial({ color, roughness: 0.95, bumpMap: clothMap(), bumpScale: 1.6, sheen: 0.3, sheenColor: new T.Color('#6fb3bd'), side: T.DoubleSide }))
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}

/** A soft light under an instrument */
function halo(): T.Mesh<T.PlaneGeometry, T.ShaderMaterial> {
  const mesh = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { color: { value: new T.Color('#ffd66b') }, halfSize: { value: new T.Vector2(5, 2) }, k: { value: 0 } },
    vertexShader: 'varying vec2 p; uniform vec2 halfSize; void main() { p = position.xy * 2.0 * (halfSize + 1.8); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 0.0, 1.0); }',
    fragmentShader: 'varying vec2 p; uniform vec2 halfSize; uniform vec3 color; uniform float k; void main() { vec2 q = abs(p) - halfSize + 0.6; float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 1.5; float line = 1.0 - smoothstep(0.0, 0.24, abs(d) - 0.08); float fill = 1.0 - smoothstep(-1.2, 0.1, d); gl_FragColor = vec4(color, k * max(line, fill * 0.2)); }',
  }))
  mesh.rotation.order = 'YXZ'
  mesh.rotation.x = -PI / 2
  mesh.frustumCulled = false
  mesh.visible = false
  return mesh
}

type Pass = { id: ModelId; k: number; from: T.Vector3; fromYaw: number; done: () => void }

export class TableShow implements Show {
  readonly root = new T.Group()
  readonly near = 4
  readonly far = 700
  readonly light = { from: [-55, 150, 62] as [number, number, number], reach: 86, key: 2.9, around: 0.5 }
  readonly pitch: [number, number] = [0.25, 1.52]

  mode: 'arrange' | 'game' | 'close' = 'arrange'
  focus: Focus = 'both'
  onPick: ((id: ModelId | null) => void) | null = null
  onPlace: ((id: ModelId, place: Place) => void) | null = null
  onAway: ((away: boolean) => void) | null = null
  /** Where the names go on the picture */
  onTags: ((tags: { id: ModelId; x: number; y: number }[]) => void) | null = null

  private items = new Map<ModelId, Item>()
  private tables: Record<Surface, T.Mesh>
  private tray: T.Mesh | null = null
  private traySize = { w: 40, d: 46 }
  private hand = new SurgeonHand()
  private reach = 0
  private reachGoal = 0
  private pass: Pass | null = null
  private halo = halo()
  private lit: { id: ModelId; k: number; goal: number } | null = null
  private places: Places | null = null
  private picked: ModelId | null = null
  private held: { id: ModelId; dx: number; dz: number; moved: boolean } | null = null
  private up: ModelId[] = []
  private t = 0

  constructor() {
    this.tables = { back: drape(SURFACES.back.w, SURFACES.back.d, 15, '#1f5f6c'), mayo: drape(SURFACES.mayo.w, SURFACES.mayo.d, 12, '#2a6f7b') }
    for (const on of ['back', 'mayo'] as const) { this.tables[on].position.copy(AT[on]); this.root.add(this.tables[on]) }
    this.root.add(this.hand.root, this.halo)
    this.hand.root.visible = false
  }

  private item(id: ModelId): Item {
    let it = this.items.get(id)
    if (!it) {
      const stage = theStage(), [back, tip] = FOOTPRINT[id], root = new T.Group() as Item['root'], body = instrument(id, stage.steel, stage.cloth)
      body.position.x = -(back + tip) / 2
      root.add(body)
      root.open = body.open
      it = { id, root, shift: 0, at: new T.Vector3(), goal: new T.Vector3(), yaw: 0, goalYaw: 0, open: 0, goalOpen: 0, shake: 0 }
      this.items.set(id, it)
      this.root.add(root)
    }
    return it
  }
  private only(ids: ModelId[]) {
    for (const [id, it] of this.items) it.root.visible = ids.includes(id)
    for (const id of ids) this.item(id).root.visible = true
  }
  private send(id: ModelId, x: number, y: number, z: number, turn: number, now = false) {
    const it = this.item(id)
    it.goal.set(x, y, z)
    // The short way round
    const want = (turn * PI) / 180
    it.goalYaw = it.yaw + Math.atan2(sin(want - it.yaw), cos(want - it.yaw))
    if (now) { it.at.copy(it.goal); it.yaw = it.goalYaw }
  }

  // ── The two tables ─────────────────────────────────────────────────────────

  arrange(places: Places, focus: Focus, picked: ModelId | null) {
    const came = this.mode !== 'arrange' || !this.places
    this.mode = 'arrange'
    this.places = places
    this.focus = focus
    this.picked = picked
    this.pass = null
    this.setTray(null)
    this.reach = this.reachGoal = 0
    this.hand.root.visible = false
    this.tables.back.visible = this.tables.mayo.visible = true
    this.only(ALL)
    for (const id of ALL) {
      const p = places[id], c = AT[p.on]
      if (this.held?.id !== id) this.send(id, c.x + p.x, c.y + (picked === id ? 1.1 : 0), c.z + p.z, p.turn, came)
      this.item(id).goalOpen = 0
    }
    this.light1(picked, '#ffe08a')
    this.look(came)
  }

  // ── The game ───────────────────────────────────────────────────────────────

  deal(ids: ModelId[], aspect: number) {
    this.mode = 'game'
    this.picked = null
    const half = Math.ceil(ids.length / 2), rows = aspect < 1.5 ? [ids.slice(0, half), ids.slice(half)] : [ids]
    // Spread out as wide as the picture allows, so that a finger finds one at a time (31: the hand and the tray's edges)
    const tight = inRows(rows, 1.7), room = (tight.d + 31) * aspect * 0.8 - 7 - tight.w
    const { places, w, d } = inRows(rows, 1.7 + min(4, max(0, room / (rows[0].length - 1 || 1))))
    this.setTray({ w: max(30, w + 7), d: d + 7 })
    this.tables.back.visible = this.tables.mayo.visible = false
    this.only(ids)
    for (const [id, p] of places) { this.send(id, p.x, 0, p.z, p.turn, true); this.item(id).goalOpen = 0 }
    this.pass = null
    this.reach = this.reachGoal = 0
    this.hand.root.visible = true
    this.hand.urge = 0
    this.light1(null)
    this.look(true)
  }
  /** Held out, or drawn back */
  ask(on: boolean) { this.reachGoal = on ? 1 : 0; this.hand.urge = 0; theStage().draw() }
  urge(k: number) {
    if (abs(this.hand.urge - k) < 0.02 && (k > 0) === (this.hand.urge > 0)) return
    this.hand.urge = k
    theStage().draw()
  }
  /** Into the surgeon's hand, away with it, and back to its place */
  give(id: ModelId, done: () => void) {
    const it = this.item(id)
    this.light1(null)
    this.hand.urge = 0
    this.pass = { id, k: 0, from: it.at.clone(), fromYaw: it.yaw, done }
    theStage().draw()
  }
  wrong(id: ModelId) { this.item(id).shake = 1; theStage().draw() }
  /** Shows which one it would have been */
  show1(id: ModelId | null) { this.light1(id, '#ffe08a'); theStage().draw() }

  // ── Up close ───────────────────────────────────────────────────────────────

  close(ids: ModelId[], open: boolean) {
    const same = this.mode === 'close' && ids.join() === this.up.join()
    this.mode = 'close'
    this.picked = null
    this.up = ids
    /** Room on both sides, also with the handles apart */
    const room = (id: ModelId) => (modelOf(id).open ? FOOTPRINT[id][2] * 1.9 : max(FOOTPRINT[id][2], 1.7))
    const wide = max(...ids.map((id) => FOOTPRINT[id][1] - FOOTPRINT[id][0])), deep = ids.reduce((n, id) => n + room(id) * 2, 0) + 3 * (ids.length - 1)
    if (!same) {
      this.setTray({ w: wide + 9, d: deep + 9 })
      this.tables.back.visible = this.tables.mayo.visible = false
      this.pass = null
      this.reach = this.reachGoal = 0
      this.hand.root.visible = false
      this.only(ids)
      let z = -deep / 2
      for (const id of ids) {
        const h = room(id)
        // The tips stand in one line, where they can be compared
        this.send(id, wide / 2 - (FOOTPRINT[id][1] - FOOTPRINT[id][0]) / 2, 0, z + h, 0, true)
        z += h * 2 + 3
      }
      this.light1(null)
    }
    for (const id of ids) this.item(id).goalOpen = open ? 1 : 0
    this.look(!same)
  }
  private setTray(size: { w: number; d: number } | null) {
    if (this.tray) { this.root.remove(this.tray); this.tray.geometry.dispose(); (this.tray.material as T.Material).dispose(); this.tray = null }
    if (!size) return
    this.traySize = size
    this.tray = drape(size.w, size.d, 9, '#2a6f7b')
    this.root.add(this.tray)
  }

  private light1(id: ModelId | null, color = '#ffe08a') {
    if (id) {
      this.lit = { id, k: this.lit?.id === id ? this.lit.k : 0, goal: 0.85 }
      const [back, tip, half] = FOOTPRINT[id], u = this.halo.material.uniforms
      u.color.value.set(color)
      u.halfSize.value.set((tip - back) / 2, half)
    } else if (this.lit) this.lit.goal = 0
  }

  // ── What the stage asks ────────────────────────────────────────────────────

  private look(jump: boolean) {
    const stage = theStage()
    if (jump) stage.home(true)
    else stage.follow()
    stage.draw()
  }

  home(aspect: number): View {
    const stage = theStage(), v = (at: T.Vector3, pitch: number): View => ({ yaw: 0, pitch, dist: 120, at })
    const corners = (c: T.Vector3, w: number, d: number, y = 0) => [-1, 1].flatMap((a) => [-1, 1].map((b) => new T.Vector3(c.x + (a * w) / 2, c.y + y, c.z + (b * d) / 2)))
    let view: View, points: T.Vector3[], room: [number, number] = [0.97, 0.94]
    if (this.mode === 'arrange') {
      const { back, mayo } = SURFACES
      if (this.focus === 'both') {
        view = v(new T.Vector3(0, 1, aspect < 1.2 ? 1 : 3), aspect < 1.2 ? 1.12 : 0.95)
        points = [...corners(AT.back, back.w, back.d), ...corners(AT.mayo, mayo.w, mayo.d)]
      } else {
        const s = SURFACES[this.focus]
        view = v(AT[this.focus].clone(), 1.16)
        points = corners(AT[this.focus], s.w, s.d)
      }
    } else if (this.mode === 'game') {
      const { w, d } = this.traySize
      view = v(new T.Vector3(0, 0, -6.5), 1.2)
      points = [...corners(new T.Vector3(), w, d), new T.Vector3(0, 6, -d / 2 - 19)]
      room = [0.99, 0.97]
    } else {
      const { w, d } = this.traySize
      view = v(new T.Vector3(0, 0.5, 0), 0.92)
      points = corners(new T.Vector3(), w - 6, d - 5, 1)
    }
    view.dist = stage.fit(points, view, room)
    return view
  }

  moved(away: boolean) { this.onAway?.(away) }

  /** The instrument under a finger, by where it lies on the cloth */
  private under(x: number, y: number, stage: Stage): { id: ModelId; p: T.Vector3 } | null {
    const ray = stage.aim(x, y).ray, px = (2 * stage.camera.position.length() * Math.tan((stage.camera.fov * PI) / 360)) / stage.size.h
    let best: { id: ModelId; p: T.Vector3 } | null = null, least = max(1.2, px * 13)
    for (const [id, it] of this.items) {
      if (!it.root.visible || this.pass?.id === id) continue
      const p = ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), -(it.at.y + modelOf(id).box.y * 0.4)), new T.Vector3())
      if (!p) continue
      const [back, tip, half] = FOOTPRINT[id], dx = p.x - it.at.x, dz = p.z - it.at.z, c = cos(it.yaw), s = -sin(it.yaw)
      const along = max(0, abs(dx * c + dz * s) - (tip - back) / 2), across = max(0, abs(dz * c - dx * s) - half)
      // Of two that are both under the finger, the slimmer one is meant
      const off = hypot(along, across) + (along + across ? 0 : -1 + half * 0.05)
      if (off < least) { least = off; best = { id, p } }
    }
    return best
  }

  grab(x: number, y: number, stage: Stage): boolean {
    if (this.mode !== 'arrange') return false
    const hit = this.under(x, y, stage)
    if (!hit) return false
    const it = this.item(hit.id)
    this.held = { id: hit.id, dx: it.at.x - hit.p.x, dz: it.at.z - hit.p.z, moved: false }
    return true
  }
  drag(x: number, y: number, stage: Stage) {
    const { held } = this
    if (!held) return
    const it = this.item(held.id)
    const p = stage.aim(x, y).ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), -5), new T.Vector3())
    if (!p) return
    if (!held.moved) { held.moved = true; this.light1(held.id) }
    it.goal.set(clamp(p.x + held.dx, -60, 60), 10, clamp(p.z + held.dz, -64, 60))
    stage.draw()
  }
  drop(_x: number, _y: number, stage: Stage, cancelled: boolean) {
    const { held, places } = this
    this.held = null
    if (!held || !places || !held.moved) return
    const it = this.item(held.id), was = places[held.id]
    if (cancelled) { this.send(held.id, AT[was.on].x + was.x, AT[was.on].y, AT[was.on].z + was.z, was.turn); stage.draw(); return }
    const line = (AT.back.z + SURFACES.back.d / 2 + AT.mayo.z - SURFACES.mayo.d / 2) / 2
    const on: Surface = it.goal.z > line ? 'mayo' : 'back', c = AT[on]
    this.onPlace?.(held.id, freeSpot(held.id, { on, x: it.goal.x - c.x, z: it.goal.z - c.z, turn: was.turn }, places))
  }
  tap(x: number, y: number, stage: Stage) {
    if (this.mode === 'close') return
    this.onPick?.(this.under(x, y, stage)?.id ?? null)
  }

  tick(dt: number, stage: Stage): boolean {
    let busy = false
    this.t += dt
    const k = stage.still ? 1 : 1 - exp(-dt * 13)
    for (const [id, it] of this.items) {
      if (!it.root.visible) continue
      if (this.pass?.id !== id) {
        it.at.lerp(it.goal, k)
        it.yaw += (it.goalYaw - it.yaw) * k
        if (it.at.distanceTo(it.goal) + abs(it.goalYaw - it.yaw) * 4 > 0.02) busy = true
      }
      it.open += (it.goalOpen - it.open) * (stage.still ? 1 : 1 - exp(-dt * 6))
      if (abs(it.goalOpen - it.open) > 0.004) busy = true
      it.root.open?.(it.open)
      let side = 0
      if (it.shake > 0) { it.shake = max(0, it.shake - dt * 2.4); side = sin(it.shake * 26) * 0.7 * it.shake; busy = true }
      it.root.position.set(it.at.x + side, it.at.y + 0.05, it.at.z)
      it.root.rotation.y = it.yaw
    }
    if (this.mode === 'game') busy = this.tickHand(dt, stage) || busy
    if (this.lit) {
      const { lit } = this, it = this.item(lit.id)
      lit.k += (lit.goal - lit.k) * (stage.still ? 1 : 1 - exp(-dt * 9))
      const pulse = this.mode === 'game' && lit.goal ? 0.75 + 0.25 * sin(this.t * 5) : 1
      this.halo.visible = lit.k > 0.01
      this.halo.material.uniforms.k.value = lit.k * pulse
      const floor = this.mode === 'arrange' ? this.floorAt(it.at.z) : 0
      this.halo.position.set(it.at.x, floor + 0.12, it.at.z)
      this.halo.rotation.y = it.yaw
      if (abs(lit.goal - lit.k) > 0.01 || pulse !== 1) busy = true
      if (!lit.goal && lit.k < 0.01) this.lit = null
    } else this.halo.visible = false
    return busy
  }
  private floorAt(z: number) { return z > AT.mayo.z - SURFACES.mayo.d / 2 - 2 ? AT.mayo.y : 0 }

  private tickHand(dt: number, stage: Stage): boolean {
    const { hand, pass } = this, rest = -this.traySize.d / 2 - 17
    this.reach += (this.reachGoal - this.reach) * (stage.still ? 1 : 1 - exp(-dt * 7))
    let away = (1 - this.reach) * 40, busy = abs(this.reachGoal - this.reach) > 0.004
    let grip = 0.12
    if (pass) {
      pass.k += dt / 1.9
      const it = this.item(pass.id), fly = ease(pass.k / 0.24), leave = ease((pass.k - 0.34) / 0.3), back = ease((pass.k - 0.66) / 0.32)
      grip = 0.12 + 0.6 * ease((pass.k - 0.2) / 0.12) * (1 - ease((pass.k - 0.62) / 0.08))
      away = pass.k < 0.64 ? max(away, leave * 42) : 42
      const palm = new T.Vector3(0.6, 4.4, rest + 7.4 - away), lie = pass.fromYaw + Math.atan2(sin(0.5 - pass.fromYaw), cos(0.5 - pass.fromYaw))
      if (pass.k < 0.64) {
        it.at.lerpVectors(pass.from, palm, fly)
        it.at.y += sin(fly * PI) * 7
        it.yaw = pass.fromYaw + (lie - pass.fromYaw) * fly
      } else {
        it.at.lerpVectors(palm, it.goal, back)
        it.at.y += sin(back * PI) * 5
        it.yaw = lie + (it.goalYaw - lie) * back
      }
      if (pass.k >= 1) {
        this.pass = null
        this.reach = this.reachGoal = 0
        it.at.copy(it.goal)
        it.yaw = it.goalYaw
        queueMicrotask(pass.done)
      }
      busy = true
    }
    hand.grip += (grip - hand.grip) * (stage.still ? 1 : 1 - exp(-dt * 16))
    if (abs(grip - hand.grip) > 0.004) busy = true
    hand.root.position.set(0, 2.6, rest - away)
    hand.root.rotation.set(0.06, 0, 0)
    return hand.tick(dt) || busy
  }

  drawn(stage: Stage) {
    if (!this.onTags) return
    const ids = this.mode === 'close' ? this.up : this.mode === 'arrange' && this.picked && !this.held ? [this.picked] : []
    this.onTags(ids.map((id) => {
      const it = this.item(id), half = FOOTPRINT[id][2]
      // Below the handles, also with these apart
      const at = this.mode === 'close' ? new T.Vector3(0, 0, it.at.z + max(half * (modelOf(id).open ? 1 + 0.9 * it.goalOpen : 1), 1.7) + 1.4) : new T.Vector3(it.at.x, it.at.y + 1, it.at.z - (abs(sin(it.yaw)) * (FOOTPRINT[id][1] - FOOTPRINT[id][0])) / 2 - half - 1)
      return { id, ...stage.spot(at) }
    }))
  }

  mount(host: HTMLElement) { theStage().mount(host, this) }
  unmount(host: HTMLElement) {
    this.onPick = this.onPlace = this.onAway = this.onTags = null
    this.held = null
    this.pass = null
    theStage().unmount(host)
  }
  get stage() { return theStage() }
}

let one: TableShow | null = null
export const theTable = (): TableShow => (one ??= new TableShow())

// ── Pictures for the lists ───────────────────────────────────────────────────

const pictures = new Map<ModelId, string>()
export const pictureOf = (id: ModelId): string | undefined => pictures.get(id)
/** A few at a time, so that the page stays quick while they are made */
export async function takePictures(ids: ModelId[], each: () => void, going: () => boolean) {
  const stage = theStage()
  for (const id of ids.filter((i) => !pictures.has(i))) {
    await new Promise((r) => setTimeout(r, 30))
    if (!going()) return
    const [back, tip, half] = FOOTPRINT[id], body = instrument(id, stage.steel, stage.cloth), size = max((tip - back) * 0.62, half * 2.3)
    body.position.x = -(back + tip) / 2
    const g = new T.Group()
    g.add(body)
    g.rotation.y = 0.62
    pictures.set(id, stage.portrait(g, { yaw: 0, pitch: 0.95, dist: size * 3.5, at: new T.Vector3(0, 0, 0) }, 144, 108))
    each()
  }
}
