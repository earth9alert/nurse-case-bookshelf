import { crossings, LINK, Rope, THICK, type Held, type P3, type Rod } from './rope'

/**
 * Tying with a needle holder, as the hands do it. x: to the surgeon's right, y: up from the skin,
 * z: towards the surgeon. The wound runs along x. The short end (red) starts on the far side and
 * the long end (blue) on the near side; every throw swaps them.
 */

export type KnotId = 'square' | 'surgeon' | 'granny'

/** A throw: how many turns round the holder, and whether the thread goes over it first, as it should */
export interface Throw { turns: number; over: boolean }

export const THROWS: Record<KnotId, Throw[]> = {
  square: [{ turns: 1, over: true }, { turns: 1, over: true }, { turns: 1, over: true }],
  surgeon: [{ turns: 2, over: true }, { turns: 1, over: true }, { turns: 1, over: true }],
  granny: [{ turns: 1, over: true }, { turns: 1, over: false }],
}

/** What one stretch of the film shows */
export type Part = 'start' | 'wrap' | 'grab' | 'lay' | 'cut' | 'open'

/** Where a tool is: its tip, the way back to the hand, how far its jaws are open and whether it is there at all (0–1) */
export interface Tool { tip: P3; back: P3; jaw: number; shown: number }

export interface Frame {
  thread: Float32Array
  /** The last node that is out */
  to: number
  holder: Tool
  scissors: Tool
  /** Where the fingers hold the long end, and how much of them is there */
  hand: P3
  fingers: number
  /** Half the width of the stitch: the edges of the wound come together */
  half: number
  /** The ends have been cut off */
  cut: boolean
}

/** `from` and `to` are pictures of the film */
export interface Scene { part: Part; throwNo: number; from: number; to: number }

export interface Film {
  frames: Frame[]
  scenes: Scene[]
  /** Nodes: the short end is before `middle`, the long end after it */
  middle: number
  nodes: number
  under: [number, number]
  /** The thread is cut after these nodes, once `cut` */
  cuts: [number, number]
}

const { sqrt, min, max, floor, ceil } = Math
const clamp = (v: number, a = 0, b = 1) => min(max(v, a), b)
const ease = (k: number) => { const t = clamp(k); return t * t * (3 - 2 * t) }
const mix = (a: P3, b: P3, k: number): P3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
const add = (a: P3, b: P3, k = 1): P3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const unit = (a: P3): P3 => { const l = sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

/** Cosine and sine of a part of a turn, by sums alone (see rope.ts) */
export function around(turns: number): [number, number] {
  const a = (turns - floor(turns + 0.5)) * 6.283185307179586, q = a * a
  let c = 1, s = 1
  for (let k = 11; k >= 1; k--) { c = 1 - (q / ((2 * k - 1) * 2 * k)) * c; s = 1 - (q / (2 * k * (2 * k + 1))) * s }
  return [c, a * s]
}

/** Links on each side; of the long end only so much is out as the fingers have let go of */
const RED = 34, TISSUE = 17, BLUE = 110, OUT = 50
/** What hangs down behind the fingers */
const BEHIND = 8
/** How the thread behaves while it is only led about, and while it is drawn tight */
const LOOSE = { rounds: 8, stiff: 0.1, rub: 0.1 }, TIGHT = { rounds: 14, grip: 0.05, rub: 0.05 }
/** This many moments of the simulation make one picture */
const KEEP = 12
const HALF_OPEN = 7.5, HALF_SHUT = 5.2

export function knotRope(half = HALF_OPEN): Rope {
  const points: P3[] = []
  for (let i = RED; i > 0; i--) points.push([-0.12 * i, THICK + 1.2, -half - i * LINK])
  // Through the tissue in a shallow curve
  for (let i = 0; i <= TISSUE; i++) points.push(underAt(i / TISSUE, half))
  for (let i = 1; i <= BLUE; i++) points.push([-0.12 * i * LINK, THICK + 0.6 * i * LINK, half + 0.79 * i * LINK])
  return new Rope(points, [RED, RED + TISSUE], RED + TISSUE + OUT)
}

function underAt(t: number, half: number): P3 {
  const [c, s] = around(t / 2)
  return [0, THICK * 0.4 - s * 5.6, -half * c]
}

/** The whole film of one knot, picture by picture: a page can show the beginning while the rest is worked out */
export function* tie(id: KnotId): Generator<Frame | Scene, Omit<Film, 'frames' | 'scenes'>> {
  const rope = knotRope()
  const tail = 1
  const cuts: [number, number] = [0, rope.n - 1]
  let half = HALF_OPEN, tick = 0, count = 0, cut = false

  // What the hands do
  let hand: P3 = rope.at(rope.end), fingers = 1, holding = true
  let grabbed = false, solid = false
  /** Where the free part of the long end begins, and how much thread it needs from there: the fingers see to that */
  let base = RED + TISSUE, length = 0
  const far = (p: P3, q: P3) => { const d = add(p, q, -1); return sqrt(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]) }
  /** The way over the holder: up to it, so many turns round it, and on to the hand */
  const way = (turns: number, along: number) => far(rope.at(base), add(holder.tip, holder.back, 13)) + 15.5 * turns + far(add(holder.tip, holder.back, along), hand)
  const holder: Tool = { tip: [62, 60, 22], back: unit([0.9, 0.2, 0.3]), jaw: 0, shown: 0 }
  const snips: Tool = { tip: [70, 50, 30], back: unit([0.8, 0.42, 0.42]), jaw: 1, shown: 0 }

  const picture = (): Frame => {
    count++
    const copy = (t: Tool): Tool => ({ tip: [...t.tip], back: [...t.back], jaw: t.jaw, shown: t.shown })
    const thread = Float32Array.from(rope.x), to = min(rope.end + BEHIND, rope.n - 1)
    for (let i = rope.end + 1; i <= to; i++) { const j = (i - rope.end) * LINK; thread.set([hand[0] - 0.2 * j, hand[1] - 0.95 * j, hand[2] + 0.2 * j], i * 3) }
    return { thread, to, holder: copy(holder), scissors: copy(snips), hand: [...hand], fingers, half, cut }
  }
  const moment = (o?: Parameters<Rope['step']>[2]) => {
    for (let i = 0; i <= TISSUE; i++) rope.x.set(underAt(i / TISSUE, half), (RED + i) * 3)
    const held: Held[] = []
    if (holding) held.push({ node: rope.end, at: hand })
    if (grabbed) held.push({ node: tail, at: holder.tip })
    const rod: Rod | null = solid ? { tip: holder.tip, back: holder.back, length: 80, r0: 1.0, r1: 1.7 } : null
    rope.step(held, rod, o)
    return ++tick % KEEP === 0
  }
  /** Do something over a number of moments, or until it is done */
  function* over(moments: number, act: (k: number) => boolean | void, o: Parameters<Rope['step']>[2] = LOOSE): Generator<Frame, void> {
    for (let i = 1; i <= moments; i++) {
      const done = act(i / moments)
      if (o === LOOSE && holding && length > 0) rope.feed(min(0.26, max(-0.2, (base + length / LINK - rope.out) * LINK)))
      if (moment(o)) yield picture()
      if (done) return
    }
  }
  function* scene(part: Part, throwNo: number, run: () => Generator<Frame, void>): Generator<Frame | Scene, void> {
    const from = max(0, count - 1)
    yield* run()
    yield { part, throwNo, from, to: count - 1 }
  }

  /**
   * Draw the two ends apart, always the one that is slacker: pulled unevenly, one end would only
   * wind round the other. True once both are taut.
   */
  const pull = (s: number, taut: number): boolean => {
    const a = rope.stretch(tail, tail + 7), b = rope.stretch(rope.end - 9, rope.end - 1)
    const low = (p: P3): P3 => (p[1] > 5 ? [p[0], p[1] - 0.008, p[2]] : p)
    if (a < taut && a <= b + 0.004) holder.tip = low(add(holder.tip, [0, 0, s], 0.06))
    if (b < taut && b <= a + 0.004) {
      if (hand[2] * -s < 36) hand = low(add(hand, [0, 0, -s], 0.05))
      rope.feed(-0.05)
    }
    return a >= taut * 0.9 && b >= taut * 0.9
  }

  // Let it settle before the film begins
  { const from = hand; for (let i = 1; i <= 400; i++) { hand = mix(from, [-10, 38, 40], ease(i / 260)); rope.feed((base + far(rope.at(base), hand) * 1.03 / LINK - rope.out) * 0.05); moment(LOOSE) } }
  tick = 0
  yield picture()

  const throws = THROWS[id]
  for (let no = 0; no < throws.length; no++) {
    const { turns, over: right } = throws[no]
    /** The side the long end is on; everything is mirrored for every other throw */
    const s = no % 2 ? -1 : 1
    const m = (p: P3): P3 => [p[0], p[1], p[2] * s]
    const wrapTip = m([-11, 21, -4]), wrapBack = unit(m([0.9, 0.2, 0.3]))

    yield* scene('start', no, function* () {
      if (rope.apart > THICK * 2) {
        const wide = rope.apart
        yield* over(420, (k) => { rope.apart = mix([wide, 0, 0], [THICK * 2, 0, 0], ease(k / 0.7))[0]; pull(-s, 0.034) }, TIGHT)
      }
      const fromTip = holder.tip, fromBack = holder.back, fromHand = hand
      const free = no ? add(fromTip, fromBack, 26) : fromTip
      const lifted: P3 = [free[0] + 14, 34, free[2]]
      grabbed = false
      solid = true
      yield* over(no ? 520 : 380, (k) => {
        holder.shown = ease(k * 4 + (no ? 1 : 0))
        if (no) {
          // Let go of the short end, back out, and come in again between the two ends
          holder.jaw = ease(k * 8) * (1 - ease((k - 0.75) * 4)) * 0.6
          holder.tip = mix(mix(mix(fromTip, free, ease(k * 3.2)), lifted, ease((k - 0.3) / 0.3)), wrapTip, ease((k - 0.55) / 0.45))
          holder.back = unit(mix(fromBack, wrapBack, ease((k - 0.25) / 0.5)))
        } else {
          holder.tip = mix(fromTip, wrapTip, ease(k))
          holder.back = wrapBack
        }
        hand = mix(fromHand, m([-9, 34, 26]), ease((k - (no ? 0.25 : 0.2)) / 0.6))
        length = far(rope.at(base), hand) * 1.03 + 1
      })
    })

    /** Where the fingers go round the holder: `a` in turns from the side the long end is on */
    const round = (a: number, along: number, r: number): P3 => {
      const c = add(holder.tip, holder.back, along)
      const side = unit(cross(holder.back, [0, 1, 0]))
      const out: P3 = side[2] * s > 0 ? side : [-side[0], -side[1], -side[2]]
      const up = cross(out, holder.back)[1] > 0 ? cross(out, holder.back) : cross(holder.back, out)
      const [co, si] = around(a)
      return add(add(c, out, co * r), up, si * r)
    }

    yield* scene('wrap', no, function* () {
      const fromHand = hand, to = right ? 1 : -1, end = turns + (right ? 0.16 : 0.66)
      yield* over(260 + 420 * turns, (k) => {
        const a = ease(k) * end
        hand = mix(fromHand, round(to * a, 13 - 8 * (a / end), 13), ease(k * 7))
        length = max(far(rope.at(base), hand), a > 0.12 ? way(max(0, a - end + turns - 0.09), 13 - 8 * (a / end)) : 0) * 1.03 + 1
      })
    })

    yield* scene('grab', no, function* () {
      const fromTip = holder.tip, fromBack = holder.back
      const goal = rope.at(tail), grabBack = unit(m([0.62, 0.5, 0.6]))
      // The fingers go along beside the holder, but never down to the skin
      const beside = add(hand, fromTip, -1), offset: P3 = [beside[0], max(beside[1], 13), beside[2]], above = add(goal, grabBack, 7)
      yield* over(520, (k) => {
        const a = ease(k / 0.72)
        holder.tip = mix(mix(fromTip, above, a), goal, ease((k - 0.68) / 0.24))
        holder.back = unit(mix(fromBack, grabBack, a))
        holder.jaw = ease(k * 4) * (1 - ease((k - 0.92) / 0.08))
        hand = add(add(holder.tip, mix(beside, offset, a)), [0, 3, 0], a)
        length = way(turns, 6) * 1.03 + 1.5
      })
      grabbed = true
    })

    yield* scene('lay', no, function* () {
      const fromTip = holder.tip, fromBack = holder.back, fromHand = hand
      const through = add(fromTip, fromBack, 30)
      length = 0
      // The short end comes through the turns…
      yield* over(380, (k) => {
        holder.tip = mix(fromTip, through, ease(k))
        hand = mix(fromHand, add(fromHand, m([-6, 2, 2])), ease(k))
      })
      // …then the two ends change sides…
      const t2 = holder.tip, h2 = hand, layBack = unit(m([0.55, 0.42, 0.72]))
      // They pass each other the way the thread is wound, or the turn would only come undone
      const d = right ? 1 : -1
      yield* over(560, (k) => {
        const a = ease(k * 1.7), b = ease((k - 0.42) / 0.58)
        holder.tip = mix(mix(t2, m([24 * d, 22, 2]), a), m([5 * d, 9, 13]), b)
        holder.back = unit(mix(fromBack, layBack, ease(k)))
        hand = mix(mix(h2, m([-26 * d, 24, -8]), a), m([-4 * d, 9, -34]), b)
        rope.feed(rope.out > base + 44 ? -0.035 : 0)
      })
      // …and are drawn apart, low and evenly, until the throw lies flat
      const fromHalf = half
      let still = 0
      yield* over(1300, (k) => {
        still = pull(s, 0.034) ? still + 1 : 0
        if (no === 0) half = fromHalf + (HALF_SHUT - fromHalf) * ease((k - 0.3) / 0.35)
        return k > 0.6 && still > 50
      }, TIGHT)
      // The knot is where the two ends touch last
      for (let i = rope.end - 2; i > RED + TISSUE; i--) { const p = rope.at(i); if (p[0] * p[0] + p[2] * p[2] < 20) { base = i; break } }
      length = 0
    })

    // Two throws make the knot: loosened, the way the ends go round each other is plain to see
    if (no === 1) yield* scene('open', no, function* () {
      const fromTip = holder.tip, fromHand = hand
      yield* over(700, (k) => {
        const e = ease(k / 0.75)
        rope.apart = THICK * (2 + (throws[0].turns > 1 ? 2.3 : 3.2) * e)
        holder.tip = add(fromTip, [0, 1, -13 * s], e)
        hand = add(fromHand, [0, 1, 13 * s], e)
      }, { rounds: 14, weight: 0.02, grip: 0.02, rub: 0.02 })
    })
  }

  // How much of each end is left over the knot
  const mid = RED + ceil(TISSUE / 2)
  const last = (list: number[], other: [number, number]) => list.find((i) => { const p = rope.at(i); for (let j = other[0]; j <= other[1]; j++) { const q = rope.at(j), dx = p[0] - q[0], dy = p[1] - q[1], dz = p[2] - q[2]; if (dx * dx + dy * dy + dz * dz < 4.4) return true } return false })
  const reds = Array.from({ length: RED }, (_, i) => i), blues = Array.from({ length: rope.end - RED - TISSUE }, (_, i) => rope.end - i)
  const STUB = 7
  cuts[0] = max(2, (last(reds, [mid, rope.end]) ?? RED - 6) - STUB)
  cuts[1] = min(rope.end - 3, (last(blues, [0, mid]) ?? RED + TISSUE + 6) + STUB)

  if (throws.length > 2) yield* scene('cut', throws.length, function* () {
    const s = throws.length % 2 ? 1 : -1
    const fromTip = holder.tip, fromBack = holder.back, fromHand = hand, upBack = unit([0.5, 0.75, 0.42 * s])
    // Both ends are held up together…
    yield* over(520, (k) => {
      const a = ease(k)
      holder.tip = mix(fromTip, [2.5, 30, 5 * s], a)
      holder.back = unit(mix(fromBack, upBack, a))
      hand = mix(fromHand, [-2.5, 46, -6 * s], a)
      snips.shown = ease(k * 2 - 0.6)
      const goal = mix(rope.at(cuts[0]), rope.at(cuts[1]), 0.5)
      snips.tip = mix([58, 40, 30], add(goal, snips.back, 3), ease((k - 0.25) / 0.75))
    })
    // …and cut in one go
    const at = snips.tip
    yield* over(130, (k) => { snips.tip = add(at, snips.back, -7 * ease(k)) })
    yield* over(60, (k) => { snips.jaw = 1 - ease(k) })
    rope.cuts.add(cuts[0]).add(cuts[1])
    cut = true
    const t2 = holder.tip, h2 = hand, s2 = snips.tip
    yield* over(420, (k) => {
      const a = ease(k)
      holder.tip = add(t2, [46, 40, 20 * s], a)
      hand = add(h2, [-46, 40, 0], a)
      snips.tip = add(s2, [46, 10, 30], a)
      holder.shown = fingers = snips.shown = 1 - ease((k - 0.55) / 0.45)
    })
    grabbed = holding = solid = false
  })

  return { middle: mid, nodes: rope.n, under: rope.under, cuts }
}

export function film(id: KnotId): Film {
  const run = tie(id), frames: Frame[] = [], scenes: Scene[] = []
  for (;;) {
    const next = run.next()
    if (next.done) return { frames, scenes, ...next.value }
    if ('part' in next.value) scenes.push(next.value)
    else frames.push(next.value)
  }
}

/** How often, and which way, the two ends go round each other in a picture */
export const twist = (f: Film, at: number) => crossings(f.frames[at].thread, [0, f.middle], [f.middle, f.frames[at].to - BEHIND])
