import * as T from 'three'
import { steelRoom, studio } from './light'

/**
 * A small stage for things to look at from all sides: light, camera and fingers. It draws only
 * when something moves. One finger turns the picture, two zoom; a page may take the finger for
 * something of its own first. There is one stage for all pages that use it, since a phone lends
 * out only a few of these.
 */

const { PI, sin, cos, abs, min, max, exp, hypot } = Math
const clamp = (v: number, a = 0, b = 1) => min(max(v, a), b)

export interface View { yaw: number; pitch: number; dist: number; at: T.Vector3 }

/** What a page puts on the stage */
export interface Show {
  root: T.Object3D
  /** Where the camera stands when nobody has turned it */
  home(aspect: number): View
  near: number
  far: number
  /** The part of the room that throws shadows, and how strong they are on the floor */
  light: { from: [number, number, number]; reach: number; key?: number; around?: number }
  pitch?: [number, number]
  /** Before every picture; true while something is still moving */
  tick?(dt: number, stage: Stage): boolean
  /** After every picture, for markers in the page */
  drawn?(stage: Stage): void
  /** A finger went down: true when the page wants it for itself */
  grab?(x: number, y: number, stage: Stage, e: PointerEvent): boolean
  drag?(x: number, y: number, stage: Stage): void
  drop?(x: number, y: number, stage: Stage, cancelled: boolean): void
  tap?(x: number, y: number, stage: Stage): void
  /** The camera was turned by hand, or is home again */
  moved?(away: boolean): void
}

export class Stage {
  readonly canvas: HTMLCanvasElement
  readonly camera = new T.PerspectiveCamera(30, 1, 1, 1000)
  readonly ray = new T.Raycaster()
  size = { w: 1, h: 1 }
  /** Jump instead of glide */
  still = false
  /** Bright steel and white cloth, coloured per vertex */
  readonly steel = new T.MeshPhysicalMaterial({ vertexColors: true, color: '#d6dbdf', metalness: 1, roughness: 0.24, envMapIntensity: 1.15 })
  readonly cloth = new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.86, sheen: 0.35, sheenRoughness: 0.6 })

  private renderer: T.WebGLRenderer
  private scene = new T.Scene()
  private key = new T.DirectionalLight('#fff4e6', 2.1)
  private fill = new T.HemisphereLight('#eef6ff', '#b9a99a', 0.5)
  private show: Show | null = null
  private host: HTMLElement | null = null
  private watcher = new ResizeObserver(() => this.resize())
  private view: View = { yaw: 0, pitch: 0.6, dist: 100, at: new T.Vector3() }
  private goal: View = { yaw: 0, pitch: 0.6, dist: 100, at: new T.Vector3() }
  /** Nobody has turned the camera, so it may follow */
  private whole = true
  private raf = 0
  private last = 0

  constructor() {
    this.renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
    this.canvas = this.renderer.domElement
    this.renderer.toneMapping = T.NeutralToneMapping
    this.renderer.toneMappingExposure = 1.02
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = T.PCFShadowMap
    this.lightUp()
    this.key.castShadow = true
    this.key.shadow.mapSize.set(2048, 2048)
    this.key.shadow.radius = 3
    this.scene.add(this.key, this.key.target, this.fill)
    this.canvas.addEventListener('webglcontextrestored', () => { this.lightUp(); this.draw() })
    this.handle()
  }

  private lightUp() {
    this.scene.environment = studio(this.renderer)
    this.steel.envMap = steelRoom(this.renderer)
  }

  mount(host: HTMLElement, show: Show) {
    if (this.show) this.scene.remove(this.show.root)
    this.show = show
    this.host = host
    this.scene.add(show.root)
    const { light } = show, s = this.key.shadow
    this.key.position.set(...light.from)
    this.key.intensity = light.key ?? 2.1
    this.scene.environmentIntensity = light.around ?? 0.62
    const far = hypot(...light.from)
    Object.assign(s.camera, { left: -light.reach, right: light.reach, top: light.reach, bottom: -light.reach, near: far * 0.4, far: far * 1.8 })
    s.camera.updateProjectionMatrix()
    s.bias = -0.0004
    s.normalBias = light.reach / 420
    this.camera.near = show.near
    this.camera.far = show.far
    host.prepend(this.canvas)
    this.watcher.disconnect()
    this.watcher.observe(host)
    this.whole = true
    this.resize()
    this.home(true)
  }

  unmount(host: HTMLElement) {
    if (this.host !== host) return
    this.watcher.disconnect()
    this.canvas.remove()
    if (this.show) this.scene.remove(this.show.root)
    this.show = null
    this.host = null
    cancelAnimationFrame(this.raf)
    this.raf = 0
  }

  // ── Camera ─────────────────────────────────────────────────────────────────

  /** Back to where the page wants the camera */
  home(now = false) {
    if (!this.show) return
    this.whole = true
    this.goal = this.show.home(this.camera.aspect)
    if (now || this.still) this.view = { ...this.goal, at: this.goal.at.clone() }
    this.show.moved?.(false)
    this.draw()
  }
  /** The page has something else to look at; ignored while a finger has turned the camera */
  follow() {
    if (this.whole && this.show) this.goal = this.show.home(this.camera.aspect)
    this.draw()
  }

  turn(yaw: number, pitch: number) {
    const [lo, hi] = this.show?.pitch ?? [-0.2, 1.5]
    this.whole = false
    this.goal.yaw += yaw
    this.goal.pitch = clamp(this.goal.pitch + pitch, lo, hi)
    this.show?.moved?.(true)
    this.draw()
  }

  zoom(k: number) {
    if (!this.show) return
    const usual = this.show.home(this.camera.aspect).dist
    this.whole = false
    this.goal.dist = clamp(this.goal.dist * k, usual * 0.28, usual * 1.7)
    this.show.moved?.(true)
    this.draw()
  }

  /** Slide the picture along, in pixels */
  slide(dx: number, dy: number) {
    const k = (2 * this.goal.dist * Math.tan((this.camera.fov * PI) / 360)) / this.size.h
    const right = new T.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0), up = new T.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1)
    this.whole = false
    this.goal.at = this.goal.at.clone().addScaledVector(right, -dx * k).addScaledVector(up, dy * k)
    this.show?.moved?.(true)
    this.draw()
  }

  private place(v: View) {
    this.camera.position.set(sin(v.yaw) * cos(v.pitch), sin(v.pitch), cos(v.yaw) * cos(v.pitch)).multiplyScalar(v.dist).add(v.at)
    this.camera.lookAt(v.at)
    this.camera.updateMatrixWorld()
  }

  /** The nearest distance from which all of these fit in the picture; `room` is the free part of it (0–1) on x and y */
  fit(points: T.Vector3[], v: View, room: [number, number] = [0.92, 0.9]): number {
    const p = new T.Vector3(), now = { ...this.view, at: this.view.at.clone() }
    let lo = v.dist * 0.05, hi = v.dist * 6
    for (let i = 0; i < 20; i++) {
      const dist = (lo + hi) / 2
      this.place({ ...v, dist })
      let out = 0
      for (const q of points) {
        const w = q.clone().sub(this.camera.position).dot(v.at.clone().sub(this.camera.position))
        p.copy(q).project(this.camera)
        out = max(out, w <= 0 ? 9 : 0, abs(p.x) / room[0], abs(p.y) / room[1])
      }
      if (out > 1) lo = dist
      else hi = dist
    }
    this.place(now)
    return hi
  }

  /** Where a place in the room is on the picture (px) */
  spot(p: T.Vector3) {
    const v = p.clone().project(this.camera)
    return { x: ((v.x + 1) / 2) * this.size.w, y: ((1 - v.y) / 2) * this.size.h }
  }

  /** A line from the eye through a pixel */
  aim(x: number, y: number) {
    this.ray.setFromCamera(new T.Vector2((x / this.size.w) * 2 - 1, 1 - (y / this.size.h) * 2), this.camera)
    return this.ray
  }

  // ── Fingers ────────────────────────────────────────────────────────────────

  private handle() {
    const c = this.canvas, on = new Map<number, { x: number; y: number }>()
    const mid = () => { const [a, b] = [...on.values()]; return { gap: hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }
    const here = (e: PointerEvent): [number, number] => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] }
    let pair = { gap: 0, x: 0, y: 0 }, down = { x: 0, y: 0, at: 0 }, mine: number | null = null
    c.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return
      c.setPointerCapture(e.pointerId)
      down = on.size ? { ...down, at: 0 } : { x: e.clientX, y: e.clientY, at: e.timeStamp }
      on.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (on.size === 1 && this.show?.grab?.(...here(e), this, e)) mine = e.pointerId
      else if (on.size === 2) {
        if (mine !== null) { this.show?.drop?.(...here(e), this, true); mine = null }
        pair = mid()
      }
    })
    c.addEventListener('pointermove', (e) => {
      const p = on.get(e.pointerId)
      if (!p) return
      const dx = e.clientX - p.x, dy = e.clientY - p.y
      p.x = e.clientX
      p.y = e.clientY
      if (mine === e.pointerId) this.show?.drag?.(...here(e), this)
      else if (on.size === 1) this.turn(-dx * 0.0085, dy * 0.0075)
      else if (on.size === 2) {
        const now = mid()
        this.zoom(pair.gap / (now.gap || 1))
        this.slide(now.x - pair.x, now.y - pair.y)
        pair = now
      }
    })
    const end = (e: PointerEvent, cancelled: boolean) => {
      if (!on.delete(e.pointerId)) return
      const quick = !cancelled && e.timeStamp - down.at < 450 && hypot(e.clientX - down.x, e.clientY - down.y) < 9
      if (mine === e.pointerId) {
        mine = null
        this.show?.drop?.(...here(e), this, cancelled || quick)
      }
      if (quick) this.show?.tap?.(...here(e), this)
    }
    c.addEventListener('pointerup', (e) => end(e, false))
    c.addEventListener('pointercancel', (e) => end(e, true))
    c.addEventListener('wheel', (e) => {
      // A plain wheel scrolls the page; a pinch on a trackpad arrives as a wheel with ctrl
      if (!e.ctrlKey) return
      e.preventDefault()
      this.zoom(exp(e.deltaY * 0.01))
    }, { passive: false })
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
    this.camera.updateProjectionMatrix()
    if (this.whole) this.home(true)
    // Setting the size wipes the picture: draw at once, or it blinks
    this.frame(performance.now())
  }

  /** Ask for a picture */
  draw() {
    if (this.raf || !this.host) return
    this.last = performance.now()
    this.raf = requestAnimationFrame((t) => this.frame(t))
  }

  private frame(now: number) {
    cancelAnimationFrame(this.raf)
    this.raf = 0
    if (!this.show || !this.host) return
    const dt = clamp((now - this.last) / 1000, 0, 0.1)
    this.last = now
    let busy = this.show.tick?.(dt, this) ?? false
    const { view, goal } = this, f = this.still ? 1 : 1 - exp(-dt * 7.5)
    view.yaw += (goal.yaw - view.yaw) * f
    view.pitch += (goal.pitch - view.pitch) * f
    view.dist += (goal.dist - view.dist) * f
    view.at.lerp(goal.at, f)
    if (abs(view.yaw - goal.yaw) + abs(view.pitch - goal.pitch) + abs(view.dist / goal.dist - 1) + view.at.distanceTo(goal.at) / goal.dist > 0.0012) busy = true
    this.place(view)
    this.renderer.render(this.scene, this.camera)
    this.show.drawn?.(this)
    if (busy) {
      this.raf = requestAnimationFrame((t) => this.frame(t))
    }
  }

  /** A picture of something else, for a list: the stage itself stays as it is */
  portrait(root: T.Object3D, view: View, w: number, h: number): string {
    const target = new T.Scene()
    target.environment = this.scene.environment
    target.environmentIntensity = 0.7
    const key = new T.DirectionalLight('#fff4e6', 2.2)
    key.position.set(-3, 8, 5)
    target.add(root, key, new T.HemisphereLight('#eef6ff', '#b9a99a', 0.5))
    const cam = new T.PerspectiveCamera(20, w / h, view.dist * 0.1, view.dist * 4)
    cam.position.set(sin(view.yaw) * cos(view.pitch), sin(view.pitch), cos(view.yaw) * cos(view.pitch)).multiplyScalar(view.dist).add(view.at)
    cam.lookAt(view.at)
    const ratio = this.renderer.getPixelRatio()
    this.renderer.setPixelRatio(1)
    this.renderer.setSize(w, h, false)
    this.renderer.render(target, cam)
    const out = this.canvas.toDataURL('image/png')
    this.renderer.setPixelRatio(ratio)
    this.renderer.setSize(this.size.w, this.size.h)
    if (this.host) this.frame(performance.now())
    return out
  }

  /** For checks: the picture as it is now */
  shot(): string {
    this.frame(performance.now())
    return this.canvas.toDataURL('image/png')
  }
}

let one: Stage | null = null
export const theStage = (): Stage => (one ??= new Stage())
