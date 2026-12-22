import { writeCloudDoc } from '../hooks/useCloudDoc'
import { SCOPE_LOG_KEY, parseScopeLog, type ScopeLogDoc } from '../data/scopeLog'
import { ANATOMY_NOTES_STORAGE_KEY, parseAnatomyNotes, type AnatomyNotes } from './anatomyNotes'
import { EXPERIENCE_STORAGE_KEY, parseExperience, type ExperienceDoc } from './experience'
import { HANDOVER_STORAGE_KEY, parseHandover, type HandoverDoc } from './handover'
import { DEFAULT_MONEY, MONEY_STORAGE_KEY, parseMoney, type MoneyDoc } from './money'
import { ROOMS_STORAGE_KEY, parseRooms, putRoom, removeRoom, type RoomsDoc } from './rooms'
import { STUDY_STORAGE_KEY, mergeMemory, parseMemory, type StudyMemory } from './studyMemory'
import { DEFAULT_SWEET, SWEET_STORAGE_KEY, parseSweet, type SweetDoc } from './sweet'

/**
 * The synced documents that go into the full backup besides the roster, surgeons, instrument
 * sets, licence and treadmill log (utils/backup.ts). They are read from and written to this
 * device directly, so a page does not have to be open for its document to be saved or restored.
 */
interface DocSpec<T> {
  storageKey: string
  parse: (raw: unknown) => T
  /** Anything worth keeping; an untouched document stays out of the file */
  has: (doc: T) => boolean
  /** For the import dialog, e.g. "ประสบการณ์ 12 เคส" */
  label: (doc: T) => string
  /** "ผสม": the file added to what is here */
  merge: (mine: T, file: T) => T
  /** "แทนที่": the file's, as this device should now have it */
  replace?: (mine: T, file: T) => T
}

/** Items of both lists; the file's version of the same item is taken */
const byId = <I extends { id: string }>(mine: I[], file: I[]): I[] => {
  const ids = new Set(file.map((x) => x.id))
  return [...mine.filter((x) => !ids.has(x.id)), ...file]
}

const sameAs = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** A deletion outlives an older copy of the room, so rooms from a file count as changed now */
const addRooms = (mine: RoomsDoc, file: RoomsDoc, at: number) => file.rooms.reduce((doc, r) => putRoom(doc, r, at), mine)

/** Deleted ids never come back when devices sync, so a deleted case returns under a new id */
function restoreScope(mine: ScopeLogDoc, file: ScopeLogDoc): ScopeLogDoc {
  const gone = new Set(mine.deleted)
  const entries = file.entries.map((e) => {
    let id = e.id
    while (gone.has(id) && id.length < 40) id += 'r'
    return id === e.id ? e : { ...e, id }
  })
  return parseScopeLog({ entries: [...mine.entries, ...entries], deleted: mine.deleted })
}

const rooms: DocSpec<RoomsDoc> = {
  storageKey: ROOMS_STORAGE_KEY,
  parse: parseRooms,
  has: (d) => !sameAs(d.rooms, parseRooms(null).rooms),
  label: (d) => `ห้อง ${d.rooms.length} ห้อง`,
  merge: (mine, file) => addRooms(mine, file, Date.now()),
  replace: (mine, file) => {
    const at = Date.now()
    const keep = new Set(file.rooms.map((r) => r.id))
    const cleared = mine.rooms.filter((r) => !keep.has(r.id)).reduce((doc, r) => removeRoom(doc, r.id, at), mine)
    const all = addRooms(cleared, file, at)
    const order = new Map(file.rooms.map((r, i) => [r.id, i]))
    return { ...all, rooms: [...all.rooms].sort((a, b) => (order.get(a.id) ?? 999) - (order.get(b.id) ?? 999)), orderAt: at }
  },
}

const experience: DocSpec<ExperienceDoc> = {
  storageKey: EXPERIENCE_STORAGE_KEY,
  parse: parseExperience,
  has: (d) => d.entries.length > 0,
  label: (d) => `ประสบการณ์ ${d.entries.length} เคส`,
  merge: (mine, file) => ({ entries: byId(mine.entries, file.entries), skipped: [...new Set([...mine.skipped, ...file.skipped])] }),
}

const handover: DocSpec<HandoverDoc> = {
  storageKey: HANDOVER_STORAGE_KEY,
  parse: parseHandover,
  has: (d) => d.notes.length > 0,
  label: (d) => `โน้ตส่งเวร ${d.notes.length} ใบ`,
  merge: (mine, file) => ({ notes: byId(mine.notes, file.notes) }),
}

const money: DocSpec<MoneyDoc> = {
  storageKey: MONEY_STORAGE_KEY,
  parse: parseMoney,
  has: (d) => !sameAs(d, DEFAULT_MONEY),
  label: () => 'การเงิน',
  // Her own settings and slips stay: the file may be from someone else, or old
  merge: (mine, file) => {
    const untouched = sameAs({ ...mine, actual: {}, nudged: '' }, DEFAULT_MONEY)
    return { ...(untouched ? file : mine), actual: { ...file.actual, ...mine.actual } }
  },
}

const anatomyNotes: DocSpec<AnatomyNotes> = {
  storageKey: ANATOMY_NOTES_STORAGE_KEY,
  parse: parseAnatomyNotes,
  has: (d) => Object.keys(d.notes).length > 0,
  label: (d) => `โน้ตกายวิภาค ${Object.keys(d.notes).length} เรื่อง`,
  merge: (mine, file) => ({ notes: { ...mine.notes, ...file.notes } }),
}

const scopeLog: DocSpec<ScopeLogDoc> = {
  storageKey: SCOPE_LOG_KEY,
  parse: parseScopeLog,
  has: (d) => d.entries.length > 0,
  label: (d) => `สถิติส่องกล้อง ${d.entries.length} เคส`,
  merge: restoreScope,
  replace: (mine, file) => {
    const keep = new Set(file.entries.map((e) => e.id))
    const dropped = mine.entries.filter((e) => !keep.has(e.id)).map((e) => e.id)
    return restoreScope({ entries: [], deleted: [...mine.deleted, ...dropped] }, file)
  },
}

const sweet: DocSpec<SweetDoc> = {
  storageKey: SWEET_STORAGE_KEY,
  parse: parseSweet,
  has: (d) => !sameAs(d, DEFAULT_SWEET),
  label: () => 'ข้อความจากแฟน',
  merge: (mine, file) => (sameAs(mine, DEFAULT_SWEET) ? file : mine),
}

const study: DocSpec<StudyMemory> = {
  storageKey: STUDY_STORAGE_KEY,
  parse: parseMemory,
  has: (d) => Object.keys(d.cards).length > 0,
  label: (d) => `ความจำแฟลชการ์ด ${Object.keys(d.cards).length} ใบ`,
  merge: mergeMemory,
}

const SPECS = { rooms, experience, handover, money, scopeLog, anatomyNotes, sweet, study }
type DocName = keyof typeof SPECS
const NAMES = Object.keys(SPECS) as DocName[]
const specOf = (name: DocName) => SPECS[name] as unknown as DocSpec<unknown>

export type BackupDocs = Partial<Record<DocName, unknown>>

/** The documents in a file's (or this device's) raw form, checked; empty ones left out */
function pick(rawOf: (name: DocName) => unknown): BackupDocs {
  const docs: BackupDocs = {}
  for (const name of NAMES) {
    const raw = rawOf(name)
    if (raw === undefined || raw === null) continue
    const doc = specOf(name).parse(raw)
    if (specOf(name).has(doc)) docs[name] = doc
  }
  return docs
}

const readLocal = (storageKey: string): unknown => {
  try {
    return JSON.parse(localStorage.getItem(storageKey) ?? 'null')
  } catch {
    return null
  }
}

/** Everything on this device that belongs in the backup */
export const collectDocs = (): BackupDocs => pick((name) => readLocal(specOf(name).storageKey))

/** The documents found in a backup file */
export const readDocs = (raw: unknown): BackupDocs =>
  raw && typeof raw === 'object' ? pick((name) => (raw as Record<string, unknown>)[name]) : {}

export const docLabels = (docs: BackupDocs): string[] =>
  NAMES.filter((name) => docs[name] !== undefined).map((name) => specOf(name).label(docs[name]))

/**
 * Put the file's documents on this device (they sync from there). What the file lacks stays.
 * Returns the documents put in, without any the device had no room for.
 */
export function applyDocs(docs: BackupDocs, merge: boolean): BackupDocs {
  const applied: BackupDocs = {}
  for (const name of NAMES) {
    const file = docs[name]
    if (file === undefined) continue
    const spec = specOf(name)
    const mine = spec.parse(readLocal(spec.storageKey))
    const next = merge ? spec.merge(mine, file) : (spec.replace?.(mine, file) ?? file)
    if (writeCloudDoc(spec.storageKey, spec.parse(next))) applied[name] = file
  }
  return applied
}
