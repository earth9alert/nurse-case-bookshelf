import { Vector3 } from 'three'
import { merge } from '../tank3d/kit'
import { padsFor, type Lying, type Tag } from './furniture'
import { gear, type Gear } from './gear'
import { Maker } from './maker'
import { BONES, apart, bend, laid, nearest, worn, type Bone, type Fit, type PartData } from './rig'
import { skeleton, type Piece } from './skeleton'
import { positionOf, setupOf } from './stages'
import { stanceFrom } from './stances'
import { keep, kept } from './store'

/** Everything slow about the figure, away from the page so that a finger is never kept waiting */

/** Pads of one kind that move together, ready to draw */
export interface PadData { tag: Tag; metal: boolean; fixed: boolean; ride?: Bone; pos: Float32Array; normal: Float32Array; color: Float32Array; index: Uint32Array }
/** A way of lying, worked out: the folds of the skin, the pads that fit it, and a thinned-out body to aim the camera at */
export interface Laid { fit: Fit[]; pads: PadData[]; outline: Float32Array }

/** `warm`: be ready to lay the patient in new ways */
export type Job = { make: true } | { lay: string } | { bones: true } | { warm: true }
export type Made = { parts?: PartData[]; gear?: Gear[]; laid?: Laid; bones?: Piece[] }

let maker: Promise<Maker> | null = null
const pause = () => new Promise((done) => setTimeout(done, 0))

export async function work(job: Job): Promise<Made> {
  const name = 'lay' in job ? job.lay : Object.keys(job)[0]
  // The many ways of a limit being tried are quick to make again
  const lasts = name !== 'warm' && !name.includes('@')
  const had = lasts ? await kept<Made>(name) : null
  if (had) return had
  const made = await workOut(job)
  if (lasts) keep(name, made)
  return made
}

async function workOut(job: Job): Promise<Made> {
  if ('bones' in job) {
    const steps = skeleton()
    for (;;) { const s = steps.next(); if (s.done) return { bones: s.value }; await pause() }
  }
  maker ??= (async () => { const m = new Maker(); await m.make(); return m })()
  const { parts, far } = await maker
  if ('warm' in job) return {}
  if ('make' in job) return { gear: gear(far), parts: parts.map(({ name, index, rest, tint, bones, weights }) => ({ name, index, rest, tint, bones, weights })) }
  return { laid: await lay(await maker, job.lay) }
}

async function lay(m: Maker, key: string): Promise<Laid> {
  const id = positionOf(key), setup = setupOf(key), stance = stanceFrom(setup), steps = m.fitting(stance)
  let step = steps.next()
  while (!step.done) { await pause(); step = steps.next() }
  const fit = step.value, parts = worn(m.parts, id === 'cesarean'), arrays = laid(parts, stance, fit), frames = bend(stance)
  const points = new Float32Array(arrays.reduce((n, a) => n + a.length, 0))
  let k = 0
  for (const a of arrays) { points.set(a, k); k += a.length }
  const outline = new Float32Array(Math.ceil(points.length / 180) * 3)
  for (let i = 0; i < outline.length; i++) outline[i] = points[Math.floor(i / 3) * 180 + (i % 3)]
  // On the way to a position it is the pads of the position itself that are brought in
  if (key.includes(':')) return { fit, pads: [], outline }
  await pause()
  const lying: Lying = {
    points,
    spot: (at) => { const [p, i] = nearest(parts, at); return new Vector3().fromArray(arrays[p], i * 3) },
    inside: (bone, at) => new Vector3(...apart(at)).applyMatrix4(frames[BONES.indexOf(bone)]),
  }
  const groups = new Map<string, ReturnType<typeof padsFor>>()
  for (const s of padsFor(id, lying, setup.back)) {
    const name = [s.tag, !!s.metal, !!s.fixed, s.ride].join()
    groups.set(name, [...(groups.get(name) ?? []), s])
  }
  const pads = [...groups.values()].map((g): PadData => {
    // One alone keeps its colours as they are: a hose can fade away
    const geo = g.length > 1 ? merge(g.map((s) => s.geo)) : g[0].geo, of = (name: string) => geo.getAttribute(name).array as Float32Array
    return { tag: g[0].tag, metal: !!g[0].metal, fixed: !!g[0].fixed, ride: g[0].ride, pos: of('position'), normal: of('normal'), color: of('color'), index: Uint32Array.from(geo.index!.array) }
  })
  return { fit, pads, outline }
}

/** The numbers themselves are handed over, not copied; the parts stay here too, so those are copied */
const cargo = (m: Made): Transferable[] => [
  ...(m.laid ? [m.laid.outline.buffer, ...m.laid.fit.flatMap((f) => [f.off.buffer, f.normal.buffer]), ...m.laid.pads.flatMap((p) => [p.pos.buffer, p.normal.buffer, p.color.buffer, p.index.buffer])] : []),
  ...(m.bones ?? []).flatMap((p) => [p.pos.buffer, p.normal.buffer, p.index.buffer]),
] as Transferable[]

if (typeof document === 'undefined' && typeof self !== 'undefined') {
  self.onmessage = async ({ data }: MessageEvent<{ no: number; job: Job }>) => {
    try {
      const made = await work(data.job)
      self.postMessage({ no: data.no, made }, { transfer: cargo(made) })
    } catch (e) {
      self.postMessage({ no: data.no, error: String(e) })
    }
  }
}
