import { TRAY, TRAY_BY_ID } from '../data/tray'
import type { ModelId } from '../table3d/models'
import { ALL, ROUND, type AskHow, type Best } from './table'

/** "What does the surgeon want?": the game of handing over the right instrument in time */

/** How many instruments lie on the tray */
export const DEAL = 10
/** Fewer than this from one set, and there is nothing to choose between */
export const LEAST = 4

/** The instruments in a set of hers that there is a model of */
export function modelsIn(items: { name: string; alias?: string }[]): ModelId[] {
  const found = new Set<ModelId>()
  // "With teeth" fits many, so it counts only when nothing says more
  const known = (text: string) => { const hits = TRAY.filter((t) => t.match.test(text)); return hits.find((t) => t.id !== 'tissue') ?? hits[0] }
  for (const { name, alias } of items) {
    const hit = known(name) ?? (alias ? known(alias) : undefined)
    if (hit) found.add(hit.id)
  }
  return ALL.filter((id) => found.has(id))
}

function shuffled<X>(list: readonly X[], rnd: () => number): X[] {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
  return a
}

/** What lies on the tray this round: what went wrong last time first, and lookalikes side by side */
export function deal(pool: ModelId[], weak: ModelId[], rnd: () => number = Math.random): ModelId[] {
  const picked = new Set<ModelId>()
  for (const id of [...shuffled(weak.filter((w) => pool.includes(w)), rnd), ...shuffled(pool, rnd)]) {
    if (picked.size >= DEAL) break
    picked.add(id)
    const { pair } = TRAY_BY_ID.get(id)!
    if (picked.size < DEAL && pool.includes(pair)) picked.add(pair)
  }
  return shuffled([...picked], rnd)
}

export interface Ask { id: ModelId; text: string; ok: ModelId[] }
/** Everything on the tray is asked for at least once before anything comes again, and never twice in a row */
export function asksFor(tray: ModelId[], how: AskHow, rnd: () => number = Math.random): Ask[] {
  const order: ModelId[] = []
  while (order.length < ROUND) {
    const next = shuffled(tray, rnd)
    if (next.length > 1 && next[0] === order.at(-1)) next.push(next.shift()!)
    order.push(...next)
  }
  return order.slice(0, ROUND).map((id) => {
    const t = TRAY_BY_ID.get(id)!
    return { id, text: how === 'name' ? t.name : t.task, ok: how === 'name' ? [id] : [id, ...(t.also ?? [])] }
  })
}
/** Seconds to find it: the surgeon grows less patient with every one that goes well */
export const patience = (streak: number, how: AskHow) => Math.max(how === 'name' ? 4 : 5, (how === 'name' ? 8 : 10) - streak * 0.5)

export interface Answer { ask: Ask; seconds: number; right: boolean; took: ModelId[] }
export function sumUp(answers: Answer[]) {
  const right = answers.filter((a) => a.right), again = new Map<ModelId, ModelId | null>()
  for (const a of answers) if (!a.right) again.set(a.ask.id, again.get(a.ask.id) ?? a.took[0] ?? null)
  return {
    right: right.length,
    seconds: right.length ? Math.round((right.reduce((n, a) => n + a.seconds, 0) / right.length) * 10) / 10 : 0,
    /** What to look at again, each once, with what was taken for it */
    again: [...again].map(([id, took]) => ({ id, took })),
  }
}
export const isBetter = (a: Best, b: Best | undefined) => !b || a.right > b.right || (a.right === b.right && a.seconds < b.seconds)
