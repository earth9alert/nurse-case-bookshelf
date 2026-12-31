import { tie, type Film, type Frame, type KnotId, type Scene } from './tying'
import type { Told } from './worker'

/** A film that may still be growing at its end */
export interface Reel extends Omit<Film, 'frames' | 'scenes'> { id: KnotId; frames: Frame[]; scenes: Scene[]; done: boolean; grown: (() => void) | null }

const reels = new Map<KnotId, Reel>()

/** The film of a knot. Kept, so the second look starts anywhere at once. */
export function reelOf(id: KnotId): Reel {
  const had = reels.get(id)
  if (had) return had
  const reel: Reel = { id, frames: [], scenes: [], done: false, grown: null, middle: 43, nodes: 0, under: [34, 51], cuts: [0, 1e4] }
  reels.set(id, reel)
  const take = (m: Omit<Told, 'id'>) => {
    reel.frames.push(...m.frames)
    reel.scenes.push(...m.scenes)
    if (m.done) Object.assign(reel, m.done, { done: true })
    reel.grown?.()
  }
  let worker: Worker | null = null
  try {
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  } catch {
    worker = null
  }
  if (worker) {
    const w = worker
    w.onmessage = (e: MessageEvent<Told>) => { take(e.data); if (e.data.done) w.terminate() }
    // Without a worker the page ties it itself, from the beginning
    w.onerror = () => { w.terminate(); reel.frames.length = reel.scenes.length = 0; here(id, take) }
    w.postMessage(id)
  } else here(id, take)
  return reel
}

/** Tied in the page, in short bits so it stays awake */
function here(id: KnotId, take: (m: Omit<Told, 'id'>) => void) {
  const run = tie(id)
  const bit = () => {
    const until = performance.now() + 12, frames: Frame[] = [], scenes: Scene[] = []
    while (performance.now() < until) {
      const next = run.next()
      if (next.done) return take({ frames, scenes, done: next.value })
      if ('part' in next.value) scenes.push(next.value)
      else frames.push(next.value)
    }
    take({ frames, scenes })
    setTimeout(bit, 0)
  }
  bit()
}
