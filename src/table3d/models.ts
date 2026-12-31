import * as T from 'three'
import { bent, clamp, mix, Mould, move, smooth, through, turn, type V3 } from '../stage3d/mould'

/**
 * The instruments of a basic tray, in centimetres. Each lies on the table along x, with the end
 * that works on the patient towards +x. What tells one from another is what is modelled with care:
 * where the grooves run, which tips have teeth, how long the jaws are for the handle.
 */

export type ModelId =
  | 'scalpel3' | 'scalpel4' | 'mayoCurved' | 'mayoStraight' | 'metz'
  | 'tissue' | 'dressing' | 'adson' | 'debakey'
  | 'mosquito' | 'kelly' | 'kocher' | 'allis' | 'babcock' | 'needle' | 'towel'
  | 'army' | 'richardson' | 'deaver' | 'balfour' | 'yankauer' | 'poole' | 'lap'

export interface Model {
  /** Does not move; or, with jaws, the half that turns to the left and the half that turns to the right */
  parts: T.BufferGeometry[]
  /** Jaws turn about the joint at x = 0: how far apart each half goes to show what is inside (radians) */
  open?: number
  cloth?: boolean
  /** Ends on x, half the width on z, and the height: what a finger takes hold of */
  box: { x0: number; x1: number; z: number; y: number }
}

const { PI, sin, cos, abs, max } = Math
const DARK = 0.42

// ── With rings: scissors, clamps, needle holder ──────────────────────────────

interface Ringed {
  /** From the joint to the middle of the rings, and to the tip */
  shank: number
  jaw: number
  ring?: [number, number]
  /** Thickness of the shanks */
  bar?: number
  lock?: boolean
  screw?: boolean
  /** The jaw of one half: `s` is the side it lies on (z) */
  bite: (m: Mould, s: 1 | -1) => void
}

function ringed(o: Ringed): T.BufferGeometry[] {
  const { shank, ring = [1.35, 1.12], bar = 0.4, lock = true } = o
  return ([1, -1] as const).map((h) => {
    const m = new Mould(), s = (-h) as 1 | -1
    m.within(move(0, 0.26, 0), () => {
      const z0 = ring[1] + 0.26
      // Rings are a little thicker outside, where the finger lies
      m.ring([-shank, 0, h * z0], ring[0], ring[1], 0.21)
      m.bar({
        line: through([[-shank + ring[0] * 0.86, 0, h * (z0 - ring[1] * 0.5)], [-shank + ring[0] + 1.2, 0, h * 0.78], [-shank * 0.45, 0, h * 0.42], [-1.4, 0, h * 0.24], [-0.35, 0, h * 0.1], [0.5, 0, s * 0.12]]),
        wide: (t) => mix(bar * 0.92, bar * 1.06, t), thick: bar * 0.84, round: 0.7, along: 46,
      })
      if (lock) {
        // The catch: a toothed tongue from each ring, one over the other
        m.bar({
          line: (t) => [-shank + ring[0] * 0.72 + 0.35, h * 0.1, h * mix(z0 - ring[1] * 0.72, -0.42, t)],
          wide: 0.34, thick: 0.17, up: [0, 1, 0], round: 0.35, along: 40,
          shade: (t) => (t > 0.45 && (t * 26) % 1 < 0.45 ? DARK : 1),
        })
      }
      if (h > 0) {
        // The joint
        m.bar({ line: (t) => [mix(-1, 0.95, t), 0, 0], wide: (t) => 0.42 + 0.5 * sin(PI * clamp(t)) ** 0.6, thick: (t) => 0.34 + 0.16 * sin(PI * clamp(t)) ** 0.6, round: 0.55, along: 26 })
        if (o.screw) m.within(move(0, 0.24, 0), () => {
          m.turned([[0.001, 0.09], [0.16, 0.085], [0.21, 0.05], [0.22, 0]].reverse() as [number, number][], 20)
          m.box([0, 0.088, 0], [0.34, 0.02, 0.055], 0.1, 0.25)
        })
      }
      o.bite(m, s)
    })
    return m.geometry()
  })
}

interface Clamp { jaw: number; base: number; tip: number; curve?: number; /** Grooves run from here (0 at the joint) to the tip */ from: number; teeth?: boolean; cross?: boolean; fine?: number; lift?: number }

/** A jaw that closes on something: half round, flat and grooved inside */
function biting(o: Clamp) {
  return (m: Mould, s: 1 | -1) => {
    const y = (t: number) => (o.curve ?? 0) * smooth(0.25, 1.15, t) * t
    const wide = (t: number) => mix(o.base, o.tip, t ** 0.8) * (t > 0.96 ? 1 - (t - 0.96) * 9 : 1)
    const n = Math.round(o.jaw * (o.fine ?? 7))
    m.bar({
      line: (t) => [0.5 + (o.jaw - 0.5) * t, y(t), s * (wide(t) / 2 + 0.012)],
      wide, thick: (t) => mix(o.base * 1.25, o.tip * 1.25, t), round: 0.75, along: max(60, n * 5),
      // The inside faces the other jaw
      shade: (t, [c, q]) => {
        const inner = c * s > 0.6
        if (!inner || t < o.from) return 1
        if (o.cross) return (t * n * 1.6 + q * 1.2) % 1 < 0.4 || (t * n * 1.6 - q * 1.2 + 9) % 1 < 0.35 ? 0.35 : 0.9
        return (t * n) % 1 < 0.45 ? 0.3 : 1
      },
    })
    if (o.teeth) {
      const tip = o.jaw - 0.05
      // One tooth fits between two
      for (const dy of s > 0 ? [0] : [-0.075, 0.075]) m.within(move(tip, y(1) + dy, s * 0.05).multiply(turn(s > 0 ? -PI / 2 : PI / 2)), () => { m.turned([[0.05, -0.05], [0.045, 0.02], [0.004, 0.16]], 8) })
    }
  }
}

/** A blade: broad and blunt (Mayo) or slim and fine (Metzenbaum) */
function cutting(o: { jaw: number; base: number; tip: number; curve?: number }) {
  return (m: Mould, s: 1 | -1) => {
    const N = 26, out: [number, number][] = [], back: [number, number][] = []
    for (let i = 0; i <= N; i++) {
      const t = i / N, x = -0.2 + (o.jaw + 0.2) * t
      const w = mix(o.base, o.tip, t ** 1.25) * (t > 0.9 ? Math.sqrt(max(0, 1 - ((t - 0.9) / 0.1) ** 2)) * 0.75 + 0.25 : 1)
      out.push([x, s * w])
      back.push([x, -s * 0.05 * (1 - t)])
    }
    const outline = [...out, ...back.reverse()]
    m.within(move(0, -s * 0.085, 0), () => {
      m.plate(s > 0 ? outline : outline.reverse(), 0.16, {
        edge: 0.045,
        bend: (x) => (o.curve ?? 0) * smooth(0.1, 1.2, x / o.jaw) * clamp(x / o.jaw),
        shade: (_, z) => (abs(z) < 0.1 ? 1.12 : 1),
      })
    })
  }
}

const scissors = (o: { shank: number; bar: number; jaw: number; base: number; tip: number; curve?: number }): Model => ({
  parts: ringed({ shank: o.shank, jaw: o.jaw, bar: o.bar, lock: false, screw: true, ring: [1.55, 1.2], bite: cutting(o) }),
  open: 0.26, box: { x0: -o.shank - 1.6, x1: o.jaw, z: 2.7, y: 0.6 },
})
const clampOf = (shank: number, bar: number, c: Clamp, ring?: [number, number]): Model => ({
  parts: ringed({ shank, jaw: c.jaw, bar, ring, bite: biting(c) }),
  open: 0.2, box: { x0: -shank - 1.5, x1: c.jaw, z: (ring?.[1] ?? 1.12) * 2 + 0.3, y: 0.6 },
})

function allis(): Model {
  const jaw = 4.4
  return {
    parts: ringed({
      shank: 9.6, jaw, bar: 0.34,
      bite: (m, s) => {
        // The jaws bow apart, so that only the tips hold
        const line = through([[0.4, 0, s * 0.1], [1.4, 0, s * 0.3], [2.8, 0, s * 0.3], [jaw - 0.25, 0, s * 0.1], [jaw, 0, s * 0.055]])
        m.bar({ line, wide: 0.17, thick: (t) => 0.32 + 0.62 * smooth(0.72, 1, t), round: 0.5, along: 40 })
        for (let i = 0; i < 5; i++) {
          const y = (i - 2) * 0.17 + (s > 0 ? 0.043 : -0.043)
          m.within(move(jaw - 0.03, y, s * 0.02).multiply(turn(s > 0 ? -PI / 2 : PI / 2)), () => { m.turned([[0.075, -0.09], [0.06, 0.02], [0.004, 0.13]], 6) })
        }
      },
    }),
    open: 0.2, box: { x0: -11, x1: jaw, z: 2.4, y: 0.7 },
  }
}

function babcock(): Model {
  const jaw = 4.5
  return {
    parts: ringed({
      shank: 9.8, jaw, bar: 0.34,
      bite: (m, s) => {
        m.bar({ line: through([[0.4, 0, s * 0.1], [1.3, 0, s * 0.3], [2.5, 0, s * 0.42]]), wide: 0.17, thick: 0.34, round: 0.5, along: 24 })
        // A smooth open loop, round like the tube it holds
        const bow = (x: number) => s * (0.42 - 0.36 * smooth(3.1, jaw, x))
        const loop: V3[] = [[2.4, 0.1, 0], [3.1, 0.3, 0], [4, 0.62, 0], [jaw - 0.05, 0.62, 0], [jaw, 0.3, 0], [jaw, -0.3, 0], [jaw - 0.05, -0.62, 0], [4, -0.62, 0], [3.1, -0.3, 0], [2.4, -0.1, 0]].map(([x, y]) => [x, y, bow(x) + s * 0.1 * (1 - (y / 0.62) ** 2) * smooth(3, 4, x)])
        m.bar({ line: through(loop, true), wide: 0.15, thick: 0.16, up: [0, 0, 1], round: 0.8, along: 70, closed: true })
      },
    }),
    open: 0.2, box: { x0: -11.2, x1: jaw, z: 2.4, y: 0.9 },
  }
}

function towelClip(): Model {
  return {
    parts: ringed({
      shank: 6.6, jaw: 3.2, bar: 0.34, ring: [1.15, 0.98],
      bite: (m, s) => {
        // Bowed like a claw, down to two points that meet
        m.bar({ line: through([[0.4, 0, s * 0.12], [1.1, 0, s * 0.62], [2, 0, s * 0.86], [2.8, 0, s * 0.6], [3.12, 0, s * 0.22], [3.14, 0, s * 0.02]]), wide: (t) => mix(0.36, 0.03, smooth(0.35, 1, t)), thick: (t) => mix(0.34, 0.03, smooth(0.45, 1, t)), round: 0.9, along: 44 })
      },
    }),
    open: 0.3, box: { x0: -7.9, x1: 3.2, z: 2.2, y: 0.6 },
  }
}

// ── Forceps held like a pencil ───────────────────────────────────────────────

interface Pinch { length: number; wide: (t: number) => number; gap?: number; teeth?: boolean; ribs?: 'cross' | 'along'; grip: [number, number] }

function pinch(o: Pinch): Model {
  const { length: L, gap = 0.52, grip } = o
  const parts = ([1, -1] as const).map((s) => {
    const m = new Mould()
    const y = (t: number) => s * (0.07 + gap * sin(clamp(t / 0.8) * PI * 0.5) ** 1.5 * (1 - 0.42 * smooth(0.72, 1, t)))
    m.within(move(0, 0.62, 0), () => {
      m.bar({
        line: (t) => [(t - 0.5) * L, y(t), 0],
        wide: o.wide,
        thick: (t) => 0.13 + (t > grip[0] && t < grip[1] ? 0.03 * sin(t * L * 16) : 0) + 0.05 * smooth(0.86, 1, t),
        round: 0.55, along: 150,
        shade: (t, [, q]) => {
          const outer = q * s > 0.5
          if (outer && t > grip[0] && t < grip[1]) return (t * L * 3.1) % 1 < 0.42 ? DARK : 1
          if (q * s < -0.5 && o.ribs === 'cross' && t > 0.88) return (t * L * 7) % 1 < 0.45 ? 0.35 : 1
          return 1
        },
      })
      const tip = (0.5 - 0.004) * L, w = o.wide(1)
      if (o.teeth) for (const dz of s > 0 ? [0] : [-w * 0.24, w * 0.24]) m.within(move(tip - 0.03, y(1), dz).multiply(turn(s > 0 ? PI : 0)), () => { m.turned([[w * 0.17, -0.02], [w * 0.15, 0.08], [0.004, 0.2]], 8) })
      if (o.ribs === 'along') for (const dz of s > 0 ? [0] : [-w * 0.2, w * 0.2]) m.box([tip - 0.75, y(0.95) - s * 0.1, dz], [1.5, 0.05, 0.045], 0.3, 0.75)
      if (s > 0) m.box([-L / 2 + 0.18, 0, 0], [0.5, 0.22, o.wide(0.02) * 0.98], 0.5)
    })
    return m.geometry()
  })
  return { parts, box: { x0: -L / 2, x1: L / 2, z: max(...[0.2, 0.5, 0.7].map(o.wide)) / 2 + 0.3, y: 1.3 } }
}

// ── The rest ─────────────────────────────────────────────────────────────────

function scalpel(o: { handle: number; wide: number; blade: number; belly: number; waist: number }): Model {
  const m = new Mould(), { handle: H, wide: W } = o
  m.within(move(-(o.blade - 0.4) / 2, 0.2, 0), () => {
    const half = (t: number) => (W / 2) * (1 - o.waist * Math.exp(-(((t - 0.8) / 0.09) ** 2))) * (t > 0.93 ? 1 - (t - 0.93) * 5.2 : 1) * (t < 0.03 ? 0.75 + t * 8 : 1)
    m.bar({
      line: (t) => [(t - 0.5) * H, 0, 0], wide: (t) => half(t) * 2, thick: (t) => 0.34 - 0.12 * smooth(0.86, 0.96, t), round: 0.35, along: 150,
      shade: (t, [c]) => (t > 0.46 && t < 0.72 && (t * H * 3.4) % 1 < 0.4 ? (abs(c) > 0.5 ? 0.55 : DARK) : 1),
    })
    // The fitting the blade slides on to
    m.box([H / 2 + 0.3, 0.05, 0], [1.5, 0.14, 0.24], 0.4, 0.9)
    const B = o.blade, w = o.belly, x0 = H / 2 - 0.35
    const edge: [number, number][] = [[x0, w * 0.42], [x0 + B * 0.55, w * 0.52]]
    for (let i = 1; i <= 12; i++) { const a = (i / 12) * (PI / 2); edge.push([x0 + B * 0.55 + sin(a) * B * 0.45, w * 0.52 - (1 - cos(a)) * w * 0.98]) }
    const outline: [number, number][] = [...edge, [x0 + B * 0.5, -w * 0.46], [x0 + 0.15, -w * 0.42]]
    m.color = new T.Color('#f4f8ff')
    m.within(move(0, 0.05, 0), () => {
      m.plate(outline, 0.05, { edge: 0.018, holes: [[[x0 + 0.35, 0.06], [x0 + B * 0.42, 0.06], [x0 + B * 0.42, -0.06], [x0 + 0.35, -0.06]]], shade: (x, z) => (z > w * 0.36 || x > x0 + B * 0.75 ? 1.25 : 0.96) })
    })
  })
  const half = (o.handle + o.blade) / 2
  return { parts: [m.geometry()], box: { x0: -half, x1: half, z: 0.8, y: 0.6 } }
}

/** Two ends, one shorter than the other, with a light handle between them */
function armyNavy(): Model {
  const m = new Mould()
  for (const [s, deep, lip] of [[1, 3.9, 0.7], [-1, 2.7, 0.5]] as const) {
    m.bar({ line: bent([[s * 5.4, 0.12, 0], [s * 10.6, 0.12, 0], [s * 10.6, deep, 0], [s * (10.6 + lip), deep + 0.35, 0]], 0.5), wide: 1.55, thick: 0.18, up: (t) => (t < 0.45 ? [0, 1, 0] : [-s, 0.02, 0]), round: 0.7, along: 60 })
  }
  for (const z of [-0.57, 0.57]) m.box([0, 0.12, z], [11.4, 0.2, 0.4], 0.6)
  m.box([0, 0.12, 0], [1.6, 0.18, 1.3], 0.5)
  return { parts: [m.geometry()], box: { x0: -10.8, x1: 10.8, z: 1.1, y: 3.6 } }
}

/** A loop to hold, and one deep blade at a right angle */
function richardson(): Model {
  const m = new Mould()
  m.within(move(-1.5, 0, 0), () => {
    m.ring([-7.2, 0.28, 0], 4.3, 1.25, 0.24, { along: 60 })
    m.bar({ line: (t) => [mix(-3, 8.4, t), 0.28, 0], wide: (t) => mix(0.72, 0.95, t), thick: 0.42, round: 0.7, along: 12 })
    m.bar({
      line: bent([[7.6, 0.3, 0], [10.6, 0.3, 0], [10.9, 5.4, 0], [12, 5.9, 0]], 0.9), thick: 0.2, round: 0.7, along: 60,
      wide: (t) => mix(0.95, 3.6, smooth(0.12, 0.62, t)) * (1 - 0.12 * smooth(0.85, 1, t)), up: (t) => (t < 0.3 ? [0, 1, 0] : [-1, 0.05, 0]),
    })
  })
  return { parts: [m.geometry()], box: { x0: -13, x1: 10.6, z: 1.9, y: 5 } }
}

/** One broad ribbon, bent like a question mark; it lies on its side */
function deaver(): Model {
  const m = new Mould()
  const pts: V3[] = [[-12.6, 0, 1.3], [-12.9, 0, 0.5], [-12.2, 0, 0], [-8, 0, 0], [0, 0, 0], [5, 0, 0.25]]
  for (let i = 1; i <= 9; i++) { const a = (i / 9) * PI * 1.12; pts.push([5.6 + sin(a) * 4.6, 0, -3.9 + cos(a) * 4.2]) }
  m.within(move(-0.4, 1.36, 1.4), () => m.bar({ line: through(pts), wide: 0.17, thick: 2.6, round: 0.8, along: 110 }))
  return { parts: [m.geometry()], box: { x0: -13.4, x1: 10, z: 3.4, y: 2.8 } }
}

/** A frame that holds a wound open by itself: two open side blades and a middle one */
function balfour(): Model {
  const m = new Mould(), y = 3.5
  for (const x of [-7.4, -6.1]) m.bar({ line: (t) => [x, y, mix(-9.6, 9.6, t)], wide: 0.46, thick: 0.46, round: 1, along: 2 })
  for (const s of [1, -1]) {
    m.box([-6.75, y, s * 7.6], [2.4, 0.95, 1.3], 0.35)
    m.bar({ line: bent([[-6, y, s * 7.6], [3.4, y, s * 7.6], [6.4, y, s * 6.8]], 1.2), wide: 0.72, thick: 0.5, round: 0.5, along: 30 })
    // Side blade: bent wire
    m.bar({ line: through([[0, y, s * 7.5], [0, y - 1.6, s * 7.4], [0.5, 0.5, s * 7.7], [1.4, 0.16, s * 8.3], [3.6, 0.16, s * 8.3], [4.6, 0.5, s * 7.7], [5.1, y - 1.6, s * 7.1], [5.1, y, s * 7.2]]), wide: 0.3, thick: 0.3, round: 1, along: 50 })
  }
  m.within(move(-6.75, y + 0.62, 5.6), () => { m.turned([[0.5, 0], [0.62, 0.1], [0.62, 0.35], [0.4, 0.5], [0.001, 0.52]], 16) })
  m.box([-6.75, y, 0], [2.4, 0.9, 1.3], 0.35)
  m.bar({ line: (t) => [mix(-6.4, 7.6, t), y + 0.1, 0], wide: 0.66, thick: 0.42, round: 0.5, along: 2 })
  m.bar({ line: bent([[7, y + 0.1, 0], [9, y + 0.1, 0], [9.3, 0.6, 0], [10.4, 0.16, 0]], 1), wide: (t) => mix(0.9, 6.2, smooth(0.08, 0.5, t)), thick: 0.2, round: 0.8, up: (t) => (t < 0.3 ? [0, 1, 0] : [1, 0.1, 0]), along: 50 })
  return { parts: [m.geometry()], box: { x0: -7.8, x1: 10.4, z: 9.8, y: 4 } }
}

/** A bent sucker with a knob at its tip */
function yankauer(): Model {
  const m = new Mould()
  const line = through([[-12, 0.6, 0], [-6, 0.6, 0], [0, 0.72, 0], [5, 1.2, 0], [9, 2.4, 0], [11.4, 3.7, 0]])
  m.bar({ line, wide: (t) => tubeR(t) * 2, thick: (t) => tubeR(t) * 2, round: 1, along: 120, shade: (t) => (t > 0.09 && t < 0.34 && (t * 60) % 1 < 0.3 ? 0.6 : 1) })
  const tip = line(1), before = line(0.985)
  const dir = new T.Vector3(tip[0] - before[0], tip[1] - before[1], tip[2] - before[2]).normalize()
  m.within(new T.Matrix4().compose(new T.Vector3(...tip), new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir), new T.Vector3(1, 1, 1)), () => {
    m.turned([[0.26, -0.35], [0.4, -0.16], [0.46, 0.06], [0.42, 0.28], [0.27, 0.42], [0.16, 0.44]], 24)
    m.turned([[0.16, 0.44], [0.15, 0.2], [0.001, 0.2]], 24, () => 0.12)
    for (let i = 0; i < 4; i++) { const a = (i / 4) * PI * 2 + 0.6; m.ball([cos(a) * 0.43, 0.1, sin(a) * 0.43], [0.06, 0.06, 0.06], 0.1, 5) }
  })
  return { parts: [m.geometry()], box: { x0: -12, x1: 11.8, z: 0.9, y: 4 } }
}
const tubeR = (t: number) => (t < 0.05 ? 0.3 + 0.04 * sin(t * 380) : mix(0.5, 0.26, smooth(0.3, 0.5, t)))

/** A straight sucker inside a sleeve full of holes */
function poole(): Model {
  const m = new Mould()
  m.bar({ line: bent([[-12.6, 1.7, 0], [-10.4, 0.52, 0], [11, 0.52, 0]], 1), wide: (t) => (t < 0.06 ? 0.62 + 0.08 * sin(t * 300) : 0.62), thick: (t) => (t < 0.06 ? 0.62 + 0.08 * sin(t * 300) : 0.62), round: 1, along: 80 })
  m.bar({ line: (t) => [mix(-3.4, 11.4, t), 0.52, 0], wide: (t) => (t > 0.985 ? 0.7 : 1), thick: (t) => (t > 0.985 ? 0.7 : 1), round: 1, along: 66 })
  m.bar({ line: (t) => [mix(-3.9, -3.2, t), 0.52, 0], wide: 1.2, thick: 1.2, round: 1, along: 2 })
  for (let i = 0; i < 17; i++) for (let k = 0; k < 6; k++) {
    const a = ((k + (i % 2) / 2) / 6) * PI * 2, x = -2.3 + i * 0.8
    m.ball([x, 0.52 + cos(a) * 0.485, sin(a) * 0.485], [0.13, abs(cos(a)) * 0.02 + 0.03, abs(sin(a)) * 0.02 + 0.03 + abs(cos(a)) * 0.09], 0.08, 5)
  }
  return { parts: [m.geometry()], box: { x0: -12.8, x1: 11.6, z: 0.9, y: 1.4 } }
}

/** Folded cloths for the belly, each with its blue thread */
function laps(): Model {
  const m = new Mould()
  for (let i = 0; i < 3; i++) {
    const y = 0.42 + i * 0.72, off = [0, 0.18, -0.1][i]
    m.color = new T.Color('#fdfdfb')
    m.bar({ line: (t) => [(t - 0.5) * 9.4 + off, y, off * 0.7], wide: 9.2, thick: (t) => 0.72 - 0.06 * sin(t * 40), round: 0.95, along: 40, shade: (t, [c]) => 0.95 + 0.05 * sin(t * 90) - (abs(c) > 0.7 ? 0.1 : 0) })
    m.color = new T.Color('#3f8fd0')
    m.box([off + 3.7, y, off * 0.7], [0.36, 0.735, 9.24], 0.9)
  }
  return { parts: [m.geometry()], cloth: true, box: { x0: -4.8, x1: 4.9, z: 4.7, y: 2.3 } }
}

const taper = (stops: [number, number][]) => (t: number) => {
  for (let i = 1; i < stops.length; i++) if (t <= stops[i][0]) return mix(stops[i - 1][1], stops[i][1], smooth(stops[i - 1][0], stops[i][0], t))
  return stops[stops.length - 1][1]
}

const MAKE: Record<ModelId, () => Model> = {
  scalpel3: () => scalpel({ handle: 12.4, wide: 0.92, blade: 3.3, belly: 0.72, waist: 0.32 }),
  scalpel4: () => scalpel({ handle: 13.6, wide: 1.28, blade: 4.4, belly: 1.08, waist: 0.2 }),
  mayoStraight: () => scissors({ shank: 10.6, bar: 0.5, jaw: 5, base: 0.66, tip: 0.36 }),
  mayoCurved: () => scissors({ shank: 10.6, bar: 0.5, jaw: 5, base: 0.66, tip: 0.36, curve: 1.15 }),
  metz: () => scissors({ shank: 13.6, bar: 0.38, jaw: 3.9, base: 0.38, tip: 0.17, curve: 0.75 }),
  tissue: () => pinch({ length: 14.5, wide: taper([[0, 0.8], [0.35, 1.02], [0.6, 0.95], [1, 0.4]]), teeth: true, grip: [0.3, 0.6] }),
  dressing: () => pinch({ length: 14.5, wide: taper([[0, 0.8], [0.35, 1.02], [0.6, 0.95], [1, 0.48]]), ribs: 'cross', grip: [0.3, 0.6] }),
  adson: () => pinch({ length: 12, wide: taper([[0, 0.8], [0.3, 1.3], [0.62, 1.42], [0.8, 0.42], [1, 0.24]]), gap: 0.42, teeth: true, grip: [0.36, 0.62] }),
  debakey: () => pinch({ length: 20, wide: taper([[0, 0.75], [0.3, 0.98], [0.52, 0.86], [0.78, 0.36], [1, 0.27]]), gap: 0.6, ribs: 'along', grip: [0.26, 0.5] }),
  mosquito: () => clampOf(7.9, 0.3, { jaw: 2.8, base: 0.24, tip: 0.1, from: 0.12, fine: 9, curve: 0.45 }, [1.12, 0.94]),
  kelly: () => clampOf(9.6, 0.38, { jaw: 4, base: 0.33, tip: 0.17, from: 0.52, fine: 6, curve: 0.8 }),
  kocher: () => clampOf(11, 0.42, { jaw: 4.6, base: 0.36, tip: 0.22, from: 0.1, fine: 5, teeth: true }),
  needle: () => clampOf(12.6, 0.42, { jaw: 2.3, base: 0.44, tip: 0.3, from: 0.16, cross: true, fine: 6 }, [1.4, 1.15]),
  allis, babcock,
  towel: towelClip,
  army: armyNavy, richardson, deaver, balfour, yankauer, poole,
  lap: laps,
}

const made = new Map<ModelId, Model>()
export function modelOf(id: ModelId): Model {
  let m = made.get(id)
  if (!m) made.set(id, m = MAKE[id]())
  return m
}
export const MODEL_IDS = Object.keys(MAKE) as ModelId[]

/** One instrument to put in a scene; `open` turns the jaws apart (0–1) */
export function instrument(id: ModelId, metal: T.Material, fabric: T.Material): T.Group & { open?: (k: number) => void } {
  const model = modelOf(id), g: T.Group & { open?: (k: number) => void } = new T.Group()
  const halves = model.parts.map((geo) => {
    const mesh = new T.Mesh(geo, model.cloth ? fabric : metal)
    mesh.castShadow = mesh.receiveShadow = true
    g.add(mesh)
    return mesh
  })
  if (model.open) g.open = (k) => { halves[0].rotation.y = model.open! * k; halves[1].rotation.y = -model.open! * k }
  return g
}

