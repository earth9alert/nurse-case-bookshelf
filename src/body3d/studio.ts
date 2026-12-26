import type { Gear } from './gear'
import type { PartData } from './rig'
import type { Piece } from './skeleton'
import type { Job, Laid, Made } from './worker'

/** Asks the worker for the figure's parts, and does the work here when a device has no worker */

interface Wait { done: (m: Made) => void; failed: (e: unknown) => void; job: Job }
const waiting = new Map<number, Wait>()
let worker: Worker | null = null, broken = false, next = 0

const here = async (w: Wait) => {
  try { w.done(await (await import('./worker')).work(w.job)) } catch (e) { w.failed(e) }
}

function hands(): Worker | null {
  if (worker || broken) return worker
  try {
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data }: MessageEvent<{ no: number; made?: Made; error?: string }>) => {
      const w = waiting.get(data.no)
      waiting.delete(data.no)
      if (data.made) w?.done(data.made)
      else w?.failed(new Error(data.error))
    }
    // It could not start (an old browser): do everything asked so far on the page
    worker.onerror = () => {
      broken = true
      worker?.terminate()
      worker = null
      const left = [...waiting.values()]
      waiting.clear()
      left.forEach((w) => void here(w))
    }
  } catch {
    broken = true
  }
  return worker
}

const ask = (job: Job) => new Promise<Made>((done, failed) => {
  const w = hands(), wait = { done, failed, job }
  if (!w) return void here(wait)
  waiting.set(++next, wait)
  w.postMessage({ no: next, job })
})

export const makeParts = async (): Promise<{ parts: PartData[]; gear: Gear[] }> => { const { parts, gear } = await ask({ make: true }); return { parts: parts!, gear: gear! } }
/** A way of lying, by its key (see stages.ts) */
export const makeLaid = async (key: string): Promise<Laid> => (await ask({ lay: key })).laid!
export const warm = () => ask({ warm: true })
export const makeBones = async (): Promise<Piece[]> => (await ask({ bones: true })).bones!
