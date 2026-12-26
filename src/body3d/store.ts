/**
 * The figure takes seconds to work out on a phone, so what was made is kept on the device and is
 * there at once the next time. It holds nothing about anybody: only shapes. A new build of the app
 * has a new address for this code, and with it the old shapes go. Anything that goes wrong here
 * only means that the work is done again.
 */

const NAME = 'nurse-body3d', SHELF = 'made'
const BUILD = import.meta.url
/** Not while the shapes are being worked on; and not any more once the shelf was too slow to open */
let on = !import.meta.env.DEV

// ── Smaller on the shelf: 16 bits a number, 8 for the way a surface faces ─────

interface Pressed { pressed: 'float' | 'whole'; k: number; list: Int16Array | Int8Array | Uint16Array }

export function press(v: unknown, name = ''): unknown {
  if (v instanceof Float32Array) {
    let most = 0
    for (const x of v) most = Math.max(most, Math.abs(x))
    const list = name === 'normal' ? new Int8Array(v.length) : new Int16Array(v.length), k = (most || 1) / (name === 'normal' ? 127 : 32767)
    for (let i = 0; i < v.length; i++) list[i] = Math.round(v[i] / k)
    return { pressed: 'float', k, list } satisfies Pressed
  }
  if (v instanceof Uint32Array) return v.some((x) => x > 65535) ? v.slice() : { pressed: 'whole', k: 1, list: Uint16Array.from(v) } satisfies Pressed
  if (ArrayBuffer.isView(v)) return (v as Uint8Array).slice()
  if (Array.isArray(v)) return v.map((x) => press(x))
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([key, x]) => [key, press(x, key)]))
  return v
}

export function unpress(v: unknown): unknown {
  if (ArrayBuffer.isView(v)) return v
  if (Array.isArray(v)) return v.map(unpress)
  if (!v || typeof v !== 'object') return v
  if ('pressed' in v) {
    const { pressed, k, list } = v as Pressed
    if (pressed === 'whole') return Uint32Array.from(list)
    const out = new Float32Array(list.length)
    for (let i = 0; i < out.length; i++) out[i] = list[i] * k
    return out
  }
  return Object.fromEntries(Object.entries(v).map(([key, x]) => [key, unpress(x)]))
}

// ── The shelf ────────────────────────────────────────────────────────────────

const done = <R>(r: IDBRequest<R>) => new Promise<R>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) })

let shelf: Promise<IDBDatabase> | null = null
const open = () => (shelf ??= (async () => {
  const ask = indexedDB.open(NAME, 1)
  ask.onupgradeneeded = () => ask.result.createObjectStore(SHELF)
  const db = await done(ask)
  // Another tab may want it gone; and what an earlier build made is of no use
  db.onversionchange = () => db.close()
  const all = db.transaction(SHELF, 'readwrite').objectStore(SHELF)
  for (const key of await done(all.getAllKeys())) if (!String(key).startsWith(`${BUILD}|`)) all.delete(key)
  return db
})())

export async function kept<R>(name: string): Promise<R | null> {
  if (!on) return null
  try {
    // A phone may take its time to open the shelf: do not wait for it longer than the work takes
    const found = (async () => done((await open()).transaction(SHELF).objectStore(SHELF).get(`${BUILD}|${name}`)))()
    found.catch(() => {})
    const v = await Promise.race([found, new Promise<string>((late) => setTimeout(late, 1500, 'late'))])
    if (v === 'late') on = false
    return v === undefined || v === 'late' ? null : (unpress(v) as R)
  } catch {
    return null
  }
}

/** Copied at once, so the numbers may be handed over right after */
export function keep(name: string, made: unknown): void {
  if (!on) return
  const small = press(made)
  void open().then((db) => done(db.transaction(SHELF, 'readwrite').objectStore(SHELF).put(small, `${BUILD}|${name}`))).catch(() => {})
}
