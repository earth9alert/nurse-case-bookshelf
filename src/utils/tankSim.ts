import { fishName, fishSize, isHungry, type Fish, type FishKind } from './aquarium'

/**
 * How everything in the tank moves. Lengths are in tank units (a grown fish is about 40 long), so
 * the tank behaves the same on the home card and full screen; the picture is made in tank3d/.
 */

export interface Swimmer {
  id: string
  kind: FishKind
  color: number
  name: string
  size: number
  hungry: boolean
  x: number
  y: number
  vx: number
  vy: number
  /** Where it is heading, and until when it is happy with that */
  tx: number
  ty: number
  until: number
  /** Tail beat */
  phase: number
  /** -1 facing left … 1 facing right; in between while turning */
  face: number
  tilt: number
  /** Nearer fish are drawn larger and over the others */
  z: number
  happyUntil: number
  nameUntil: number
  /** 0 … 1, puffer only */
  puff: number
  puffUntil: number
  /** Mouth open, just before a bite */
  gape: number
  biteUntil: number
}

export interface Pellet { x: number; y: number; vy: number; sway: number; landed: number; color: number }
export interface Bubble { x: number; y: number; r: number; sway: number }
/** Hearts, crumbs, sparkles and the "z" of a sleeping fish */
export interface Bit { kind: 'heart' | 'crumb' | 'pop' | 'zzz'; x: number; y: number; vx: number; vy: number; born: number; life: number }
export interface Ripple { x: number; y: number; born: number }
export interface Ball { x: number; y: number; vx: number; vy: number; spin: number; movedAt: number; held: boolean }

export interface TankSim {
  w: number
  h: number
  t: number
  fish: Swimmer[]
  food: Pellet[]
  bubbles: Bubble[]
  bits: Bit[]
  ripples: Ripple[]
  ball: Ball | null
  /** The finger the fish follow */
  lure: { x: number; y: number } | null
  /** Bedtime, not darkness */
  night: boolean
  /** Touching the tank at night keeps the fish up for a while */
  awakeUntil: number
  /** Where bubbles rise from (an open chest) */
  vents: { x: number; y: number }[]
  rnd: () => number
}

export const SURFACE = 12
export const BALL_R = 11
export const MAX_FOOD = 24
const FOOD_REST = 14
/** Some take it slowly, some do not */
const PACE: Partial<Record<FishKind, number>> = { jelly: 0.5, lion: 0.66, turtle: 0.72, ray: 0.85, shark: 1.25 }
export const sandHeight = (h: number) => 16 + h * 0.13
export const floorOf = (sim: { h: number }) => sim.h - sandHeight(sim.h)

export function createSim(w: number, h: number, rnd: () => number = Math.random): TankSim {
  return {
    w, h, t: 0, fish: [], food: [], bubbles: [], bits: [], ripples: [], ball: null, lure: null,
    night: false, awakeUntil: 0, vents: [], rnd,
  }
}

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi)
export const asleep = (sim: TankSim) => sim.night && sim.t >= sim.awakeUntil

/** How far each creature reaches above its middle */
export const TALL: Record<FishKind, number> = {
  gold: 20, clown: 17, betta: 22, tang: 18, puffer: 16, angel: 28, jelly: 16, turtle: 16, shark: 21, lion: 22, dragon: 16, ray: 17,
}

/** The room a fish has: clear of the glass, the surface and the sand */
function room(sim: TankSim, s: Swimmer) {
  const m = 20 * s.size
  return { left: m, right: Math.max(m, sim.w - m), top: SURFACE + (TALL[s.kind] - 3) * s.size, bottom: Math.max(SURFACE + TALL[s.kind] * s.size, floorOf(sim) - 7 * s.size) }
}

function wander(sim: TankSim, s: Swimmer) {
  const r = room(sim, s)
  const sleepy = asleep(sim)
  // Asleep they settle low; a hungry fish keeps to the top, where food comes from
  const [from, to] = sleepy ? [0.6, 1] : s.hungry ? [0, 0.55] : [0.05, 0.95]
  // Of a few places, the one with the most room around it, or all of them meet in the middle
  let best = -1
  for (let i = 0; i < 6; i++) {
    let x = r.left + sim.rnd() * (r.right - r.left)
    const y = r.top + (from + sim.rnd() * (to - from)) * (r.bottom - r.top)
    if (!sleepy && Math.abs(x - s.x) < 40) x = clamp(s.x + (sim.rnd() < 0.5 ? -1 : 1) * 90, r.left, r.right)
    let free = 1e4
    for (const o of sim.fish) if (o !== s) free = Math.min(free, Math.hypot(o.tx - x, o.ty - y), Math.hypot(o.x - x, o.y - y) * 1.4)
    if (free > best) [best, s.tx, s.ty] = [free, x, y]
  }
  s.until = sim.t + 3 + sim.rnd() * 5
}

/** Take the fish as they are in the document: new ones drop in, gone ones leave, the rest swim on */
export function setFish(sim: TankSim, fish: Fish[], now: number) {
  const have = new Map(sim.fish.map((s) => [s.id, s]))
  const first = sim.fish.length === 0
  sim.fish = fish.map((f, i) => {
    const same = { kind: f.kind, color: f.color, name: fishName(f), size: fishSize(f), hungry: isHungry(f, now) }
    const old = have.get(f.id)
    if (old) return Object.assign(old, same)
    const s: Swimmer = {
      id: f.id, ...same, x: sim.w * (0.15 + 0.7 * sim.rnd()), y: SURFACE + 12, vx: 0, vy: 0, tx: 0, ty: 0, until: 0,
      phase: sim.rnd() * 6, face: sim.rnd() < 0.5 ? -1 : 1, tilt: 0, z: ((i * 0.37 + 0.2) % 1), happyUntil: 0, nameUntil: 0,
      puff: 0, puffUntil: 0, gape: 0, biteUntil: 0,
    }
    if (first) {
      // Spread out to begin with
      const r = room(sim, s)
      s.x = r.left + ((i + 0.5) / fish.length) * (r.right - r.left)
      s.y = r.top + (0.15 + 0.7 * ((i * 0.618) % 1)) * (r.bottom - r.top)
    } else {
      s.vy = 60
      s.nameUntil = sim.t + 3
      sim.ripples.push({ x: s.x, y: SURFACE, born: sim.t })
    }
    wander(sim, s)
    return s
  })
}

export function resize(sim: TankSim, w: number, h: number) {
  if (w === sim.w && h === sim.h) return
  const sx = w / sim.w, sy = h / sim.h
  for (const p of [...sim.fish, ...sim.food, ...sim.bubbles, ...(sim.ball ? [sim.ball] : [])]) {
    p.x *= sx
    p.y *= sy
  }
  for (const s of sim.fish) s.until = 0
  sim.w = w
  sim.h = h
}

export function dropFood(sim: TankSim, x: number, y = SURFACE, count = 1) {
  for (let i = 0; i < count && sim.food.length < MAX_FOOD; i++) {
    sim.food.push({
      x: clamp(x + (count > 1 ? (sim.rnd() - 0.5) * sim.w * 0.45 : 0), 8, sim.w - 8), y: Math.max(SURFACE, y) - (count > 1 ? sim.rnd() * 6 : 0),
      vy: 13 + sim.rnd() * 9, sway: sim.rnd() * 6, landed: 0, color: Math.floor(sim.rnd() * 3),
    })
  }
  sim.ripples.push({ x, y: Math.max(SURFACE, y), born: sim.t })
  sim.awakeUntil = sim.t + 25
}

export const fishAt = (sim: TankSim, x: number, y: number): Swimmer | undefined =>
  [...sim.fish].sort((a, b) => b.z - a.z).find((s) => Math.hypot((s.x - x) / 1.25, s.y - y) < 19 * s.size + 5)

export const bubbleAt = (sim: TankSim, x: number, y: number) => sim.bubbles.find((b) => Math.hypot(b.x - x, b.y - y) < b.r + 9)

function burst(sim: TankSim, kind: Bit['kind'], x: number, y: number, count: number) {
  for (let i = 0; i < count; i++) {
    const heart = kind === 'heart'
    sim.bits.push({
      kind, x: x + (sim.rnd() - 0.5) * 14, y: y - (heart ? 8 : 0), vx: (sim.rnd() - 0.5) * (heart ? 14 : 46),
      vy: heart ? -20 - sim.rnd() * 12 : (sim.rnd() - 0.5) * 46, born: sim.t + (heart ? i * 0.12 : 0), life: heart ? 1.5 : 0.5,
    })
  }
}

/** A stroke: it shows its name and is pleased. The puffer puffs up. */
export function pet(sim: TankSim, s: Swimmer) {
  s.happyUntil = sim.t + 1.6
  s.nameUntil = sim.t + 2.6
  if (s.kind === 'puffer') s.puffUntil = sim.t + 2.4
  sim.awakeUntil = sim.t + 25
  burst(sim, 'heart', s.x, s.y - 8 * s.size, 3)
}

/** A tap on the water: the fish nearby come and look */
export function call(sim: TankSim, x: number, y: number) {
  sim.ripples.push({ x, y, born: sim.t })
  sim.awakeUntil = sim.t + 25
  for (const s of sim.fish) {
    if (Math.hypot(s.x - x, s.y - y) > sim.w * 0.6) continue
    const r = room(sim, s)
    s.tx = clamp(x + (sim.rnd() - 0.5) * 50, r.left, r.right)
    s.ty = clamp(y + (sim.rnd() - 0.5) * 34, r.top, r.bottom)
    s.until = sim.t + 3
  }
}

export function pop(sim: TankSim, b: Bubble) {
  sim.bubbles = sim.bubbles.filter((x) => x !== b)
  burst(sim, 'pop', b.x, b.y, 6)
}

export function setBall(sim: TankSim, on: boolean) {
  if (on && !sim.ball) sim.ball = { x: sim.w * 0.5, y: SURFACE + 4, vx: 26, vy: 40, spin: 0, movedAt: sim.t, held: false }
  if (!on) sim.ball = null
}

/** Advance by `dt` seconds. Returns the fish that took a bite. */
export function step(sim: TankSim, dt: number): string[] {
  sim.t += dt
  const { t } = sim
  const floor = floorOf(sim)
  const sleepy = asleep(sim)
  const eaten: string[] = []

  for (const p of sim.food) {
    if (p.y < floor + 5) {
      p.y += p.vy * dt
      p.x = clamp(p.x + Math.sin(t * 2.4 + p.sway) * 5 * dt, 5, sim.w - 5)
    } else if (!p.landed) p.landed = t
  }
  sim.food = sim.food.filter((p) => !p.landed || t - p.landed < FOOD_REST)

  const ball = sim.ball
  if (ball && !ball.held) {
    ball.vy += (ball.y > SURFACE + 5 ? -46 : 30) * dt
    const drag = Math.exp(-0.9 * dt)
    ball.vx *= drag
    ball.vy *= drag
    ball.x += ball.vx * dt
    ball.y += ball.vy * dt
    if (ball.x < BALL_R || ball.x > sim.w - BALL_R) ball.vx *= -0.75
    if (ball.y > floor) ball.vy = -Math.abs(ball.vy) * 0.6
    ball.x = clamp(ball.x, BALL_R, sim.w - BALL_R)
    ball.y = clamp(ball.y, SURFACE - 2, floor)
    ball.spin += (ball.vx / BALL_R) * dt
    if (Math.hypot(ball.vx, ball.vy) > 34) ball.movedAt = t
  }

  for (const [i, s] of sim.fish.entries()) {
    const r = room(sim, s)
    const slow = PACE[s.kind] ?? 1
    let speed = (sleepy ? 4 : 21) * slow
    let mouth = 0

    // A fish that has eaten leaves enough for those that have not
    const enough = s.hungry || sim.food.length > sim.fish.filter((o) => o.hungry).length
    const food = !enough ? null : sim.food.reduce<Pellet | null>((best, p) =>
      (!best || Math.hypot(p.x - s.x, p.y - s.y) < Math.hypot(best.x - s.x, best.y - s.y) ? p : best), null)
    if (food) {
      const dist = Math.hypot(food.x - s.x, food.y - s.y)
      s.tx = food.x
      s.ty = Math.min(food.y, r.bottom + 7)
      s.until = 0
      speed = (s.hungry ? 92 : 68) * slow
      mouth = dist < 34 ? 1 : 0
      if (dist < 15 * s.size + 3) {
        sim.food = sim.food.filter((p) => p !== food)
        burst(sim, 'crumb', food.x, food.y, 4)
        if (s.hungry) burst(sim, 'heart', s.x, s.y - 8, 2)
        s.hungry = false
        s.happyUntil = t + 1
        s.biteUntil = t + 0.45
        eaten.push(s.id)
      }
    } else if (sim.lure) {
      // Around the finger, each fish on its own side of it
      const a = t * 0.9 + (i / sim.fish.length) * Math.PI * 2
      const away = 26 + sim.fish.length * 3
      s.tx = clamp(sim.lure.x + Math.cos(a) * away, r.left, r.right)
      s.ty = clamp(sim.lure.y + Math.sin(a) * away * 0.75, r.top, r.bottom)
      s.until = 0
      speed = 88 * slow
    } else if (ball && !sleepy && t - ball.movedAt < 2.5 && s.z < 0.75) {
      s.tx = clamp(ball.x, r.left, r.right)
      s.ty = clamp(ball.y + 6, r.top, r.bottom)
      s.until = 0
      speed = 62 * slow
    } else if (t > s.until || Math.hypot(s.tx - s.x, s.ty - s.y) < 8) {
      if (s.until === 0 || t > s.until || sim.rnd() < dt * 0.9) wander(sim, s)
    }

    if (ball && !ball.held) {
      const d = Math.hypot(ball.x - s.x, ball.y - s.y)
      if (d < BALL_R + 13 * s.size && d > 0.1) {
        ball.vx += ((ball.x - s.x) / d) * 60 + s.vx * 0.5
        ball.vy += ((ball.y - s.y) / d) * 34 + s.vy * 0.4
        s.happyUntil = Math.max(s.happyUntil, t + 0.6)
        if (sim.rnd() < 0.2) burst(sim, 'heart', s.x, s.y - 6, 1)
      }
    }

    const dx = s.tx - s.x, dy = s.ty - s.y
    const dist = Math.hypot(dx, dy)
    const want = speed * Math.min(1, dist / 26)
    let ax = dist > 0.5 ? (dx / dist) * want : 0
    let ay = dist > 0.5 ? (dy / dist) * want : 0
    for (const o of sim.fish) {
      if (o === s) continue
      const ox = s.x - o.x, oy = s.y - o.y
      const od = Math.hypot(ox, oy)
      const near = 19 * (s.size + o.size)
      if (od > 0.1 && od < near) {
        ax += (ox / od) * (near - od) * 0.8
        ay += (oy / od) * (near - od) * 0.8
      }
      // With nothing to chase they give each other the length of a body, passing above or below
      const long = Math.hypot(ox * 0.62, oy), clear = 23 * (s.size + o.size)
      if (s.until > 0 && long < clear) ay += (oy < 0 || (oy === 0 && s.id < o.id) ? -1 : 1) * (clear - long) * 0.7
    }
    // A jellyfish moves in pulses
    if (s.kind === 'jelly') ay -= Math.max(0, Math.sin(s.phase)) * (sleepy ? 3 : 12)
    const k = 1 - Math.exp(-2.6 * dt)
    s.vx += (ax - s.vx) * k
    s.vy += (ay - s.vy) * k
    s.x = clamp(s.x + s.vx * dt, r.left, r.right)
    s.y = clamp(s.y + s.vy * dt, r.top - 8, r.bottom + 7)

    const v = Math.hypot(s.vx, s.vy)
    s.phase += (s.kind === 'jelly' ? 2.1 : 2.6 + v * 0.13 + (t < s.happyUntil ? 9 : 0)) * dt * (sleepy ? 0.6 : 1)
    if (Math.abs(s.vx) > 2.5) s.face += (Math.sign(s.vx) - s.face) * (1 - Math.exp(-7 * dt))
    else s.face += ((s.face < 0 ? -1 : 1) - s.face) * (1 - Math.exp(-7 * dt))
    const tilt = s.kind === 'jelly' ? s.vx * 0.012 : clamp(Math.atan2(s.vy, Math.abs(s.vx) + 14), -0.6, 0.6)
    s.tilt += (tilt - s.tilt) * (1 - Math.exp(-5 * dt))
    s.puff += ((t < s.puffUntil ? 1 : 0) - s.puff) * (1 - Math.exp(-6 * dt))
    s.gape += ((t < s.biteUntil ? Math.abs(Math.sin(t * 22)) : mouth) - s.gape) * (1 - Math.exp(-16 * dt))

    if (sim.rnd() < dt * (sleepy ? 0.03 : 0.07)) sim.bubbles.push({ x: s.x + s.face * 16 * s.size, y: s.y - 2, r: 1.4 + sim.rnd() * 1.6, sway: sim.rnd() * 6 })
    if (sleepy && sim.rnd() < dt * 0.16) sim.bits.push({ kind: 'zzz', x: s.x + s.face * 10, y: s.y - 12 * s.size, vx: 4, vy: -9, born: t, life: 2.4 })
  }

  for (const v of sim.vents) {
    if (sim.rnd() < dt * 1.5) sim.bubbles.push({ x: v.x + (sim.rnd() - 0.5) * 9, y: v.y, r: 1.6 + sim.rnd() * 3.4, sway: sim.rnd() * 6 })
  }
  for (const b of sim.bubbles) {
    b.y -= (17 + b.r * 4) * dt
    b.x += Math.sin(t * 3 + b.sway) * 7 * dt
  }
  sim.bubbles = sim.bubbles.filter((b) => b.y > SURFACE).slice(-60)
  for (const b of sim.bits) {
    if (t < b.born) continue
    b.x += b.vx * dt
    b.y += b.vy * dt
  }
  sim.bits = sim.bits.filter((b) => t - b.born < b.life).slice(-80)
  sim.ripples = sim.ripples.filter((x) => t - x.born < 1.1)
  return eaten
}
