import { FOOTPRINT, SAMPLE } from '../data/traySizes'
import type { ModelId } from '../table3d/models'

/** The instrument table: where everything lies, and what is kept of it */

export const TABLE_STORAGE_KEY = 'nurse-bookshelf-table'
export const TABLE_DOC_KEY = 'table'

export type Surface = 'mayo' | 'back'
/** `x` and `z` are the middle of the instrument, from the middle of its table (cm); `turn` in degrees, 0 with the tip to the right */
export interface Place { on: Surface; x: number; z: number; turn: number }
export type Places = Record<ModelId, Place>
export type AskHow = 'name' | 'task'
export interface Best { right: number; seconds: number }

export interface TableDoc {
  places: Places
  /** The best round of each way to ask, against the clock */
  best: Partial<Record<AskHow, Best>>
  /** Picked wrong in the last round: they come up again first */
  weak: ModelId[]
}

export const SURFACES: Record<Surface, { w: number; d: number }> = { mayo: { w: 54, d: 36 }, back: { w: 84, d: 50 } }
export const ALL = Object.keys(FOOTPRINT) as ModelId[]
export const isModel = (v: unknown): v is ModelId => ALL.includes(v as ModelId)
/** How often the surgeon asks in one round of the game */
export const ROUND = 12

// ── Where things lie ─────────────────────────────────────────────────────────

interface Rect { x: number; z: number; a: number; b: number; ux: number; uz: number }
const rectOf = (id: ModelId, p: { x: number; z: number; turn: number }, gap = 0): Rect => {
  const [back, tip, half] = FOOTPRINT[id], t = (p.turn * Math.PI) / 180
  return { x: p.x, z: p.z, a: (tip - back) / 2 + gap, b: half + gap, ux: Math.cos(t), uz: -Math.sin(t) }
}
/** Two instruments overlap unless a straight line fits between them */
function meet(p: Rect, q: Rect): boolean {
  const dx = q.x - p.x, dz = q.z - p.z, along = Math.abs(p.ux * q.ux + p.uz * q.uz), across = Math.abs(p.ux * q.uz - p.uz * q.ux)
  return [[p, q], [q, p]].every(([m, n]) => (
    Math.abs(dx * m.ux + dz * m.uz) < m.a + n.a * along + n.b * across
    && Math.abs(dz * m.ux - dx * m.uz) < m.b + n.a * across + n.b * along
  ))
}
/** Kept on the table, whichever way it is turned */
export function onTable(id: ModelId, p: Place): Place {
  const { w, d } = SURFACES[p.on], r = rectOf(id, p)
  const ex = r.a * Math.abs(r.ux) + r.b * Math.abs(r.uz), ez = r.a * Math.abs(r.uz) + r.b * Math.abs(r.ux)
  const keep = (v: number, room: number) => Math.min(Math.max(v, -Math.max(room, 0)), Math.max(room, 0))
  return { ...p, x: keep(p.x, w / 2 - ex), z: keep(p.z, d / 2 - ez) }
}
export const overlaps = (id: ModelId, p: Place, places: Partial<Places>, gap = 0.3): boolean => {
  const mine = rectOf(id, p, gap)
  return (Object.entries(places) as [ModelId, Place][]).some(([other, q]) => other !== id && q.on === p.on && meet(mine, rectOf(other, q)))
}
/** The nearest place where it lies on top of nothing; as wanted if the table is full */
export function freeSpot(id: ModelId, want: Place, places: Partial<Places>): Place {
  const first = onTable(id, want)
  if (!overlaps(id, first, places)) return first
  for (let r = 0.6; r < 60; r += 0.6) {
    const n = Math.max(12, Math.round(r * 5))
    let best: Place | null = null, least = Infinity
    for (let i = 0; i < n; i++) {
      const p = onTable(id, { ...want, x: want.x + Math.cos((i / n) * 2 * Math.PI) * r, z: want.z + Math.sin((i / n) * 2 * Math.PI) * r })
      const far = Math.hypot(p.x - want.x, p.z - want.z)
      if (far < least && !overlaps(id, p, places)) { best = p; least = far }
    }
    if (best) return best
  }
  return first
}

/** Side by side in rows, tips away from the nurse; as wide as it takes */
export function inRows(rows: ModelId[][], gap = 1.5): { places: Map<ModelId, { x: number; z: number; turn: number }>; w: number; d: number } {
  const long = (id: ModelId) => FOOTPRINT[id][1] - FOOTPRINT[id][0], wide = (id: ModelId) => FOOTPRINT[id][2] * 2
  const deep = rows.map((r) => Math.max(...r.map(long))), widths = rows.map((r) => r.reduce((n, id) => n + wide(id), 0) + gap * (r.length - 1))
  const d = deep.reduce((a, b) => a + b, 0) + gap * 1.4 * (rows.length - 1), w = Math.max(...widths)
  const places = new Map<ModelId, { x: number; z: number; turn: number }>()
  let z = -d / 2
  rows.forEach((row, i) => {
    const space = row.length > 1 ? gap + Math.min(2.5, (w - widths[i]) / (row.length - 1)) : gap
    let x = -(widths[i] + (space - gap) * (row.length - 1)) / 2
    for (const id of row) {
      // The handles make one line, as they are picked up
      places.set(id, { x: x + wide(id) / 2, z: z + deep[i] - long(id) / 2, turn: 90 })
      x += wide(id) + space
    }
    z += deep[i] + gap * 1.4
  })
  return { places, w, d }
}

export function samplePlaces(): Places {
  const out = {} as Places
  for (const on of ['mayo', 'back'] as const) for (const [id, p] of inRows(SAMPLE[on]).places) out[id] = { on, ...p }
  return out
}
/** Everything on the back table: the stand is empty and hers to fill */
export function clearedPlaces(places: Places): Places {
  const out = { ...places }
  for (const id of ALL) if (places[id].on === 'mayo') out[id] = freeSpot(id, { ...places[id], on: 'back' }, onlyBack(out, id))
  return out
}
const onlyBack = (places: Places, but: ModelId): Partial<Places> => Object.fromEntries(Object.entries(places).filter(([id, p]) => id !== but && p.on === 'back'))

// ── What is kept ─────────────────────────────────────────────────────────────

const num = (v: unknown, lo: number, hi: number): number | null => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null)

export function parseTable(raw: unknown): TableDoc {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const given = (r.places && typeof r.places === 'object' ? r.places : {}) as Record<string, unknown>
  const places = samplePlaces()
  for (const id of ALL) {
    const p = given[id] as Partial<Place> | undefined
    if (!p || typeof p !== 'object') continue
    const x = num(p.x, -60, 60), z = num(p.z, -60, 60), turn = num(p.turn, -3600, 3600)
    if (x !== null && z !== null && turn !== null) places[id] = onTable(id, { on: p.on === 'back' ? 'back' : 'mayo', x, z, turn: ((turn % 360) + 360) % 360 })
  }
  const best: TableDoc['best'] = {}
  for (const how of ['name', 'task'] as const) {
    const b = (r.best as Record<string, Partial<Best>> | undefined)?.[how]
    const right = num(b?.right, 0, ROUND), seconds = num(b?.seconds, 0, 600)
    if (right && seconds) best[how] = { right: Math.round(right), seconds }
  }
  return { places, best, weak: Array.isArray(r.weak) ? [...new Set(r.weak.filter(isModel))] : [] }
}
