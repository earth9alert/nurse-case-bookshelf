/** Where the count sheet stands, read from what it saved (the key is CountSheet's) */

const COUNT_KEY = 'nurse-bookshelf-count'

export type CountStatus =
  | { state: 'none' }
  | { state: 'open'; closed: number; total: number }
  | { state: 'ok' }
  | { state: 'off'; items: number }

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)

export function readCountStatus(): CountStatus {
  try {
    const saved = JSON.parse(localStorage.getItem(COUNT_KEY) ?? 'null') as { items?: unknown } | null
    const items = Array.isArray(saved?.items) ? (saved.items as Record<string, unknown>[]) : []
    const counted = items.filter((i) => i && (num(i.base) + num(i.added) > 0 || i.final != null))
    if (!counted.length) return { state: 'none' }
    const closed = counted.filter((i) => i.final != null)
    if (closed.length < counted.length) return { state: 'open', closed: closed.length, total: counted.length }
    const off = counted.filter((i) => num(i.final) !== num(i.base) + num(i.added)).length
    return off ? { state: 'off', items: off } : { state: 'ok' }
  } catch {
    return { state: 'none' }
  }
}
