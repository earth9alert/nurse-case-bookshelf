import type { Decor, DecorKind } from './aquarium'
import { SURFACE, TALL, asleep, floorOf, sandHeight, type Bit, type TankSim } from './tankSim'

/**
 * Where decorations stand in the tank, and what is drawn flat over the 3D picture (tank3d/): hearts,
 * names, ripples, thoughts. Lengths are in tank units.
 */

type Ctx = CanvasRenderingContext2D
const TAU = Math.PI * 2

export const DECOR_SIZE: Record<DecorKind, [number, number]> = {
  kelp: [30, 88], grass: [42, 40], coral: [48, 50], tube: [42, 46], anemone: [42, 32],
  rock: [54, 32], castle: [66, 74], chest: [42, 34], shell: [32, 26], star: [28, 26],
}

/** The chest opens by itself now and then */
export const chestOpen = (t: number) => Math.min(1, Math.max(0, Math.sin(t * 0.55) * 2.6 - 0.9))

export const decorScale = (depth: number) => 0.78 + depth * 0.34
/** Where a decoration stands */
export const decorSpot = (sim: { w: number; h: number }, d: Pick<Decor, 'x' | 'depth'>) =>
  ({ x: d.x * sim.w, y: floorOf(sim) + 3 + d.depth * (sandHeight(sim.h) - 9) })

/** The decoration under a finger, the front one first */
export function decorAt(sim: { w: number; h: number }, decor: Decor[], x: number, y: number): Decor | undefined {
  return [...decor].sort((a, b) => b.depth - a.depth).find((d) => {
    const p = decorSpot(sim, d), s = decorScale(d.depth)
    const [w, h] = DECOR_SIZE[d.kind]
    return Math.abs(x - p.x) < (w / 2) * s + 5 && y < p.y + 8 && y > p.y - h * s - 5
  })
}

// ── Over the picture ─────────────────────────────────────────────────────────

function shape(c: Ctx, fill: string | CanvasGradient, draw: () => void) {
  c.beginPath()
  draw()
  c.fillStyle = fill
  c.fill()
}

function oval(c: Ctx, x: number, y: number, rx: number, ry: number, fill: string | CanvasGradient, turn = 0) {
  shape(c, fill, () => c.ellipse(x, y, rx, ry, turn, 0, TAU))
}

/** A box with round corners (roundRect is missing on older iPads) */
function box(c: Ctx, x: number, y: number, w: number, h: number, r: number) {
  c.moveTo(x + r, y)
  c.arcTo(x + w, y, x + w, y + h, r)
  c.arcTo(x + w, y + h, x, y + h, r)
  c.arcTo(x, y + h, x, y, r)
  c.arcTo(x, y, x + w, y, r)
  c.closePath()
}

function heart(c: Ctx, x: number, y: number, r: number) {
  c.beginPath()
  c.moveTo(x, y + r)
  c.bezierCurveTo(x - r * 1.7, y - r * 0.1, x - r * 0.8, y - r * 1.25, x, y - r * 0.35)
  c.bezierCurveTo(x + r * 0.8, y - r * 1.25, x + r * 1.7, y - r * 0.1, x, y + r)
  c.fill()
}

function drawBit(c: Ctx, b: Bit, t: number) {
  const k = (t - b.born) / b.life
  if (k < 0) return
  c.save()
  c.globalAlpha = k < 0.15 ? k / 0.15 : 1 - Math.max(0, (k - 0.5) / 0.5)
  if (b.kind === 'heart') {
    c.fillStyle = '#ff5f86'
    heart(c, b.x + Math.sin(t * 5 + b.born * 9) * 1.5, b.y, 3.4 + k)
    c.fillStyle = 'rgba(255,255,255,0.65)'
    c.beginPath()
    c.arc(b.x - 1.4, b.y - 1, 0.8, 0, TAU)
    c.fill()
  } else if (b.kind === 'zzz') {
    c.fillStyle = '#e7ecff'
    c.font = `800 ${7 + k * 4}px Sarabun, sans-serif`
    c.fillText('z', b.x, b.y)
  } else {
    c.fillStyle = b.kind === 'crumb' ? '#c9793f' : '#ffffff'
    c.beginPath()
    c.arc(b.x, b.y, b.kind === 'crumb' ? 1 : 1.2, 0, TAU)
    c.fill()
  }
  c.restore()
}

function pill(c: Ctx, sim: TankSim, text: string, x: number, y: number) {
  c.font = '700 9.5px Sarabun, sans-serif'
  const w = c.measureText(text).width + 11
  const left = Math.min(Math.max(x - w / 2, 3), sim.w - w - 3)
  const top = Math.max(y - 15, 3)
  shape(c, 'rgba(255,255,255,0.94)', () => box(c, left, top, w, 14, 7))
  c.fillStyle = '#3a3350'
  c.textBaseline = 'middle'
  c.fillText(text, left + 5.5, top + 7.4)
  c.textBaseline = 'alphabetic'
}

const FOOD_COLORS = ['#d9803f', '#c95a4a', '#8fa645']

/** One frame of it, on a clear canvas */
export function drawOverlay(c: Ctx, sim: TankSim, decor: Decor[], selected: string | null, dark: number) {
  const { w, t } = sim
  const sleepy = asleep(sim)

  const picked = decor.find((d) => d.id === selected)
  if (picked) {
    const p = decorSpot(sim, picked), s = decorScale(picked.depth), [dw, dh] = DECOR_SIZE[picked.kind]
    c.setLineDash([5, 4])
    c.lineDashOffset = -t * 8
    c.lineWidth = 1.8
    c.strokeStyle = '#fff'
    c.beginPath()
    box(c, p.x - dw * 0.5 * s - 5, p.y - dh * s - 6, dw * s + 10, dh * s + 13, 9)
    c.stroke()
    c.setLineDash([])
  }

  // The surface
  c.beginPath()
  c.moveTo(0, 0)
  for (let x = 0; x <= w + 12; x += 12) c.lineTo(x, SURFACE - 4 + Math.sin(x * 0.05 + t * 1.3) * 1.5 + Math.sin(x * 0.021 - t) * 1.2)
  c.lineTo(w + 12, 0)
  c.closePath()
  c.fillStyle = `rgba(${Math.round(255 - 105 * dark)},${Math.round(255 - 80 * dark)},255,${0.26 - 0.06 * dark})`
  c.fill()

  for (const r of sim.ripples) {
    const k = (t - r.born) / 1.1
    c.globalAlpha = 1 - k
    c.strokeStyle = '#fff'
    c.lineWidth = 1.5
    for (const s of [1, 0.55]) {
      c.beginPath()
      c.ellipse(r.x, r.y, 26 * k * s + 2, (r.y <= SURFACE ? 6 : 20) * k * s + 1, 0, 0, TAU)
      c.stroke()
    }
  }
  c.globalAlpha = 1

  if (sim.lure) {
    const g = c.createRadialGradient(sim.lure.x, sim.lure.y, 0, sim.lure.x, sim.lure.y, 20)
    g.addColorStop(0, 'rgba(255,250,210,0.7)')
    g.addColorStop(1, 'rgba(255,240,170,0)')
    oval(c, sim.lure.x, sim.lure.y, 20, 20, g)
  }
  for (const b of sim.bits) drawBit(c, b, t)
  for (const s of sim.fish) if (t < s.nameUntil) pill(c, sim, s.name, s.x, s.y - TALL[s.kind] * s.size)

  // One hungry fish at a time thinks of food
  const hungry = sim.fish.filter((s) => s.hungry)
  if (hungry.length && !sleepy && t % 9 < 3.6 && !sim.food.length) {
    const s = hungry[Math.floor(t / 9) % hungry.length]
    if (t > s.nameUntil) {
      const x = Math.min(Math.max(s.x + s.face * 15, 16), w - 16), y = Math.max(s.y - (TALL[s.kind] + 7) * s.size, 13)
      oval(c, x - s.face * 7, y + 11, 1.6, 1.6, 'rgba(255,255,255,0.94)')
      oval(c, x, y, 13, 9, 'rgba(255,255,255,0.94)')
      for (const [i, fx] of [-5, 0, 5].entries()) oval(c, x + fx, y + (i % 2 ? -1.5 : 1.5), 2.2, 1.9, FOOD_COLORS[i])
    }
  }
}
