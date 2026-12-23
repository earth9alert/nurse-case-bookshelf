import * as T from 'three'
import { SANDS, SCENES, type Decor, type DecorKind, type FishKind, type SandId, type SceneId } from '../utils/aquarium'
import { BALL_R, SURFACE, asleep, floorOf, type Swimmer, type TankSim } from '../utils/tankSim'
import type { Daylight } from '../utils/daylight'
import { DECOR_SIZE, decorScale, decorSpot } from '../utils/tankOverlay'
import { piece, type Piece } from './decor'
import { CALM, creature, type Creature, type Mood } from './fish'
import { clamp, dice, drawn, fbm, mix, once, smooth, surface, water, wet } from './kit'

/**
 * The tank as a real scene: water, light, shadow and a camera. The simulation stays flat (tankSim.ts);
 * here each thing gets a depth, and is placed on the line from the camera through its flat position,
 * so what a finger touches is what it sees. One renderer serves the whole app and moves with the tank.
 */

export interface Frame {
  sim: TankSim
  decor: Decor[]
  scene: SceneId
  sand: SandId
  light: Daylight
  /** Nothing is moving: show the light as it is, not on its way there */
  still?: boolean
}
export type Item = { fish: FishKind; color: number } | { decor: DecorKind }

const { PI, sin, cos, max, min, abs, exp } = Math
const col = (hex: string) => new T.Color(hex)
/** Colours for shaders that write to the screen themselves */
const raw = (hex: string) => { const c = new T.Color(); c.setStyle(hex, T.LinearSRGBColorSpace); return c }

/** Middle, middle and width of each creature, to fit it in a picture */
const FRAME: Record<FishKind, [number, number, number]> = {
  gold: [-8, 1, 50], clown: [-4, 0, 41], betta: [-10, -1, 60], tang: [-4, 0, 39], puffer: [-3, 0, 36], angel: [-3, -1, 66],
  jelly: [0, -6, 47], turtle: [3, 0, 48], shark: [-3, 2, 52], lion: [-3, 1, 50], dragon: [-5, 0, 52], ray: [-7, 0, 56],
}
const BIG: Partial<Record<FishKind, number>> = { shark: 1.22, ray: 1.12, dragon: 1.08, turtle: 1.06, angel: 0.94, betta: 0.96 }

interface Lights { sky: T.HemisphereLight; sun: T.DirectionalLight; finger: T.PointLight; lamp: T.PointLight }

/** The same set of lights in every scene, so that all of them share their shaders */
function lightUp(scene: T.Scene, shadow: number): Lights {
  const sky = new T.HemisphereLight('#dff6ff', '#c9a878', 1.35)
  const sun = new T.DirectionalLight('#fff2da', 2.7)
  sun.castShadow = true
  sun.shadow.mapSize.set(shadow, shadow)
  sun.shadow.bias = -0.0006
  sun.shadow.normalBias = 0.5
  sun.shadow.radius = 2.6
  const finger = new T.PointLight('#fff0b8', 0, 130, 1), lamp = new T.PointLight('#ff9ad0', 0, 150, 1)
  scene.add(sky, sun, sun.target, finger, lamp)
  return { sky, sun, finger, lamp }
}

/** What shines on wet skin: a bright surface above, soft windows, sand below */
function surroundings(renderer: T.WebGLRenderer): T.Texture {
  const room = new T.Scene()
  const shell = new T.Mesh(surface((u, v) => {
    const t = u * PI, a = v * PI * 2
    return [sin(t) * cos(a) * 50, cos(t) * 50, sin(t) * sin(a) * 50]
  }, 24, 32, { color: (u) => col('#e9fdff').multiplyScalar(2.6).lerp(col('#4fb4d8').multiplyScalar(0.8), smooth(0.12, 0.5, u)).lerp(col('#c79a63').multiplyScalar(0.42), smooth(0.52, 0.85, u)) }), new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }))
  room.add(shell)
  for (const [x, y, z, w, h, k] of [[-20, 24, 24, 15, 11, 13], [26, 18, 14, 7, 14, 6], [0, 34, -14, 34, 8, 7]]) {
    const pane = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(k, k, k), side: T.DoubleSide }))
    pane.position.set(x, y, z)
    pane.lookAt(0, 0, 0)
    room.add(pane)
  }
  const maker = new T.PMREMGenerator(renderer)
  const map = maker.fromScene(room, 0.02).texture
  maker.dispose()
  return map
}

// ── What fills the tank ──────────────────────────────────────────────────────

const NOISE = /* glsl */`
float hash1(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float soft(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash1(i), hash1(i + vec2(1, 0)), f.x), mix(hash1(i + vec2(0, 1)), hash1(i + vec2(1, 1)), f.x), f.y);
}
float web(vec2 p, float t) {
  p += 0.6 * vec2(sin(p.y * 1.3 + t), cos(p.x * 1.1 - t * 0.8));
  p += 0.4 * vec2(sin(p.y * 2.3 - t * 1.2), cos(p.x * 2.1 + t));
  return pow(1.0 - abs(sin(p.x + sin(p.y))), 5.0) + pow(1.0 - abs(cos(p.y * 1.1 + cos(p.x))), 5.0);
}`
const SCREEN = 'varying vec2 vAt; void main() { vAt = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 1.0, 1.0); }'

const look = {
  uTop: { value: new T.Color() }, uMid: { value: new T.Color() }, uLow: { value: new T.Color() }, uFar: { value: new T.Color() }, uFog: { value: new T.Color() },
  /** The colour of the shafts, of the glow under the sun, and the side it stands on */
  uBeam: { value: new T.Color() }, uBurst: { value: new T.Color() }, uSun: { value: -0.93 },
  uNight: { value: 0 }, uFloor: { value: 0.2 }, uWide: { value: 1.6 }, uTime: water.uTime,
}

/** Open water behind everything, with cliffs in the haze */
const openWater = () => new T.ShaderMaterial({
  uniforms: look, depthTest: false, depthWrite: false, vertexShader: SCREEN,
  fragmentShader: /* glsl */`
    ${NOISE}
    uniform vec3 uTop, uMid, uLow, uFar, uFog, uBurst;
    uniform float uNight, uFloor, uWide, uTime, uSun;
    varying vec2 vAt;
    float cliff(float x, float s) { return 0.55 * soft(vec2(x * 2.1 + s, s)) + 0.3 * soft(vec2(x * 5.3 + s, 4.0)) + 0.15 * soft(vec2(x * 13.0, s)); }
    void main() {
      float down = 1.0 - vAt.y;
      vec3 c = mix(mix(uTop, uMid, smoothstep(0.0, 0.5, down)), uLow, smoothstep(0.42, 1.0, down));
      vec2 away = (vAt - vec2(0.5 + 0.215 * uSun, 1.12)) * vec2(uWide, 1.0);
      c += (1.0 - 0.72 * uNight) * uBurst * exp(-2.4 * length(away));
      for (float i = 0.0; i < 3.0; i++) {
        float near = i / 2.0;
        float top = uFloor + (0.36 - 0.13 * i) * cliff(vAt.x * uWide * (1.0 + near) + i * 7.0, 3.0 + i * 5.0);
        float rough = 0.012 * soft(vAt * vec2(uWide, 1.0) * (30.0 + 20.0 * near));
        vec3 stone = mix(uFar, uFog, 0.66 - 0.28 * near) * (0.92 + 0.2 * soft(vAt * vec2(uWide * 9.0, 26.0) + i * 9.0));
        c = mix(c, stone, (0.34 + 0.2 * near) * smoothstep(top + rough + 0.02, top + rough - 0.012, vAt.y));
      }
      c = mix(c, uFog, 0.9 * smoothstep(uFloor + 0.11, uFloor - 0.02, vAt.y));
      c += (hash1(gl_FragCoord.xy) - 0.5) / 160.0;
      gl_FragColor = vec4(c, 1.0);
    }`,
})

/** Shafts of light slanting through, in front of everything */
const shafts = () => new T.ShaderMaterial({
  uniforms: look, depthTest: false, depthWrite: false, transparent: true, blending: T.AdditiveBlending, vertexShader: SCREEN,
  fragmentShader: /* glsl */`
    ${NOISE}
    uniform vec3 uTop, uBeam;
    uniform float uNight, uWide, uTime, uSun;
    varying vec2 vAt;
    void main() {
      vec2 p = vec2((vAt.x - 0.5 - 0.3 * uSun) * uWide, 1.5 - vAt.y);
      float a = p.x / p.y;
      float s = soft(vec2(a * 9.0 + uTime * 0.05, uTime * 0.11)) * soft(vec2(a * 23.0 - uTime * 0.09, 3.0 + uTime * 0.07));
      float k = smoothstep(0.2, 0.75, s) * pow(clamp(vAt.y * 1.05, 0.0, 1.0), 1.5);
      gl_FragColor = vec4(mix(uBeam, uTop, 0.35) * k * (0.27 - 0.15 * uNight), 1.0);
    }`,
})

/** The surface from below */
const ceiling = () => new T.ShaderMaterial({
  uniforms: look, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
  vertexShader: 'varying vec3 vPos; varying float vFar; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vPos = w.xyz; vec4 v = viewMatrix * w; vFar = -v.z; gl_Position = projectionMatrix * v; }',
  fragmentShader: /* glsl */`
    ${NOISE}
    uniform vec3 uTop;
    uniform float uNight, uTime;
    varying vec3 vPos;
    varying float vFar;
    void main() {
      float back = clamp(-vPos.z / 260.0, 0.0, 1.0);
      float k = web(vPos.xz * vec2(0.055, 0.04), uTime * 0.8);
      float shine = 0.04 + 0.36 * k * (1.0 - back);
      gl_FragColor = vec4(mix(uTop, vec3(1.0), 0.55) * shine * pow(1.0 - back, 1.7) * (0.85 - 0.55 * uNight), 1.0);
    }`,
})

const bubbleSkin = () => new T.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: look,
  vertexShader: 'varying vec3 vN; void main() { vN = normalize(normalMatrix * mat3(instanceMatrix) * normal); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */`
    uniform vec3 uTop;
    varying vec3 vN;
    void main() {
      vec3 n = normalize(vN);
      float rim = pow(1.0 - n.z, 2.2);
      float spark = smoothstep(0.93, 0.965, dot(n, normalize(vec3(-0.5, 0.55, 0.67)))) + 0.5 * smoothstep(0.975, 0.99, dot(n, normalize(vec3(0.5, -0.5, 0.7))));
      float glow = 0.5 * smoothstep(0.2, 0.9, dot(n, normalize(vec3(0.4, -0.75, 0.35))));
      vec3 film = 0.5 + 0.5 * cos(6.283 * (n.z * 1.1 + n.y * 0.4) + vec3(0.0, 2.0, 4.0));
      gl_FragColor = vec4(mix(mix(vec3(1.0), uTop, 0.3), film, 0.22 * rim) + spark, clamp(0.06 + 0.8 * rim + 0.4 * glow + spark, 0.0, 1.0));
    }`,
})

const plankton = () => new T.ShaderMaterial({
  uniforms: { ...look, uSize: { value: 2 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
  vertexShader: /* glsl */`
    uniform float uTime, uSize, uNight;
    attribute float seed;
    varying float vGlow;
    void main() {
      vec3 p = position + vec3(sin(uTime * 0.2 + seed * 9.0) * 9.0, sin(uTime * 0.27 + seed * 23.0) * 7.0, cos(uTime * 0.17 + seed * 5.0) * 9.0);
      vGlow = (0.3 + 0.7 * pow(0.5 + 0.5 * sin(uTime * (0.7 + seed) + seed * 40.0), 2.0)) * (0.4 + 0.6 * uNight);
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      gl_PointSize = uSize * (0.6 + seed) * (1.0 + 0.8 * uNight);
    }`,
  fragmentShader: 'uniform float uNight; varying float vGlow; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(mix(vec3(1.0, 0.98, 0.9), vec3(0.45, 0.95, 1.0), uNight) * vGlow * pow(max(0.0, 1.0 - d), 1.8), 1.0); }',
})

const dune = (x: number, z: number) => (fbm(x * 0.012 + 5, z * 0.02, 1, 3) - 0.45) * mix(5, 26, smooth(-60, -330, z))

/** Ridges the water has combed into the sand, and its grains */
const combed = () => once('combed', () => drawn(512, 512, (c, w, h) => {
  const img = c.createImageData(w, h), rnd = dice(2)
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i += 4) {
      const u = (x / w) * PI * 2, v = (y / h) * PI * 2
      const ridge = 0.5 + 0.5 * sin(v * 7 + 1.7 * sin(u) + 0.9 * sin(u * 2 + 1.3) + 0.6 * sin(v * 2 + u))
      const k = clamp(0.62 * ridge ** 0.8 + 0.38 * rnd()) * 255
      img.data[i] = img.data[i + 1] = img.data[i + 2] = k
      img.data[i + 3] = 255
    }
  }
  c.putImageData(img, 0, 0)
}, { data: true, repeat: true }))

const pause = () => new Promise((done) => setTimeout(done, 0))
const FOOD = ['#d9803f', '#c95a4a', '#8fa645'].map(col)
const NIGHT = new T.Color(0.24, 0.3, 0.6)

interface Living { it: Creature; key: string; z: number; face: number; bend: number; shut: number; happy: number; born: number; yaw: number }
interface Standing { it: Piece; key: string; born: number }

export class Stage {
  readonly canvas: HTMLCanvasElement
  private renderer: T.WebGLRenderer
  private scene = new T.Scene()
  private camera = new T.PerspectiveCamera(40, 1, 20, 1500)
  private lights: Lights
  private fog = new T.Fog('#4ab0d4', 360, 700)
  private fish = new Map<string, Living>()
  private decor = new Map<string, Standing>()
  private sand: T.Mesh
  private roof: T.Mesh
  private dust: T.Points
  private pebbles: T.InstancedMesh
  private bubbles: T.InstancedMesh
  private food: T.InstancedMesh
  private ball: T.Mesh
  private halo: T.Sprite
  private w = 320
  private h = 200
  private D = 350
  private H = 90
  private night = -1
  private gold = 0
  private side = -0.93
  private sleep = 0
  private dressed = ''
  private last: Frame | null = null
  private lastT = 0
  private studio = new T.Scene()
  private studioCamera = new T.PerspectiveCamera(20, 1, 10, 900)
  private size = { w: 0, h: 0, dpr: 1, unit: 1 }
  private detail = 1
  private pace = 16

  constructor() {
    this.renderer = new T.WebGLRenderer({ antialias: true, alpha: true })
    const r = this.renderer
    this.canvas = r.domElement
    r.toneMapping = T.NeutralToneMapping
    r.toneMappingExposure = 1
    r.shadowMap.enabled = true
    r.shadowMap.type = T.PCFShadowMap
    r.setPixelRatio(1)

    this.scene.fog = this.fog
    this.lights = lightUp(this.scene, 1024)
    const air = surroundings(r)
    this.scene.environment = air
    // The studio for the small pictures: never dark, no haze
    this.studio.fog = new T.Fog('#ffffff', 1e5, 2e5)
    this.studio.environment = air
    this.studio.environmentIntensity = 0.62
    const s = lightUp(this.studio, 512)
    s.sun.position.set(-60, 110, 90)
    Object.assign(s.sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 10, far: 320 })
    r.domElement.addEventListener('webglcontextrestored', () => {
      this.scene.environment = this.studio.environment = surroundings(r)
      this.redraw()
    })

    const screen = new T.BufferGeometry()
    screen.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
    const back = new T.Mesh(screen, openWater()), front = new T.Mesh(screen, shafts())
    back.renderOrder = -10
    front.renderOrder = 20
    back.frustumCulled = front.frustumCulled = false

    this.sand = new T.Mesh(new T.BufferGeometry(), wet(new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.92, bumpMap: combed(), bumpScale: 5 })))
    this.sand.receiveShadow = true
    this.roof = new T.Mesh(new T.PlaneGeometry(1, 1).rotateX(PI / 2), ceiling())
    this.dust = new T.Points(new T.BufferGeometry(), plankton())
    this.dust.frustumCulled = false
    this.pebbles = new T.InstancedMesh(surface((u, v) => { const t = u * PI, a = v * PI * 2; return [sin(t) * cos(a) * 1.25, cos(t) * 0.72, -sin(t) * sin(a)] }, 7, 11), wet(new T.MeshPhysicalMaterial({ roughness: 0.4, clearcoat: 0.6 })), 60)
    this.pebbles.castShadow = this.pebbles.receiveShadow = true
    this.bubbles = new T.InstancedMesh(new T.SphereGeometry(1, 24, 16), bubbleSkin(), 90)
    this.bubbles.renderOrder = 10
    this.food = new T.InstancedMesh(new T.IcosahedronGeometry(1, 1), wet(new T.MeshPhysicalMaterial({ roughness: 0.6, clearcoat: 0.3 })), 24)
    this.food.castShadow = true
    for (let i = 0; i < 24; i++) this.food.setColorAt(i, FOOD[0])
    for (const m of [this.pebbles, this.bubbles, this.food]) m.frustumCulled = false
    this.ball = new T.Mesh(new T.SphereGeometry(BALL_R, 40, 28), wet(new T.MeshPhysicalMaterial({
      map: drawn(512, 256, (c, w, h) => {
        ['#ff5f82', '#ffffff', '#ffc93c', '#ffffff', '#3fb0ea', '#ffffff'].forEach((k, i) => { c.fillStyle = k; c.fillRect((i * w) / 6, 0, w / 6 + 1, h) })
        c.fillStyle = '#ffffff'
        c.fillRect(0, 0, w, h * 0.09)
        c.fillRect(0, h * 0.91, w, h * 0.09)
      }), roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.06,
    }), { through: 0.12 }))
    this.ball.castShadow = true
    this.ball.visible = false
    this.halo = new T.Sprite(new T.SpriteMaterial({
      map: drawn(128, 128, (c, w) => {
        const g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2)
        g.addColorStop(0, 'rgba(255,170,225,0.75)')
        g.addColorStop(0.45, 'rgba(255,150,215,0.24)')
        g.addColorStop(1, 'rgba(255,150,215,0)')
        c.fillStyle = g
        c.fillRect(0, 0, w, w)
      }), blending: T.AdditiveBlending, depthWrite: false, fog: false,
    }))
    this.scene.add(this.halo, back, this.sand, this.roof, this.pebbles, this.dust, this.food, this.ball, this.bubbles, front)
  }

  /** Put the picture into this box, under what is already there */
  mount(host: HTMLElement) {
    if (this.canvas.parentElement === host) return
    host.prepend(this.canvas)
    // Another tank has another clock: nothing in it is new
    this.lastT = 0
    for (const x of [...this.fish.values(), ...this.decor.values()]) x.born = -9
  }

  /** Size of the box in CSS pixels, and how many of them one tank unit takes */
  resize(w: number, h: number, unit: number, dpr: number) {
    this.size = { w, h, dpr, unit }
    const k = dpr * this.detail
    this.renderer.setSize(Math.round(w * k), Math.round(h * k), false)
    this.w = w / unit
    this.h = h / unit
    // The camera stands where the strip of sand on the glass becomes ground about 150 deep; in a wide
    // tank a little further off, or the ends would be drawn out
    const share = this.h / 2 / (floorOf({ h: this.h }) + 3 - this.h / 2)
    this.D = clamp((150 + share * 40) / (share - 1), this.w * 0.6, this.w * 1.4)
    this.H = ((this.h / 2) * (this.D - 40)) / this.D
    const deep = share * (this.D - 40) - this.D
    const c = this.camera
    c.fov = (2 * Math.atan(this.h / 2 / this.D) * 180) / PI
    c.aspect = w / h
    c.position.set(0, 0, this.D)
    c.updateProjectionMatrix()
    c.updateMatrixWorld()
    look.uWide.value = w / h
    look.uFloor.value = 1 - floorOf({ h: this.h }) / this.h
    ;(this.dust.material as T.ShaderMaterial).uniforms.uSize.value = 4.2 * unit * k
    this.fog.near = this.D + deep * 0.6
    this.fog.far = this.D + deep * 2.2
    const { sun } = this.lights
    const reach = max(this.w * 0.72, this.h) + 60
    // Shadows run along the tank all day, so the long side of the shadow map does too
    sun.shadow.camera.up.set(1, 0, 0)
    sun.target.position.set(0, -this.H, -45)
    Object.assign(sun.shadow.camera, { left: -reach * 0.55, right: reach * 0.55, top: reach, bottom: -reach, near: 10, far: 900 })
    sun.shadow.camera.updateProjectionMatrix()
    this.roof.scale.set(this.w * 2.4, 1, 300)
    this.roof.position.set(0, this.h / 2 - SURFACE + 1, -138)
    this.dressed = ''
  }

  /** On the line from the camera through (x, y) of the flat tank, at depth z */
  private spot(out: T.Vector3, x: number, y: number, z: number): number {
    const k = (this.D - z) / this.D
    out.set((x - this.w / 2) * k, (this.h / 2 - y) * k, z)
    return k
  }

  private dress(frame: Frame) {
    const key = `${frame.sand} ${this.w}x${this.h}`
    if (key === this.dressed) return
    this.dressed = key
    const s = SANDS.find((x) => x.id === frame.sand)!
    const light = col(s.light).multiplyScalar(0.82), dark = col(s.dark).multiplyScalar(0.9)
    const { w, D, H } = this
    this.sand.geometry.dispose()
    this.sand.geometry = surface((u, v) => {
      const z = mix(48, -430, u ** 1.4), wide = (w * 1.15 * (D - z)) / D
      const x = (v - 0.5) * wide
      return [x, -H + dune(x, z), z]
    }, 56, 60, { flip: true, color: (_u, _v, p) => dark.clone().lerp(light, clamp(0.62 + 1.5 * (fbm(p[0] * 0.03, p[2] * 0.045, 7) - 0.46))), uv: (_u, _v, p) => [p[0] / 92, p[2] / 92] })
    const rnd = dice(13), m = new T.Matrix4(), q = new T.Quaternion(), at = new T.Vector3()
    const tones = [light.clone().lerp(col('#ffffff'), 0.5), dark.clone().multiplyScalar(0.8), col('#b9c4d3'), col('#e8b7a4'), col('#8c97ab')]
    for (let i = 0; i < 60; i++) {
      const z = mix(38, -190, rnd() ** 0.8), k = (D - z) / D, x = (rnd() - 0.5) * w * 1.05 * k, r = (0.8 + 2.2 * rnd() ** 2.4) * k
      this.pebbles.setMatrixAt(i, m.compose(at.set(x, -H + dune(x, z) + r * 0.25, z), q.setFromEuler(new T.Euler(rnd() * 0.5, rnd() * 6, rnd() * 0.5)), new T.Vector3(r, r, r)))
      this.pebbles.setColorAt(i, tones[i % tones.length])
    }
    this.pebbles.instanceMatrix.needsUpdate = true
    if (this.pebbles.instanceColor) this.pebbles.instanceColor.needsUpdate = true
    const n = 90, p = new Float32Array(n * 3), seed = new Float32Array(n)
    for (let i = 0; i < n; i++) {
      this.spot(at, rnd() * w, rnd() * this.h * 0.86, mix(-170, 90, rnd()))
      p.set([at.x, at.y, at.z], i * 3)
      seed[i] = rnd()
    }
    this.dust.geometry.dispose()
    this.dust.geometry = new T.BufferGeometry()
    this.dust.geometry.setAttribute('position', new T.BufferAttribute(p, 3))
    this.dust.geometry.setAttribute('seed', new T.BufferAttribute(seed, 1))
  }

  /** Day, night, and the way between them, in the colours of the chosen water, under the sun where it stands */
  private shine(frame: Frame, dt: number) {
    const { light } = frame
    const k = this.night < 0 || frame.still ? 1 : 1 - exp(-2.2 * dt)
    this.night = max(this.night, 0)
    this.night += (light.dark - this.night) * k
    this.gold += (light.gold - this.gold) * k
    this.side += (light.side - this.side) * k
    this.sleep += ((asleep(frame.sim) ? 1 : 0) - this.sleep) * k
    const n = this.night, g = this.gold, evening = smooth(-0.3, 0.3, this.side)
    /** Pale in the morning, burning in the evening */
    const glow = (make: (hex: string) => T.Color, morning: string, late: string) => make(morning).lerp(make(late), evening)
    const s = SCENES.find((x) => x.id === frame.scene)!
    const dusk = (hex: string, k: number, morning: string, late: string, warm: number) => { const c = raw(hex).lerp(glow(raw, morning, late), g * warm); return c.lerp(c.clone().multiply(NIGHT).add(new T.Color(0.01, 0.015, 0.05)), n * k) }
    look.uTop.value.copy(dusk(s.top, 0.86, '#ffe2c2', '#ffbf78', 0.8))
    look.uMid.value.copy(dusk(s.mid, 1, '#f0b9b4', '#ee8a70', 0.62))
    look.uLow.value.copy(dusk(s.low, 1, '#7f93cc', '#86589f', 0.55))
    look.uFar.value.copy(dusk(s.far, 1, '#6d7fb8', '#6a4688', 0.55))
    // Between the two the water turns violet with a pink surface; without it gold and blue make grey
    const between = 4 * n * (1 - n)
    look.uTop.value.lerp(glow(raw, '#f0b3b8', '#e8919a'), between * 0.72)
    look.uMid.value.lerp(glow(raw, '#9c8ac6', '#8560ad'), between * 0.72)
    look.uLow.value.lerp(glow(raw, '#5566ac', '#463f93'), between * 0.72)
    look.uFar.value.lerp(glow(raw, '#4d5696', '#3b2f78'), between * 0.72)
    look.uFog.value.copy(look.uMid.value).lerp(look.uLow.value, 0.5)
    look.uBeam.value.copy(raw('#fff7db')).lerp(glow(raw, '#ffdcb4', '#ffb35c'), g).lerp(raw('#ffb0b8'), between * 0.7).multiplyScalar(1 + 0.3 * g)
    look.uBurst.value.setRGB(0.17, 0.2, 0.18).lerp(new T.Color(0.3, 0.17, 0.06), g)
    look.uSun.value = this.side
    look.uNight.value = n
    this.fog.color.setRGB(look.uFog.value.r, look.uFog.value.g, look.uFog.value.b, T.SRGBColorSpace)
    const tint = col(s.mid).lerp(glow(col, '#f3c3b4', '#f0936e'), g * 0.6)
    const { sky, sun } = this.lights
    sky.color.copy(col('#ffffff').lerp(tint, 0.35)).lerp(col('#a9b8ff'), n * 0.8)
    sky.groundColor.copy(col(SANDS.find((x) => x.id === frame.sand)!.dark)).lerp(col('#39427c'), n)
    sky.intensity = mix(0.6, 0.95, n)
    sun.color.copy(col('#fff1d6')).lerp(glow(col, '#ffcfa0', '#ffa55c'), g * 0.9).lerp(col('#c3d2ff'), n).lerp(col('#ffa9b4'), between * 0.4)
    sun.intensity = mix(4.2, 2.1, n)
    sun.position.set(280 * this.side, 340, 20)
    this.scene.environmentIntensity = mix(0.34, 0.34, n)
    water.uDapple.value = mix(0.8, 0.95, n)
    water.uRim.value.copy(tint).lerp(col('#7d93ff'), n).multiplyScalar(mix(0.55, 0.42, n))
  }

  private at = new T.Vector3()
  private m4 = new T.Matrix4()
  private q = new T.Quaternion()
  private s3 = new T.Vector3()

  private swim(frame: Frame, dt: number) {
    const { sim } = frame, { t } = sim
    const sleepy = asleep(sim)
    const here = new Set(sim.fish.map((s) => s.id))
    for (const [id, f] of this.fish) if (!here.has(id)) { this.scene.remove(f.it.root); f.it.dispose(); this.fish.delete(id) }
    const ease = (from: number, to: number, rate: number) => from + (to - from) * (1 - exp(-rate * dt))
    let glow: { s: Swimmer; z: number } | null = null
    for (const s of sim.fish) {
      const key = `${s.kind}${s.color}`
      let f = this.fish.get(s.id)
      if (f && f.key !== key) { this.scene.remove(f.it.root); f.it.dispose(); f = undefined }
      if (!f) {
        const old = this.fish.get(s.id)
        f = { it: creature(s.kind, s.color), key, z: old?.z ?? -20, face: s.face, bend: 0, shut: 0, happy: 0, born: old ? -9 : t, yaw: 0 }
        f.it.root.rotation.order = 'YXZ'
        this.scene.add(f.it.root)
        this.fish.set(s.id, f)
      }
      // Its own lane in the depth, and round whatever stands in the way
      let lane = -36 + s.z * 34
      for (const d of frame.decor) {
        const p = decorSpot(sim, d), k = decorScale(d.depth), [dw, dh] = DECOR_SIZE[d.kind]
        if (abs(s.x - p.x) > (dw / 2) * k + 24 * s.size || s.y < p.y - dh * k - 12 * s.size) continue
        const dz = this.D - (this.H * this.D) / (p.y - this.h / 2), room = 15 * s.size + dw * 0.24
        lane = d.depth < 0.5 ? max(lane, dz + room) : min(lane, dz - room)
      }
      f.z = ease(f.z, lane, 2.4)
      const { root } = f.it
      const k = this.spot(root.position, s.x, s.y + sin(t * 1.7 + s.z * 9) * 1.1, f.z)
      const grow = t - f.born < 0.6 ? smooth(0, 0.6, t - f.born) : 1
      root.scale.setScalar(s.size * (BIG[s.kind] ?? 1) * k * max(0.01, grow))
      const turn = dt > 0 ? ((s.face - f.face) / dt) * 1.187 : 0
      f.face = s.face
      f.bend = ease(f.bend, clamp(-turn * 0.11, -0.34, 0.34), 6)
      if (s.kind === 'jelly') root.rotation.set(0.12, 0.42 * s.face, -s.tilt)
      else root.rotation.set(f.it.lean * s.face, (-(90 - 66 * s.face) * PI) / 180, -s.tilt)
      root.updateMatrixWorld()

      const blink = sin(t * 0.9 + s.z * 40) > 0.992
      f.shut = ease(f.shut, sleepy || blink ? 1 : 0, 18)
      f.happy = ease(f.happy, t < s.happyUntil && s.gape < 0.2 ? 1 : 0, 14)
      // What it is looking at: the finger, its food, the ball, and now and then you
      let eyes: T.Vector3 | null = null
      const meal = s.hungry || s.gape > 0.1 ? sim.food[0] : undefined
      if (sim.lure) this.spot((eyes = this.at), sim.lure.x, sim.lure.y, 30)
      else if (meal) this.spot((eyes = this.at), meal.x, meal.y, f.z)
      else if (sim.ball && t - sim.ball.movedAt < 2.5) this.spot((eyes = this.at), sim.ball.x, sim.ball.y, 0)
      else if ((t * 0.11 + s.z * 3) % 1 < 0.4) eyes = this.camera.position
      const mood: Mood = { time: t, phase: s.phase, bend: f.bend, shut: f.shut, happy: f.happy, gape: s.gape, puff: s.puff, look: eyes, night: this.night }
      f.it.pose(mood)
      if (s.kind === 'jelly' && !glow) glow = { s, z: f.z }
    }
    // One lamp for the night: the jellyfish if there is one, else the castle windows
    const { lamp } = this.lights
    lamp.intensity = 0
    this.halo.visible = Boolean(glow) && this.night > 0.02
    this.halo.material.opacity = this.night * (0.62 + 0.12 * sin(t * 1.5))
    const home = frame.decor.find((d) => d.kind === 'castle')
    if (glow) {
      this.spot(lamp.position, glow.s.x, glow.s.y, glow.z)
      lamp.color.set('#ff9fdc')
      lamp.intensity = 34 * this.night * (1 + 0.15 * sin(t * 1.5))
      this.halo.position.copy(lamp.position).setZ(glow.z - 16)
      this.halo.scale.setScalar(116 * glow.s.size)
    } else if (home) {
      const p = decorSpot(sim, home)
      this.spot(lamp.position, p.x, p.y - 26, this.D - (this.H * this.D) / (p.y - this.h / 2) + 34)
      lamp.color.set('#ffb65c')
      lamp.intensity = 30 * this.night
    }
  }

  private stand(frame: Frame) {
    const { sim } = frame, { t } = sim
    const here = new Set(frame.decor.map((d) => d.id))
    for (const [id, d] of this.decor) if (!here.has(id)) { this.scene.remove(d.it.root); this.decor.delete(id) }
    for (const d of frame.decor) {
      let s = this.decor.get(d.id)
      if (s && s.key !== d.kind) { this.scene.remove(s.it.root); s = undefined }
      if (!s) {
        s = { it: piece(d.kind), key: d.kind, born: t }
        this.scene.add(s.it.root)
        this.decor.set(d.id, s)
      }
      const p = decorSpot(sim, d)
      const z = this.D - (this.H * this.D) / (p.y - this.h / 2)
      const { root } = s.it
      const k = this.spot(root.position, p.x, p.y, z) * decorScale(d.depth)
      root.position.y += dune(root.position.x, z) * 0.6
      // It lands with a small bounce
      const age = (t - s.born) / 0.45, land = age < 1 ? 1 + 0.25 * sin(age * PI * 1.5) * (1 - age) - (1 - age) ** 2 : 1
      root.scale.set(k * (d.flip ? -1 : 1), k * max(0.02, land), k)
      // The star shuts its eyes when the fish do, not when it gets dark
      s.it.pose(t + d.x * 9, d.kind === 'star' ? this.sleep : this.night)
    }
  }

  private float(frame: Frame) {
    const { sim } = frame, { t } = sim
    const { bubbles, food, ball, at, m4, q, s3 } = this
    q.identity()
    bubbles.count = min(90, sim.bubbles.length)
    sim.bubbles.slice(0, 90).forEach((b, i) => {
      const k = this.spot(at, b.x, b.y, 16) * b.r, wob = 1 + 0.07 * sin(t * 7 + b.sway * 3)
      bubbles.setMatrixAt(i, m4.compose(at, q, s3.set(k * wob, k / wob, k)))
    })
    bubbles.instanceMatrix.needsUpdate = true
    food.count = min(24, sim.food.length)
    sim.food.slice(0, 24).forEach((p, i) => {
      const old = p.landed ? 1 - smooth(9, 14, t - p.landed) : 1
      const k = this.spot(at, p.x, p.y, -12) * 2.3 * old
      food.setMatrixAt(i, m4.compose(at, q.setFromAxisAngle(s3.set(0.6, 0.8, 0), p.sway + p.y * 0.12), s3.set(k, k * 0.8, k * 0.9)))
      food.setColorAt(i, FOOD[p.color])
    })
    food.instanceMatrix.needsUpdate = true
    if (food.instanceColor) food.instanceColor.needsUpdate = true
    ball.visible = Boolean(sim.ball)
    if (sim.ball) {
      const k = this.spot(ball.position, sim.ball.x, sim.ball.y, 4)
      ball.scale.setScalar(k)
      ball.rotation.set(0.5, 0.4, -sim.ball.spin)
    }
    const { finger } = this.lights
    finger.intensity += ((sim.lure ? mix(26, 44, this.night) : 0) - finger.intensity) * 0.2
    if (sim.lure) this.spot(finger.position, sim.lure.x, sim.lure.y, 34)
  }

  draw(frame: Frame) {
    const dt = clamp(frame.sim.t - this.lastT, 0, 0.1)
    this.last = frame
    this.lastT = frame.sim.t
    this.dress(frame)
    water.uTime.value = frame.sim.t
    this.shine(frame, dt)
    this.stand(frame)
    this.swim(frame, dt)
    this.float(frame)
    this.renderer.render(this.scene, this.camera)
  }

  redraw() {
    if (this.last) this.renderer.render(this.scene, this.camera)
  }

  /** Build what is needed and prepare the shaders without holding up the page */
  async warm(frame: Frame) {
    for (const s of frame.sim.fish) { creature(s.kind, s.color).dispose(); await pause() }
    for (const d of frame.decor) { piece(d.kind); await pause() }
    this.dress(frame)
    this.shine(frame, 0)
    this.stand(frame)
    this.swim(frame, 0)
    for (const f of this.fish.values()) f.born = -9
    for (const d of this.decor.values()) d.born = -9
    await this.renderer.compileAsync(this.scene, this.camera)
  }

  /** Told how long each frame took: a slow device gets fewer pixels rather than a jerky fish */
  paced(ms: number) {
    this.pace += (min(ms, 200) - this.pace) * 0.04
    if (this.pace < 46 || this.detail <= 0.5) return
    this.detail *= 0.8
    this.pace = 16
    const { w, h, unit, dpr } = this.size
    this.resize(w, h, unit, dpr)
  }

  private portraits = new Map<string, Promise<HTMLCanvasElement>>()
  private queue: Promise<unknown> = Promise.resolve()

  /** A small still picture, taken in the studio one at a time and kept */
  portrait(item: Item, px: number): Promise<HTMLCanvasElement> {
    const key = `${'fish' in item ? item.fish + item.color : item.decor} ${px}`
    let picture = this.portraits.get(key)
    if (!picture) {
      picture = this.queue.then(() => this.pose(item, px))
      this.queue = picture.then(pause, pause)
      this.portraits.set(key, picture)
    }
    return picture
  }

  private async pose(item: Item, px: number): Promise<HTMLCanvasElement> {
    const { studio, studioCamera: cam, renderer } = this
    const picture = document.createElement('canvas')
    picture.width = picture.height = px
    let root: T.Object3D, span: number, tidy = () => {}
    const holder = new T.Group()
    if ('fish' in item) {
      const c = creature(item.fish, item.color), [x, y, wide] = FRAME[item.fish]
      root = c.root
      root.rotation.order = 'YXZ'
      if (item.fish === 'jelly') root.rotation.set(0.1, 0.3, 0)
      else root.rotation.set(c.lean, -0.46, 0.05)
      root.position.set(-x, -y, 0)
      span = wide
      studio.add(holder.add(root))
      holder.updateMatrixWorld(true)
      cam.position.set(0, 0, 200)
      for (let i = 0; i < 30; i++) c.pose({ ...CALM, look: cam.position })
      tidy = c.dispose
    } else {
      const p = piece(item.decor), [w, h] = DECOR_SIZE[item.decor]
      root = p.root
      root.position.set(0, -h / 2, 0)
      span = max(w, h) + 7
      p.pose(item.decor === 'chest' ? 2.86 : 1, 0)
      studio.add(holder.add(root))
    }
    cam.position.set(0, span * 0.22, span * 2.9)
    cam.lookAt(0, 0, 0)
    await renderer.compileAsync(holder, cam, studio)
    const time = water.uTime.value, dapple = water.uDapple.value, rim = water.uRim.value.clone()
    water.uTime.value = 1
    water.uDapple.value = 0.12
    water.uRim.value.setRGB(0.2, 0.34, 0.42)
    const side = min(px, this.canvas.width, this.canvas.height)
    renderer.setViewport(0, 0, side, side)
    renderer.setScissor(0, 0, side, side)
    renderer.setScissorTest(true)
    renderer.setClearColor(0, 0)
    renderer.render(studio, cam)
    picture.getContext('2d')?.drawImage(this.canvas, 0, this.canvas.height - side, side, side, 0, 0, px, px)
    renderer.setScissorTest(false)
    renderer.setViewport(0, 0, this.canvas.width, this.canvas.height)
    water.uTime.value = time
    water.uDapple.value = dapple
    water.uRim.value.copy(rim)
    studio.remove(holder)
    tidy()
    this.redraw()
    return picture
  }
}

let stage: Stage | undefined
/** The one stage of the app. Throws where the browser cannot do 3D. */
export const theStage = () => (stage ??= new Stage())
