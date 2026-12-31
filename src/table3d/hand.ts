import * as T from 'three'
import { egg, rod, sheet, type Shape, type V3 } from '../body3d/sdf'

/**
 * The surgeon's gloved right hand, held out for an instrument: palm up, the wrist at 0, fingers
 * towards +z, in centimetres. It closes round what is laid into it, and its fingers drum when it
 * has to wait.
 */

const { PI, sin, exp, max, min, hypot } = Math

/** Knuckle, middle joint, tip, and how thick, for each finger from the thumb's side */
const FINGERS: { a: V3; b: V3; c: V3; r: number }[] = [
  { a: [-2.9, 0.25, 9.2], b: [-3.55, 0.75, 13.2], c: [-3.75, 1.7, 17], r: 1.06 },
  { a: [-0.95, 0.3, 9.7], b: [-1.15, 0.8, 14.3], c: [-1.2, 1.9, 18.5], r: 1.08 },
  { a: [1.05, 0.25, 9.3], b: [1.35, 0.85, 13.6], c: [1.5, 2, 17.5], r: 1.04 },
  { a: [2.9, 0.1, 8.4], b: [3.6, 0.7, 11.8], c: [3.95, 1.6, 14.9], r: 0.92 },
]
const THUMB: { a: V3; b: V3; c: V3; r: number } = { a: [-3.4, 0.3, 3], b: [-5.7, 1.3, 6.6], c: [-6.9, 2.3, 10.1], r: 1.28 }

function shapes(): Shape[] {
  const list: Shape[] = [
    rod(0, [0, -0.1, -4.5], [0, 0, 1], 2.05, 2.3, { soft: 1.5 }),
    egg(0, [0.1, -0.15, 5.4], [4.3, 1.5, 5.4], { soft: 1.8 }),
    // The balls of the thumb and of the little finger, and the hollow between them
    egg(0, [-2.7, 0.55, 3.9], [1.75, 1.25, 3], { soft: 1.4 }),
    egg(0, [2.5, 0.45, 4], [1.5, 1.1, 3.1], { soft: 1.4 }),
    egg(0, [0.1, 2.5, 6.4], [2.6, 1.45, 3], { soft: 1.2, carve: true }),
  ]
  for (const { a, b, c, r } of [...FINGERS, THUMB]) {
    list.push(rod(0, a, b, r * 1.06, r, { soft: 0.75 }), rod(0, b, c, r, r * 0.84, { soft: 0.6 }))
  }
  return list
}

export class SurgeonHand {
  readonly root = new T.Group()
  /** 0 open, 1 closed round an instrument */
  grip = 0
  /** How impatient it is, 0–1 */
  urge = 0
  private joints: { knuckle: T.Bone; middle: T.Bone; axis: T.Vector3; thumb: boolean }[] = []
  private t = 0

  constructor() {
    const skin = sheet(shapes(), [-9.2, -3.4, -7.4], [6, 4.6, 20.4], 0.34)
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.BufferAttribute(skin.pos, 3))
    geo.setAttribute('normal', new T.BufferAttribute(skin.normal, 3))
    geo.setIndex(new T.BufferAttribute(skin.index, 1))

    // Bones: the palm, then two for each finger
    const palm = new T.Bone(), bones = [palm]
    const all = [...FINGERS.map((f) => ({ ...f, thumb: false })), { ...THUMB, thumb: true }]
    for (const { a, b, c, thumb } of all) {
      const knuckle = new T.Bone(), middle = new T.Bone()
      knuckle.position.set(...a)
      middle.position.set(b[0] - a[0], b[1] - a[1], b[2] - a[2])
      palm.add(knuckle)
      knuckle.add(middle)
      const way = new T.Vector3(c[0] - a[0], 0, c[2] - a[2]).normalize()
      this.joints.push({ knuckle, middle, axis: new T.Vector3(-way.z, 0, way.x), thumb })
      bones.push(knuckle, middle)
    }
    // Each bit of glove follows the nearest bones, blending where they meet
    const n = skin.pos.length / 3, which = new Uint16Array(n * 4), weight = new Float32Array(n * 4)
    const off = (p: V3, q: V3, x: number, y: number, z: number) => {
      const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], t = max(0, min(1, ((x - p[0]) * d[0] + (y - p[1]) * d[1] + (z - p[2]) * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2)))
      return hypot(x - p[0] - d[0] * t, y - p[1] - d[1] * t, z - p[2] - d[2] * t)
    }
    for (let i = 0; i < n; i++) {
      const [x, y, z] = skin.pos.subarray(i * 3, i * 3 + 3)
      const near = [{ bone: 0, d: max(0, off([-0.5, 0, 0], [0.2, 0, 7.6], x, y, z) - 2.4) + (z > 9.6 ? (z - 9.6) * 1.2 : 0) }]
      all.forEach(({ a, b, c, r }, f) => near.push({ bone: 1 + f * 2, d: off(a, b, x, y, z) - r * 0.6 }, { bone: 2 + f * 2, d: off(b, c, x, y, z) - r * 0.6 }))
      near.sort((p, q) => p.d - q.d)
      const w = near.slice(0, 3).map((p) => exp(-((max(0, p.d) - max(0, near[0].d)) * 2.6))), sum = w.reduce((p, q) => p + q, 0)
      for (let k = 0; k < 3; k++) { which[i * 4 + k] = near[k].bone; weight[i * 4 + k] = w[k] / sum }
    }
    geo.setAttribute('skinIndex', new T.BufferAttribute(which, 4))
    geo.setAttribute('skinWeight', new T.BufferAttribute(weight, 4))
    const glove = new T.SkinnedMesh(geo, new T.MeshPhysicalMaterial({ color: '#e2d6bb', roughness: 0.5, clearcoat: 0.2, clearcoatRoughness: 0.5, sheen: 0.25 }))
    glove.castShadow = glove.receiveShadow = true
    glove.frustumCulled = false
    glove.add(palm)
    glove.bind(new T.Skeleton(bones))
    this.root.add(glove, sleeve())
  }

  /** True while the fingers are moving by themselves */
  tick(dt: number): boolean {
    this.t += dt * (2.2 + this.urge * 5)
    const { grip, urge, t } = this
    this.joints.forEach(({ knuckle, middle, axis, thumb }, i) => {
      // One finger after the other, as on a table top
      const drum = urge * 0.34 * max(0, sin(t * 2 - i * 0.75)) * (thumb ? 0.3 : 1), rest = 0.05 * sin(t * 0.5 + i)
      knuckle.setRotationFromAxisAngle(axis, thumb ? grip * 0.55 + drum + rest : 0.1 + grip * 0.95 + drum + rest)
      middle.setRotationFromAxisAngle(axis, thumb ? grip * 0.5 : 0.12 + grip * 1.05 + drum * 0.7)
    })
    return urge > 0
  }
}

/** The gown's sleeve with its knitted cuff */
function sleeve(): T.Group {
  const g = new T.Group(), U = 48, V = 26
  const tube = (z0: number, z1: number, r: (v: number, a: number) => number, material: T.Material) => {
    const pos: number[] = [], index: number[] = []
    for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) {
      const a = (i / U) * 2 * PI, k = r(j / V, a)
      pos.push(Math.cos(a) * k, sin(a) * k * 0.86 - 0.1, z0 + (z1 - z0) * (j / V))
    }
    for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) { const a = j * (U + 1) + i, b = a + U + 1; index.push(a, a + 1, b, a + 1, b + 1, b) }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    geo.setIndex(index)
    geo.computeVertexNormals()
    const mesh = new T.Mesh(geo, material)
    mesh.castShadow = mesh.receiveShadow = true
    g.add(mesh)
  }
  const cloth = (color: string) => new T.MeshPhysicalMaterial({ color, roughness: 0.9, sheen: 0.4, side: T.DoubleSide })
  tube(-1, -7, (v, a) => 2.95 + 0.07 * sin(a * 24) - 0.25 * v, cloth('#eef1ee'))
  tube(-5.4, -46, (v, a) => 3.2 + 2.6 * (1 - (1 - v) ** 3) + 0.22 * sin(a * 3 + v * 9) + 0.14 * sin(a * 5 - v * 21), cloth('#2f7f8d'))
  return g
}
