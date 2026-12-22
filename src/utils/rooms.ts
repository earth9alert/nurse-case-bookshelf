import { DEFAULT_CATEGORIES, UNCATEGORIZED_ID, type Category } from '../types/case'

/**
 * The rooms cases are filed in, as one personal document (user_docs 'rooms') so they are the same
 * on every device of the account and come back after signing out. Copies are merged room by room,
 * with the time of each change, so rooms made on two devices are both kept.
 */
export const ROOMS_STORAGE_KEY = 'nurse-bookshelf-rooms'
export const ROOMS_DOC_KEY = 'rooms'
/** The bare list kept on one device before rooms were synced */
export const LEGACY_ROOMS_KEY = 'nurse-case-bookshelf-categories'

export interface Room extends Category {
  /** When it was last changed (ms); 0 = a default room nobody touched */
  at: number
}

export interface RoomsDoc {
  rooms: Room[]
  /** Rooms removed, so another device's copy does not bring them back */
  deleted: { id: string; at: number }[]
  /** When the order was last changed */
  orderAt: number
}

const MAX_ROOMS = 200
const MAX_DELETED = 500
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/

const time = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0)

/** New rooms go in front of "ไม่ระบุหมวด" while that one is last */
function insert(rooms: Room[], added: Room[]): Room[] {
  const last = rooms[rooms.length - 1]
  return last?.id === UNCATEGORIZED_ID ? [...rooms.slice(0, -1), ...added, last] : [...rooms, ...added]
}

function tidy(rooms: Room[], deleted: RoomsDoc['deleted'], orderAt: number): RoomsDoc {
  const gone = new Map<string, number>()
  for (const d of deleted) gone.set(d.id, Math.max(d.at, gone.get(d.id) ?? 0))
  gone.delete(UNCATEGORIZED_ID)
  const kept = rooms.filter((r) => !(gone.has(r.id) && gone.get(r.id)! >= r.at)).slice(0, MAX_ROOMS)
  if (!kept.some((r) => r.id === UNCATEGORIZED_ID)) {
    kept.push({ ...DEFAULT_CATEGORIES.find((c) => c.id === UNCATEGORIZED_ID)!, at: 0 })
  }
  return {
    rooms: kept.map(({ id, name, color, icon, at }) => ({ id, name, color, icon, at })),
    deleted: [...gone]
      .map(([id, at]) => ({ id, at }))
      .sort((a, b) => b.at - a.at || a.id.localeCompare(b.id))
      .slice(0, MAX_DELETED),
    orderAt,
  }
}

const DEFAULT_ROOMS: RoomsDoc = tidy(DEFAULT_CATEGORIES.map((c) => ({ ...c, at: 0 })), [], 0)

function parseRoom(raw: unknown): Room | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (typeof r.id !== 'string' || !r.id || r.id.length > 100) return null
  if (typeof r.name !== 'string' || !r.name.trim()) return null
  if (typeof r.color !== 'string' || !HEX_COLOR_RE.test(r.color) || typeof r.icon !== 'string') return null
  return { id: r.id, name: r.name.slice(0, 100), color: r.color, icon: r.icon.slice(0, 16), at: time(r.at) }
}

/** From storage, the cloud or a backup file; also the old bare list */
export function parseRooms(raw: unknown): RoomsDoc {
  const doc = (raw && typeof raw === 'object' ? raw : {}) as { rooms?: unknown; deleted?: unknown; orderAt?: unknown }
  const list = Array.isArray(raw) ? raw : Array.isArray(doc.rooms) ? doc.rooms : []
  const seen = new Set<string>()
  const rooms = list.map(parseRoom).filter((r): r is Room => {
    if (!r || seen.has(r.id)) return false
    seen.add(r.id)
    return true
  })
  if (!rooms.length) return DEFAULT_ROOMS
  const deleted = (Array.isArray(doc.deleted) ? doc.deleted : []).flatMap((d: unknown) => {
    const x = (d && typeof d === 'object' ? d : {}) as { id?: unknown; at?: unknown }
    return typeof x.id === 'string' && x.id ? [{ id: x.id, at: time(x.at) }] : []
  })
  return tidy(rooms, deleted, time(doc.orderAt))
}

/** Every room of both copies: the newest version of each, in the newest order */
export function mergeRooms(local: RoomsDoc, remote: RoomsDoc): RoomsDoc {
  const [base, other] = local.orderAt > remote.orderAt ? [local, remote] : [remote, local]
  const theirs = new Map(other.rooms.map((r) => [r.id, r]))
  const known = new Set(base.rooms.map((r) => r.id))
  const newest = (r: Room) => {
    const o = theirs.get(r.id)
    if (!o || o.at === r.at) return remote.rooms.find((x) => x.id === r.id) ?? r
    return o.at > r.at ? o : r
  }
  return tidy(
    insert(base.rooms.map(newest), other.rooms.filter((r) => !known.has(r.id))),
    [...local.deleted, ...remote.deleted],
    base.orderAt,
  )
}

/** Add a room, or change the one with the same id */
export function putRoom(doc: RoomsDoc, room: Category, at: number): RoomsDoc {
  const next: Room = { ...room, at }
  const rooms = doc.rooms.some((r) => r.id === room.id)
    ? doc.rooms.map((r) => (r.id === room.id ? next : r))
    : insert(doc.rooms, [next])
  return tidy(rooms, doc.deleted, doc.orderAt)
}

export const removeRoom = (doc: RoomsDoc, id: string, at: number): RoomsDoc =>
  id === UNCATEGORIZED_ID ? doc : tidy(doc.rooms.filter((r) => r.id !== id), [...doc.deleted, { id, at }], doc.orderAt)

export function moveRoom(doc: RoomsDoc, from: number, to: number, at: number): RoomsDoc {
  const rooms = [...doc.rooms]
  const [moved] = rooms.splice(from, 1)
  if (!moved) return doc
  rooms.splice(to, 0, moved)
  return tidy(rooms, doc.deleted, at)
}

/**
 * Bring over the list this device kept before rooms were synced (once). What differs from the
 * defaults counts as changed, so another device's untouched defaults do not replace it.
 * The old list is left in place, in case an older version of the app is still open.
 */
export function migrateLegacyRooms(): void {
  try {
    if (localStorage.getItem(ROOMS_STORAGE_KEY) !== null) return
    const raw = localStorage.getItem(LEGACY_ROOMS_KEY)
    if (raw === null) return
    const doc = parseRooms(JSON.parse(raw))
    const rooms = doc.rooms.map((r) => {
      const def = DEFAULT_CATEGORIES.find((c) => c.id === r.id)
      const same = def && def.name === r.name && def.color === r.color && def.icon === r.icon
      return { ...r, at: same ? 0 : 1 }
    })
    const sameList = rooms.length === DEFAULT_CATEGORIES.length && rooms.every((r, i) => r.id === DEFAULT_CATEGORIES[i].id)
    localStorage.setItem(ROOMS_STORAGE_KEY, JSON.stringify(tidy(rooms, [], sameList ? 0 : 1)))
  } catch { /* damaged or full: the defaults are used */ }
}
